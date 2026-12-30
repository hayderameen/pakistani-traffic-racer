import { BufferGeometry, Color, Float32BufferAttribute, type Mesh } from 'three';
import type { VehicleId } from '../../sim/vehicleTypes';
import type { Place } from '../../sim/m2';
import { islandAt, YARD, yardOpen } from '../../sim/stops';
import { palm } from '../props';
import { bar, blob, box, cylinder } from '../shapes';
import { drum, type Kit, type Tile } from './kit';
import { hash, LEFT as L } from './land';
import { board, fit, LATIN, mast, mosque, PALE, panel, STEEL, URDU } from './landmarks';
import { pictureOf } from './materials';

/**
 * The five rest areas. The layout is the real one seen from above: slip road, fuel, shaded parking,
 * food at the back, mosque at the near end. The buildings follow photos of each; shop names are made up.
 * Everything is written for our side, `d` metres left of the road and `a` metres past the middle,
 * then turned half round for the side across the motorway.
 */
const X = (d: number) => L - d;
/** Everything behind the yard was laid out for a yard 7 m wider */
const CLOSER = 7;
const B = (d: number) => X(d - CLOSER);
const c = new Color();

/** Flat ground and kerbs that follow curved edges, all in one piece. */
class Ground {
  private p: number[] = [];
  private n: number[] = [];
  private col: number[] = [];
  /** Between two edges, given as metres from the road at each point along it. */
  band(from: number, to: number, near: (a: number) => number, far: (a: number) => number, y: number, color: number | ((i: number) => number), step = 5): void {
    const count = Math.max(1, Math.round((to - from) / step));
    for (let i = 0; i < count; i++) {
      const [a, b] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count];
      const [n0, f0, n1, f1] = [near(a), far(a), near(b), far(b)];
      if (f0 - n0 < 0.02 && f1 - n1 < 0.02) continue;
      this.quad([X(f0), y, -a], [X(n0), y, -a], [X(n1), y, -b], [X(f1), y, -b], [0, 1, 0], typeof color === 'number' ? color : color(i));
    }
  }
  /** A kerb along an edge, in alternating colours */
  kerb(from: number, to: number, edge: (a: number) => number, colors: [number, number], step = 2.5): void {
    const h = 0.16;
    const count = Math.round((to - from) / step);
    for (let i = 0; i < count; i++) {
      const [a, b] = [from + i * step, from + (i + 1) * step];
      const [d0, d1] = [edge(a), edge(b)];
      const color = colors[i % 2];
      this.quad([X(d0 + 0.3), h, -a], [X(d0), h, -a], [X(d1), h, -b], [X(d1 + 0.3), h, -b], [0, 1, 0], color);
      this.quad([X(d0), h, -a], [X(d0), -0.05, -a], [X(d1), -0.05, -b], [X(d1), h, -b], [1, 0, 0], color);
      this.quad([X(d0 + 0.3), -0.05, -a], [X(d0 + 0.3), h, -a], [X(d1 + 0.3), h, -b], [X(d1 + 0.3), -0.05, -b], [-1, 0, 0], color);
    }
  }
  private quad(p: number[], q: number[], r: number[], s: number[], n: number[], color: number): void {
    this.p.push(...p, ...q, ...r, ...p, ...r, ...s);
    c.set(color);
    for (let i = 0; i < 6; i++) { this.n.push(...n); this.col.push(c.r, c.g, c.b); }
  }
  done(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    return g;
  }
}

interface Sign { text: string; back: string; ink: string; d: number; a: number; y: number; w: number }
interface Look { kerb: [number, number]; floor: number; canopy: [number, number]; wall: number; dome: number; cars: number; buses: number }
const LOOKS: Record<string, Look> = {
  sukheki: { kerb: [0xa8322b, 0xf0eee6], floor: 0x98948c, canopy: [0xf4f3ee, 0xe8701c], wall: 0xe9dcae, dome: 0xf2ecd2, cars: 9, buses: 1 },
  sial: { kerb: [0x222222, 0xe9c22a], floor: 0x8e8d89, canopy: [0xf4f3ee, 0x1d6fb0], wall: 0xdcd8cd, dome: 0x6fa58e, cars: 7, buses: 2 },
  bheraServices: { kerb: [0xe9e6dc, 0x8a8a88], floor: 0x7d7874, canopy: [0xf2f2f0, 0xc4212a], wall: 0xefeae0, dome: 0xf7f5ee, cars: 14, buses: 3 },
  kkServices: { kerb: [0xe9c22a, 0x222222], floor: 0xa08c6e, canopy: [0xf4f3ee, 0x0d7a46], wall: 0xe6dcc6, dome: 0x2f8a62, cars: 8, buses: 1 },
  chakriServices: { kerb: [0xa8322b, 0xf0eee6], floor: 0xa39c92, canopy: [0xf4f3ee, 0xc4212a], wall: 0xf3f0e6, dome: 0xf3f0e6, cars: 7, buses: 1 },
};
const CARS: VehicleId[] = ['hatchback', 'sedan', 'carryVan', 'wagon', 'swift', 'civic', 'suv', 'city', 'sportage', 'fortuner', 'prado', 'pickup'];

