import {
  BoxGeometry, type BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, type Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, Quaternion, type Scene, type Texture, Vector3,
} from 'three';
import { tune } from '../config';
import type { Game } from '../sim/game';
import { Change, MAX_VEHICLES } from '../sim/traffic';
import { VEHICLE_TYPES } from '../sim/vehicleTypes';
import { bendable, playerBrake, vehicleMaterial } from './bend';
import { MIRROR_LAYER } from './country';
import type { Parked } from './m2/kit';
import type { CarModel } from './realCars';
import { coarse } from './shapes';
import type { Models } from './vehicleModels';

const M = new Matrix4();
const LAMP = new Matrix4();
const Q = new Quaternion();
const TILT = new Quaternion();
const E = new Euler(0, 0, 0, 'YXZ');
const P = new Vector3();
const S = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const C = new Color();
const MAX_PARKED = 60;
const KINDS = VEHICLE_TYPES.length;
const FAR = 130; // metres from which a much simpler shape is drawn; you cannot tell at that size
const AT_ONCE = MAX_VEHICLES + MAX_PARKED;
const TYPE_INDEX = Object.fromEntries(VEHICLE_TYPES.map((t, i) => [t.id, i])) as Record<(typeof VEHICLE_TYPES)[number]['id'], number>;
const FLASH = new Color(0xffffff);
const AMBER = new Color(0xffa012);

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Draws all traffic. Every vehicle of one kind is drawn in a single call
 * ("instancing"), which is the main reason this stays fast on phones.
 */
export class VehicleView {
  private bodies: InstancedMesh[];
  private art: InstancedMesh;
  private lamps: InstancedMesh;
  private shadows: InstancedMesh;
  private counts = new Int32Array(KINDS * 2); // full models first, then the simple ones for far away
  private near = new Int32Array(KINDS * 2);
  private artCount = 0;
  readonly car = new Group();
  private shell = new Group();
  private wheels: CarModel['wheels'] = [];
  private tails: CarModel['tails'] = [];
  private brakes: InstancedBufferAttribute[] = [];
  private rolls: InstancedBufferAttribute[] = [];
  private rolled = new Float32Array(MAX_VEHICLES); // how far each one's wheels have turned
  private wheelRadius = 0.3;
  private tilt = 0;
  private tumble = 0;
  private rest = 0; // angle it finally lies at
  private spin = 0;
  private wheelTurn = 0;
  private shadowTexture = softShadow();

