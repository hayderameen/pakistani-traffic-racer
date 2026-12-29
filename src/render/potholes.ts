import { BoxGeometry, CanvasTexture, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, PlaneGeometry, type Scene, SRGBColorSpace } from 'three';
import { MAX_POTHOLES, type Potholes } from '../sim/potholes';
import { bendable } from './bend';

const CHIPS = 48;
const HOLE_SHARE = 0.68; // the hole itself fills this much of the picture; the rest is broken edge
const M = new Matrix4();
const DIRT = new Color(0x4b4238);
const WATER = new Color(0x9a8f78);

/** Draws every hole in two calls (dry and wet), and the bits that fly up when you hit one in a third. */
export class PotholeView {
  private dry: InstancedMesh;
  private wet: InstancedMesh;
  private chips: InstancedMesh;
  private bits = Array.from({ length: CHIPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0 }));
  private nextBit = 0;
  private pictures: CanvasTexture[] = [];

  constructor(scene: Scene, anisotropy: number) {
    const make = (wet: boolean): InstancedMesh => {
      const map = picture(wet);
      map.anisotropy = anisotropy;
      this.pictures.push(map);
      const mat = bendable(new MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      return add(new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.008, 0), mat, MAX_POTHOLES));
    };
    const add = (m: InstancedMesh): InstancedMesh => {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    this.dry = make(false);
    this.wet = make(true);
    this.dry.renderOrder = this.wet.renderOrder = -1; // under the vehicles' shadows
    this.chips = add(new InstancedMesh(new BoxGeometry(1, 0.7, 1), bendable(new MeshLambertMaterial()), CHIPS));
    this.chips.setColorAt(0, DIRT);
  }

  /** Throws gravel or muddy water up from a wheel. x and z are relative to the car. */
  spray(x: number, z: number, force: number, wet: boolean, speed: number): void {
    const n = Math.round(4 + Math.min(1.3, force) * 14);
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.nextBit];
      this.chips.setColorAt(this.nextBit, wet ? WATER : DIRT);
      this.nextBit = (this.nextBit + 1) % CHIPS;
      b.life = 0.5 + Math.random() * 0.4;
      b.x = x + (Math.random() - 0.5) * 0.3;
      b.y = 0.05;
      b.z = z;
      b.vx = (Math.random() - 0.5) * (wet ? 6 : 4);
      b.vy = 1.5 + Math.random() * (2 + force * 2.5);
      b.vz = speed * (0.35 + Math.random() * 0.4); // left behind as you drive on
      b.size = (wet ? 0.05 : 0.035) + Math.random() * 0.05;
    }
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }

  update(holes: Potholes, playerS: number, dt: number): void {
    let d = 0;
    let w = 0;
    for (const h of holes.pool) {
      if (!h.active) continue;
      M.makeScale((2 * h.rx) / HOLE_SHARE, 1, (2 * h.rz) / HOLE_SHARE).setPosition(h.x, 0, playerS - h.s);
      if (h.wet) this.wet.setMatrixAt(w++, M);
      else this.dry.setMatrixAt(d++, M);
    }
    let live = 0;
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.vy -= 9.8 * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.02, b.y + b.vy * dt);
        b.z += b.vz * dt;
        live++;
      }
      M.makeScale(b.life > 0 ? b.size : 0, b.life > 0 ? b.size : 0, b.life > 0 ? b.size : 0).setPosition(b.x, b.y, b.z);
      this.chips.setMatrixAt(i, M);
    });
    for (const [m, n] of [[this.dry, d], [this.wet, w], [this.chips, live ? CHIPS : 0]] as const) {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  /** The shapes and materials go with the scene; the pictures are ours to free. */
  dispose(): void {
    for (const p of this.pictures) p.dispose();
  }
}

/** One pothole seen from above, painted so the light falls in from behind you: dark near wall, lit far wall. */
function picture(wet: boolean): CanvasTexture {
  const N = 192;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(N, N);
  const noise = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return v - Math.floor(v); };
  const wobble = (a: number) => 0.05 * Math.sin(a * 3 + 1) + 0.045 * Math.sin(a * 5 + 2.6) + 0.025 * Math.sin(a * 11 + 0.4);
  const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * 2 - 1;
      const y = 1 - (j + 0.5) / N * 2; // up = further down the road
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const edge = HOLE_SHARE + wobble(a);
      const grit = noise(i, j) - 0.5;
      const lump = noise(i >> 2, j >> 2) - 0.5;
      const k = (j * N + i) * 4;
      let c: [number, number, number];
      let alpha = 1;
      if (r < edge) {
        const wall = step(edge * 0.62, edge * 0.97, r);
        const facing = (y * 0.85 + x * 0.3) / Math.max(0.05, r); // 1 = far wall, which catches the light
        const light = 46 + lump * 22 + grit * 16 + wall * (facing > 0 ? facing * 62 : facing * 40);
        c = [light * 1.08, light * 0.98, light * 0.84];
        const water = wet ? 1 - step(edge * 0.72, edge * 0.8, r) : 0;
        if (water > 0) {
          const sky = 118 + y * 34 + 8 * Math.sin(y * 26 + Math.sin(x * 9));
          c = [c[0] + (sky * 1.02 - c[0]) * water, c[1] + (sky * 0.96 - c[1]) * water, c[2] + (sky * 0.86 - c[2]) * water];
        }
      } else {
        // crumbled edge, dust and a few cracks running outwards
        const out = (r - edge) / (1 - edge);
        const crack = Math.abs(Math.sin(a * 4.5 + Math.sin(r * 14) * 0.35)) < 0.055 * (1 - out);
        const lip = 1 - step(0.05, 0.3, out);
        const v = crack ? 34 : 146 + lip * 34 + grit * 46 + lump * 30;
        c = [v * 1.04, v * 0.98, v * 0.86];
        alpha = crack ? (1 - out) * 0.9 : Math.max(0, lip * 0.95 + (1 - out) ** 1.3 * 0.8 * (0.8 + lump * 0.8));
      }
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = alpha * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
}
