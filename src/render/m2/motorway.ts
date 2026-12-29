import {
  BufferAttribute, BufferGeometry, Color, CubeCamera, DirectionalLight, DoubleSide, DynamicDrawUsage, FogExp2, Group, HalfFloatType, HemisphereLight, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, type Material, Matrix4, Mesh, MeshDepthMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, SphereGeometry,
  type Texture, Vector2, Vector3, type WebGLRenderer, WebGLCubeRenderTarget,
} from 'three';
import { graphics } from '../../config';
import { bendAt, hillAt, type RoadMap } from '../../sim/maps';
import { at, place, plateau, saltRange, TOLLS } from '../../sim/m2';
import { bendUniform, playerMirror } from '../bend';
import { box, cylinder, bar, join } from '../shapes';
import { Kit, type Palette, smooth } from './kit';
import { beside, cover, hash, height, hillSide, LEFT as L, noise, onBridge, pad, ramp, RIGHT as R, river } from './land';
import { type Landmark, landmarks } from './landmarks';
import {
  clock, glassMaterial, groundMaterial, HAZE, metalMaterial, type Pictures, plantMaterial, plantShadow, ridgeMaterial, roadMaterial, skyMaterial, stoneMaterial, waterMaterial,
} from './materials';

const AHEAD = 860;
const BEHIND = 480; // the car-choosing screen looks backwards
/** Things the car's paint mirrors are also on this layer. */
export const MIRROR_LAYER = 1;
/** Direction to the sun: behind you and to the left, like the light in the tree pictures, a little lower for long shadows. */
export const SUN = new Vector3(-7, 5.4, 2.6).normalize();

// ---- scattered things: trees, grass, rails, rocks -------------------------------

interface Spot { x: number; y: number; s: number; w: number; h: number; turn: number; cell: number; tint: number }
const spot: Spot = { x: 0, y: 0, s: 0, w: 1, h: 1, turn: 0, cell: 0, tint: 0xffffff };
type Place = (cell: number, i: number, o: Spot) => boolean;

const M = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const S = new Vector3();
const UP = new Vector3(0, 1, 0);
const C = new Color();
const NOTHING = new Matrix4().makeScale(0, 0, 0);

/** A fixed number of copies that hop forward, a cell at a time, as you drive past them. */
class Scatter {
  readonly mesh: InstancedMesh;
  private cells: number;
  private from = NaN;
  private kind?: InstancedBufferAttribute;