  constructor(scene: Scene, private models: Models, sky: Texture | null = null) {
    const paint = vehicleMaterial(sky);
    const inst = (geo: InstancedMesh['geometry'], mat: Material, n: number) => {
      const m = new InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    this.bodies = [...VEHICLE_TYPES.map((t) => models[t.id].body), ...VEHICLE_TYPES.map((t) => coarse(models[t.id].body, t.length > 7 ? 0.3 : 0.2))].map((shape, type) => {
      const m = inst(shape, paint, AT_ONCE);
      m.setColorAt(0, C.set(0xffffff)); // creates the per-vehicle colour list
      const brake = (m.geometry.attributes.brake as InstancedBufferAttribute | undefined)
        ?? new InstancedBufferAttribute(new Uint8Array(AT_ONCE), 1);
      brake.setUsage(DynamicDrawUsage);
      m.geometry.setAttribute('brake', brake);
      this.brakes.push(brake);
      const roll = (m.geometry.attributes.roll as InstancedBufferAttribute | undefined) ?? new InstancedBufferAttribute(new Float32Array(AT_ONCE), 1);
      roll.setUsage(DynamicDrawUsage);
      m.geometry.setAttribute('roll', roll);
      this.rolls.push(roll);
      m.userData.shared = true;
      m.castShadow = m.receiveShadow = type < KINDS;
      m.onBeforeShadow = () => { m.count = this.near[type]; };
      m.onAfterShadow = () => { m.count = this.counts[type]; };
      m.layers.enable(MIRROR_LAYER);
      return m;
    });
    this.art = inst(models.truckArt.shape, bendable(new MeshLambertMaterial({ map: models.truckArt.picture, alphaTest: 0.5, side: DoubleSide })), AT_ONCE);
    this.art.userData.shared = true;
    this.lamps = inst(new BoxGeometry(1, 1, 0.06), bendable(new MeshBasicMaterial()), MAX_VEHICLES * 4);
    this.lamps.setColorAt(0, C);
    const shadowMat = () => bendable(new MeshBasicMaterial({
      map: this.shadowTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.shadows = inst(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.02, 0), shadowMat(), MAX_VEHICLES + 1 + MAX_PARKED);

    this.car.add(this.shell);
    scene.add(this.car);
  }

  /** Swaps the car you drive. The old one's memory is freed by the caller. */
  setCar(model: CarModel, plate: Group): void {
    this.shell.clear();
    this.shell.add(...model.body, plate);
    this.wheels = model.wheels;
    this.wheelRadius = model.wheelRadius;
    this.tails = model.tails;
    this.car.clear();
    this.car.add(this.shell);
    for (const { object } of model.wheels) {
      object.rotation.order = 'YXZ';
      this.car.add(object);
    }
    this.car.traverse((o) => {
      o.frustumCulled = false;
      o.userData.shared = true;
      const m = o as Mesh<BufferGeometry, Material>;
      if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = true; }
    });
  }

  /** k is how far we are between two game steps (0..1), for smooth motion on any screen. */
  update(game: Game, k: number, dt: number, playerS: number, playerX: number, parked: readonly Parked[] = []): void {
    this.counts.fill(0);
    this.near.fill(0);
    this.artCount = 0;
    let lamps = 0;
    let shadows = 0;
    // Wheels turn truly when slow. Faster, they are held back: at 60 pictures a second real speed looks frozen or backwards
    const pool = game.traffic.pool;
    const most = Math.max(0.1, tune.traffic.wheelSpin);
    for (let n = 0; n < pool.length; n++) {
      if (pool[n].active) this.rolled[n] = (this.rolled[n] - most * Math.tanh(pool[n].v / this.models[VEHICLE_TYPES[pool[n].type].id].wheel / most) * dt) % (Math.PI * 2);
    }
    const blink = game.time % 0.7 < 0.4;

    // Nearest first, so that only those close enough to have a real shadow are drawn into it
    for (let pass = 0; pass < 2; pass++) for (let n = 0; n < pool.length; n++) {
      const v = pool[n];
      if (!v.active || (Math.abs(v.s - playerS - 40) < 75) !== (pass === 0)) continue;
      const type = VEHICLE_TYPES[v.type];
      const model = this.models[type.id];
      const x = lerp(v.prevX, v.x, k);
      const z = playerS - lerp(v.prevS, v.s, k);
      const drift = (v.x - v.prevX) * 60;
      const yaw = (v.dir === 1 ? 0 : Math.PI) - v.dir * Math.atan2(drift, Math.max(6, v.v)) * 1.2;
      Q.setFromAxisAngle(UP, yaw);
      const hit = v.hop < 1.2 ? v.hopSize * Math.exp(-3.4 * v.hop) : 0; // still bouncing after a pothole
      const bounce = Math.sin(v.hop * 15);
      TILT.setFromEuler(E.set(hit * bounce * 0.05, yaw, -hit * v.hopSide * Math.cos(v.hop * 12) * 0.075));
      M.compose(P.set(x, hit * Math.max(0, bounce) * 0.13, z), hit ? TILT : Q, S.set(1, 1, 1));
      const kind = v.type + (Math.abs(z) > FAR ? KINDS : 0);
      const i = this.counts[kind]++;
      if (pass === 0) this.near[kind] = i + 1;
      const body = this.bodies[kind];
      body.setMatrixAt(i, M);
      body.setColorAt(i, model.colors[Math.floor(v.color * model.colors.length)]);
      if (type.id === 'truck') this.art.setMatrixAt(this.artCount++, M);

      this.brakes[kind].setX(i, v.braking ? 1 : 0);
      this.rolls[kind].setX(i, this.rolled[n]);
      const { tail, head } = model;
      const hazard = v.wrecked;
      const toward = v.change === Change.None ? 0 : Math.sign(this.laneX(game, v.lane) - v.x) * v.dir;
      for (const side of [-1, 1]) {
        if (v.flash && blink) this.lamp(lamps++, side * head.x, head.y, head.z, head.w * 1.7, head.h * 1.7, FLASH);
        if (blink && (hazard || side === toward)) {
          this.lamp(lamps++, side * tail.x, tail.y + tail.h / 2 + 0.12, tail.z, Math.max(0.2, tail.w), 0.18, AMBER);
        }
      }
      M.compose(P.set(x, 0, z), Q, S.set(type.width * 1.5, 1, type.length * 1.16));
      this.shadows.setMatrixAt(shadows++, M);
    }

    let standing = 0;
    for (const v of parked) {
      const type = TYPE_INDEX[v.type];
      const kind = type + (Math.abs(v.s - playerS) > FAR ? KINDS : 0);
      if (standing >= MAX_PARKED || v.s < playerS - 60 || v.s > playerS + 620) continue;
      standing++;
      const i = this.counts[kind]++;
      M.compose(P.set(v.x, v.y ?? 0, playerS - v.s), Q.setFromAxisAngle(UP, v.turn), S.set(1, 1, 1));
      const { colors } = this.models[v.type];
      this.bodies[kind].setMatrixAt(i, M);
      this.bodies[kind].setColorAt(i, colors[Math.floor(v.color * colors.length)]);
      this.brakes[kind].setX(i, 0);
      this.rolls[kind].setX(i, 0);
      if (v.type === 'truck') this.art.setMatrixAt(this.artCount++, M);
      M.compose(P.set(v.x, v.y ?? 0, playerS - v.s), Q, S.set(VEHICLE_TYPES[type].width * 1.5, 1, VEHICLE_TYPES[type].length * 1.16));
      this.shadows.setMatrixAt(shadows++, M);
    }

    this.updateCar(game, k, dt, playerX);
    M.compose(P.set(playerX, 0, 0), Q.setFromAxisAngle(UP, this.car.rotation.y), S.set(game.player.width * 1.5, 1, game.player.length * 1.17));
    this.shadows.setMatrixAt(shadows++, M);

    for (let t = 0; t < this.bodies.length; t++) {
      this.flush(this.bodies[t], this.counts[t]);
      this.brakes[t].needsUpdate = true;
      if (t < KINDS) this.rolls[t].needsUpdate = true;
    }
    this.flush(this.art, this.artCount);
    this.flush(this.lamps, lamps);
    this.flush(this.shadows, shadows);
  }

  private laneX(game: Game, lane: number): number {
    return game.map.lanes[lane].x;
  }

  /** Places one lamp relative to the vehicle matrix currently in M. */
  private lamp(i: number, x: number, y: number, z: number, w: number, h: number, color: Color): void {
    LAMP.makeScale(w, h, 1).setPosition(x, y, z).premultiply(M);
    this.lamps.setMatrixAt(i, LAMP);
    this.lamps.setColorAt(i, color);
  }

  private flush(m: InstancedMesh, n: number): void {
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, n * 16); // upload only what is in use
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) {
      m.instanceColor.clearUpdateRanges();
      m.instanceColor.addUpdateRange(0, n * 3);
      m.instanceColor.needsUpdate = true;
    }
  }

