import { BufferAttribute, type BufferGeometry } from 'three';

interface Piece { corners: number[]; min: number[]; max: number[] }
export interface Axle { z: number; radius: number }

/** Splits a shape into the separate pieces it is made of: corners that touch belong together. */
function pieces(g: BufferGeometry): Piece[] {
  const p = g.attributes.position;
  const parent = Int32Array.from({ length: p.count }, (_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const spots = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const at = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
    const first = spots.get(at);
    if (first === undefined) spots.set(at, i); else parent[root(i)] = root(first);
  }
  const total = g.index ? g.index.count : p.count;
  const corner = (i: number) => (g.index ? g.index.getX(i) : i);
  for (let i = 0; i < total; i += 3) for (const o of [1, 2]) parent[root(corner(i + o))] = root(corner(i));
  const all = new Map<number, Piece>();
  for (let i = 0; i < p.count; i++) {
    const r = root(i);
    let piece = all.get(r);
    if (!piece) all.set(r, (piece = { corners: [], min: [9, 9, 99], max: [-9, -9, -99] }));
    piece.corners.push(i);
    for (let k = 0; k < 3; k++) {
      const q = p.getComponent(i, k);
      if (q < piece.min[k]) piece.min[k] = q;
      if (q > piece.max[k]) piece.max[k] = q;
    }
  }
  return [...all.values()];
}

/**
 * Traffic vehicles are one solid shape, so their wheels cannot be turned as separate objects. This finds the
 * wheels in it (round pieces standing on the road) and notes for each of their corners where its axle is, in
 * millimetres: how far along, and how high. The graphics card then turns those corners (see vehicleMaterial).
 * Changes the shape itself in two small ways: stretched wheels are made round, and plain hubs get spokes.
 */
export function markWheels(g: BufferGeometry): Axle[] {
  const all = pieces(g);
  const p = g.attributes.position;
  const hub = new Int16Array(p.count * 2);
  const axles: Axle[] = [];
  for (const t of all) {
    const [w, h, l] = [0, 1, 2].map((k) => t.max[k] - t.min[k]);
    if (t.min[1] > 0.06 || h < 0.35 || h > 1.25 || w > 0.6 || Math.abs(h - l) > h * 0.15) continue;
    const [y, z, r] = [(t.min[1] + t.max[1]) / 2, (t.min[2] + t.max[2]) / 2, h / 2];
    const squeeze = h / l;
    const away = (i: number) => Math.hypot(p.getY(i) - y, (p.getZ(i) - z) * squeeze);
    const edge = Math.max(...t.corners.map(away)) + 0.005;
    if (!axles.some((a) => Math.abs(a.z - z) < 0.1)) axles.push({ z, radius: r });
    // The rim, spokes and hub are often pieces of their own, inside the tyre
    for (const q of all) {
      if (q.min[0] < t.min[0] - 0.05 || q.max[0] > t.max[0] + 0.05) continue;
      if (q.corners.some((i) => away(i) > edge)) continue;
      for (const i of q.corners) {
        if (hub[i * 2 + 1]) continue; // already belongs to a wheel
        hub[i * 2] = Math.round(z * 1000);
        hub[i * 2 + 1] = Math.round(y * 1000);
        p.setZ(i, z + (p.getZ(i) - z) * squeeze);
      }
    }
  }
  if (!g.index) spokes(g, hub, axles);
  g.setAttribute('hub', new BufferAttribute(hub, 2));
  return axles;
}

/** Darkens every other slice of a plain hub, or you could not see it turn. (The cars' own wheels already have this.) */
function spokes(g: BufferGeometry, hub: Int16Array, axles: Axle[]): void {
  const { position: p, normal: n, color: c } = g.attributes;
  for (let i = 0; i < p.count; i += 3) {
    const y0 = hub[i * 2 + 1] / 1000;
    const z0 = hub[i * 2] / 1000;
    if (!y0 || Math.abs(n.getX(i)) < 0.5) continue;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - y0;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 - z0;
    const radius = axles.find((a) => Math.abs(a.z - z0) < 0.1)?.radius ?? y0;
    if (Math.hypot(y, z) > radius * 0.62 || Math.floor((Math.atan2(y, z) / Math.PI + 1) * 4) % 2) continue;
    for (let k = i; k < i + 3; k++) c.setXYZ(k, c.getX(k) * 0.3, c.getY(k) * 0.3, c.getZ(k) * 0.3);
  }
}