/** One side of a rest area. `ours` = the side you can drive into. */
export function restArea(k: Kit, p: Place, ours: boolean): void {
  const had = [k.stone.length, k.metal.length, k.glass.length, k.group.children.length, k.parked.length];
  const look = LOOKS[p.id] ?? LOOKS.sukheki;
  const seed = p.s + (ours ? 0 : 7);
  const signs: Sign[] = [];
  yard(k, p, look, ours);
  fuel(k, look);
  parking(k, p, look, seed);
  k.stone.push(box(17, 0.3, 14, B(38), -0.1, 101, look.floor));
  mosque(k, B(38), 0.1, 101, p.id === 'bheraServices' ? 1.15 : 0.95, look.wall, look.dome);
  const build: Record<string, (k: Kit, signs: Sign[], seed: number) => void> = { sukheki, sial, bheraServices: bhera, kkServices: kallarKahar, chakriServices: chakri };
  build[p.id]?.(k, signs, seed);
  signBoards(k, signs);
  for (let i = 0; i < 12; i++) person(k, 41.5 + hash(i, seed) * 4, -66 + hash(i, seed + 1) * 100, seed + i);
  for (const a of [-80, 33]) mast(k, B(25.6), -a);
  if (ours) return;
  // Half a turn about the middle of the motorway
  [k.stone, k.metal, k.glass].forEach((list, i) => { for (const g of list.slice(had[i])) g.rotateY(Math.PI).translate(14.4, 0, 0); });
  for (const o of k.group.children.slice(had[3])) (o as Mesh).geometry.rotateY(Math.PI).translate(14.4, 0, 0);
  for (const v of k.parked.slice(had[4])) { v.x = 14.4 - v.x; v.s = 2 * p.s - v.s; v.turn += Math.PI; }
}

