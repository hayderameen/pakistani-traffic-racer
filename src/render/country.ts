import {
  BufferAttribute, BufferGeometry, Color, CubeCamera, DirectionalLight, DoubleSide, DynamicDrawUsage, FogExp2, Group, HalfFloatType, HemisphereLight,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, Material, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, SphereGeometry,
  type Texture, type Vector2, Vector3, type Vector4, type WebGLRenderer, WebGLCubeRenderTarget,
} from 'three';
import { graphics } from '../config';
import { bendAt, type RoadMap } from '../sim/maps';
import { layRoad, playerMirror } from './bend';
import { Kit, type Palette, type Parked } from './m2/kit';
import type { Landmark } from './m2/landmarks';
import { clock, glassMaterial, groundMaterial, HAZE, metalMaterial, type Pictures, ridgeMaterial, roadMaterial, type RoadStyle, skyMaterial, stoneMaterial, waterMaterial } from './m2/materials';

/** Everything that makes one road's surroundings different from another's. */
export interface Land {
  left: number; right: number; // tarmac edges
  kerb: number[]; // cross-section of the strip between two carriageways, if there is one
  bare(s: number): number; // 1 = that strip is concrete, 0 = planted
  height(x: number, s: number): number;
  cover(x: number, s: number, steep: number, out: number[]): void;
  limestone?: Vector2; // stretch of road where rock is pale grey
  road: RoadStyle;
  horizon(s: number, out: Vector4): void; // hills in the distance
  landmarks?: Landmark[];
  stretch?: { length: number; landmarks(n: number): Landmark[] }; // for a road without end
  dress(c: Country, p: Pictures): void; // trees, grass, fences...
}
interface Mark { it: Landmark; kit?: Kit; move?: ((s: number, time: number) => void) | void }

export const AHEAD = 860;
const BEHIND = 480; // the car-choosing screen looks backwards
/** Things the car's paint mirrors are also on this layer. */
export const MIRROR_LAYER = 1;
/** Direction to the sun: behind you and to the left, like the light in the tree pictures, a little lower for long shadows. */
export const SUN = new Vector3(-7, 5.4, 2.6).normalize();

// ---- scattered things: trees, grass, rails, rocks -------------------------------

export interface Spot { x: number; y: number; s: number; w: number; h: number; turn: number; cell: number; tint: number }
const spot: Spot = { x: 0, y: 0, s: 0, w: 1, h: 1, turn: 0, cell: 0, tint: 0xffffff };
export type Where = (cell: number, i: number, o: Spot) => boolean;

const M = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const S = new Vector3();
const UP = new Vector3(0, 1, 0);
const C = new Color();
const NOTHING = new Matrix4().makeScale(0, 0, 0);

/** A fixed number of copies that hop forward, a cell at a time, as you drive past them. */
export class Scatter {
  readonly mesh: InstancedMesh;
  private cells: number;
  private from = NaN;
  private kind?: InstancedBufferAttribute;

  constructor(geo: BufferGeometry, mat: Material, private size: number, private each: number, range: number, private back: number, private where: Where, plant = false) {
    this.cells = Math.ceil((range + back) / size);
    const n = this.cells * each;
    this.mesh = new InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, C.set(0xffffff));
    if (plant) geo.setAttribute('aCell', (this.kind = new InstancedBufferAttribute(new Float32Array(n), 1)));
  }
  update(s: number): void {
    const from = Math.floor((s - this.back) / this.size);
    if (from === this.from) return;
    const jump = Number.isNaN(this.from) || Math.abs(from - this.from) >= this.cells;
    const start = jump ? from : from > this.from ? this.from + this.cells : from;
    const end = jump ? from + this.cells : from > this.from ? from + this.cells : this.from;
    this.from = from;
    const { mesh, each } = this;
    for (let c = start; c < end; c++) {
      const slot = (((c % this.cells) + this.cells) % this.cells) * each;
      for (let i = 0; i < each; i++) {
        spot.turn = 0; spot.cell = 0; spot.tint = 0xffffff; spot.w = spot.h = 1; spot.y = 0;
        if (this.where(c, i, spot)) {
          M.compose(P.set(spot.x, spot.y, -spot.s), Q.setFromAxisAngle(UP, spot.turn), S.set(spot.w, spot.h, spot.w));
          mesh.setMatrixAt(slot + i, M);
          mesh.setColorAt(slot + i, C.set(spot.tint));
          this.kind?.setX(slot + i, spot.cell);
        } else mesh.setMatrixAt(slot + i, NOTHING);
      }
      if (!jump) {
        mesh.instanceMatrix.addUpdateRange(slot * 16, each * 16);
        mesh.instanceColor!.addUpdateRange(slot * 3, each * 3);
        this.kind?.addUpdateRange(slot, each);
      }
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    if (this.kind) this.kind.needsUpdate = true;
  }
}

