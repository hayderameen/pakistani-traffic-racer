import { BufferGeometry, DoubleSide, IcosahedronGeometry, MeshDepthMaterial, OctahedronGeometry, PlaneGeometry, Vector2 } from 'three';
import type { Scatter } from './country';
import { smooth } from './m2/kit';
import { noise } from './m2/land';
import { type Pictures, plantMaterial, plantShadow } from './m2/materials';
import { bar, box, cylinder, join } from './shapes';

/** Things that stand beside more than one road. */

/** The sheet of tree and bush pictures, and a matching shadow. */
export function greenery(p: Pictures) {
  const quad = () => new PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const cells = new Vector2(4, 2);
  const trees = plantMaterial(p.plants, p['plants-shape'], cells, 0.004);
  const dark = plantShadow(new MeshDepthMaterial({ alphaMap: p['plants-shape'], alphaTest: 0.45, side: DoubleSide }), cells);
  const withShadow = (x: Scatter) => { x.mesh.customDepthMaterial = dark; return x; };
  return { quad, trees, withShadow };
}
export function house(): BufferGeometry {
  return join([
    box(9, 3.6, 7, 0, 0, 0, 0xb27455), box(9.4, 0.3, 7.4, 0, 3.6, 0, 0xcdbfa5), box(3.2, 2.8, 3, -2, 3.8, -1, 0xc79a7c), box(1.1, 2.2, 0.12, 1.5, 0, 3.5, 0x2f5f4a),
    box(1.4, 1.1, 0.12, -1.6, 1.4, 3.5, 0x2a2f33), box(16, 1.8, 0.25, 2, 0, 8, 0xa86c50), box(0.25, 1.8, 12, 10, 0, 2, 0xa86c50), cylinder(0.7, 0.7, 1.3, 2.6, 3.8, 0.6, 0x2a5fa8, 10),
  ]);
}
export function kiln(): BufferGeometry {
  return join([smooth(new IcosahedronGeometry(1, 2), 0x9a5a3d).scale(17, 3, 11), cylinder(0.9, 1.8, 27, 0, 1, 0, 0xa5583c, 14), cylinder(1.05, 1.05, 1.4, 0, 26, 0, 0xe9e1d0, 14)]);
}
/** A small orange tree in fruit */
export function kinnow(): BufferGeometry {
  const parts = [cylinder(0.13, 0.17, 1.2, 0, 0, 0, 0x5f4a36, 5), smooth(new IcosahedronGeometry(1.75, 1).scale(1, 0.92, 1).translate(0, 2.3, 0), 0x2c4a1c)];
  for (let i = 0; i < 11; i++) {
    const y = 0.75 - (i / 11) * 1.35;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.4;
    parts.push(smooth(new OctahedronGeometry(0.14, 0).translate(Math.cos(a) * r * 1.72, 2.3 + y * 1.6, Math.sin(a) * r * 1.72), 0xf07a12));
  }
  return join(parts);
}
export function boulder(): BufferGeometry {
  const rockShape = smooth(new IcosahedronGeometry(1, 1), 0xffffff);
  const rp = rockShape.attributes.position;
  for (let i = 0; i < rp.count; i++) { const f = 0.72 + 0.5 * noise(rp.getX(i) * 2 + 5, rp.getY(i) * 2 + rp.getZ(i) * 3 + 9); rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f * 0.75, rp.getZ(i) * f); }
  rockShape.computeVertexNormals();
  return rockShape;
}
/** Curved trunk with a crown of drooping fronds. */
export function palm(x: number, y: number, z: number, h: number, seed: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const lean = (seed % 1) * 1.2 - 0.6;
  const at = (t: number): [number, number, number] => [x + lean * t * t, y + h * t, z];
  for (let i = 0; i < 4; i++) parts.push(bar(at(i / 4), at((i + 1) / 4), 0.24 - i * 0.03, 0.21 - i * 0.03, 0x7a6549, 7));
  const [cx, cy] = at(1);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + seed;
    const up = i % 2 ? 0.75 : 0.2;
    const p = (r: number, d: number): [number, number, number] => [cx + Math.cos(a) * r, cy + d, z + Math.sin(a) * r];
    parts.push(bar(p(0, 0), p(1.3, up), 0.1, 0.24, 0x4f6b2a, 3), bar(p(1.3, up), p(2.6, up - 0.5), 0.24, 0.2, 0x587531, 3), bar(p(2.6, up - 0.5), p(3.4, up - 1.6), 0.2, 0.03, 0x66803a, 3));
  }
  return parts;
}

/** Lattice tower with its wires reaching to the next one. */
export function pylon(): BufferGeometry {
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