/** Slip roads, the island, the checkpoint bay and the arch over the way in. */
function yard(k: Kit, p: Place, look: Look, ours: boolean): void {
  const g = new Ground();
  const [from, to] = [YARD.opens[0], YARD.closes[1]];
  const edge = (a: number) => 17.2 * yardOpen(a);
  const mid = L - YARD.islandX;
  const [i0, i1] = [YARD.island[0], YARD.island[3]];
  const near = (a: number) => mid - 2 * islandAt(a);
  const far = (a: number) => mid + 2 * islandAt(a);
  g.band(from, to, () => -0.05, edge, -0.012, 0x4b4b4d);
  g.band(-90, 86, () => 17.5, () => 70, -0.02, look.floor, 11);
  // painted edges, then the island with its grass
  g.band(from, i0, () => 0.05, () => 0.25, 0.008, (i) => (i % 2 ? 0x4b4b4d : 0xf0f0ea), 3);
  g.band(i1, to, () => 0.05, () => 0.25, 0.008, (i) => (i % 2 ? 0x4b4b4d : 0xf0f0ea), 3);
  g.band(i0, i1, near, far, 0.13, 0x6f8f3c);
  g.kerb(i0, i1, near, look.kerb);
  g.kerb(i0, i1, (a) => far(a) - 0.3, look.kerb);
  g.kerb(-150, 150, edge, look.kerb);
  g.band(-66, 60, () => 6.9, () => 7.05, 0.008, (i) => (i % 3 ? 0x4b4b4d : 0xf0f0ea), 2);
  if (ours) {
    const bay = L - YARD.bayX;
    const len = YARD.bayLength;
    for (const o of [-3.2, 3]) g.band(-len, len, () => bay + o, () => bay + o + 0.2, 0.01, 0xffc917);
    for (const a of [-len, len - 0.2]) g.band(a, a + 0.2, () => bay - 3.2, () => bay + 3.2, 0.01, 0xffc917);
    for (const a of [-32, 12]) {
      const m = k.picture(pictureOf(256, 1024, (q) => {
        q.fillStyle = '#4b4b4d'; q.fillRect(0, 0, 256, 1024);
        q.fillStyle = '#ffc917'; q.textAlign = 'center'; q.textBaseline = 'middle';
        q.save(); q.translate(128, 330); q.scale(1, 4.6); fit(q, 'STOP', 0, 0, 230, 96, LATIN, 800); q.restore();
        q.save(); q.translate(128, 760); q.scale(1, 3.6); fit(q, 'رکیں', 0, 0, 220, 84, URDU); q.restore();
      }), 4.4, 14, 0, -7, 0);
      m.geometry.rotateX(-Math.PI / 2).translate(X(bay), 0.012, -a);
    }
    // flags and a board at the end of the bay
    for (const a of [-len, len]) for (const o of [-3.4, 3.4]) if (o > 0) {
      k.metal.push(cylinder(0.05, 0.06, 5.4, X(bay + o + 3), 0, -a, STEEL, 6));
      k.stone.push(box(1.5, 0.95, 0.04, X(bay + o + 2.1), 4.3, -a, 0x0b6a3c), box(0.4, 0.95, 0.05, X(bay + o + 2.8), 4.3, -a, 0xf4f4ee));
    }
  }
  k.stone.push(g.done());
  // clipped bushes along the island
  for (let a = -64; a < 58; a += 8) k.stone.push(blob(0.62, X(mid), 0.45, -a, a % 16 ? 0x5d7a2c : 0x7d9a35, 0.8));
  // arch over the way in
  const z = 90;
  for (const d of [4.9, 18]) k.stone.push(box(0.7, 6.6, 0.7, X(d), -0.1, z, look.wall), box(1, 0.4, 1, X(d), -0.1, z, 0x6b6660));
  k.stone.push(box(14, 2.3, 0.5, X(11.45), 5.6, z, 0x1b4f9c));
  const name = p.name.replace(' Service Area', '').toUpperCase();
  k.picture(pictureOf(1280, 206, (q) => {
    q.fillStyle = '#1b4f9c'; q.fillRect(0, 0, 1280, 206); q.fillStyle = '#fff'; q.textBaseline = 'middle';
    q.textAlign = 'left'; fit(q, `${name} REST AREA`, 40, 108, 700, 92, LATIN, 800);
    q.textAlign = 'right'; fit(q, p.urdu, 1240, 98, 480, 70, URDU);
  }), 13.6, 2.2, X(11.45), 5.65, z + 0.27);
  for (const a of [-40, 0, 40]) { // street lamps on the island
    k.metal.push(cylinder(0.06, 0.09, 7, X(mid), 0.1, -a, STEEL, 6));
    for (const o of [-1, 1]) k.metal.push(bar([X(mid), 7, -a], [X(mid) + o * 1.6, 7.35, -a], 0.05, 0.04, STEEL, 4), box(0.7, 0.12, 0.28, X(mid) + o * 1.8, 7.3, -a, 0xe8ecef));
  }
}

function fuel(k: Kit, look: Look): void {
  const [d, z] = [33.5, -62];
  const [white, band] = look.canopy;
  k.stone.push(box(14, 0.9, 24, B(d), 5.4, z, white), box(14.2, 0.45, 24.2, B(d), 5.6, z, band), box(5, 3.6, 12, B(d + 11), -0.1, z, 0xe9e6dd), box(5.4, 0.5, 12.4, B(d + 11), 3.5, z, band));
  k.glass.push(box(0.1, 2, 9, B(d + 8.45), 0.6, z, 0));
  for (const oz of [-7.5, 0, 7.5]) for (const od of [-3.4, 3.4]) {
    k.stone.push(box(1.1, 0.2, 4, B(d + od), 0, z + oz, PALE), box(0.6, 1.7, 0.9, B(d + od), 0.2, z + oz - 0.8, band), box(0.62, 0.5, 0.7, B(d + od), 1.2, z + oz - 0.8, 0x202428));
    k.metal.push(cylinder(0.2, 0.2, 5.4, B(d + od), 0, z + oz + 0.9, 0xe8eaec, 8));
  }
  // price board by the road
  k.stone.push(box(0.4, 6, 2.2, B(26.2), 0, z - 17, band), box(0.5, 3, 1.9, B(26.2), 0.8, z - 17, 0x22262a));
}