// ---- ground ------------------------------------------------------------------------

const CHUNK = 50;
const ROWS = 16;
/** distances from the tarmac; closer together near the road where you can see detail */
const COLS = [-0.5, 0, 1.2, 2.5, 4, 4.7, 5.4, 6.1, 6.9, 7.8, 8.8, 9.8, 10.8, 12, 13.5, 16, 20, 25, 32, 42, 56, 75, 100, 135, 180, 240, 330, 460, 700];
const mix = [0, 0, 0, 0, 0];

class Chunk {
  readonly mesh: Mesh;
  index = NaN;
  private pos: Float32Array;
  private nor: Float32Array;
  private cov: Uint8Array;
  private field: Uint8Array;

  constructor(mat: Material, private land: Land) {
    const KERB = land.kerb;
    const n = (COLS.length * 2 + KERB.length) * ROWS;
    const g = new BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.nor = new Float32Array(n * 3);
    this.cov = new Uint8Array(n * 4);
    this.field = new Uint8Array(n);
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new BufferAttribute(this.nor, 3));
    g.setAttribute('aMix', new BufferAttribute(this.cov, 4, true));
    g.setAttribute('aField', new BufferAttribute(this.field, 1, true));
    const idx: number[] = [];
    let base = 0;
    for (const cols of [COLS.length, KERB.length, COLS.length]) {
      if (!cols) continue;
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c;
        idx.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
      }
      base += cols * ROWS;
    }
    g.setIndex(idx);
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  fill(index: number): void {
    const { left: L, right: R, height, cover, kerb: KERB } = this.land;
    this.index = index;
    const s0 = index * CHUNK;
    this.mesh.position.z = -s0;
    let v = 0;
    const put = (x: number, y: number, s: number, nx: number, ny: number, nz: number) => {
      this.pos.set([x, y, -(s - s0)], v * 3);
      const l = Math.hypot(nx, ny, nz);
      this.nor.set([nx / l, ny / l, nz / l], v * 3);
      for (let k = 0; k < 4; k++) this.cov[v * 4 + k] = Math.round(mix[k] * 255);
      this.field[v] = Math.round(mix[4] * 255);
      v++;
    };
    const land = (left: boolean) => {
      for (let r = 0; r < ROWS; r++) {
        const s = s0 + (r / (ROWS - 1)) * CHUNK;
        for (let c = 0; c < COLS.length; c++) {
          const d = COLS[left ? COLS.length - 1 - c : c];
          const x = left ? L - d : R + d;
          const e = Math.max(0.5, d * 0.05);
          const y = height(x, s);
          const nx = height(x - e, s) - height(x + e, s);
          const nz = height(x, s + e) - height(x, s - e);
          cover(x, s, Math.hypot(nx, nz) / (2 * e), mix);
          put(x, y, s, nx, 2 * e, nz);
        }
      }
    };
    land(true);
    for (let r = 0; r < ROWS && KERB.length; r++) { // planted strip between the carriageways
      const s = s0 + (r / (ROWS - 1)) * CHUNK;
      const bare = this.land.bare(s);
      for (let c = 0; c < KERB.length; c++) {
        const edge = c === 0 || c === KERB.length - 1;
        mix[0] = 0.75 * (1 - bare); mix[1] = 0.25 + 0.5 * bare; mix[2] = 0.25 * bare + (c === 1 || c === KERB.length - 2 ? 0.5 : 0); mix[3] = 0; mix[4] = 0;
        put(KERB[c], edge ? -0.02 : (0.13 + (c > 1 && c < KERB.length - 2 ? 0.07 : 0)) * (1 - 0.6 * bare), s, c === 0 ? -1 : edge ? 1 : 0, 1, 0);
      }
    }
    land(false);
    for (const a of Object.values(this.mesh.geometry.attributes)) (a as BufferAttribute).needsUpdate = true;
  }
}