  constructor(geo: BufferGeometry, mat: Material, private size: number, private each: number, range: number, private back: number, private where: Place, plant = false) {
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
const KERB = [5.72, 5.78, 6.4, 7.2, 8, 8.62, 8.68];
const mix = [0, 0, 0, 0, 0];

class Chunk {
  readonly mesh: Mesh;
  index = NaN;
  private pos: Float32Array;
  private nor: Float32Array;
  private cov: Uint8Array;
  private field: Uint8Array;

  constructor(mat: Material) {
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
    for (let r = 0; r < ROWS; r++) { // planted strip between the carriageways
      const s = s0 + (r / (ROWS - 1)) * CHUNK;
      const bare = Math.max(saltRange(s), river(s), pad(0, s));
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

export class Motorway {
  readonly scene = new Scene();
  readonly shadows = graphics.shadows > 0;
  private route = new Group(); // everything fixed to the ground; slides towards you
  private chunks: Chunk[];
  private scatters: Scatter[] = [];
  private optional: Scatter[] = []; // first to go on a slow device
  private marks: { it: Landmark; kit?: Kit; move?: ((s: number, time: number) => void) | void }[] = landmarks().map((it) => ({ it }));
  private use: Palette;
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

  constructor(private map: RoadMap, p: Pictures, sky: Texture | null) {
    const scene = this.scene;
    scene.background = HAZE.clone();
    scene.fog = new FogExp2(HAZE, 0.0019 * graphics.haze);
    scene.add(new HemisphereLight(0xc4d9f0, 0x7d7755, 1.75));
    this.setUpSun();
    this.addSky(p);
    scene.add(this.route);

    this.use = {
      stone: stoneMaterial(p, sky), metal: metalMaterial(sky), glass: glassMaterial(sky), ground: groundMaterial(p), water: waterMaterial(sky, 0x46604f), sky,
    };
    const len = AHEAD + BEHIND;
    const road = new Mesh(new PlaneGeometry(R - L, len, 4, 130).rotateX(-Math.PI / 2).translate((L + R) / 2, 0, BEHIND - len / 2), roadMaterial(p, sky));
    road.frustumCulled = false;
    road.receiveShadow = true;
    road.renderOrder = -2;
    road.layers.enable(MIRROR_LAYER);
    scene.add(road);

    this.chunks = Array.from({ length: Math.ceil(len / CHUNK) + 1 }, () => new Chunk(this.use.ground));
    for (const c of this.chunks) { c.mesh.layers.enable(MIRROR_LAYER); this.route.add(c.mesh); }
    this.addRoadside(p);
    if (graphics.reflections) this.addMirror();
  }

  update(s: number, dt = 0): void {
    clock.s.value = s;
    clock.time.value += dt;
    bendUniform.value.set(bendAt(this.map, s), hillAt(this.map, s));
    this.heading += bendAt(this.map, s) * (s - this.lastS);
    this.lastS = s;
    this.turnSky.value = -0.342 - this.heading / (Math.PI * 2);
    this.ridge.turn.value = this.heading;
    // hills on the horizon: none near Lahore, the Salt Range ahead, then the Margallas behind Islamabad
    const near = ramp(at(2600), at(6100), s);
    const past = ramp(at(7700), at(8600), s);
    const margalla = ramp(at(8300), at(9900), s);
    this.ridge.rise.value.set(3 + 26 * near * (1 - past) + 9 * past, 62 * near * (1 - ramp(at(6300), at(7500), s)) + 118 * margalla, 0.25 * near + 0.5 * margalla, 0);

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
    let built = this.lastBuilt === undefined ? -99 : 0; // everything at once the first time, then one per frame
    this.lastBuilt = s;
    for (const m of this.marks) {
      const inView = s > m.it.s - m.it.ahead && s < m.it.s + m.it.behind;
      if (inView && !m.kit && built < 1) {
        built++;
        m.kit = new Kit(this.use);
        m.move = m.it.build(m.kit);
        const g = m.kit.finish();
        g.position.z = -m.it.s;
        g.traverse((o) => o.layers.enable(MIRROR_LAYER));
        this.route.add(g);
      } else if (!inView && m.kit) {
        this.route.remove(m.kit.group);
        m.kit.dispose();
        m.kit = m.move = undefined;
      }
      m.move?.(s, clock.time.value);
    }
  }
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

  private scatter(geo: BufferGeometry, mat: Material, size: number, each: number, range: number, where: Place, o: { plant?: boolean; back?: number; shadow?: boolean; optional?: boolean; mirror?: boolean } = {}): Scatter {
    const x = new Scatter(geo, mat, size, each, range, o.back ?? 30, where, o.plant);
    x.mesh.castShadow = !!o.shadow;
    x.mesh.receiveShadow = !o.plant;
    if (o.mirror !== false) x.mesh.layers.enable(MIRROR_LAYER);
    this.scatters.push(x);
    if (o.optional) this.optional.push(x);
    this.route.add(x.mesh);
    return x;
  }

  private addRoadside(p: Pictures): void {
    const { stone, metal } = this.use;
    const quad = () => new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const cells = new Vector2(4, 2);
    const trees = plantMaterial(p.plants, p['plants-shape'], cells, 0.004);
    const dark = plantShadow(new MeshDepthMaterial({ alphaMap: p['plants-shape'], alphaTest: 0.45, side: DoubleSide }), cells);
    const withShadow = (x: Scatter) => { x.mesh.customDepthMaterial = dark; return x; };
    const level = (s: number) => 1 - Math.max(river(s), 0);
    const clear = (x: number, s: number) => pad(beside(x), s) < 0.05 && level(s) > 0.98;
    // An open view to Hiran Minar: no trees between it and you as you come up to it
    const hiran = place('hiran').s;
    const inView = (x: number, s: number) => x < L && x > L - 230 && s > hiran - 330 && s < hiran + 75;
    const nearOverpass = (s: number, d: number) => crossings.some((c) => Math.abs(c - s) < 13 && d < 100);
    const crossings = [...this.marks.filter((m) => m.it.behind === 90).map((m) => m.it.s)];

    // Shisham and kikar lining the plains; olive and scrub on the hills
    const many = Math.max(0, graphics.trees);
    withShadow(this.scatter(quad(), trees, 13, Math.round(9 * many), AHEAD - 60, (c, i, o) => {
      const k = c * 31 + i;
      const left = i % 2 === 0;
      const s = (c + hash(k, 1)) * 13;
      const hill = Math.abs(hillSide(s, left));
      const open = plateau(s);
      const near = hash(k, 2);
      const d = hill > 0.3 ? 14 + near ** 1.5 * 90 : open > 0.4 ? 9 + near * 60 : 6.8 + near ** 1.7 * 34;
      if (hash(k, 3) < hill * 0.35 + open * 0.45 + (1 - noise(s / 90, left ? 1 : 5)) * 0.35) return false;
      const x = left ? L - d : R + d;
      if (!clear(x, s) || nearOverpass(s, d) || inView(x, s)) return false;
      const scrub = Math.max(hill, open);
      const kind = hash(k, 4) < scrub * 0.85 ? 4 + Math.floor(hash(k, 5) * 3) : Math.floor(hash(k, 5) * (hash(k, 6) < 0.2 ? 6 : 4));
      const tall = kind < 4 ? 8.5 + hash(k, 7) * 5.5 : kind < 6 ? 6.5 + hash(k, 7) * 3.5 : 3 + hash(k, 7) * 1.8;
      o.x = x; o.s = s; o.y = height(x, s) - 0.15; o.cell = kind; o.h = tall * (kind < 4 ? 1.08 : 1); o.w = tall * (hash(k, 8) < 0.3 && kind < 4 ? 0.72 : 0.95);
      const g = hash(k, 9);
      o.tint = [0xffffff, 0xe9f2d2, 0xf4ecd0, 0xdfe8d8][Math.floor(g * 4)];
      return true;
    }, { plant: true, shadow: this.shadows, back: 220 }));
    // Field trees and orchards further out
    this.scatter(quad(), trees, 26, Math.round(9 * many), AHEAD - 40, (c, i, o) => {
      const k = c * 57 + i;
      const left = hash(k, 21) < 0.5;
      const s = (c + hash(k, 22)) * 26;
      const d = 55 + hash(k, 23) ** 1.3 * 330;
      const x = left ? L - d : R + d;
      if (river(s) > 0.02 || pad(d, s) > 0.05 || inView(x, s) || (left && Math.abs(s - place('kallarKahar').s) < 210 && d < 340)) return false;
      const scrub = Math.max(saltRange(s), plateau(s));
      const kind = hash(k, 24) < scrub * 0.9 ? 4 + Math.floor(hash(k, 25) * 3) : Math.floor(hash(k, 25) * 5);
      const tall = kind < 4 ? 9 + hash(k, 26) * 6 : kind < 6 ? 7 + hash(k, 26) * 4 : 4 + hash(k, 26) * 2;
      o.x = x; o.s = s; o.y = height(x, s) - 0.3; o.cell = kind; o.h = tall; o.w = tall * 1.05; o.tint = 0xeef2dc;
      return true;
    }, { plant: true, mirror: false, back: 300 });
    // Bushes: verge, hillsides, and flowering oleander down the middle
    withShadow(this.scatter(quad(), trees, 9, Math.round(8 * many), 420, (c, i, o) => {
      const k = c * 83 + i;
      const s = (c + hash(k, 31)) * 9;
      o.s = s;
      o.tint = 0xf0f4dc;
      if (i < 2) {
        if (saltRange(s) > 0.1 || !clear(0, s) || pad(0, s) > 0 || nearOverpass(s, 0)) return false;
        o.x = 7.2 + (hash(k, 32) - 0.5) * 0.3; o.y = 0.12; o.cell = 6; o.h = 1.5 + hash(k, 33) * 0.7; o.w = 1.7 + hash(k, 34) * 0.7; o.tint = 0xcfe0b0;
        return true;
      }
      const left = i % 2 === 0;
      const d = 5.5 + hash(k, 35) ** 1.4 * 60;
      const x = left ? L - d : R + d;
      if (!clear(x, s) || hash(k, 36) > 0.45 + 0.5 * Math.max(saltRange(s), plateau(s))) return false;
      o.x = x; o.y = height(x, s) - 0.12; o.cell = 6 + Math.floor(hash(k, 37) * 2); o.h = 1.3 + hash(k, 38) * 1.7; o.w = o.h * 1.2;
      return true;
    }, { plant: true, shadow: this.shadows, optional: true }));

    // Grass you can see blade by blade
    if (graphics.grass > 0) {
      const each = Math.round(84 * graphics.grass);
      const grass = plantMaterial(p.grass, p['grass-shape'], new Vector2(2, 2), 0.09);
      this.scatter(quad(), grass, 4, each, 92, (c, i, o) => {
        const k = c * 211 + i;
        const s = (c + hash(k, 41)) * 4;
        o.s = s;
        o.tint = [0xffffff, 0xf2f0cc, 0xe4efc8][i % 3];
        if (i % 6 === 0) {
          if (saltRange(s) > 0.2 || river(s) > 0 || pad(0, s) > 0) return false;
          o.x = 5.95 + hash(k, 42) * 2.5; o.y = 0.13; o.h = 0.4 + hash(k, 43) * 0.4; o.w = 0.8 + hash(k, 44) * 0.5; o.cell = [2, 0, 2, 3][Math.floor(hash(k, 45) * 4)];
          return true;
        }
        const left = i % 2 === 0;
        const d = 1.3 + hash(k, 44) ** 1.5 * 16;
        const x = left ? L - d : R + d;
        if (!clear(x, s)) return false;
        const wild = Math.max(Math.abs(hillSide(s, left)), plateau(s));
        if (hash(k, 45) < wild * 0.55 || (hillSide(s, left) > 0.4 && d > 5)) return false;
        const lush = noise(x / 14, s / 14);
        o.x = x; o.y = height(x, s) - 0.04;
        o.cell = lush < 0.42 || hash(k, 46) < wild * 0.7 ? (hash(k, 47) < 0.5 ? 3 : 1) : hash(k, 47) < 0.5 ? 0 : 2;
        o.h = (0.42 + hash(k, 48) * 0.5) * ramp(0.6, 4, d) + 0.16; o.w = 0.9 + hash(k, 49) * 0.7;
        return true;
      }, { plant: true, back: 6, mirror: false, optional: true });
    }

    // Steel crash barriers in the plains, yellow and black walls in the hills
    const railPart = (x: number, face: number) => [
      box(0.06, 0.12, 8, x + face * 0.05, 0.66, 0, 0xb9bfc3), box(0.06, 0.12, 8, x + face * 0.05, 0.46, 0, 0xb9bfc3), box(0.03, 0.1, 8, x, 0.57, 0, 0x8d9499),
      ...[-3, -1, 1, 3].map((z) => box(0.12, 0.78, 0.14, x - face * 0.08, 0, z, 0x8f9599)),
    ];
    const rail = (geo: BufferGeometry, want: (s: number) => boolean) => this.scatter(geo, metal, 8, 1, 700, (c, _, o) => { o.x = 0; o.s = c * 8; return want(o.s); }, { shadow: this.shadows, back: 220 });
    const atToll = (s: number) => TOLLS.some((t) => Math.abs(t - s) < 82);
    const plain = (s: number) => !onBridge(s) && !atToll(s) && saltRange(s) < 0.3;
    rail(join([...railPart(6.62, -1), ...railPart(7.78, 1)]), plain);
    rail(join(railPart(L - 0.45, 1)), (s) => plain(s) && pad(20, s) < 0.05 && Math.sin(s / 160) > -0.25);
    rail(join(railPart(R + 0.45, -1)), (s) => plain(s) && pad(20, s) < 0.05 && Math.sin(s / 140 + 2) > -0.1);
    const wall = (x: number) => join([box(0.5, 0.3, 4, x, 0, 0, 0xd9a019, 0.7), box(0.34, 0.6, 4, x, 0.3, 0, 0xe2a91c, 0.62), box(0.36, 0.34, 0.7, x, 0.42, -1.5, 0x1d1c1a, 0.8), box(0.36, 0.34, 0.7, x, 0.42, 0.5, 0x1d1c1a, 0.8)]);
    const parapet = (x: number) => this.scatter(wall(x), stone, 4, 1, 520, (c, _, o) => { o.x = 0; o.s = c * 4; return saltRange(o.s) >= 0.3; }, { shadow: this.shadows });
    parapet(L + 0.05); parapet(7.2); parapet(R - 0.05);

    // Reflector posts, the motorway fence, and boulders under the cuttings
    this.scatter(join([box(0.11, 0.95, 0.09, 0, 0, 0, 0xf0f0ea), box(0.12, 0.16, 0.1, 0, 0.7, 0, 0xc6181f)]), stone, 40, 2, 500, (c, i, o) => {
      o.s = c * 40 + 20; o.x = i ? R + 1 : L - 1; o.y = height(o.x, o.s); return plain(o.s) && pad(20, o.s) < 0.05;
    });
    const wire = [0.4, 0.85, 1.3].map((y) => box(0.025, 0.025, 6, 0, y, 0, 0x7f8588));
    this.scatter(join([box(0.13, 1.7, 0.13, 0, 0, 3, 0xbab5a9), ...wire]), stone, 6, 2, 420, (c, i, o) => {
      o.s = c * 6; o.x = i ? R + 24 : L - 24; o.y = height(o.x, o.s) - 0.1;
      return plain(o.s) && pad(24, o.s) < 0.02 && river(o.s) === 0 && plateau(o.s) < 0.2 && !nearOverpass(o.s, 24);
    }, { mirror: false, optional: true });
    const rockShape = smooth(new IcosahedronGeometry(1, 1), 0xffffff);
    const rp = rockShape.attributes.position;
    for (let i = 0; i < rp.count; i++) { const f = 0.72 + 0.5 * noise(rp.getX(i) * 2 + 5, rp.getY(i) * 2 + rp.getZ(i) * 3 + 9); rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f * 0.75, rp.getZ(i) * f); }
    rockShape.computeVertexNormals();
    this.scatter(rockShape, stone, 7, 5, 330, (c, i, o) => {
      const k = c * 17 + i;
      o.s = (c + hash(k, 61)) * 7;
      const left = i % 2 === 0;
      const v = hillSide(o.s, left);
      const d = v > 0 ? 3 + hash(k, 62) * 2.6 : 4 + hash(k, 62) * 40;
      if (Math.abs(v) < 0.4 && plateau(o.s) * 0.5 < hash(k, 63)) return false;
      o.x = left ? L - d : R + d; o.y = height(o.x, o.s) - 0.05; o.turn = hash(k, 64) * 6; o.w = 0.2 + hash(k, 65) ** 3 * 1.5; o.h = o.w;
      o.tint = [0xa98a68, 0x9a7a5a, 0xb99c7c][i % 3];
      return true;
    }, { shadow: this.shadows, optional: true });

    // Brick houses, kilns and power lines out in the fields
    const house = join([
      box(9, 3.6, 7, 0, 0, 0, 0xb27455), box(9.4, 0.3, 7.4, 0, 3.6, 0, 0xcdbfa5), box(3.2, 2.8, 3, -2, 3.8, -1, 0xc79a7c), box(1.1, 2.2, 0.12, 1.5, 0, 3.5, 0x2f5f4a),
      box(1.4, 1.1, 0.12, -1.6, 1.4, 3.5, 0x2a2f33), box(16, 1.8, 0.25, 2, 0, 8, 0xa86c50), box(0.25, 1.8, 12, 10, 0, 2, 0xa86c50), cylinder(0.7, 0.7, 1.3, 2.6, 3.8, 0.6, 0x2a5fa8, 10),
    ]);
    this.scatter(house, stone, 55, 4, AHEAD - 60, (c, i, o) => {
      const k = c * 13 + i;
      const left = hash(k, 71) < 0.5;
      const d = 85 + hash(k, 72) * 190;
      o.s = (c + hash(k, 73)) * 55; o.x = left ? L - d : R + d;
      if (hash(c, 74) < 0.45 || saltRange(o.s) > 0.05 || river(o.s) > 0 || pad(d - 20, o.s) > 0 || Math.abs(o.s - place('kallarKahar').s) < 340) return false;
      o.y = height(o.x, o.s) - 0.4; o.turn = Math.floor(hash(k, 75) * 4) * 1.57 + 0.2; o.w = 0.9 + hash(k, 76) * 0.6; o.h = o.w * (hash(k, 77) < 0.3 ? 1.5 : 1);
      o.tint = [0xffffff, 0xf2dcc6, 0xe6e2da][i % 3];
      return true;
    }, { mirror: false });
    const kiln = join([smooth(new IcosahedronGeometry(1, 2), 0x9a5a3d).scale(17, 3, 11), cylinder(0.9, 1.8, 27, 0, 1, 0, 0xa5583c, 14), cylinder(1.05, 1.05, 1.4, 0, 26, 0, 0xe9e1d0, 14)]);
    this.scatter(kiln, stone, 620, 1, AHEAD - 60, (c, _, o) => {
      o.s = c * 620 + 340; o.x = hash(c, 81) < 0.5 ? L - 150 : R + 140; o.y = height(o.x, o.s) - 1;
      return saltRange(o.s) === 0 && river(o.s) === 0 && plateau(o.s) < 0.1 && o.s > 700;
    }, { mirror: false });
    this.scatter(pylon(), metal, 160, 1, AHEAD - 40, (c, _, o) => { o.s = c * 160; o.x = R + 112; o.y = o.s > at(6000) ? height(o.x, o.s) - 1 : -1.5; return o.s < at(5900) && o.s > 420; }, { mirror: false });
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
    for (const m of this.marks) m.kit?.dispose();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (!m.userData.shared) m.geometry.dispose();
      for (const x of [m.material].flat()) x.dispose();
      if (m instanceof InstancedMesh) m.dispose();
    });
  }
}

/** Lattice tower with its wires reaching to the next one. */
function pylon(): BufferGeometry {
  const steel = 0x8f979c;
  const parts: BufferGeometry[] = [];
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const width = (y: number) => 3.4 - (y / 30) * 2.7;
  for (const [a, b] of legs) parts.push(bar([a * 3.4, 0, b * 3.4], [a * 0.7, 30, b * 0.7], 0.12, 0.08, steel, 4));
  for (let y = 0; y < 30; y += 5) for (let i = 0; i < 4; i++) {
    const [a, b] = legs[i];
    const [c, d] = legs[(i + 1) % 4];
    parts.push(bar([a * width(y), y, b * width(y)], [c * width(y + 5), y + 5, d * width(y + 5)], 0.06, 0.06, steel, 3));
  }
  for (const y of [21, 25.5, 30]) parts.push(bar([-6, y, 0], [6, y, 0], 0.12, 0.12, steel, 4), bar([-6, y, 0], [0, y + 1.8, 0], 0.06, 0.06, steel, 3), bar([6, y, 0], [0, y + 1.8, 0], 0.06, 0.06, steel, 3));
  for (const y of [21, 25.5, 30]) for (const x of [-5.8, 5.8]) {
    const sag = (t: number): [number, number, number] => [x, y - 1.2 - 5.5 * (1 - (2 * t - 1) ** 2), -160 * t];
    for (let i = 0; i < 10; i++) parts.push(bar(sag(i / 10), sag((i + 1) / 10), 0.035, 0.035, 0x3a3f42, 3));
  }
  return join(parts);
}
