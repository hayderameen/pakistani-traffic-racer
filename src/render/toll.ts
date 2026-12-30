import { Mesh, PlaneGeometry } from 'three';
import { tune } from '../config';
import { VEHICLE_TYPES } from '../sim/vehicleTypes';
import { drum, type Kit, type Tile, watch } from './m2/kit';
import { hash } from './m2/land';
import { fit, LATIN, mast, PALE, STEEL, URDU } from './m2/landmarks';
import { flare, type Plaza } from './m2/materials';
import { bar, box, cylinder, join } from './shapes';

export const LAMPS = { motorway: ['M-TAG', 'M-TAG', 'M-TAG'], gtRoad: ['CASH', 'M-TAG'] };

export interface TollStyle {
  plaza: Plaza;
  lanes: number[]; // middles of the lanes that traffic really uses
  left: number; right: number; // tarmac edges either side of the plaza
  title: string; urdu: string;
  roof: 'flat' | 'ribs';
  color: string;
  lamps: string[];
}
const PITCH = 4.6; // width of the extra lanes

/** A toll plaza: booths on kerbed islands under one long canopy, barriers that lift, and queues in the outer lanes. */
export function tollPlaza(k: Kit, t: TollStyle): (s: number, time: number) => void {
  const { plaza, left, right, lanes } = t;
  const x0 = left - plaza.extra;
  const x1 = right + plaza.extra;
  const mid = (x0 + x1) / 2;

  // Tarmac fanning out on both sides; the road's own shader cuts it to shape
  const from = plaza.grow[0];
  const to = plaza.shrink[1];
  for (const [a, b] of [[x0, left], [right, x1]]) {
    const apron = k.add(new PlaneGeometry(b - a, to - from, 8, Math.ceil((to - from) / 7)).rotateX(-Math.PI / 2).translate((a + b) / 2, -0.012, plaza.s - (from + to) / 2), k.use.road);
    apron.renderOrder = -2;
  }

  // Islands: narrow ones between the lanes you drive in, wide ones with a full booth further out
  const narrow = tune.toll.islandWidth;
  const islands: { x: number; w: number }[] = [];
  const edges = new Set<number>();
  for (const x of lanes) { edges.add(Math.round((x - 1.8) * 10) / 10); edges.add(Math.round((x + 1.8) * 10) / 10); }
  for (const x of edges) islands.push({ x, w: narrow });
  const outer: { x: number; dir: number }[] = []; // middles of the extra lanes
  for (let i = 0; left - 0.2 - i * PITCH > x0 + 1.5; i++) {
    for (const o of [-1, 1]) {
      const edge = o < 0 ? left - 0.2 - i * PITCH : right + 0.2 + i * PITCH;
      islands.push({ x: edge, w: 1.5 });
      if (o < 0 ? edge - PITCH > x0 + 1 : edge + PITCH < x1 - 1) outer.push({ x: edge + (o * PITCH) / 2, dir: o < 0 ? 1 : -1 });
    }
  }
  const YELLOW = 0xe9b414;
  for (const { x, w } of islands) {
    const long = w > 1 ? 22 : 15;
    k.stone.push(box(w, 0.26, long, x, 0, 0, PALE));
    for (const o of [-1, 1]) {
      for (let i = 0; i < 5; i++) k.stone.push(box(w + 0.03, 0.28, 0.5, x, 0, o * (long / 2 - 0.25 - i), i % 2 ? 0x1a1a1a : 0xf2b90f));
      k.stone.push(drum(w * 0.36, w * 0.4, 1, x, 0, o * (long / 2 + 0.2), 0xf2b90f, 12), drum(w * 0.39, w * 0.39, 0.24, x, 0.4, o * (long / 2 + 0.2), 0x1a1a1a, 12));
    }
    const b = w > 1 ? 1.3 : narrow * 0.9;
    k.stone.push(box(b, 1, 2.6, x, 0.26, 0, YELLOW), box(b + 0.14, 0.16, 2.9, x, 2.7, 0, YELLOW));
    k.glass.push(box(b * 0.94, 1.45, 2.5, x, 1.25, 0, 0));
    for (const dx of [-0.46, 0.46]) for (const z of [-1.25, 1.25]) k.stone.push(box(0.08, 1.5, 0.08, x + dx * b, 1.25, z, YELLOW));
    k.metal.push(cylinder(0.13, 0.13, 5.7, x, 0.2, -3.4, 0x8a4a36, 10), cylinder(0.13, 0.13, 5.7, x, 0.2, 3.4, 0x8a4a36, 10));
  }

  // Canopy
  const W = x1 - x0 + 3;
  if (t.roof === 'flat') {
    k.stone.push(box(W, 0.5, 12, mid, 5.8, 0, 0xe9e7df), box(W - 1, 0.2, 11, mid, 5.62, 0, 0xc9cdd0));
  } else {
    for (let i = 0; i < 10; i++) {
      const h = (z: number) => 6 + 1.6 * (1 - (z / 9.2) ** 2);
      const za = -9.2 + i * 1.84;
      k.stone.push(box(W, 0.16, 1.9, mid, 0, 0, 0xf1f0ea).rotateX(-Math.atan2(h(za + 1.84) - h(za), 1.84)).translate(0, (h(za) + h(za + 1.84)) / 2, za + 0.92));
    }
    for (const { x } of islands) for (const f of [-1, 1]) {
      let last: [number, number, number] = [x, 3, f * 2.4];
      for (let i = 1; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 0.5;
        const next: [number, number, number] = [x, 3 + Math.sin(a) * 3.1, f * (2.4 + (1 - Math.cos(a)) * 6.2)];
        k.metal.push(bar(last, next, 0.12, 0.12, 0x7d4a33, 7));
        last = next;
      }
    }
  }
  const depth = t.roof === 'flat' ? 6.1 : 9.35;
  const under = t.roof === 'flat' ? 5.6 : 5.5;
  const fascia = Number(`0x${t.color.slice(1)}`);
  for (const o of [-1, 1]) k.stone.push(box(W + 0.4, 1.5, 0.25, mid, under, o * depth, fascia));

  // Name along the front and back, advertisements standing on the roof
  const names: Tile[] = [];
  const n = Math.max(1, Math.floor(W / 24));
  for (let i = 0; i < n; i++) for (const o of [1, -1]) names.push({ i: 0, w: 21, h: 1.35, x: x0 + ((i + 0.5) * (W - 3)) / n, y: under + 0.07, z: o * (depth + 0.15), turn: o > 0 ? 0 : Math.PI });
  k.sheet(1, 1, 2048, 132, (g) => {
    g.fillStyle = t.color; g.fillRect(0, 0, 2048, 132);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left'; fit(g, t.title, 40, 70, 1240, 92, LATIN);
    g.textAlign = 'right'; fit(g, t.urdu, 2010, 68, 660, 58, URDU);
  }, names);
  const ads = [['#c8161d', 'THANDA COLA', 'ٹھنڈا'], ['#0d5c8c', 'APNA BANK', 'اپنا بینک'], ['#1d6b3a', 'SHER CEMENT', 'شیر سیمنٹ'], ['#d88a10', 'DESI CHAI', 'دیسی چائے'], ['#5a2a82', 'BOLO 4G', 'بولو']];
  const boards: Tile[] = [];
  for (let i = 0; i < Math.floor(W / 11); i++) {
    if (hash(i, 91) < 0.25) continue;
    const x = x0 + 5 + i * 11;
    boards.push({ i, w: 8.6, h: 2.1, x, y: under + 1.7, z: depth - 0.4 }, { i, w: 8.6, h: 2.1, x, y: under + 1.7, z: -depth + 0.4, turn: Math.PI });
    k.metal.push(box(8.7, 2.2, 0.08, x, under + 1.65, depth - 0.46, STEEL), box(8.7, 2.2, 0.08, x, under + 1.65, -depth + 0.46, STEEL));
  }
  k.sheet(1, 5, 640, 156, (g, i) => {
    const [color, latin, urdu] = ads[i];
    g.fillStyle = color; g.fillRect(0, 0, 640, 156);
    g.fillStyle = '#ffffff22'; g.beginPath(); g.arc(560, 20, 170, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; fit(g, latin, 28, 82, 380, 72, LATIN, 800);
    g.textAlign = 'right'; fit(g, urdu, 612, 78, 190, 58, URDU);
  }, boards);

  // A lamp over each lane says how to pay
  const lamps: Tile[] = [];
  lanes.forEach((x, i) => lamps.push({ i: t.lamps[i % t.lamps.length] === 'CASH' ? 1 : 0, w: 1.7, h: 0.72, x, y: under - 0.85, z: x < mid ? depth - 0.1 : -depth + 0.1, turn: x < mid ? 0 : Math.PI }));
  outer.forEach(({ x, dir }, i) => lamps.push({ i: i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0, w: 1.7, h: 0.72, x, y: under - 0.85, z: dir > 0 ? depth - 0.1 : -depth + 0.1, turn: dir > 0 ? 0 : Math.PI }));
  k.sheet(1, 3, 256, 108, (g, i) => {
    g.fillStyle = '#0c0f10'; g.fillRect(0, 0, 256, 108);
    g.fillStyle = ['#35e36b', '#ffb52b', '#ff4538'][i];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, ['M-TAG', 'CASH', 'LOW BAL'][i], 92, 57, 156, 54, LATIN, 800);
    g.beginPath(); for (const [px, py] of [[212, 92], [184, 56], [202, 56], [202, 18], [222, 18], [222, 56], [240, 56]]) g.lineTo(px, py); g.fill();
  }, lamps, 0.9);

  // Barriers: the ones in your lanes lift for whoever has paid
  const arms: { m: Mesh; x: number; s: number; up: number }[] = [];
  const arm = (reach: number) => join(Array.from({ length: 6 }, (_, i) => box(reach / 6, 0.1, 0.07, (i + 0.5) * (reach / 6), 0, 0, i % 2 ? 0xf4f2ea : 0xc8161d)));
  for (const x of lanes) {
    const z = x < (left + right) / 2 ? -2.2 : 2.2;
    k.stone.push(box(0.3, 1.05, 0.35, x - 1.8, 0.24, z, 0xf2b90f));
    const m = k.add(arm(3.1), k.use.stone);
    m.position.set(x - 1.62, 1.1, z);
    arms.push({ m, x, s: plaza.s, up: 0 });
  }
  outer.forEach(({ x, dir }, i) => {
    const m = arm(3.4);
    k.stone.push(i % 3 === 2 ? m.rotateZ(1.45).translate(x - 1.5, 1.1, -2.2 * dir) : m.translate(x - 1.6, 1.1, -2.2 * dir));
    k.stone.push(box(0.3, 1.05, 0.35, x - 1.75, 0.24, -2.2 * dir, 0xf2b90f));
    // whoever is waiting in the outer lanes
    let s = plaza.s - dir * 1.2;
    for (let j = 0; j < 4; j++) {
      const type = VEHICLE_TYPES[Math.floor(hash(i * 5 + j, 95) * VEHICLE_TYPES.length)];
      if (type.id === 'bike' || type.id === 'rickshaw') continue;
      if (hash(i * 5 + j, 96) > 0.62 - j * 0.12 || flare(plaza, s - dir * 12) < plaza.extra - 2) break;
      s -= dir * (type.length / 2);
      k.parked.push({ type: type.id, x, s, turn: dir > 0 ? 0 : Math.PI, color: hash(i * 5 + j, 97) });
      s -= dir * (type.length / 2 + 2 + hash(i * 5 + j, 98) * 3);
    }
  });
  for (const z of [-52, 46]) for (const x of [x0 - 3, x1 + 3]) mast(k, x, z);

  let last = 0;
  return (_, time) => {
    const dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    for (const a of arms) {
      const open = watch.gate(a.x, a.s) ? 1 : 0;
      a.up += Math.max(-dt * 1.6, Math.min(dt * 2.8, open - a.up));
      a.m.rotation.z = a.up * 1.45;
    }
  };
}