// ---- the world ------------------------------------------------------------------------

/**
 * One road and the country it runs through: sky, sun, land, roadside and landmarks.
 * What makes each road different comes in as a `Land` (see m2/motorway.ts and gt/gtRoad.ts).
 */
export class Country {
  readonly scene = new Scene();
  readonly shadows = graphics.shadows > 0;
  private route = new Group(); // everything fixed to the ground; slides towards you
  private chunks: Chunk[];
  private scatters: Scatter[] = [];
  private optional: Scatter[] = []; // first to go on a slow device
  private marks: Mark[];
  private far = new Map<number, Mark[]>(); // landmarks of an endless road, one stretch at a time
  readonly use: Palette;
  private lamp = new DirectionalLight(0xffecd0, 3.3 * graphics.sunlight);
  private heading = 0;
  private lastS = 0;
  private turnSky = { value: 0 };
  private ridge = ridgeMaterial();
  private mirror?: CubeCamera;
  private mirrorTarget?: WebGLCubeRenderTarget;
  private face = 0;
  private lite = 0;
  private lampRight = new Vector3();
  private lampUp = new Vector3();
  private lampHome = new Vector3();

  constructor(private map: RoadMap, p: Pictures, sky: Texture | null, readonly land: Land) {
    this.marks = (land.landmarks ?? []).map((it) => ({ it }));
    const scene = this.scene;
    scene.background = HAZE.clone();
    scene.fog = new FogExp2(HAZE, 0.0019 * graphics.haze);
    scene.add(new HemisphereLight(0xc4d9f0, 0x7d7755, 1.75));
    this.setUpSun();
    this.addSky(p);
    scene.add(this.route);

    this.use = {
      stone: stoneMaterial(p, sky), metal: metalMaterial(sky), glass: glassMaterial(sky), ground: groundMaterial(p, land.limestone), water: waterMaterial(sky, 0x46604f), lake: waterMaterial(sky, 0x3d6256, true), road: roadMaterial(p, sky, land.road), sky,
    };
    const { left: L, right: R } = land;
    const len = AHEAD + BEHIND;
    const road = new Mesh(new PlaneGeometry(R - L, len, 4, 200).rotateX(-Math.PI / 2).translate((L + R) / 2, 0, BEHIND - len / 2), this.use.road);
    road.frustumCulled = false;
    road.receiveShadow = true;
    road.renderOrder = -2;
    road.layers.enable(MIRROR_LAYER);
    scene.add(road);

    this.chunks = Array.from({ length: Math.ceil(len / CHUNK) + 1 }, () => new Chunk(this.use.ground, land));
    for (const c of this.chunks) { c.mesh.layers.enable(MIRROR_LAYER); this.route.add(c.mesh); }
    land.dress(this, p);
    if (graphics.reflections) this.addMirror();
  }