function parking(k: Kit, p: Place, look: Look, seed: number): void {
  const shade = { sukheki: 0x7f97a6, sial: 0x2b62ad, bheraServices: 0x3a3d42, kkServices: 0x7a5a34, chakriServices: 0x1f7a55 }[p.id] ?? 0x2b62ad;
  const g = new Ground();
  for (let a = -70; a <= 32; a += 3) g.band(a, a + 0.12, () => 29.4 - CLOSER, () => 34.4 - CLOSER, 0.004, 0xf0f0ea);
  k.stone.push(g.done());
  for (let i = 0; i < 4; i++) {
    const a = -61.5 + i * 25.5;
    k.stone.push(bar([B(29), 3.05, -a], [B(35), 2.5, -a], 0.06, 0.06, shade, 4), box(6.4, 0.09, 17.6, B(32), 2.75, -a, shade));
    for (const o of [-8, 0, 8]) k.metal.push(cylinder(0.06, 0.07, 2.8, B(32), 0, -a + o, STEEL, 6), bar([B(29.2), 2.7, -a + o], [B(32), 1.8, -a + o], 0.04, 0.04, STEEL, 4), bar([B(34.8), 2.7, -a + o], [B(32), 1.8, -a + o], 0.04, 0.04, STEEL, 4));
  }
  for (let i = 0; i < look.cars; i++) {
    const slot = Math.floor((i * 34) / look.cars + hash(i, seed + 2) * 1.6);
    k.parked.push({ type: CARS[Math.floor(hash(i, seed + 3) * CARS.length)], x: B(31.9), s: p.s - 68.5 + slot * 3, turn: Math.PI / 2 + (hash(i, seed + 5) < 0.4 ? Math.PI : 0), color: hash(i, seed + 4) });
  }
  for (let i = 0; i < look.buses; i++) k.parked.push({ type: 'bus', x: B(39), s: p.s + 38 - i * 14, turn: 0, color: hash(i, seed + 6) });
}

function person(k: Kit, d: number, a: number, seed: number): void {
  const h = (i: number) => hash(seed, i);
  const x = B(d);
  k.stone.push(cylinder(0.13, 0.12, 0.62, x, 0, -a, 0xd8d2c4, 5), cylinder(0.17, 0.27, 0.95, x, 0.42, -a, [0xf2efe6, 0x8fa3b5, 0x6d7a5a, 0xb03a5b, 0x35506e, 0xc9b48a, 0x4a4a50][Math.floor(h(20) * 7)], 7), cylinder(0.11, 0.1, 0.26, x, 1.42, -a, 0x9a6b4a, 6), cylinder(0.08, 0.12, 0.09, x, 1.64, -a, h(21) < 0.3 ? 0xf0ede4 : 0x1d1815, 6));
}
function table(k: Kit, d: number, a: number, top: number | null, seat = 0xb5532c): void {
  k.stone.push(box(1, 0.06, 1, B(d), 0.74, -a, PALE), cylinder(0.05, 0.05, 0.74, B(d), 0, -a, 0x444444, 5));
  for (const [o, q] of [[-0.9, 0], [0.9, 0], [0, 0.9], [0, -0.9]]) k.stone.push(box(0.45, 0.45, 0.45, B(d) + o, 0, -a + q, seat));
  if (top !== null) k.stone.push(cylinder(0.03, 0.03, 2.5, B(d), 0, -a, 0x6b5a44, 5), cylinder(0.06, 1.7, 0.6, B(d), 2.3, -a, top, 8));
}
/** Four times as wide as tall, facing the road, all on one sheet. */
function signBoards(k: Kit, signs: Sign[]): void {
  const rows = Math.ceil(signs.length / 2);
  const tiles: Tile[] = signs.map((s, i) => ({ i, w: s.w, h: s.w / 4, x: B(s.d), y: s.y, z: -s.a, turn: Math.PI / 2 }));
  k.sheet(2, rows, 512, 128, (g, i) => {
    const s = signs[i];
    if (!s) return;
    g.fillStyle = s.back; g.fillRect(0, 0, 512, 128);
    g.fillStyle = s.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, s.text, 256, 68, 460, 84, LATIN, 800);
  }, tiles, 0.25);
}
const hedge = (k: Kit, d: number, from: number, to: number, color = 0x557a2e) => {
  for (let a = from; a < to; a += 2.2) k.stone.push(box(0.9, 0.75, 2, B(d), -0.05, -a - 1, color, 0.85, 0.95));
};
const palms = (k: Kit, d: number, list: number[], tall: number, seed: number, painted = false) => {
  list.forEach((a, i) => {
    k.stone.push(...palm(B(d), -0.1, -a, tall + hash(i, seed) * 2.5, i * 1.7 + 0.3));
    if (painted) k.stone.push(cylinder(0.3, 0.3, 0.7, B(d), 0, -a, 0x7a3b2a, 8), cylinder(0.29, 0.3, 0.6, B(d), 0.7, -a, 0xf2efe6, 8));
  });
};

