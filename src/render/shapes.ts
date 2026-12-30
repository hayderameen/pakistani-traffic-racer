import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry,
  Quaternion, ShapeUtils, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Small helpers for building vehicles out of coloured blocks. Front is -z, ground is y = 0. */
const c = new Color();

function paint(g: BufferGeometry, color: number): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  out.computeVertexNormals();
  c.set(color);
  const n = out.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute('color', new Float32BufferAttribute(a, 3));
  return out;
}

/** The corners of a box's 12 triangles, each as x, y, z = 0 or 1, one side after another. */
const BOX = (() => {
  const g = new BoxGeometry(1, 1, 1).toNonIndexed().attributes.position;
  return Uint8Array.from({ length: 108 }, (_, i) => (g.array[i] > 0 ? 1 : 0));
})();
/** A box whose top can be narrower (topW), shorter (topL) and slid along z (slide). Landmarks use thousands, so this is written for speed. */
export function box(
  w: number, h: number, l: number, x: number, y: number, z: number, color: number, topW = 1, topL = 1, slide = 0,
): BufferGeometry {
  const pos = new Float32Array(108);
  const nor = new Float32Array(108);
  const col = new Float32Array(108);
  c.set(color);
  for (let i = 0; i < 108; i += 3) {
    const top = BOX[i + 1];
    pos[i] = x + (BOX[i] - 0.5) * w * (top ? topW : 1);
    pos[i + 1] = y + top * h;
    pos[i + 2] = z + (BOX[i + 2] - 0.5) * l * (top ? topL : 1) + (top ? slide : 0);
    col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b;
  }
  for (let i = 0; i < 108; i += 9) {
    const [ax, ay, az] = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]];
    const [bx, by, bz] = [pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]];
    let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (let k = i; k < i + 9; k += 3) { nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz; }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}
export function wheel(r: number, w: number, x: number, z: number): BufferGeometry[] {
  const tyre = new CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(x, r, z);
  const hub = new CylinderGeometry(r * 0.55, r * 0.55, w + 0.03, 8).rotateZ(Math.PI / 2).translate(x, r, z);
  return [paint(tyre, 0x1a1a1c), paint(hub, 0x9a9da0)];
}
export function wheels(r: number, w: number, track: number, ...zs: number[]): BufferGeometry[] {
  return zs.flatMap((z) => [...wheel(r, w, -track / 2, z), ...wheel(r, w, track / 2, z)]);
}
export function cylinder(rTop: number, rBottom: number, h: number, x: number, y: number, z: number, color: number, sides = 6): BufferGeometry {
  return paint(new CylinderGeometry(rTop, rBottom, h, sides).translate(x, y + h / 2, z), color);
}
export function cone(r: number, h: number, x: number, y: number, z: number, color: number): BufferGeometry {
  return paint(new ConeGeometry(r, h, 6).translate(x, y + h / 2, z), color);
}
export function blob(r: number, x: number, y: number, z: number, color: number, sy = 1): BufferGeometry {
  return paint(new IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), color);
}
export function join(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

type V3 = [number, number, number];

/** Collects triangles, turning each one to face the direction asked for. */
class Tris {
  private p: number[] = [];
  tri(a: V3, b: V3, c: V3, n: V3): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const facing = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    this.p.push(...a, ...(facing >= 0 ? b : c), ...(facing >= 0 ? c : b));
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3): void {
    this.tri(a, b, c, n);
    this.tri(a, c, d, n);
  }
  done(color: number): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    return paint(g, color);
  }
}

export type Outline = [z: number, y: number][];

/** Half-circle cut-out for a wheel, to use inside a side outline that runs front to back. */
export function arch(z: number, r: number, y: number): Outline {
  return Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * (i / 8);
    return [z - Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

/** Draws a vehicle's side outline and gives it width. `half` is the half-width at each height. */
export function profile(outline: Outline, half: (y: number) => number, color: number): BufferGeometry {
  const pts = outline.map(([z, y]) => new Vector2(z, y));
  if (ShapeUtils.area(pts) < 0) pts.reverse();
  const t = new Tris();
  for (const f of ShapeUtils.triangulateShape(pts, [])) {
    for (const s of [-1, 1]) {
      const [a, b, c] = f.map((i): V3 => [s * half(pts[i].y), pts[i].y, pts[i].x]);
      t.tri(a, b, c, [s, 0, 0]);
    }
  }
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const wa = half(a.y);
    const wb = half(b.y);
    t.quad([-wa, a.y, a.x], [wa, a.y, a.x], [wb, b.y, b.x], [-wb, b.y, b.x], [0, a.x - b.x, b.y - a.y]);
  });
  return t.done(color);
}