  update(s: number, dt = 0): void {
    clock.s.value = s;
    clock.time.value += dt;
    layRoad(this.map, s);
    this.heading += bendAt(this.map, s) * (s - this.lastS) * graphics.skyTurn;
    this.lastS = s;
    this.turnSky.value = -0.342 - this.heading / (Math.PI * 2);
    this.ridge.turn.value = this.heading;
    this.land.horizon(s, this.ridge.rise.value);

    this.route.position.z = s;
    const first = Math.floor((s - BEHIND) / CHUNK);
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[(((first + i) % this.chunks.length) + this.chunks.length) % this.chunks.length];
      if (c.index !== first + i) c.fill(first + i);
    }
    for (const x of this.scatters) if (x.mesh.visible) x.update(s);
    this.updateLandmarks(s);
    if (this.shadows) this.aimSun(s);
  }

  /** Builds landmarks as they come into view and frees them once passed. */
  private updateLandmarks(s: number): void {
    const { stretch } = this.land;
    if (stretch) {
      const n0 = Math.max(0, Math.floor((s - 700) / stretch.length));
      const n1 = Math.floor((s + 900) / stretch.length);
      for (const [n, list] of this.far) if (n < n0 || n > n1) { list.forEach((m) => this.forget(m)); this.far.delete(n); }
      for (let n = n0; n <= n1; n++) if (!this.far.has(n)) this.far.set(n, stretch.landmarks(n).map((it) => ({ it })));
    }
    this.parked.length = 0;
    let built = this.lastBuilt === undefined ? -99 : 0; // everything at once the first time, then one per frame
    this.lastBuilt = s;
    const visit = (m: Mark) => {
      const inView = s > m.it.s - m.it.ahead && s < m.it.s + m.it.behind;
      if (inView && !m.kit && built < 1) {
        built++;
        m.kit = new Kit(this.use);
        m.move = m.it.build(m.kit);
        const g = m.kit.finish();
        g.position.z = -m.it.s;
        g.traverse((o) => o.layers.enable(MIRROR_LAYER));
        this.route.add(g);
      } else if (!inView && m.kit) this.forget(m);
      if (!m.kit) return;
      m.move?.(s, clock.time.value);
      for (const v of m.kit.parked) this.parked.push(v);
    };
    this.marks.forEach(visit);
    for (const list of this.far.values()) list.forEach(visit);
  }
  private forget(m: Mark): void {
    if (!m.kit) return;
    this.route.remove(m.kit.group);
    m.kit.dispose();
    m.kit = m.move = undefined;
  }
  /** Vehicles standing beside the road, for VehicleView to draw with the rest. */
  readonly parked: Parked[] = [];
  private lastBuilt?: number;

  // ---- light ---------------------------------------------------------------

  private setUpSun(): void {
    const l = this.lamp;
    this.scene.add(l, l.target);
    if (!this.shadows) { l.position.copy(SUN); return; }
    l.castShadow = true;
    l.shadow.mapSize.set(graphics.shadowSize, graphics.shadowSize);
    l.shadow.normalBias = 0.05;
    l.shadow.bias = -0.0004;
    l.shadow.radius = 2.2;
    // Fit the shadow camera round the piece of road in front of you
    const view = new Matrix4().lookAt(SUN, new Vector3(), UP);
    view.extractBasis(this.lampRight, this.lampUp, new Vector3());
    const box = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity, n: Infinity, f: -Infinity };
    const far = -graphics.shadowDistance;
    for (const x of [-30, 34]) for (const y of [-4, 11]) for (const z of [12, far]) {
      P.set(x, y, z);
      const [u, v, w] = [P.dot(this.lampRight), P.dot(this.lampUp), P.dot(SUN)];
      box.l = Math.min(box.l, u); box.r = Math.max(box.r, u);
      box.b = Math.min(box.b, v); box.t = Math.max(box.t, v);
      box.n = Math.min(box.n, w); box.f = Math.max(box.f, w);
    }
    const cam = l.shadow.camera;
    const [cu, cv] = [(box.l + box.r) / 2, (box.b + box.t) / 2];
    Object.assign(cam, { left: box.l - cu, right: box.r - cu, bottom: box.b - cv, top: box.t - cv, near: 1, far: box.f - box.n + 40 });
    cam.updateProjectionMatrix();
    this.lampHome.copy(this.lampRight).multiplyScalar(cu).addScaledVector(this.lampUp, cv).addScaledVector(SUN, box.f + 20);
    this.aimSun(0);
  }
  /** Moves the shadow picture in whole pixels with the ground, so shadow edges do not crawl. */
  private aimSun(s: number): void {
    const cam = this.lamp.shadow.camera;
    const n = graphics.shadowSize;
    const pu = (cam.right - cam.left) / n;
    const pv = (cam.top - cam.bottom) / n;
    const u = s * this.lampRight.z;
    const v = s * this.lampUp.z;
    const l = this.lamp;
    l.position.copy(this.lampHome).addScaledVector(this.lampRight, u - Math.floor(u / pu) * pu).addScaledVector(this.lampUp, v - Math.floor(v / pv) * pv);
    l.target.position.copy(l.position).sub(SUN);
    l.target.updateMatrixWorld();
  }

  private addSky(p: Pictures): void {
    const dome = new Mesh(new SphereGeometry(400, 24, 12), skyMaterial(p, this.turnSky));
    const N = 260;
    const pos: number[] = [];
    const top: number[] = [];
    const layer: number[] = [];
    const idx: number[] = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i <= N; i++) for (let j = 0; j < 4; j++) {
      pos.push((i / N) * Math.PI * 2 - Math.PI, 0, 0);
      top.push([0, 0.35, 0.72, 1][j]);
      layer.push(k);
      if (i < N && j < 3) { const a = k * (N + 1) * 4 + i * 4 + j; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aTop', new BufferAttribute(new Float32Array(top), 1));
    g.setAttribute('aLayer', new BufferAttribute(new Float32Array(layer), 1));
    g.setIndex(idx);
    this.ridge.material.side = DoubleSide;
    const hills = new Mesh(g, this.ridge.material);
    dome.renderOrder = -10;
    hills.renderOrder = -9;
    for (const m of [dome, hills]) { m.frustumCulled = false; m.layers.enable(MIRROR_LAYER); this.scene.add(m); }
  }

  // ---- roadside --------------------------------------------------------------

  scatter(geo: BufferGeometry, mat: Material, size: number, each: number, range: number, where: Where, o: { plant?: boolean; back?: number; shadow?: boolean; optional?: boolean; mirror?: boolean } = {}): Scatter {
    const x = new Scatter(geo, mat, size, each, range, o.back ?? 30, where, o.plant);
    x.mesh.castShadow = !!o.shadow;
    x.mesh.receiveShadow = !o.plant;
    if (o.mirror !== false) x.mesh.layers.enable(MIRROR_LAYER);
    this.scatters.push(x);
    if (o.optional) this.optional.push(x);
    this.route.add(x.mesh);
    return x;
  }

  // ---- your car's paint -------------------------------------------------------

  private addMirror(): void {
    this.mirrorTarget = new WebGLCubeRenderTarget(graphics.reflectionSize, { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter });
    this.mirror = new CubeCamera(0.4, 420, this.mirrorTarget);
    this.mirror.traverse((o) => o.layers.set(MIRROR_LAYER));
    playerMirror.map.value = this.mirrorTarget.texture;
    playerMirror.on.value = 1;
  }
  /** Refreshes one side of the mirror picture per frame: mostly left and right, where things rush past. */
  reflect(renderer: WebGLRenderer, carX: number): void {
    if (!this.mirror || !this.mirrorTarget || this.lite > 0) return;
    if (this.mirror.coordinateSystem !== renderer.coordinateSystem) { this.mirror.coordinateSystem = renderer.coordinateSystem; this.mirror.updateCoordinateSystem(); }
    this.mirror.position.set(carX, 1, 0);
    this.mirror.updateMatrixWorld();
    const order = [0, 1, 4, 0, 1, 2, 0, 1, 5];
    const first = this.face === 0;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    for (const side of first ? [0, 1, 2, 4, 5] : [order[this.face % order.length]]) {
      renderer.setRenderTarget(this.mirrorTarget, side);
      renderer.render(this.scene, this.mirror.children[side] as PerspectiveCamera);
    }
    this.face++;
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
  }

  /** Makes the picture cheaper, one step at a time. Returns false when there is nothing left to drop. */
  simplify(): boolean {
    this.lite++;
    if (this.lite === 1) { playerMirror.on.value = 0; return !!this.mirror || this.simplify(); }
    if (this.lite === 2) { for (const x of this.optional) x.mesh.visible = false; return true; }
    if (this.lite === 3 && this.shadows) { this.lamp.castShadow = false; return true; }
    return false;
  }

  dispose(): void {
    playerMirror.on.value = 0;
    playerMirror.map.value = null;
    this.mirrorTarget?.dispose();
    this.lamp.dispose();
    for (const list of [this.marks, ...this.far.values()]) for (const m of list) m.kit?.dispose();
    for (const m of Object.values(this.use)) if (m instanceof Material) m.dispose();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (!m.userData.shared) m.geometry.dispose();
      for (const x of [m.material].flat()) x.dispose();
      if (m instanceof InstancedMesh) m.dispose();
    });
  }
}