/** Sukheki: long cream halls under red tiled roofs, black sign strips, palms, a black bull on the lawn. */
function sukheki(k: Kit, signs: Sign[], seed: number): void {
  const names = ['CHAI KHANA', 'TUCK SHOP', 'DHABA GRILL', 'SWEETS & BAKERS', 'COFFEE STOP', 'FRIED CHICKEN'];
  [-54, -16, 22].forEach((a, i) => {
    k.stone.push(box(14, 4, 32, B(57), -0.1, -a, 0xe9dcae), box(16.5, 0.35, 35, B(57), 3.9, -a, 0xf4eed8), box(16, 3, 34, B(57), 4.2, -a, 0xa8452f, 0.22, 0.62), box(0.5, 1.5, 31, B(48.9), 3.2, -a, 0x1c1a1a));
    k.glass.push(box(0.12, 2.3, 27, B(49.9), 0.5, -a, 0));
    for (let o = -15; o <= 15; o += 5) k.stone.push(box(0.4, 3.4, 0.4, B(49), 0, -a + o, 0xf4eed8));
    for (const o of [-8, 8]) signs.push({ text: names[(i * 2 + (o > 0 ? 1 : 0)) % 6], back: '#1c1a1a', ink: ['#ffd23c', '#ffffff', '#ff8a3c'][i], d: 48.6, a: a + o, y: 3.25, w: 5.6 });
  });
  k.stone.push(drum(3.2, 3.2, 1, B(57), 7, 54, 0xe9dcae, 12), box(9, 0.12, 24, B(45), -0.03, -40, 0x6f8f3c));
  hedge(k, 41, -72, 34);
  palms(k, 42.6, [-70, -52, -35, -17, 2, 20, 36], 6.5, seed);
  for (let i = 0; i < 6; i++) table(k, 45.5, -66 + i * 16, 0x1f7a55);
  // the bull
  const [x, z] = [B(44.5), -44];
  const black = 0x191717;
  k.stone.push(box(3, 0.5, 4.4, x, 0, z, 0xb7ad98), blob(0.85, x, 2.15, z - 0.5, black, 0.95), blob(1, x, 2.3, z + 0.7, black, 1), blob(0.5, x, 2.4, z + 2, black, 0.9), box(0.9, 0.9, 2, x, 1.75, z, black));
  for (const o of [-0.4, 0.4]) for (const q of [-0.9, 1]) k.stone.push(cylinder(0.17, 0.12, 1.5, x + o, 0.45, z + q, black, 6));
  for (const o of [-1, 1]) k.stone.push(bar([x + o * 0.25, 2.75, z + 2], [x + o * 0.75, 3.15, z + 2.2], 0.08, 0.02, PALE, 5));
}

