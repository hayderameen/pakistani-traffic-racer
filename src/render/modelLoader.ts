import {
  type BufferGeometry, BufferGeometry as Geometry, Color, Float32BufferAttribute, type Material, type Mesh, type MeshStandardMaterial,
  SRGBColorSpace, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HEAD_LAMP, PAINT, TAIL_LAMP } from './shapes';

/** What a coloured part of a downloaded model is. A number is a fixed colour. */
export type Role = 'paint' | 'tail' | 'head' | number;

export interface ModelSpec {
  file: string;
  /** the model's own size: half-width, height, back and front (all five models face +z) */
  half: number;
  height: number;
  back: number;
  front: number;
  /** where its wheels are, so they stay round when the body is stretched to fit: [centre z, radius] */
  axles: [number, number][];
  /** parts by material name, or by colour ("#rrggbb") for models painted with a picture */
  roles: Record<string, Role>;
  /** skip parts whose name matches; used to take the wheels off your car */
  skip?: RegExp;
}

export interface Lamps { x: number; y: number; w: number; h: number; z: number }
export interface LoadedModel { body: BufferGeometry; tail: Lamps; head: Lamps }

const files = new Map<string, Promise<{ parts: Mesh[] }>>();

function open(file: string): Promise<{ parts: Mesh[] }> {
  let p = files.get(file);
  if (!p) {
    p = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${file}`).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const parts: Mesh[] = [];
      gltf.scene.traverse((o) => { if ((o as Mesh).isMesh) parts.push(o as Mesh); });
      return { parts };
    });
    files.set(file, p);
  }
  return p;
}

/** Frees the original files once everything has been converted. */
export async function releaseFiles(): Promise<void> {
  for (const p of files.values()) {
    for (const m of (await p).parts) {
      m.geometry.dispose();
      const mat = m.material as MeshStandardMaterial;
      mat.map?.dispose();
      (mat as Material).dispose();
    }
  }
  files.clear();
}

/** Reads one pixel of the model's colour picture. */
function sampler(mat: MeshStandardMaterial): ((u: number, v: number) => string) | null {
  const img = mat.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img) return null;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const wrap = (t: number, n: number) => Math.min(n - 1, Math.floor((t - Math.floor(t)) * n));
  return (u, v) => {
    const i = (wrap(v, cv.height) * cv.width + wrap(u, cv.width)) * 4;
    return `#${((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).padStart(6, '0')}`;
  };
}

/**
 * Turns a downloaded model into one simple shape: scaled to our vehicle size,
 * facing forwards, with its colours stored in the corners (no pictures needed).
 * White parts take the vehicle's paint colour.
 */
export async function loadModel(
  spec: ModelSpec, size: { width: number; height: number; length: number },
): Promise<LoadedModel> {
  const { parts } = await open(spec.file);
  const sx = size.width / 2 / spec.half;
  const sy = size.height / spec.height;
  const mapZ = zMapper(spec, size.length, sy);

  const pos: number[] = [];
  const col: number[] = [];
  const box = () => ({ x0: 9, x1: 0, y0: 9, y1: 0, z0: 99, z1: -99 });
  const lamps = { tail: box(), head: box() };
  const c = new Color();
  const v = [new Vector3(), new Vector3(), new Vector3()];

  for (const mesh of parts) {
    if (spec.skip?.test(mesh.name) || spec.skip?.test(mesh.parent?.name ?? '')) continue;
    const mat = mesh.material as MeshStandardMaterial;
    const sample = sampler(mat);
    const { position, uv } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      let u = 0;
      let w = 0;
      for (let k = 0; k < 3; k++) {
        const j = index ? index.getX(i + k) : i + k;
        v[k].fromBufferAttribute(position, j).applyMatrix4(mesh.matrixWorld);
        if (sample) { u += uv.getX(j) / 3; w += uv.getY(j) / 3; }
      }
      const key = sample ? sample(u, w) : mat.name;
      const atFront = v[0].z + v[1].z + v[2].z > (spec.front + spec.back) * 1.5;
      let role: Role | undefined = spec.roles[key];
      if (role === 'tail' && atFront) role = 0xd98a1c; // same plastic at the front: an indicator
      if (role === undefined) c.copy(sample ? c.set(key) : mat.color);
      else if (role === 'paint') c.set(PAINT);
      else c.set(role === 'tail' ? TAIL_LAMP : role === 'head' ? HEAD_LAMP : role);
      for (const p of v) {
        const x = -p.x * sx; // turn round to face -z
        const y = Math.max(0, p.y * sy);
        const z = mapZ(p.z);
        pos.push(x, y, z);
        col.push(c.r, c.g, c.b);
        if (role === 'tail' || role === 'head') {
          const b = lamps[role];
          b.x0 = Math.min(b.x0, Math.abs(x)); b.x1 = Math.max(b.x1, Math.abs(x));
          b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
          b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
        }
      }
    }
  }
  const body = new Geometry();
  body.setAttribute('position', new Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new Float32BufferAttribute(col, 3));
  body.computeVertexNormals();
  const lamp = (b: ReturnType<typeof box>, z: number): Lamps => ({
    x: (b.x0 + b.x1) / 2, w: (b.x1 - b.x0) * 0.8, y: (b.y0 + b.y1) / 2, h: (b.y1 - b.y0) * 0.8, z,
  });
  return { body, tail: lamp(lamps.tail, lamps.tail.z1), head: lamp(lamps.head, lamps.head.z0) };
}

/** Stretches the body to the right length but scales the wheel areas evenly, so wheels stay round. */
export function zMapper(spec: ModelSpec, length: number, wheelScale: number): (z: number) => number {
  const zones = spec.axles.map(([z, r]) => [z - r, z + r]).sort((a, b) => a[0] - b[0]);
  const total = spec.front - spec.back;
  const wheels = zones.reduce((n, [a, b]) => n + b - a, 0);
  const rest = (length - wheels * wheelScale) / (total - wheels);
  return (z) => {
    let out = (z - spec.back) * rest;
    for (const [a, b] of zones) out += (Math.min(Math.max(z, a), b) - a) * (wheelScale - rest);
    return length / 2 - out;
  };
}