/** A flat pane between two heights, such as a windscreen. dir: -1 faces forwards, 1 faces back. */
export function pane(
  z0: number, y0: number, z1: number, y1: number, half: (y: number) => number, inset: number, dir: 1 | -1, color: number,
): BufferGeometry {
  const o = dir * 0.012;
  const w0 = half(y0) - inset;
  const w1 = half(y1) - inset;
  const t = new Tris();
  t.quad([-w0, y0, z0 + o], [w0, y0, z0 + o], [w1, y1, z1 + o], [-w1, y1, z1 + o], [0, 0.2, dir]);
  return t.done(color);
}

/** A round bar from a to b, for limbs, pipes and frames. */
export function bar(a: V3, b: V3, ra: number, rb: number, color: number, sides = 6): BufferGeometry {
  const from = new Vector3(...a);
  const to = new Vector3(...b);
  const d = to.clone().sub(from);
  const g = new CylinderGeometry(rb, ra, d.length(), sides);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return paint(g, color);
}

export function ring(r: number, tube: number, x: number, y: number, z: number, color: number): BufferGeometry {
  return paint(new TorusGeometry(r, tube, 5, 14).rotateY(Math.PI / 2).translate(x, y, z), color);
}

/** Marker colours: compact() turns these into tags that the vehicle material understands. */
export const PAINT = 0xffffff; // takes each vehicle's own colour
export const TAIL_LAMP = 0xff0000; // glows when braking
export const HEAD_LAMP = 0x00ffff;

/** Stores normals and colours as bytes instead of floats: 20 bytes per corner rather than 36. */
export function compact(g: BufferGeometry): BufferGeometry {
  const n = g.attributes.position.count;
  const normal = new Int8Array(n * 4);
  const color = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      normal[i * 4 + k] = Math.round(g.attributes.normal.getComponent(i, k) * 127);
      color[i * 4 + k] = Math.round(g.attributes.color.getComponent(i, k) * 255);
    }
    const [r, gr, b] = color.subarray(i * 4, i * 4 + 3);
    const code = r * 65536 + gr * 256 + b;
    color[i * 4 + 3] = code === PAINT ? 255 : code === TAIL_LAMP ? 170 : code === HEAD_LAMP ? 85 : 0;
  }
  g.setAttribute('normal', new BufferAttribute(normal, 4, true));
  g.setAttribute('color', new BufferAttribute(color, 4, true));
  return g;
}

const simple = new WeakMap<BufferGeometry, BufferGeometry>();
/**
 * A much lighter copy of a model for far away: all corners inside the same small cube (`cell` metres)
 * are pulled together, and every triangle that shrinks to nothing is left out. Kept, so it is only made once.
 */
export function coarse(g: BufferGeometry, cell: number): BufferGeometry {
  const made = simple.get(g);
  if (made) return made;
  const { position: p, normal: n, color: c } = g.attributes;
  const spots = new Map<string, { x: number; y: number; z: number; n: number }>();
  const spotOf: { x: number; y: number; z: number; n: number }[] = [];
  const corners = new Map<string, number>();
  const cornerOf: number[] = [];
  const pick: number[] = []; // one original corner for each new one
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const at = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
    let spot = spots.get(at);
    if (!spot) spots.set(at, (spot = { x: 0, y: 0, z: 0, n: 0 }));
    spot.x += x; spot.y += y; spot.z += z; spot.n++;
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
    const key = `${at}|${Math.round(nx)},${Math.round(ny)},${Math.round(nz)}|${[c.getX(i), c.getY(i), c.getZ(i), c.getW(i)].map((v) => Math.round(v * 6)).join()}`;
    let k = corners.get(key);
    if (k === undefined) { corners.set(key, (k = pick.length)); pick.push(i); spotOf.push(spot); }
    cornerOf.push(k);
  }
  const index: number[] = [];
  const total = g.index ? g.index.count : p.count;
  for (let i = 0; i < total; i += 3) {
    const [a, b, d] = [0, 1, 2].map((o) => cornerOf[g.index ? g.index.getX(i + o) : i + o]);
    if (spotOf[a] !== spotOf[b] && spotOf[b] !== spotOf[d] && spotOf[a] !== spotOf[d]) index.push(a, b, d);
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(spotOf.flatMap((s) => [s.x / s.n, s.y / s.n, s.z / s.n])), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(pick.flatMap((i) => [n.getX(i), n.getY(i), n.getZ(i)])), 3));
  out.setAttribute('color', new BufferAttribute(new Uint8Array(pick.flatMap((i) => [c.getX(i), c.getY(i), c.getZ(i), c.getW(i)].map((v) => Math.round(v * 255)))), 4, true));
  out.setIndex(index);
  simple.set(g, out);
  return out;
}