/** Sial: flat pale concrete, big black slatted boards, railed terraces over lawns with clipped yellow bushes. */
function sial(k: Kit, signs: Sign[], seed: number): void {
  const names = ['CHICK-O-CHICK', 'MULTAN DARBAR', 'MINI MART', 'SOHAN HALWA', 'BROAST HOUSE'];
  const inks = ['#ffffff', '#ffffff', '#ffd23c', '#ffffff', '#ff8a3c'];
  for (let i = 0; i < 5; i++) {
    const a = -60 + i * 21;
    const up = i % 2 ? 0.9 : 0;
    k.stone.push(box(15, 4.6 + up, 20.6, B(59), -0.1, -a, 0xd6d1c4), box(3.4, 0.5, 20.6, B(50.2), 3.5, -a, 0xc4beb0), box(0.4, 2.2, 18.5, B(51), 4.4 + up, -a, 0x1b1c1e));
    for (let j = 0; j < 6; j++) k.stone.push(box(0.12, 0.09, 18.6, B(50.76), 4.55 + up + j * 0.36, -a, 0x3a3c40));
    for (const o of [-9.6, 9.6]) k.stone.push(box(0.8, 3.7, 0.8, B(49.2), 0, -a + o, 0xe6e2d8));
    k.glass.push(box(0.12, 2.4, 15.5, B(51.4), 0.6, -a, 0));
    signs.push({ text: names[i], back: '#1b1c1e', ink: inks[i], d: 50.6, a, y: 4.5 + up, w: 8 });
    if (i !== 2) signs.push({ text: names[i], back: ['#d8341e', '#7a1f1f', '', '#1d6b3a', '#e07b12'][i], ink: '#fff', d: 48.4, a: a + 2, y: 3.55, w: 5 });
  }
  // terrace, steps, railing
  k.stone.push(box(5, 0.5, 104, B(47.5), -0.05, 18, 0xbdb7aa), box(1, 0.25, 8, B(44.6), -0.05, 18, 0xcac4b8), box(0.08, 0.08, 104, B(45.1), 1.25, 18, 0xf4f4f0), box(0.08, 0.08, 104, B(45.1), 0.85, 18, 0xf4f4f0));
  for (let a = -69; a < 34; a += 2.6) k.metal.push(cylinder(0.04, 0.04, 0.9, B(45.1), 0.4, -a, 0xf4f4f0, 4));
  for (let i = 0; i < 7; i++) table(k, 47, -66 + i * 15, null, 0xf0eee8);
  k.stone.push(box(5.4, 0.12, 100, B(42), -0.03, 18, 0x7d9a45));
  for (let i = 0; i < 22; i++) k.stone.push(blob(0.55 + hash(i, seed) * 0.35, B(40.4 + hash(i, seed + 8) * 3), 0.35, 66 - i * 4.6, i % 3 ? 0xa9a834 : 0x4f7030, 0.85));
  palms(k, 43, [-64, -44, -24, -4, 16, 32], 7.5, seed, true);
  // mushroom water tower
  k.stone.push(drum(0.9, 1.3, 15, B(71), 0, -24, 0xb9b3a6, 10), drum(5.2, 1.2, 3.4, B(71), 14, -24, 0xc6c0b2, 14), drum(4.6, 5.2, 1.6, B(71), 17.4, -24, 0xd4cec0, 14));
}

/** Bhera: the big modern one. Charcoal and timber blocks round a glass food hall, bright shop fronts. */
function bhera(k: Kit, signs: Sign[], seed: number): void {
  const dark = 0x2e2c2e;
  const wood = 0x70492f;
  const blocks: [a: number, l: number, h: number, color: number, front: number, text: string, back: string, ink: string][] = [
    [-66, 20, 9, dark, 0xf0b428, 'SALT & SPICE', '#e8e6e0', '#c4212a'],
    [-47, 17, 7, wood, 0xf0b428, 'TANDOOR EXPRESS', '#2e2c2e', '#ffffff'],
    [-30, 16, 7.6, 0xb3262c, 0xf6d9a0, 'HALWA PURI', '#b3262c', '#ffd23c'],
    [8, 17, 7.6, dark, 0xf6e6c0, 'CRISPY BROAST', '#c4212a', '#ffffff'],
    [26, 19, 6.4, wood, 0xf0b428, 'KARAK CHAI & COFFEE', '#70492f', '#ffffff'],
  ];
  for (const [a, l, h, color, front, text, back, ink] of blocks) {
    k.stone.push(box(16, h, l, B(59), -0.1, -a, color), box(2.4, 0.3, l - 1, B(50.2), 3.6, -a, front), box(0.2, 0.5, l - 1.4, B(50.8), 3.05, -a, front));
    k.glass.push(box(0.14, 2.8, l - 2, B(50.95), 0.2, -a, 0));
    signs.push({ text, back, ink, d: 50.7, a, y: h - 2.9, w: Math.min(9.5, l - 6) });
  }
  // glass food hall, taller than the rest
  k.stone.push(box(17, 12, 21, B(58.6), -0.1, 11, dark), box(1, 2.2, 21.6, B(50.2), 9.8, 11, 0x1a1a1c));
  k.glass.push(box(0.3, 8.8, 15, B(49.95), 0.5, 11, 0));
  for (let o = -7.5; o <= 7.6; o += 2.5) k.metal.push(box(0.12, 9, 0.12, B(49.7), 0.4, 11 + o, 0xd6dadd));
  for (const y of [3.4, 6.4]) k.metal.push(box(0.12, 0.12, 15.2, B(49.7), y, 11, 0xd6dadd));
  signs.push({ text: 'FOOD HALL', back: '#1a1a1c', ink: '#ffffff', d: 49.6, a: -11, y: 9.75, w: 9 });
  // red burger tower and its own drive-in hall
  k.stone.push(box(4, 11, 4, B(47), 0, -40, 0xb71c22), box(10, 4.4, 13, B(54), 0, -44, 0x3a3634), box(10.4, 0.5, 13.4, B(54), 4.4, -44, 0xe9b01c));
  signs.push({ text: 'BURGER ADDA', back: '#b71c22', ink: '#ffd23c', d: 44.9, a: 40, y: 8.6, w: 3.8 });
  // paved square with lamps, planters, ramps
  for (let i = 0; i < 7; i++) {
    const a = -68 + i * 16;
    k.metal.push(cylinder(0.07, 0.1, 6.5, B(43), 0, -a, 0x2b2b2d, 6), box(0.9, 0.14, 0.4, B(43.3), 6.5, -a, 0xf0ede0));
    k.stone.push(cylinder(0.55, 0.4, 0.8, B(47.8), 0, -a - 5, 0x8a3b22, 8), blob(0.6, B(47.8), 1.1, -a - 5, 0x4f7030));
    table(k, 46.2, a + 3, i % 2 ? 0xc4212a : 0xe9b01c, 0x3a3634);
  }
  palms(k, 26.4, [-76, -36, -4, 40], 8, seed);
  // the tower seen behind the car park in photos
  k.stone.push(drum(1, 1.4, 18, B(74), 0, 40, 0xb9b3a6, 10), drum(6, 1.4, 3.4, B(74), 17, 40, 0xc6c0b2, 14));
  for (let i = 0; i < 10; i++) person(k, 40 + hash(i, seed + 30) * 8, -74 + i * 11, seed + 40 + i);
}