  private updateCar(game: Game, k: number, dt: number, x: number): void {
    const p = game.player;
    const roll = tune.rollover;
    if (game.crashed && !game.rolled) this.spin += game.crashSpin * p.v * 0.11 * dt;

    // Body leaning on its springs while all four wheels stay down
    const rock = Math.min(1, Math.max(0, p.instability * 1.6 - 0.6)); // on top of that, about to roll over
    const lean = Math.max(-0.2, Math.min(0.2, p.roll + p.lean * 0.06 * rock));
    this.shell.rotation.set(p.pitch - Math.max(-0.09, Math.min(0.09, p.dive)), 0, lean);
    this.shell.position.y = Math.max(-0.07, Math.min(0.16, p.heave));
    this.shell.position.x = -Math.sin(lean) * 0.35; // leans about a point near the axles

    // Two wheels in the air, then over. The car turns about its outer wheels.
    const lift = (roll.liftDegrees * Math.PI) / 180;
    if (game.rolled) {
      this.tumble += Math.max(0, p.v - 2) * 0.22 * dt;
      const angle = lift + this.tumble;
      if (p.v < 5 && !this.rest) {
        // Settle on a side or the roof, never neatly back on the wheels
        let quarter = Math.ceil(angle / (Math.PI / 2) - 0.35);
        if (quarter % 4 === 0) quarter++;
        this.rest = quarter * (Math.PI / 2);
      }
      this.tilt += ((this.rest || angle) - this.tilt) * (1 - Math.exp(-10 * dt));
    } else this.tilt = lift * p.tip * p.tip * (3 - 2 * p.tip);
    const c = Math.abs(Math.cos(this.tilt));
    const sn = Math.abs(Math.sin(this.tilt));
    const centre = p.height / 2;
    const up = (p.width / 2) * sn + centre * c;
    const a = this.tilt * p.tipSide;
    this.car.rotation.order = 'YXZ';
    this.car.rotation.set(0, -lerp(p.prevYaw, p.yaw, k) + this.spin, a);
    this.car.position.set(x + Math.sin(a) * centre, up - Math.cos(a) * centre, 0);

    this.wheelTurn = (this.wheelTurn - (p.v * dt) / this.wheelRadius) % (Math.PI * 2);
    for (const w of this.wheels) w.object.rotation.set(this.wheelTurn, w.front ? -p.wheel : 0, 0);
    // Flickers while nothing can touch it
    this.car.visible = game.ghost <= 0 || (game.ghost * tune.respawn.blinksPerSecond) % 1 > 0.4;
    playerBrake.value = p.braking || game.crashed ? 1 : 0;
    for (const m of this.tails) m.emissiveIntensity = playerBrake.value * 2.6;
  }

  resetCar(): void {
    this.spin = this.tilt = this.tumble = this.rest = 0;
  }

  dispose(): void {
    this.shadowTexture.dispose();
  }
}

export function softShadow(): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(64, 64);
  const edge = (t: number) => Math.min(1, Math.max(0, (1 - Math.abs(t)) / 0.34));
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) img.data[(y * 64 + x) * 4 + 3] = 165 * edge((x - 31.5) / 32) * edge((y - 31.5) / 32);
  }
  g.putImageData(img, 0, 0);
  return new CanvasTexture(cv);
}