/** Kallar Kahar: garden restaurants in the hills: thatch, log pergolas, fairy lights, trees and geese. */
function kallarKahar(k: Kit, signs: Sign[], seed: number): void {
  const names = ['PINDOK RESTAURANT', 'HANDI & KARAHI', 'TEA GARDEN', 'LAKE VIEW BBQ'];
  for (let i = 0; i < 4; i++) {
    const a = -58 + i * 27;
    k.stone.push(box(12, 3.2, 17, B(59), -0.1, -a, [0xb98d5f, 0xa5744a][i % 2]), box(15.5, 3.4, 20.5, B(59), 3, -a, [0xa8894f, 0x9a7c46][i % 2], 0.08, 0.72));
    k.glass.push(box(0.12, 1.6, 11, B(52.9), 0.9, -a, 0));
    for (const o of [-8.5, -3, 3, 8.5]) k.stone.push(cylinder(0.16, 0.18, 3.1, B(51.8), 0, -a + o, 0x5b4128, 7));
    for (const o of [-3.2, 3.2]) k.stone.push(cylinder(0.12, 0.14, 5.4, B(46), 0, -a + o, 0x5b4128, 7));
    k.stone.push(box(0.2, 1.8, 7, B(46.05), 3.75, -a, 0x2b2118));
    signs.push({ text: names[i], back: '#2b2118', ink: ['#ffd23c', '#ff9d4a', '#c9e265', '#ffd23c'][i], d: 45.9, a, y: 3.8, w: 6.8 });
    // pergola with fairy lights
    const b = a + 13.5;
    if (i < 3) {
      for (const od of [44, 51]) for (const o of [-4, 4]) k.stone.push(cylinder(0.13, 0.15, 3, B(od), 0, -b + o, 0x5b4128, 6));
      for (let j = 0; j < 7; j++) k.stone.push(box(8, 0.12, 0.16, B(47.5), 3, -b - 4.2 + j * 1.4, 0x6e5030));
      for (let j = 0; j < 9; j++) k.stone.push(box(0.12, 0.12, 0.12, B(43.8 + j * 0.9), 2.78 - Math.sin((j / 8) * 3.14) * 0.3, -b, 0xfff2b0));
      table(k, 46, b - 2, null, 0x8a5a30); table(k, 49, b + 2, null, 0x8a5a30);
    }
  }
  k.stone.push(box(12, 0.12, 108, B(47), -0.03, 18, 0x7a9142));
  // round leafy trees
  for (let i = 0; i < 13; i++) {
    const [d, a] = i % 3 === 0 ? [68, -72 + i * 9] : [42.5 + hash(i, seed) * 2, -58 + 27 * Math.floor(i / 3.5) + (i % 2 ? 9 : 18)]; // never in front of a sign
    const r = 1.6 + hash(i, seed + 1) * 0.9;
    k.stone.push(cylinder(0.14, 0.22, 2.4, B(d), 0, -a, 0x5d4a35, 6), blob(r, B(d), 3.2, -a, 0x4c6b2b, 0.85), blob(r * 0.7, B(d) + r * 0.7, 3, -a + 0.8, 0x5a7a33, 0.85), blob(r * 0.7, B(d) - r * 0.5, 3.9, -a - 0.6, 0x668a3a, 0.8));
  }
  // geese on the grass
  for (let i = 0; i < 6; i++) {
    const [x, z] = [B(41.8 + hash(i, seed + 5) * 2.2), 38 - i * 2.4 - hash(i, seed + 6) * 12];
    k.stone.push(blob(0.27, x, 0.42, z, 0xf7f6f0, 0.75), bar([x, 0.5, z + 0.18], [x, 1, z + 0.3], 0.07, 0.05, 0xf7f6f0, 5), box(0.09, 0.07, 0.2, x, 0.98, z + 0.4, 0xe58a1c), cylinder(0.03, 0.03, 0.25, x, 0, z, 0xe58a1c, 4));
  }
  hedge(k, 40.6, -72, 34, 0x4c6b2b);
}

/** Chakri: white arcades with square columns, terracotta tile skirts, red letters on a black lattice. */
function chakri(k: Kit, signs: Sign[], seed: number): void {
  const white = 0xf1eee4;
  const tile = 0xb4613f;
  [-58, 4].forEach((a, n) => {
    k.stone.push(box(12, 4.2, 44, B(59), -0.1, -a, white), box(17, 0.4, 46, B(57), 3.7, -a, white), box(17.6, 1.3, 46.6, B(57), 4.1, -a, tile, 0.84, 0.93), box(14, 0.6, 43, B(57), 5.4, -a, 0xe4dfd2));
    k.glass.push(box(0.12, 2.6, 38, B(52.9), 0.4, -a, 0));
    for (let o = -21; o <= 21; o += 6) k.stone.push(box(1.1, 3.8, 1.1, B(49.6), -0.05, -a + o, white), box(1.4, 0.4, 1.4, B(49.6), 3.3, -a + o, white), box(1.5, 0.5, 1.5, B(49.6), -0.05, -a + o, 0xded8ca));
    // taller entrance with its lattice and red name
    k.stone.push(box(6, 6, 9, B(51), -0.1, -a, white), box(7, 1.5, 10, B(51), 5.9, -a, tile, 0.7, 0.8), box(0.3, 3.1, 0.3, B(48.6), 7, -a - 4.6, 0x222222), box(0.3, 3.1, 0.3, B(48.6), 7, -a + 4.6, 0x222222), box(0.05, 2.4, 4, B(47.9), 0.2, -a, 0x3a4a44));
    for (let j = 0; j < 8; j++) k.stone.push(box(0.12, 0.1, 9.6, B(48.6), 7.2 + j * 0.38, -a, 0x222222));
    signs.push({ text: ['SOAN RESTAURANT', 'POTOHAR GRILL'][n], back: '#222222', ink: '#ef3b2c', d: 48.3, a, y: 7.4, w: 9 });
    for (const o of [-13, 13]) signs.push({ text: [['HALWA JAAT', 'TUCK SHOP'], ['KULFI FALOODA', 'PIZZA OVEN']][n][o > 0 ? 1 : 0], back: ['#a31621', '#1d6b3a'][o > 0 ? 1 : 0], ink: '#ffd23c', d: 48.75, a: a + o, y: 2.7, w: 4.6 });
  });
  k.stone.push(box(6, 0.12, 100, B(43.5), -0.03, 18, 0x71863f));
  hedge(k, 40.8, -72, 34, 0x55702f);
  for (let i = 0; i < 9; i++) { // slim cypresses, as along its garden
    const a = -70 + i * 12.5;
    k.stone.push(cylinder(0.12, 0.8, 4.6 + hash(i, seed) * 1.4, B(43), 0.3, -a, 0x33522a, 8));
  }
  for (let i = 0; i < 5; i++) table(k, 45.8, -60 + i * 20, 0x1f7a55);
  board(k, B(26.6), 14, 3.2, 2.2, 1.4, (g) => { panel(g, 0, 0, 768, 528, '#1b4f9c'); g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, 'EV CHARGING', 384, 300, 640, 110, LATIN, 800); });
}
