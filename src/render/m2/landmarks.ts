import { type BufferGeometry, Float32BufferAttribute, type MeshStandardMaterial, type Object3D, PlaneGeometry } from 'three';
import { BufferGeometry as Geometry } from 'three';
import { at, CANALS, EXITS, kk, type Place, place, PLACES, RAILWAY, realKm, RIVERS, RUNWAY, VIADUCT } from '../../sim/m2';
import { palm } from '../props';
import { LAMPS, tollPlaza } from '../toll';
import { bar, box, cylinder } from '../shapes';
import { ball, drum, Kit, type Tile, lathe, onion, type Palette } from './kit';
import { GROVES, hash, height, LAKE, LEFT as L, PADDIES, PLAZAS, ramp, RIGHT as R, slipAt } from './land';
import { pictureOf } from './materials';

const GREEN = 0x0b5a3a;
export const CONCRETE = 0xb4afa4;
export const PALE = 0xe6e1d4;
export const STEEL = 0x9aa1a6;
const MIDDLE = 7.2;

/** Something built once by the road. It only exists while you are near it. */
export interface Landmark {
  s: number;
  ahead: number; // built this far before you reach it
  behind: number;
  build(k: Kit): ((s: number, time: number) => void) | void; // may return a function that moves its parts
}

// ---- signs ------------------------------------------------------------------

export const LATIN = '"Helvetica Neue", Arial, sans-serif';
export const URDU = '"Noto Nastaliq Urdu", "Noto Naskh Arabic", "Geeza Pro", "Segoe UI", sans-serif';
export function fit(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number, font: string, weight = 700): void {
  g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(text).width;
  if (w > max) g.font = `${weight} ${Math.floor((size * max) / w)}px ${font}`;
  g.fillText(text, x, y);
}
export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color = '#0b5a3a'): void {
  g.fillStyle = '#f4f4ee';
  g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.roundRect(x + 7, y + 7, w - 14, h - 14, 12); g.fill();
  g.fillStyle = '#f7f7f2';
  g.textBaseline = 'middle';
}
/** Steel portal over the road with green boards, like the real ones. */
function gantry(k: Kit, z: number, exit: { name: string; urdu: string } | null, metres: string, km: number): void {
  const x0 = L - 1.6;
  const x1 = MIDDLE;
  for (const x of [x0, x1]) k.metal.push(cylinder(0.17, 0.2, 7.9, x, 0, z, STEEL, 10));
  for (const y of [6.1, 7.7]) k.metal.push(box(x1 - x0, 0.16, 0.16, (x0 + x1) / 2, y, z - 0.3, STEEL));
  for (let i = 0; i < 11; i++) {
    const a = x0 + ((x1 - x0) * i) / 11;
    const b = x0 + ((x1 - x0) * (i + 1)) / 11;
    k.metal.push(bar([a, i % 2 ? 7.78 : 6.18, z - 0.3], [b, i % 2 ? 6.18 : 7.78, z - 0.3], 0.05, 0.05, STEEL, 5));
  }
  const t = pictureOf(1536, 320, (g) => {
    if (exit) {
      panel(g, 0, 0, 640, 320);
      g.textAlign = 'right';
      fit(g, exit.urdu, 600, 92, 520, 66, URDU);
      g.textAlign = 'left';
      fit(g, exit.name, 44, 190, 420, 74, LATIN);
      fit(g, metres, 44, 268, 300, 50, LATIN, 500);
      g.save(); g.translate(556, 232); g.rotate(-Math.PI / 4); arrow(g); g.restore();
    }
    panel(g, 672, 0, 864, 320);
    g.textAlign = 'right';
    fit(g, 'اسلام آباد', 1490, 92, 420, 68, URDU);
    g.textAlign = 'left';
    fit(g, 'ISLAMABAD', 716, 194, 520, 82, LATIN);
    if (km > 0) { g.textAlign = 'right'; fit(g, `${km} km`, 1490, 194, 260, 66, LATIN, 500); }
    shield(g, 716, 40);
    for (const x of [860, 1104, 1348]) { g.save(); g.translate(x, 268); g.rotate(Math.PI); arrow(g, 0.62); g.restore(); }
  });
  k.metal.push(box(exit ? 13.6 : 7.8, 0.1, 0.1, exit ? -1.6 : 1.4, 6.9, z - 0.12, STEEL));
  (k.picture(t, 13.9, 2.9, -1.6, 5.5, z).material as MeshStandardMaterial).alphaTest = 0.5; // see-through between the boards
}
export function arrow(g: CanvasRenderingContext2D, k = 1): void {
  g.fillStyle = '#f7f7f2';
  g.beginPath();
  for (const [x, y] of [[0, -58], [40, -8], [15, -8], [15, 54], [-15, 54], [-15, -8], [-40, -8]]) g.lineTo(x * k, y * k);
  g.fill();
}
function shield(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.fillStyle = '#f7f7f2';
  g.beginPath(); g.roundRect(x, y, 128, 84, 14); g.fill();
  g.fillStyle = '#0b5a3a';
  g.textAlign = 'center';
  g.font = `800 56px ${LATIN}`;
  g.fillText('M-2', x + 64, y + 45);
}
/** Roadside board on two posts. */
export function board(k: Kit, x: number, z: number, w: number, h: number, up: number, draw: (g: CanvasRenderingContext2D) => void, pw = 768): void {
  k.picture(pictureOf(pw, Math.round((pw * h) / w), draw), w, h, x, up, z);
  k.metal.push(box(w * 0.98, h * 0.98, 0.05, x, up + h * 0.01, z - 0.04, STEEL));
  for (const o of [-0.32, 0.32]) k.metal.push(cylinder(0.07, 0.07, up + h, x + o * w, -0.6, z - 0.12, STEEL, 8));
}
function distances(k: Kit, z: number, s: number): void {
  const here = realKm(s);
  const next = PLACES.filter((p) => p.km > here + 4 && ['exit', 'junction', 'service'].includes(p.kind)).slice(0, 2);
  const rows = [...next, place('islamabad')];
  board(k, L - 4.6, z, 5, 3.6, 1.7, (g) => {
    panel(g, 0, 0, 768, 553);
    rows.forEach((p, i) => {
      const short = p.name.replace(/ \(.*| Service Area| Toll Plaza/g, '');
      g.textAlign = 'left';
      fit(g, short, 40, 105 + i * 172, 330, 62, LATIN);
      g.textAlign = 'right';
      fit(g, p.id === 'islamabad' ? 'اسلام آباد' : p.urdu.replace(' قیام و طعام', ''), 610, 100 + i * 172, 230, 52, URDU);
      fit(g, String(Math.round(p.km - here)), 730, 105 + i * 172, 110, 62, LATIN);
    });
  });
}
export function nameBoard(k: Kit, p: Pick<Place, 'name' | 'urdu'>, z: number, color = '#0b5a3a', x = L - 4.4): void {
  board(k, x, z, 4.8, 1.9, 1.5, (g) => {
    panel(g, 0, 0, 768, 304, color);
    g.textAlign = 'center';
    fit(g, p.urdu, 384, 98, 660, 66, URDU);
    fit(g, p.name, 384, 218, 680, 76, LATIN);
  });
}
export function speedSign(k: Kit, z: number, text: string, warn = false): void {
  board(k, L - 2.6, z, warn ? 1.5 : 1.3, warn ? 1.5 : 1.3, 1.9, (g) => {
    g.fillStyle = warn ? '#f2c21a' : '#ffffff';
    g.fillRect(0, 0, 256, 256);
    if (warn) {
      g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeRect(12, 12, 232, 232);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      text.split('\n').forEach((l, i, a) => fit(g, l, 128, 128 + (i - (a.length - 1) / 2) * 62, 200, 56, LATIN, 800));
      return;
    }
    g.lineWidth = 34; g.strokeStyle = '#c8161d';
    g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, 128, 134, 160, 100, LATIN, 800);
  }, 256);
}

/** Yellow and black arrow boards round the outside of a sharp bend. */
function chevrons(k: Kit, from: number, to: number, right: boolean): void {
  const tiles: Tile[] = [];
  for (let s = from; s <= to; s += 14) {
    const x = right ? L - 0.9 : R + 0.9;
    tiles.push({ i: 0, w: 0.95, h: 1.15, x, y: 1.15, z: -s });
    k.metal.push(cylinder(0.05, 0.05, 1.3, x, 0, -s - 0.06, STEEL, 6), box(0.93, 1.13, 0.03, x, 1.16, -s - 0.04, STEEL));
  }
  k.sheet(1, 1, 128, 160, (g) => {
    g.fillStyle = '#f2c21a'; g.fillRect(0, 0, 128, 160);
    g.fillStyle = '#111';
    g.beginPath();
    for (const [x, y] of [[26, 14], [70, 14], [108, 80], [70, 146], [26, 146], [64, 80]]) g.lineTo(right ? x : 128 - x, y);
    g.fill();
  }, tiles);
}

// ---- road structures ----------------------------------------------------------

/** A side road crossing over the motorway on concrete piers, with grassy ramps up to it. */
function overpass(k: Kit, z: number, wide = 9): void {
  const y = 6.1;
  const x0 = L - 13;
  const x1 = R + 13;
  const mid = (x0 + x1) / 2;
  k.stone.push(box(x1 - x0, 0.35, wide, mid, y + 1, z, CONCRETE));
  for (let i = 0; i < 5; i++) k.stone.push(box(x1 - x0, 1, 0.55, mid, y, z + (i - 2) * (wide / 5), 0xa39e93));
  for (const o of [-1, 1]) {
    k.stone.push(box(x1 - x0, 0.95, 0.25, mid, y + 1.35, z + (o * wide) / 2, PALE));
    k.metal.push(box(x1 - x0, 0.07, 0.07, mid, y + 2.6, z + (o * wide) / 2, STEEL));
    for (let x = x0; x <= x1; x += 2.6) k.metal.push(box(0.06, 0.45, 0.06, x, y + 2.25, z + (o * wide) / 2, STEEL));
  }
  for (const x of [L - 2.6, MIDDLE, R + 2.6]) {
    k.stone.push(box(1.1, 0.8, wide * 0.94, x, y - 0.8, z, 0xa8a398));
    for (const o of [-0.32, 0.32]) k.stone.push(drum(0.42, 0.42, y - 0.4, x, -0.4, z + o * wide, CONCRETE));
  }
  for (const side of [-1, 1]) {
    const from = side < 0 ? x0 : x1;
    // sloping ramp, falling away over 75 m
    const g = new Geometry();
    const p: number[] = [];
    const far = from + side * 75;
    const t = wide / 2;
    const b = wide / 2 + 9;
    const quad = (a: number[], bb: number[], cc: number[], d: number[]) => p.push(...a, ...bb, ...cc, ...a, ...cc, ...d);
    const top = y + 1.3;
    const [a1, a2, b1, b2] = [[from, top, z - t], [from, top, z + t], [far, -1, z - t], [far, -1, z + t]];
    const [c1, c2] = [[from - side * 5, -1.6, z - b], [from - side * 5, -1.6, z + b]];
    const order = (q: number[][]) => (side < 0 ? q : [q[3], q[2], q[1], q[0]]) as [number[], number[], number[], number[]];
    quad(...order([a1, a2, b2, b1].reverse()));
    quad(...order([a2, c2, [far, -1.6, z + t], b2].reverse()));
    quad(...order([a1, b1, [far, -1.6, z - t], c1].reverse()));
    quad(...order([a1, c1, c2, a2].reverse()));
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    const n = p.length / 3;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set(i < 6 ? [0.08, 0.08, 0.085] : [0.17, 0.2, 0.075], i * 3);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    k.stone.push(g);
  }
}

/** Roads leaving and joining on both sides, each with its little toll booth, meeting the bridge's ramps in the fields. */
function slipRoads(k: Kit): void {
  const strip = (points: [number, number, number][], half: number, color: number) => {
    const pos: number[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const side = (q: number, sign: number): number[] => {
        const [f, t] = [points[Math.max(0, q - 1)], points[Math.min(points.length - 1, q + 1)]];
        const l = Math.hypot(t[0] - f[0], t[2] - f[2]);
        const c = points[q];
        return [c[0] + (sign * half * -(t[2] - f[2])) / l, c[1], c[2] + (sign * half * (t[0] - f[0])) / l];
      };
      const [al, ar, bl, br] = [side(i, -1), side(i, 1), side(i + 1, -1), side(i + 1, 1)];
      const up = (ar[2] - al[2]) * (br[0] - al[0]) - (ar[0] - al[0]) * (br[2] - al[2]) > 0;
      pos.push(...(up ? [...al, ...ar, ...br, ...al, ...br, ...bl] : [...al, ...br, ...ar, ...al, ...bl, ...br]));
    }
    const g = new Geometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    k.stone.push(join1(g, color));
  };
  for (const side of [-1, 1]) for (const way of [-1, 1]) {
    const line: [number, number, number][] = [];
    for (let a = 172; a >= 4; a -= 6) {
      const d = slipAt(a);
      line.push([side < 0 ? L - d : R + d, -0.02 - 1.1 * ramp(2.4, 9, d), way * a]);
    }
    strip(line, 3.1, 0x4a4a4c);
    for (const o of [-1, 1]) strip(line.map(([x, y, z]) => [x + o * 2.75, y + 0.02, z] as [number, number, number]), 0.07, 0xf0f0ea);
    const [bx, , bz] = line[Math.floor(line.length * 0.68)];
    k.stone.push(box(9.5, 0.7, 7, bx, 4.2, bz, 0xf4f3ee), box(9.7, 0.3, 7.2, bx, 4.35, bz, 0x0b5a3a), box(1.3, 2.5, 2, bx + 4, -1.1, bz, PALE), box(1.3, 2.5, 2, bx - 4, -1.1, bz, PALE));
    for (const o of [-4, 4]) k.metal.push(cylinder(0.14, 0.14, 5.4, bx + o, -1.2, bz + 2, STEEL, 8), cylinder(0.14, 0.14, 5.4, bx + o, -1.2, bz - 2, STEEL, 8));
  }
}

/** A canal or stream passing under the road */
function waterway(k: Kit): void {
  k.add(new PlaneGeometry(1500, 21, 1, 3).rotateX(-Math.PI / 2).translate(MIDDLE, -2.5, 0), k.use.water);
  for (const x of [L - 0.15, R + 0.15]) {
    k.stone.push(box(0.5, 3.4, 27, x, -3.4, 0, 0x9e998e), box(0.36, 0.9, 27, x, 0, 0, PALE));
    for (let i = -3; i <= 3; i++) k.stone.push(box(0.4, 0.92, 0.9, x, 0.005, i * 4, 0xe2a91c));
  }
}

/** Sheds with saw-tooth or curved roofs, chimneys, water towers */
function factories(k: Kit, seed: number, n: number): void {
  const paint = [0xc9d2d6, 0xb9c4b4, 0xd8cfb8, 0x9fb2c0, 0xcdb7a0];
  for (let i = 0; i < n * 2; i++) {
    const side = i % 2 ? 1 : -1;
    const h = (j: number) => hash(seed + i, j);
    const x = (side < 0 ? L : R) + side * (72 + h(1) * 46);
    const z = 110 - Math.floor(i / 2) * 72 - h(2) * 18;
    const [w, l, tall] = [34 + h(3) * 16, 42 + h(4) * 12, 7 + h(5) * 4];
    k.stone.push(box(w, tall, l, x, -1.3, z, paint[(seed + i) % 5]), box(w * 1.01, 1, l * 1.01, x, -1.3, z, 0x8a8f90));
    if (h(6) < 0.6) for (let r = 0; r < 5; r++) k.stone.push(box(w, 2.6, l / 5.4, x, tall - 1.3, z - l / 2 + (r + 0.5) * (l / 5), 0x8f9ba1, 1, 0.12));
    else k.stone.push(box(w * 1.03, 2.8, l * 1.02, x, tall - 1.3, z, 0x7f8b92, 0.25, 1));
    k.stone.push(box(0.2, 4.4, 6, x - side * (w / 2 + 0.05), -1.2, z - 8, 0x3d5f7a), box(0.2, 4.4, 6, x - side * (w / 2 + 0.05), -1.2, z + 10, 0x3d5f7a));
    if (h(7) < 0.45) {
      const cx = x + side * (w / 2 + 6);
      k.stone.push(drum(1, 1.8, 34, cx, -1, z, 0xb9785c, 12));
      for (const y of [24, 29]) k.stone.push(drum(1.42, 1.5, 2, cx, y, z, 0xf0ebe0, 12));
    } else if (h(7) < 0.75) {
      const cx = x - side * (w / 2 + 5);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.metal.push(cylinder(0.12, 0.14, 13, cx + a * 1.5, -1.2, z + b * 1.5, STEEL, 6));
      k.stone.push(drum(2.7, 2.7, 3.2, cx, 11.6, z, 0x4a7fa8, 14));
    }
    k.stone.push(box(0.25, 2.2, l + 16, x - side * (w / 2 + 11), -1.3, z, 0xc7bfae)); // boundary wall
  }
}

/** Grand entrance and first rows of houses of a housing scheme */
function societyGate(k: Kit, title: string, urdu: string, seed: number, cranes = false): void {
  const x = R + 60;
  const y = -1.3;
  k.stone.push(box(56, 0.12, 9, x + 8, y, 0, 0x4d4d4f));
  for (const z of [-9, 9]) k.stone.push(box(4.6, 15, 4.6, x, y, z, 0xe9e1cf), box(5.4, 0.8, 5.4, x, y + 15, z, 0xb99a5c), onion(1.7, x, y + 15.8, z, 0xf4f1e8), box(4.7, 0.5, 4.7, x, y + 5, z, 0xb99a5c));
  k.stone.push(box(3, 3.6, 22, x, y + 10.4, 0, 0xe9e1cf), box(3.2, 0.5, 23, x, y + 14, 0, 0xb99a5c));
  k.picture(pictureOf(1024, 190, (g) => {
    g.fillStyle = '#14432f'; g.fillRect(0, 0, 1024, 190); g.fillStyle = '#f1dfae'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, title, 512, 138, 960, 74, LATIN, 800); fit(g, urdu, 512, 50, 900, 58, URDU);
  }), 17, 3.1, 0, 0, 0, 0).geometry.rotateY(-Math.PI / 2).translate(x - 1.65, y + 10.7, 0);
  const paint = [0xf0ece2, 0xd9cbb0, 0xe4ddd0, 0xc9b7a0];
  for (let i = 0; i < 26; i++) {
    const h = (j: number) => hash(seed * 31 + i, j);
    const bx = x + 34 + Math.floor(i / 2) % 4 * 21 + h(1) * 3;
    const bz = (i % 2 ? 1 : -1) * (17 + Math.floor(i / 8) * 22);
    const [w, t] = [12 + h(2) * 3, 6.4 + (h(3) < 0.3 ? 3.2 : 0)];
    k.stone.push(box(w, t, 13, bx, y, bz, paint[i % 4]), box(w * 1.06, 0.3, 13.8, bx, y + t, bz, 0xb9ad98), box(w * 0.4, 2.4, 4, bx, y + t + 0.3, bz, paint[(i + 1) % 4]));
    k.glass.push(box(0.12, 1.5, 3.4, bx - w / 2 - 0.05, y + 1, bz - 2.6, 0), box(0.12, 1.5, 3.4, bx - w / 2 - 0.05, y + 4.2, bz + 2.4, 0));
  }
  if (cranes) for (const [cx, cz, tall] of [[x + 95, -70, 46], [x + 70, 78, 38]]) {
    k.stone.push(box(18, tall * 0.55, 16, cx + 14, y, cz, 0xbab4a8));
    for (let f = 3; f < tall * 0.55; f += 3.4) k.stone.push(box(18.6, 0.35, 16.6, cx + 14, y + f, cz, 0x8e897e));
    k.metal.push(box(1.3, tall, 1.3, cx, y, cz, 0xe0a81c), box(38, 1, 1, cx + 9, y + tall, cz, 0xe0a81c), box(3, 1.8, 1.6, cx - 8, y + tall - 1.6, cz, 0x6b7074), cylinder(0.04, 0.04, 16, cx + 22, y + tall - 16, cz, 0x333333, 4));
    k.metal.push(bar([cx, y + tall + 5, cz], [cx + 26, y + tall + 1, cz], 0.07, 0.07, 0xe0a81c, 4), bar([cx, y + tall + 5, cz], [cx - 9, y + tall + 1, cz], 0.07, 0.07, 0xe0a81c, 4), box(0.6, 5, 0.6, cx, y + tall, cz, 0xe0a81c));
  }
}

/** A single-engined delta-canard jet of the JF-17 kind, nose towards -z. */
function fighter(k: Kit, x: number, y: number, z: number, turn: number, wheels: boolean, grey = 0x8f999f): void {
  const parts: BufferGeometry[] = [];
  parts.push(lathe([[0.001, 0], [0.12, 0.5], [0.42, 1.9], [0.62, 3.6], [0.74, 6.5], [0.78, 10], [0.62, 13.2], [0.5, 14]], 0, 0, 0, grey, 14).rotateX(Math.PI / 2).translate(0, 0, -7));
  parts.push(ball(0.5, 0, 0.55, -3, 0x1c2a33, 0.9).scale(1, 1, 1).translate(0, 0, 0), box(1.9, 0.7, 3.4, 0, -0.45, -0.6, grey));
  const plate = (pts: [number, number, number][], t: number) => {
    const a = pts.map(([px, py, pz]) => [px, py + t, pz]);
    const b = pts.map(([px, py, pz]) => [px, py - t, pz]);
    const f = (q: number[][]) => [...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]];
    const g = new Geometry();
    const both = [...f(a), ...f([...a].reverse()), ...f(b), ...f([...b].reverse())];
    g.setAttribute('position', new Float32BufferAttribute(both, 3));
    g.computeVertexNormals();
    return join1(g, grey);
  };
  for (const o of [-1, 1]) parts.push(plate([[o * 0.5, 0, -1.5], [o * 4.6, 0, 3], [o * 4.6, 0, 4.3], [o * 0.5, 0, 4.4]], 0.05), plate([[o * 0.5, 0, 5], [o * 2.4, 0, 6.6], [o * 2.4, 0, 7.4], [o * 0.5, 0, 7]], 0.04), cylinder(0.08, 0.08, 2.8, 0, 0, 0, 0xe8ebec, 6).rotateX(Math.PI / 2).translate(o * 4.65, 0, 2));
  parts.push(plate([[0, 0, 0], [2.7, 0, 2.6], [2.7, 0, 3.9], [0, 0, 3.6]], 0.05).rotateZ(Math.PI / 2).translate(0, 0.6, 3.4));
  parts.push(box(0.14, 0.7, 0.9, 0, 2.2, 6, 0x0b5a3a));
  if (wheels) for (const [a, c] of [[0, -4], [-1, 1.8], [1, 1.8]]) parts.push(cylinder(0.06, 0.06, 1.3, a, -1.75, c, 0xdadada, 6), cylinder(0.3, 0.3, 0.2, 0, 0, 0, 0x161616, 10).rotateZ(Math.PI / 2).translate(a + 0.1, -1.55, c));
  for (const g of parts) k.metal.push(g.rotateY(turn).translate(x, y, z));
}
/** The stretch where the air force practises landing on the motorway: markings, parked jets, and two coming over. */
function airstrip(k: Kit): (s: number, time: number) => void {
  const middle = (RUNWAY.from + RUNWAY.to) / 2;
  const Z = (s: number) => middle - s;
  for (const [s, dir] of [[RUNWAY.from + 40, 1], [RUNWAY.to - 40, -1]]) {
    for (let i = 0; i < 10; i++) k.stone.push(box(0.75, 0.02, 24, -5 + i * 1.12, -0.005, Z(s + dir * 6), 0xe9e9e2));
    for (let i = 0; i < 10; i++) k.stone.push(box(0.75, 0.02, 24, 9.4 + i * 1.12, -0.005, Z(s + dir * 6), 0xe9e9e2));
  }
  for (const s of [RUNWAY.from + 230, RUNWAY.to - 230]) for (const x of [-3.6, 3.6]) k.stone.push(box(1.5, 0.02, 30, x, -0.005, Z(s), 0xe9e9e2));
  const pz = Z(RUNWAY.from + 470);
  const px = L - 32;
  k.stone.push(box(62, 0.07, 112, px, -0.09, pz, 0x77787a));
  for (let i = 0; i < 3; i++) {
    const z = pz + 34 - i * 30;
    fighter(k, L - 26, 1.85, z, -Math.PI / 2 - 0.35, true, [0x8f999f, 0x9aa3a5, 0x7d8a80][i]);
    // sun shelter behind each one
    k.stone.push(box(17, 0.25, 15, L - 47, 6, z, 0x6b7a4f, 0.92, 1));
    for (const [a, b] of [[-8, -7], [8, -7], [8, 7], [-8, 7]]) k.metal.push(cylinder(0.1, 0.1, 6, L - 47 + a, -0.1, z + b, STEEL, 6));
  }
  k.stone.push(box(2.3, 2.3, 7, L - 12, 0.5, pz + 47, 0x5b6b3f), box(2.2, 1.9, 1.9, L - 12, 0.5, pz + 41, 0x4f5e37)); // fuel bowser
  for (const [a, b] of [[-1, -2], [1, -2], [-1, 2], [1, 2]]) k.stone.push(cylinder(0.5, 0.5, 0.35, 0, 0, 0, 0x161616, 10).rotateZ(Math.PI / 2).translate(L - 12 + a, 0.45, pz + 46 + b * 1.5));
  k.metal.push(cylinder(0.07, 0.09, 7, L - 8, -0.1, pz - 50, STEEL, 6));
  k.stone.push(bar([L - 8, 6.8, pz - 50], [L - 5.2, 6.3, pz - 50.8], 0.42, 0.2, 0xe2681c, 8));
  mast(k, L - 58, pz + 52); mast(k, L - 58, pz - 52);

  const flight = new Kit(k.use);
  fighter(flight, 0, 0, 0, 0, false);
  fighter(flight, -16, 2, 20, 0, false, 0x9aa3a5);
  const jets = flight.finish();
  k.group.add(jets);
  const disposeOwn = k.dispose.bind(k);
  k.dispose = () => { flight.dispose(); disposeOwn(); };
  return (s) => {
    // From behind you, low over the road, then climbing away, always at about twice your speed
    const t = (s - (RUNWAY.from + 130)) / 260;
    jets.visible = t > -0.6 && t < 1.6;
    const far = s - 60 + (s - (RUNWAY.from + 130)) * 1.15;
    jets.position.set(4, 17 + Math.max(0, t) ** 2 * 45, Z(far));
    jets.rotation.set(0.05 + Math.max(0, Math.min(1, t)) * 0.16, 0, -0.06);
  };
}

/** Rice fields standing in water, divided by low earth banks */
function paddies(k: Kit, only: number): void {
  for (const side of [only]) {
    const X = (d: number) => (side < 0 ? L - d : R + d);
    k.add(new PlaneGeometry(108, 166, 1, 8).rotateX(-Math.PI / 2).translate(X(78), -1.42, 0), k.use.lake);
    for (const d of [26, 52, 78, 104, 130]) k.stone.push(box(0.7, 0.6, 168, X(d), -1.8, 0, 0x6f6040, 0.6, 1));
    for (const z of [-83, -42, 0, 42, 83]) k.stone.push(box(106, 0.6, 0.7, X(78), -1.8, z, 0x6f6040, 1, 0.6));
    // young rice in rows, and people planting it
    for (let d = 27.5; d < 129; d += d < 60 ? 1.1 : 2.6) for (let z = -80; z < 70; z += 20.6) {
      const plot = Math.floor((d - 26) / 26) * 7 + Math.floor((z + 84) / 41.5);
      if (Math.abs((d - 26) % 26) < 1 || hash(plot + side * 40, 8) < 0.22) continue; // not planted yet
      k.stone.push(box(d < 60 ? 0.26 : 0.8, 0.5, 19.4, X(d), -1.5, z + 9, hash(plot, 9) < 0.5 ? 0x6fa032 : 0x5b8c2a, 0.3, 1));
    }
    for (let i = 0; i < 5; i++) {
      const [x, z] = [X(33 + i * 3.4 + hash(i, 5) * 2), 22 + hash(i, 6) * 14 + (side > 0 ? -50 : 0)];
      const cloth = [0xb3345a, 0xd8a820, 0x2f74b0, 0xe8e4d8, 0x7a3f8f][i];
      k.stone.push(bar([x, -1.6, z], [x, -0.75, z], 0.12, 0.16, cloth, 6), bar([x, -0.75, z], [x + 0.55, -0.6, z], 0.2, 0.17, cloth, 6), ball(0.15, x + 0.72, -0.62, z, 0x8a5a3c));
    }
  }
}
/** Steel grain silos beside a rice mill */
function grainStores(k: Kit, x: number): void {
  for (let i = 0; i < 6; i++) {
    const [sx, sz] = [x + (i % 2) * 11, -Math.floor(i / 2) * 11];
    k.metal.push(cylinder(4.6, 4.6, 14, sx, -1.4, sz, 0xc3c9cc, 18), cylinder(0.5, 4.7, 2.8, sx, 12.6, sz, 0xaab1b5, 18));
    for (let y = 1; y < 12; y += 3.3) k.metal.push(cylinder(4.68, 4.68, 0.18, sx, y, sz, 0x9aa1a6, 18));
  }
  k.metal.push(box(1.4, 21, 1.4, x + 5.5, -1.4, 7.5, 0xa9b0b4), box(1.2, 0.8, 34, x + 5.5, 18, -10, 0xa9b0b4));
  k.stone.push(box(24, 8, 17, x + 5, -1.4, 24, 0xd8cfb8), box(25, 2.6, 18, x + 5, 6.6, 24, 0x9c4a36, 1, 0.2));
}

/** Bhera, on the old road to India: narrow brick houses round Sher Shah Suri's mosque of 1540 */
function bheraTown(k: Kit): void {
  const mx = R + 92;
  k.stone.push(box(44, 2.4, 38, mx, -1.4, 0, 0xa9785a));
  mosque(k, mx, 1, -4, 1.9, 0xb86f4e, 0xf0ebe0);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.stone.push(drum(1.6, 1.8, 8, mx + a * 21, 1, b * 18, 0xb86f4e, 8), onion(1.5, mx + a * 21, 9, b * 18, 0xf0ebe0));
  const brick = [0xa8654a, 0xb87a5a, 0x9c5f48, 0xc79a78, 0xd2b592];
  for (let i = 0; i < 60; i++) {
    const h = (j: number) => hash(i + 70, j);
    const left = i % 5 === 0;
    const d = 62 + h(1) * 105;
    const z = 95 - h(2) * 190;
    if (!left && Math.abs(d - 92) < 32 && Math.abs(z) < 29) continue;
    const x = left ? L - d - 20 : R + d;
    const [w, t, l] = [7 + h(3) * 4, 5 + h(4) ** 2 * 7, 7 + h(5) * 5];
    k.stone.push(box(w, t, l, x, -1.4, z, brick[i % 5]), box(w * 1.05, 0.3, l * 1.05, x, t - 1.4, z, 0xd9c8a8), box(w * 0.45, 2.4, l * 0.5, x, t - 1.1, z, brick[(i + 2) % 5]));
    const face = x + (left ? 1 : -1) * (w / 2 + 0.03);
    for (let f = 1.2; f < t - 1.5; f += 3) for (const o of [-0.28, 0.28]) k.stone.push(box(0.12, 1.4, 0.9, face, f - 0.8, z + o * l, 0x2f5f4a));
  }
}

/** The Khushab line on its bridge over the road, with a green Pakistan Railways train crossing */
function trainLine(k: Kit): (s: number, time: number) => void {
  const y = 6.6;
  for (const x of [L - 3, MIDDLE, R + 3]) k.stone.push(box(1.6, y + 1, 6.4, x, -1.4, 0, 0xa8a398));
  for (const o of [-2.6, 2.6]) {
    k.metal.push(box(R - L + 8, 0.35, 0.35, MIDDLE, y - 0.4, o, 0x6b3f2a), box(R - L + 8, 0.3, 0.3, MIDDLE, y + 2.4, o, 0x6b3f2a));
    for (let i = 0; i < 12; i++) { const a = L - 4 + i * 3.35; k.metal.push(bar([a, i % 2 ? y - 0.2 : y + 2.5, o], [a + 3.35, i % 2 ? y + 2.5 : y - 0.2, o], 0.11, 0.11, 0x6b3f2a, 4)); }
  }
  k.stone.push(box(R - L + 8, 0.5, 5.4, MIDDLE, y - 0.75, 0, 0x5a5550));
  // embankment falling away on both sides
  for (const side of [-1, 1]) for (let i = 0; i < 40; i++) {
    const x = (side < 0 ? L - 4 : R + 4) + side * (i * 8 + 4);
    for (let j = 0; j < 3; j++) { // scrub, sitting on the slope: it drops 0.9 m for every metre out
      const out = 5 + hash(i * 3 + j, 62 + side) * 6.5;
      if (hash(i * 3 + j, 60 + side) < 0.75) k.stone.push(ball(0.5 + hash(i * 3 + j, 61) * 0.9, x + (hash(i * 3 + j, 65) - 0.5) * 8, y - 0.45 - (out - 3) * 0.9, out, [0x6d6b3a, 0x747044, 0x5f6436][(i + j) % 3], 0.55));
    }
    const g = new Geometry();
    const [t, b, x0, x1] = [3, 12, x - 4, x + 4];
    const q = (a: number[], c: number[], d: number[], e: number[]) => [...a, ...c, ...d, ...a, ...d, ...e];
    g.setAttribute('position', new Float32BufferAttribute([
      ...q([x0, y - 0.3, t], [x1, y - 0.3, t], [x1, y - 0.3, -t], [x0, y - 0.3, -t]),
      ...q([x0, -1.8, b], [x1, -1.8, b], [x1, y - 0.3, t], [x0, y - 0.3, t]),
      ...q([x1, -1.8, -b], [x0, -1.8, -b], [x0, y - 0.3, -t], [x1, y - 0.3, -t]),
    ], 3));
    g.computeVertexNormals();
    k.stone.push(join1(g, [0x8a7a58, 0x7f7350, 0x86784f, 0x76704a, 0x90805e][Math.floor(hash(i, 64 + side) * 5)]));
    if (i === 0) k.stone.push(box(0.6, y + 1.2, 7, side < 0 ? L - 4 : R + 4, -1.6, 0, 0x9e998e));
  }
  for (const o of [-0.8, 0.8]) k.metal.push(box(640, 0.16, 0.09, MIDDLE, y - 0.26, o, 0x7a6f66));
  const cars = new Kit(k.use);
  for (let i = 0; i < 7; i++) {
    const x = i * 21;
    if (i === 0) {
      cars.stone.push(box(18, 3.1, 2.9, x, 1.1, 0, 0x1d5c3a), box(18.05, 0.5, 2.95, x, 2, 0, 0xe2b22a), box(3, 0.9, 2.7, x - 5.4, 4.2, 0, 0x1d5c3a));
      cars.glass.push(box(0.1, 1, 2.2, x - 9.02, 2.9, 0, 0));
    } else {
      cars.stone.push(box(19.6, 3.1, 2.9, x, 1.1, 0, 0x2f7f55), box(19.65, 0.55, 2.95, x, 3.5, 0, 0xe8dcb4), box(19.4, 0.35, 2.5, x, 4.2, 0, 0xbfc4c6));
      cars.glass.push(box(16.5, 0.85, 2.98, x, 2.35, 0, 0));
    }
    for (const o of [-6.5, 6.5]) cars.stone.push(box(3, 0.9, 2.2, x + o, 0.2, 0, 0x26282a));
  }
  const train = cars.finish();
  k.group.add(train);
  const disposeOwn = k.dispose.bind(k);
  k.dispose = () => { cars.dispose(); disposeOwn(); };
  return (_, time) => { train.position.set(300 - ((time * 15) % 760), y - 0.25, 0); };
}

/** Tall floodlight mast */
export function mast(k: Kit, x: number, z: number): void {
  k.metal.push(cylinder(0.12, 0.3, 22, x, 0, z, STEEL, 10), drum(1.3, 1.3, 0.25, x, 21.6, z, 0x6b7074, 12));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; k.metal.push(box(0.6, 0.35, 0.5, x + Math.cos(a) * 1.5, 21.3, z + Math.sin(a) * 1.5, 0xdfe5ea)); }
}

/** Water, parapets, lamp posts and a few boats for one river. */
export function riverCrossing(k: Kit, from: number, to: number, lamps: boolean, L0 = L, R0 = R, middle: number | null = MIDDLE): void {
  const lampX = middle ?? L0 - 0.15;
  const len = to - from;
  const plane = new PlaneGeometry(1500, len + 20, 1, 8).rotateX(-Math.PI / 2).translate((L0 + R0) / 2, -6.3, 0);
  k.add(plane, k.use.water);
  for (const x of [L0 - 0.15, R0 + 0.15]) {
    k.stone.push(box(0.5, 1.5, len + 24, x, -1.4, 0, 0x9e998e));
    k.stone.push(box(0.36, 0.9, len + 24, x, 0, 0, PALE));
    k.metal.push(box(0.1, 0.1, len + 24, x, 1.25, 0, STEEL));
    for (let z = -len / 2; z <= len / 2; z += 3) k.metal.push(box(0.09, 0.45, 0.09, x, 0.85, z, STEEL));
  }
  if (middle !== null) k.stone.push(box(0.4, 0.95, len + 24, middle, 0, 0, PALE));
  if (lamps) {
    for (let z = -len / 2 + 15; z < len / 2; z += 34) {
      k.metal.push(cylinder(0.08, 0.13, 9.5, lampX, 0.9, z, STEEL, 8));
      for (const o of middle === null ? [1] : [-1, 1]) k.metal.push(bar([lampX, 10.2, z], [lampX + o * 2.2, 10.7, z], 0.06, 0.05, STEEL, 6), box(0.9, 0.12, 0.35, lampX + o * 2.5, 10.62, z, 0xdfe5ea));
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 ? 1 : -1) * (48 + hash(i, 3) * 90);
    const z = (hash(i, 4) - 0.5) * len * 0.45;
    const hull = lathe([[0.001, -0.35], [0.7, -0.2], [0.95, 0.35]], 0, 0, 0, 0x5b3d25, 12).scale(1, 1, 3.6).rotateY(hash(i, 6) * 3).translate(x, -6.1, z);
    k.stone.push(hull, box(0.8, 0.8, 1.2, x, -5.9, z, [0x2f6f9f, 0xb5402f, 0x2f7f55, 0xd8a820][i]));
  }
}

/** Deck beams, crossheads and tall double piers under the bridge below Kallar Kahar. */
function viaduct(k: Kit): void {
  const half = (VIADUCT.to - VIADUCT.from) / 2 + 6;
  for (let z = -half; z < half; z += 5) {
    for (const x of [L + 0.1, R - 0.1]) {
      k.stone.push(box(0.5, 1.9, 5.05, x, -2, z + 2.5, 0xa8a398));
      k.stone.push(box(0.34, 0.5, 5.05, x, 0, z + 2.5, 0xe2a91c), box(0.36, 0.5, 1.1, x, 0.005, z + 0.8, 0x1d1c1a), box(0.36, 0.5, 1.1, x, 0.005, z + 3.3, 0x1d1c1a));
      k.metal.push(box(0.1, 0.1, 5.05, x, 0.95, z + 2.5, STEEL), box(0.08, 0.5, 0.08, x, 0.5, z + 2.5, STEEL));
    }
    for (const x of [L + 5, 3, 11, R - 5]) k.stone.push(box(0.8, 1.7, 5.05, x, -2.1, z + 2.5, 0x8e897e));
    k.stone.push(box(R - L, 0.3, 5.05, (L + R) / 2, -0.42, z + 2.5, 0x8e897e));
  }
  for (let z = -half + 16; z < half - 8; z += 27) {
    k.stone.push(box(R - L - 1, 1.8, 2.6, (L + R) / 2, -3.9, z, 0xb0aba0));
    for (const x of [L + 5, R - 5]) k.stone.push(box(3.4, 46, 2.2, x, -49.5, z, 0xb4afa4), box(3.9, 1, 2.7, x, -4.8, z, 0xa39e93));
  }
}

// ---- buildings ------------------------------------------------------------------

export function mosque(k: Kit, x: number, y: number, z: number, size: number, body = PALE, domes = 0xf4f1e8): void {
  const w = 14 * size;
  k.stone.push(box(w, 5 * size, 9 * size, x, y, z, body), box(w * 1.04, 0.5 * size, 9.5 * size, x, y + 5 * size, z, domes));
  for (const o of [-1, 0, 1]) {
    const r = (o ? 1.5 : 2.3) * size;
    k.stone.push(drum(r * 0.9, r * 0.9, 0.9 * size, x + o * 4.4 * size, y + 5.4 * size, z, body), onion(r, x + o * 4.4 * size, y + 6.2 * size, z, domes));
    k.stone.push(box(2.5 * size, 3.4 * size, 0.15, x + o * 4.2 * size, y + 0.3, z + 4.52 * size, 0x4d5a52));
  }
  minaret(k, x - w * 0.56, y, z + 4 * size, 15 * size, 0.85 * size, body, domes);
  minaret(k, x + w * 0.56, y, z + 4 * size, 15 * size, 0.85 * size, body, domes);
}
export function minaret(k: Kit, x: number, y: number, z: number, h: number, r: number, body: number, top: number): void {
  k.stone.push(drum(r * 0.72, r, h, x, y, z, body, 10));
  for (const f of [0.45, 0.82]) k.stone.push(drum(r * 1.35, r * 1.0, h * 0.03, x, y + h * f, z, top, 10));
  k.stone.push(drum(r * 1.2, r * 0.8, h * 0.03, x, y + h, z, top, 10), onion(r * 0.85, x, y + h * 1.03, z, top));
}
/** Flat-roofed block of the kind that lines every Pakistani town. */
export function block(k: Kit, x: number, z: number, w: number, h: number, l: number, color: number): void {
  k.stone.push(box(w, h, l, x, -1.2, z, color), box(w * 0.4, 2.4, l * 0.4, x + w * 0.1, h - 1.2, z, color), drum(0.8, 0.8, 1.4, x - w * 0.25, h - 1.2, z, 0x2a5fa8, 10));
  for (let f = 1.4; f < h - 1.6; f += 3.2) {
    k.glass.push(box(w * 0.86, 1.3, 0.12, x, f - 0.6, z + l / 2, 0));
    k.stone.push(box(w * 1.03, 0.18, l * 1.03, x, f + 1.4, z, 0xcac3b4));
  }
}
function lahore(k: Kit): void {
  // Minar-e-Pakistan: flower base, ribbed shaft, small dome
  const x = R + 78;
  const z = -150;
  k.stone.push(drum(26, 27, 1.6, x, -1.4, z, 0xc9b79a, 5), drum(19, 20, 1.4, x, 0.2, z, 0xd9cdb6, 5), drum(13, 14, 1.4, x, 1.6, z, 0xe6dfd0, 24));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const petal = lathe([[0.001, 0], [2.1, 1.6], [2.5, 4.4], [1.7, 7.6], [0.001, 9.6]], 0, 0, 0, 0xf2efe6, 8).scale(1, 1, 0.3).rotateX(-0.42).translate(0, 3, 6.4).rotateY(a).translate(x, 0, z);
    k.stone.push(petal);
  }
  k.stone.push(lathe([[5.2, 0], [4, 5], [3.3, 14], [2.8, 30], [2.4, 47], [2.6, 50], [3.7, 51], [3.7, 52.4], [2.2, 52.6], [2, 57], [2.6, 57.4], [2.6, 58.2], [1.6, 58.4]], x, 3, z, 0xefeadd, 20));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.stone.push(bar([x + Math.cos(a) * 3.5, 14, z + Math.sin(a) * 3.5], [x + Math.cos(a) * 2.5, 50, z + Math.sin(a) * 2.5], 0.28, 0.2, 0xdad3c2, 5)); }
  k.stone.push(ball(1.7, x, 61.6, z, 0xf6f3ea), cylinder(0.05, 0.12, 5, x, 63, z, 0xc9a24a));

  // Badshahi Mosque
  const bx = L - 128;
  const bz = -240;
  const red = 0xa8523a;
  k.stone.push(box(86, 3, 74, bx, -1.4, bz, 0x96503c), box(70, 14, 16, bx, 1.6, bz - 20, red), box(20, 20, 3, bx, 1.6, bz - 11.5, red), box(72, 1.2, 17.5, bx, 15.4, bz - 20, 0xe9e2d4));
  k.stone.push(box(11, 14, 0.4, bx, 1.6, bz - 9.9, 0x5a2a20));
  for (const o of [-1, 1]) for (let i = 0; i < 3; i++) k.stone.push(box(5, 9, 0.3, bx + o * (14.5 + i * 7.4), 1.6, bz - 11.9, 0x6a3226));
  for (const [o, r] of [[-1, 6], [0, 8.2], [1, 6]]) k.stone.push(drum(r * 0.9, r * 0.92, 4, bx + o * 21, 16.4, bz - 20, 0xf2efe8), onion(r, bx + o * 21, 20.2, bz - 20, 0xf7f5ef));
  for (const ox of [-1, 1]) for (const oz of [-1, 1]) {
    const [mx, mz] = [bx + ox * 41, bz + oz * 35];
    k.stone.push(drum(2.5, 3.6, 44, mx, 0, mz, red, 8), drum(3.6, 3, 1, mx, 16, mz, 0xe9e2d4, 8), drum(3.4, 2.7, 1, mx, 31, mz, 0xe9e2d4, 8), drum(3.6, 2.5, 1.2, mx, 44, mz, 0xe9e2d4, 8));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; k.stone.push(box(0.4, 4.4, 0.4, mx + Math.cos(a) * 2.1, 45, mz + Math.sin(a) * 2.1, red)); }
    k.stone.push(onion(2.5, mx, 49.4, mz, 0xf7f5ef));
  }
  // The city's edge
  const paint = [0xcdbfa6, 0xb98f73, 0xd9d2c2, 0xa8745a, 0xc2b8a5];
  for (let i = 0; i < 34; i++) {
    const left = i % 2 === 0;
    const h = 5 + hash(i, 1) ** 2 * 19;
    const d = 52 + hash(i, 2) * 70;
    const zz = 60 - i * 13 + hash(i, 3) * 10;
    if (left ? zz < -165 && zz > -300 && d > 50 : zz < -100 && zz > -200) continue;
    block(k, left ? L - d : R + d, zz, 9 + hash(i, 4) * 8, h, 9 + hash(i, 5) * 8, paint[i % 5]);
  }
}

function hiranMinar(k: Kit): void {
  const x = L - 58;
  const tan = 0xb79a78;
  k.stone.push(drum(8, 8.6, 3, x, -1.2, 0, tan, 8), lathe([[5.2, 0], [4.7, 13], [5.1, 13.3], [5.1, 14.2], [4.4, 14.4], [3.7, 27], [4.2, 27.4], [4.2, 28.6], [3.2, 28.7], [0.001, 28.8]], x, 1.8, 0, 0xc4a886, 24));
  // rows of square holes winding round it
  for (let row = 0; row < 14; row++) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.28 + row * 0.26;
    const y = 4 + row * 1.75;
    const r = y < 15 ? 5.25 - (y / 15) * 0.5 : 4.5 - ((y - 15) / 14) * 0.7;
    k.stone.push(box(0.36, 0.5, 0.36, x + Math.cos(a) * r, y, Math.sin(a) * r, 0x3f3022));
  }
  // the royal pool with its pavilion
  const px = L - 118;
  k.stone.push(box(74, 1.6, 74, px, -2, -34, 0xa9785a));
  k.add(new PlaneGeometry(68, 68).rotateX(-Math.PI / 2).translate(px, -0.32, -34), k.use.water);
  k.stone.push(box(15, 1, 15, px, -0.6, -34, 0xb98c6c), drum(5.6, 5.6, 5.2, px, 0.4, -34, 0xc79a78, 8), drum(6.6, 6.6, 0.5, px, 5.6, -34, tan, 8), drum(3.4, 3.4, 4, px, 6.1, -34, 0xc79a78, 8), drum(4, 4, 0.4, px, 10.1, -34, tan, 8));
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.28; k.stone.push(box(1.7, 3, 0.4, 0, 0, 5.2, 0x4d382a).rotateY(a).translate(px, 1, -34)); }
  for (let i = 0; i < 12; i++) for (const o of [-1, 1]) k.stone.push(box(0.35, 1.3, 0.35, px + 8 + i * 2.5, -0.5, -34 + o * 1.4, 0xb98c6c));
  k.stone.push(box(30, 0.4, 3.2, px + 21, -0.2, -34, 0xb98c6c));
}

function serviceArea(k: Kit, p: Place): void {
  for (const side of [-1, 1]) {
    const edge = side < 0 ? L : R;
    const X = (d: number) => edge + side * d;
    const n = side < 0 ? 0 : 50;
    k.stone.push(box(52, 0.07, 190, X(38), -0.07, 0, 0x57585a));
    for (const z of [-104, 104]) k.stone.push(box(22, 0.06, 13, X(8), -0.07, z * 0.86, 0x57585a).rotateY(0));
    for (let i = 0; i < 16; i++) k.stone.push(box(5, 0.02, 0.12, X(46), 0.01, -62 + i * 2.9, 0xf0f0ea));
    // petrol station
    const fx = X(26);
    k.stone.push(box(17, 0.9, 13, fx, 5.6, 52, 0xf4f3ee), box(17.2, 0.4, 13.2, fx, 5.75, 52, 0x0d7a46), box(17.2, 0.14, 13.2, fx, 6.2, 52, 0xf2b90f));
    for (const ox of [-5.5, 5.5]) for (const oz of [-3, 3]) {
      k.metal.push(cylinder(0.22, 0.22, 5.6, fx + ox, 0, 52 + oz, 0xe8eaec, 10));
      k.stone.push(box(2.4, 0.2, 1.2, fx + ox, 0, 52 + oz, PALE), box(0.8, 1.7, 0.55, fx + ox + 0.7, 0.2, 52 + oz, 0x0d7a46), box(0.82, 0.5, 0.57, fx + ox + 0.7, 1.2, 52 + oz, 0x202428));
    }
    // food court and shops
    k.stone.push(box(16, 5.6, 62, X(60), -0.1, -22, 0xd9cfbb), box(17, 0.6, 63, X(60), 5.5, -22, 0xb0573d), box(3, 0.25, 62, X(50.6), 3.7, -22, 0xb0573d));
    k.glass.push(box(0.2, 2.9, 56, X(51.9), 0.4, -22, 0));
    for (let i = 0; i < 9; i++) k.stone.push(box(0.35, 4, 0.35, X(49.4), 0, -51 + i * 7.2, PALE));
    const names = ['FOOD COURT', 'TUCK SHOP', 'CHAI', 'KARAHI', 'BAKERS'];
    names.forEach((t, i) => k.picture(pictureOf(512, 96, (g) => {
      g.fillStyle = ['#a31621', '#0d5c8c', '#7a4a17', '#1d6b3a', '#c46a10'][(i + n) % 5]; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, t, 256, 52, 470, 70, LATIN, 800);
    }), 8, 1.5, 0, 0, 0, 0).geometry.rotateY(side < 0 ? Math.PI / 2 : -Math.PI / 2).translate(X(51.7), 4.1, -46 + i * 12));
    mosque(k, X(62), -0.1, 34, 0.85);
    for (const z of [-80, -20, 80]) mast(k, X(16), z);
    // blue sun shades over parked cars
    for (let i = 0; i < 4; i++) {
      k.stone.push(box(6, 0.1, 9, X(38), 2.8, -52 + i * 12, 0x2b62ad));
      for (const [ox, oz] of [[-2.8, -4.2], [2.8, -4.2], [-2.8, 4.2], [2.8, 4.2]]) k.metal.push(cylinder(0.05, 0.05, 2.8, X(38) + ox, 0, -52 + i * 12 + oz, STEEL, 6));
    }
  }
  nameBoard(k, p, 128, '#1b4f9c');
}

/** Low airport terminal, control tower, and an airliner coming in to land across the motorway. */
function airport(k: Kit): (s: number, time: number) => void {
  const x = L - 165;
  k.stone.push(box(46, 9, 120, x, -2, -60, 0xdfe2e2), box(54, 1, 128, x, 7, -60, 0xf3f4f3));
  k.glass.push(box(0.4, 5.5, 112, x + 23.2, 0, -60, 0));
  k.stone.push(drum(2.6, 3.4, 30, x + 34, -2, 40, 0xd4d1c8), drum(5, 3, 2, x + 34, 28, 40, 0xe9e7e0), drum(4.6, 5, 0.6, x + 34, 33.4, 40, 0xf3f4f3));
  k.glass.push(drum(5.2, 4.7, 3.4, x + 34, 30, 40, 0));
  const plane = new Kit(k.use);
  const white = 0xf4f5f4;
  const green = 0x0b5a3a;
  plane.stone.push(lathe([[0.001, 0], [0.9, 0.7], [1.6, 2.4], [1.97, 5], [1.97, 27], [1.5, 32], [0.7, 36.5], [0.001, 37.5]], 0, 0, 0, white, 18).rotateX(Math.PI / 2).translate(0, 0, -18));
  const wing = (sx: number, span: number, root: number, tip: number, sweep: number, y: number, z: number, color: number) => {
    const g = new Geometry();
    const a = [[0, 0.16, 0], [0, 0.16, root], [sx * span, 0.9, sweep + tip], [sx * span, 0.9, sweep]].map(([px, py, pz]) => [px, y + py, z + pz]);
    const b = a.map(([px, py, pz]) => [px, py - 0.35, pz]);
    const tri = (q: number[][]) => [...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]];
    const pos = sx > 0 ? [...tri(a), ...tri([...b].reverse())] : [...tri([...a].reverse()), ...tri(b)];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return join1(g, color);
  };
  for (const o of [-1, 1]) {
    plane.stone.push(wing(o, 17, 6.4, 1.8, 7.5, -0.9, -5, white), wing(o, 6, 3.6, 1.4, 3.2, 0.8, 13.5, white));
    plane.metal.push(lathe([[0.85, 0], [1.15, 0.6], [1.1, 2.6], [0.6, 4.2]], 0, 0, 0, 0xc9cdd0, 14).rotateX(Math.PI / 2).translate(o * 5.6, -1.9, -4.6));
  }
  plane.stone.push(wing(1, 7.2, 5.4, 2.2, 4.4, 0, 0, green).rotateZ(Math.PI / 2).translate(0, 1.6, 12));
  plane.stone.push(box(4, 0.3, 24, 0, -0.1, 1, green));
  const jet = plane.finish();
  const extra = plane;
  k.group.add(jet);
  const disposeOwn = k.dispose.bind(k);
  k.dispose = () => { extra.dispose(); disposeOwn(); };
  const here = place('airport').s;
  return (s) => {
    // Crosses from right to left just as you arrive, gear height above the lights
    const t = (s - (here - 420)) / 420;
    jet.visible = t > -0.6 && t < 1.7;
    jet.position.set(R + 210 - t * 300, 58 - t * 30, -150);
    jet.rotation.set(0.05, Math.PI / 2 + 0.12, 0, 'YXZ');
  };
}
function join1(g: BufferGeometry, color: number): BufferGeometry {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  const [r, gr, b] = [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255].map((v) => v ** 2.2);
  for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}

/** Nodding pumps of the old Balkasar oil field. */
function oilField(k: Kit): (s: number, time: number) => void {
  const beams: Object3D[] = [];
  const kits: Kit[] = [];
  [[L - 26, 10], [L - 47, -50], [R + 30, -20], [R + 52, -95]].forEach(([x, z], i) => {
    const y = height(x, place('balkasar').s - 90 - z) - 0.3;
    k.stone.push(box(5, 0.6, 9, x, y, z, CONCRETE));
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.metal.push(bar([x + a * 1.1, y + 0.6, z + b * 1.4], [x, y + 5.2, z], 0.12, 0.12, 0xc4581c, 6));
    k.metal.push(box(1.3, 1.6, 1.8, x, y + 0.6, z + 3, 0x3b4246), cylinder(0.12, 0.12, 4, x, y, z - 4, 0x565c60, 8));
    const b = new Kit(k.use);
    b.metal.push(box(0.45, 0.6, 8, 0, -0.3, -0.4, 0xd9661f), box(0.55, 2.1, 0.9, 0, -1.2, -4.5, 0xd9661f), box(0.9, 1.6, 1.1, 0, -1, 3.4, 0x3b4246));
    const g = b.finish();
    g.position.set(x, y + 5.3, z);
    g.userData.phase = i * 1.7;
    k.group.add(g);
    beams.push(g);
    kits.push(b);
  });
  const disposeOwn = k.dispose.bind(k);
  k.dispose = () => { kits.forEach((b) => b.dispose()); disposeOwn(); };
  return (_, time) => { for (const b of beams) b.rotation.x = Math.sin(time * 1.3 + b.userData.phase) * 0.3; };
}

function boatsOnLake(k: Kit): (s: number, time: number) => void {
  const water = LAKE.level;
  // Swan pedal boats and canopied motor boats, slowly crossing
  const boats: Object3D[] = [];
  const kits: Kit[] = [];
  for (let i = 0; i < 11; i++) {
    const b = new Kit(k.use);
    const color = [0xf4f2ec, 0xc7402f, 0x2f74b0, 0xe2b22a, 0xf4f2ec][i % 5];
    b.stone.push(lathe([[0.001, -0.35], [0.75, -0.15], [1.05, 0.5], [0.85, 0.5], [0.001, 0.15]], 0, 0, 0, color, 14).scale(1, 1, i % 3 ? 1.7 : 2.8));
    if (i % 3) { // swan
      b.stone.push(bar([0, 0.4, -1.5], [0, 1.5, -1.9], 0.2, 0.14, 0xf7f5f0, 8), bar([0, 1.5, -1.9], [0, 2.05, -1.55], 0.14, 0.14, 0xf7f5f0, 8), ball(0.24, 0, 2.1, -1.65, 0xf7f5f0), bar([0, 2.08, -1.8], [0, 1.98, -2.15], 0.09, 0.03, 0xe07a1c, 6));
      b.stone.push(box(1.7, 0.08, 1.7, 0, 1.75, 0.2, color === 0xf4f2ec ? 0x2f74b0 : color));
    } else b.stone.push(box(1.9, 0.1, 3.4, 0, 1.95, 0, 0x2b62ad));
    for (const [x, z] of [[-0.75, -0.6], [0.75, -0.6], [-0.75, 1], [0.75, 1]]) b.metal.push(cylinder(0.035, 0.035, 1.7, x, 0.3, z, STEEL, 5));
    for (const x of [-0.35, 0.35]) b.stone.push(box(0.36, 0.62, 0.26, x, 0.35, 0.3, [0xb33a3a, 0x3a6fb3, 0xd9d2c2, 0x4a7a4a][(i + (x > 0 ? 1 : 0)) % 4]), ball(0.13, x, 1.1, 0.3, 0x8a5a3c));
    const g = b.finish();
    g.userData = { x: L - 62 - hash(i, 1) * 120, z: (hash(i, 2) - 0.5) * 230, a: hash(i, 3) * 6.28, i };
    k.group.add(g); boats.push(g); kits.push(b);
  }

  const disposeOwn = k.dispose.bind(k);
  k.dispose = () => { kits.forEach((b) => b.dispose()); disposeOwn(); };
  return (_, time) => {
    for (const b of boats) {
      const d = b.userData as { x: number; z: number; a: number; i: number };
      const t = time * (d.i % 3 ? 0.035 : 0.09) + d.a;
      b.position.set(d.x + Math.cos(t) * 16, water + 0.12 + Math.sin(time * 1.4 + d.i) * 0.04, d.z + Math.sin(t) * 22);
      b.rotation.y = -Math.atan2(Math.cos(t) * 22, -Math.sin(t) * 16) - Math.PI / 2;
    }
  };
}
const lakeZ = (s: number) => LAKE.s - s;
const lakeGround = (x: number, z: number) => height(x, LAKE.s - z);
/** The lake itself, its garden, the jetty and Babur's throne */
function lakeShore(k: Kit): void {
  const [Z, ground, water] = [lakeZ, lakeGround, LAKE.level];
  k.add(new PlaneGeometry(LAKE.rd * 2.7, LAKE.rs * 2.5, 1, 24).rotateX(-Math.PI / 2).translate(L - LAKE.d, water, 0), k.use.lake);
  // Jetty and the boat club on the near shore
  const jz = Z(kk(7730));
  k.stone.push(box(26, 0.25, 2.6, L - 47, water + 0.75, jz, 0x8a6a48), box(9, 0.25, 9, L - 62, water + 0.75, jz, 0x8a6a48));
  for (let i = 0; i < 9; i++) for (const o of [-1.1, 1.1]) k.stone.push(cylinder(0.1, 0.1, 3.2, L - 36 - i * 3, water - 1.4, jz + o, 0x5f4a36, 6));
  k.stone.push(drum(3.4, 3.4, 0.2, L - 62, water + 3.7, jz, 0x9c4a36, 8), lathe([[4.2, 0], [0.2, 1.9], [0.001, 2]], L - 62, water + 3.9, jz, 0x9c4a36, 8));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; k.stone.push(cylinder(0.11, 0.11, 3, L - 62 + Math.cos(a) * 3, water + 0.9, jz + Math.sin(a) * 3, PALE, 6)); }

  // Lakeside garden: palms, a wall walk and white lamps
  for (let i = 0; i < 17; i++) {
    const x = L - 19 - hash(i, 7) * 12;
    const z = Z(kk(7655)) - i * 15.5;
    k.stone.push(...palm(x, ground(x, z) - 0.2, z, 6 + hash(i, 8) * 4.5, i * 1.37));
  }
  for (let z = -170; z < 130; z += 6) {
    const x = L - 31;
    const y = Math.max(water + 0.3, ground(x, z)) - 0.2;
    k.stone.push(box(0.4, 0.8, 6.05, x, y, z, 0xd9d2c2));
    if (Math.round((z + 170) / 6) % 4 === 0) { k.metal.push(cylinder(0.05, 0.07, 3.6, x + 1, y, z, 0xdfe3e6, 6)); k.stone.push(ball(0.22, x + 1, y + 3.7, z, 0xfaf7ea)); }
  }

  // Takht-e-Babri: the stone throne cut for Babur in 1519, on its rock among trees
  const tx = L - 15;
  const tz = Z(kk(7640));
  const ty = ground(tx, tz) - 0.4;
  k.stone.push(drum(5.6, 7, 2, tx, ty, tz, 0xa89a80, 9), box(5.4, 0.7, 4.4, tx, ty + 2, tz, 0xbdb096), box(3.6, 0.7, 3, tx, ty + 2.7, tz - 0.3, 0xc7bba2), box(3.4, 1.5, 0.6, tx, ty + 3.4, tz - 1.6, 0xb5a88e));
  for (let i = 0; i < 6; i++) k.stone.push(box(1.7, 0.36, 0.5, tx, ty + 0.3 + i * 0.36, tz + 5.4 - i * 0.55, 0xc7bba2));

  nameBoard(k, { name: 'Takht-e-Babri', urdu: 'تخت بابری' }, tz + 9, '#6b3f1d');
}
function lakeTown(k: Kit): void {
  const [Z, ground] = [lakeZ, lakeGround];
  // The town climbing the far shore, packed and pastel, with its mosque
  const paint = [0xe3d9c4, 0xcfa98a, 0xd9c9b0, 0xb98f73, 0xe8e4d8, 0xa8c0c4, 0xd8b8a0];
  for (let i = 0; i < 74; i++) {
    const d = 270 + hash(i, 21) ** 0.8 * 170;
    const z = -235 + hash(i, 22) * 400;
    const x = L - d;
    const [w, h, l] = [8 + hash(i, 23) * 7, 4 + hash(i, 24) ** 2 * 9, 8 + hash(i, 25) * 7];
    const y = ground(x, z) - 1.5;
    k.stone.push(box(w, h + 1.5, l, x, y, z, paint[i % 7]), box(w * 0.4, 2.3, l * 0.4, x - w * 0.2, y + h + 1.5, z, paint[(i + 2) % 7]));
    for (let f = 1; f < h - 1; f += 3) for (const o of [-0.3, 0, 0.3]) k.stone.push(box(0.14, 1.2, 1.1, x + w / 2, y + 1.6 + f, z + o * l, 0x3b444a));
  }
  mosque(k, L - 300, ground(L - 300, -20) - 1, -20, 1.7, 0xf0ede4, 0x2f7f55);

  // TDCP resort: long white blocks with red roofs at the south end
  for (let i = 0; i < 4; i++) {
    const x = L - 118 - i * 27;
    const z = Z(kk(7575)) + (i % 2) * 8;
    const y = ground(x, z) - 1;
    k.stone.push(box(21, 7.5, 11, x, y, z, 0xf0ebdf), box(22.5, 0.5, 13, x, y + 7.5, z, 0x9c4a36, 1, 1), box(20, 2, 7, x, y + 8, z, 0x9c4a36, 0.9, 0.15));
    k.glass.push(box(18, 1.7, 0.12, x, y + 2, z - 5.5, 0), box(18, 1.7, 0.12, x, y + 5, z - 5.5, 0));
  }

  // The darbar with its green dome, up on the hill to the right, and a stair of flags
  const sx = R + 58;
  const sz = Z(kk(7850));
  const sy = ground(sx, sz) - 1.5;
  k.stone.push(box(26, 3, 24, sx, sy - 1, sz, 0xb9ae98), box(13, 7, 13, sx, sy + 2, sz, 0xf6f3ea), box(14, 0.7, 14, sx, sy + 9, sz, 0x2f7f55), drum(4.9, 4.9, 1.7, sx, sy + 9.7, sz, 0xf6f3ea), onion(5.3, sx, sy + 11.2, sz, 0x1f7a4a));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) minaret(k, sx + a * 11.5, sy + 2, sz + b * 10.5, 13, 0.8, 0xf6f3ea, 0x1f7a4a);
  k.stone.push(box(0.2, 3.4, 2.6, sx - 6.6, sy + 2, sz, 0x4d5a52));
  for (let i = 0; i < 7; i++) {
    const x = R + 17 + i * 4.4;
    const y = ground(x, sz + 9);
    k.metal.push(cylinder(0.05, 0.06, 5, x, y - 0.5, sz + 9, STEEL, 5));
    k.stone.push(box(0.04, 0.8, 1.4, x, y + 3.6, sz + 9.7, [0x1f7a4a, 0xb3202a, 0xd8a820][i % 3]));
  }

  // Peacocks on the verge
  [[L - 4.2, 7668], [L - 5.6, 7674], [L - 4.6, 7842], [L - 6.4, 7850], [R + 3.6, 7760]].forEach(([x, s], i) => {
    const z = Z(kk(s));
    const y = ground(x, z);
    k.stone.push(...peacock(x, y, z, i % 2 === 0, hash(i, 31) * 6.28));
  });
}
/** A peacock, with its tail fanned or trailing behind it. */
function peacock(x: number, y: number, z: number, fan: boolean, turn: number): BufferGeometry[] {
  const blue = 0x1747a6;
  const parts = [ball(0.22, 0, 0.5, 0, blue, 0.8), bar([0, 0.55, -0.14], [0, 0.98, -0.24], 0.08, 0.05, blue, 6), ball(0.075, 0, 1.02, -0.27, blue), bar([0, 1.02, -0.32], [0, 1, -0.44], 0.03, 0.01, 0xd8c89a, 4)];
  for (const o of [-0.08, 0.08]) parts.push(bar([o, 0, 0], [o, 0.4, 0], 0.02, 0.02, 0x8a7a5a, 4));
  if (fan) for (let i = 0; i < 15; i++) {
    const a = (i / 14 - 0.5) * 2.9;
    const tip: [number, number, number] = [Math.sin(a) * 1.25, 0.5 + Math.cos(a) * 1.25, 0.3];
    parts.push(bar([0, 0.5, 0.12], tip, 0.03, 0.13, 0x1f7a52, 3), ball(0.085, tip[0] * 0.92, 0.5 + (tip[1] - 0.5) * 0.92, 0.24, i % 2 ? 0x2746b8 : 0xc99a2a));
  } else parts.push(bar([0, 0.52, 0.1], [0, 0.12, 1.6], 0.1, 0.24, 0x1f7a52, 6));
  return parts.map((g) => g.rotateY(turn).translate(x, y, z));
}

function faisalMosque(k: Kit): void {
  const x = R + 92;
  const z = -210;
  const w = 0xf1f1ec;
  const g = new Geometry();
  const p: number[] = [];
  const S = 36;
  const top = [0, 42, 0];
  const corners = [[-S, 0, -S], [S, 0, -S], [S, 0, S], [-S, 0, S]];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const mid = [(a[0] + b[0]) * 0.31, 17, (a[2] + b[2]) * 0.31]; // folded in, like a tent
    p.push(...top, ...mid, ...a, ...top, ...b, ...mid);
    const inner = [(a[0] + b[0]) * 0.36, 0, (a[2] + b[2]) * 0.36];
    p.push(...a, ...mid, ...inner, ...inner, ...mid, ...b);
  }
  for (let i = 0; i < p.length; i += 9) { // make sure every triangle faces outwards
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(i, i + 9);
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (nx * (ax + bx + cx) + nz * (az + bz + cz) < 0) p.splice(i, 9, ax, ay, az, cx, cy, cz, bx, by, bz);
  }
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  k.stone.push(join1(g, w).translate(x, 2, z), box(120, 3.2, 120, x, -1.4, z, 0xd8d6cd), box(150, 1.6, 150, x, -1.4, z, 0xc6c3b8));
  k.stone.push(cylinder(0.1, 0.2, 6, x, 43, z, 0xc9a24a), ball(0.9, x, 49.5, z, 0xd8b04a));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [mx, mz] = [x + a * 45, z + b * 45];
    k.stone.push(lathe([[2.5, 0], [2.4, 50], [2.9, 50.2], [2.9, 52], [2.2, 52.2], [2, 60], [0.001, 78]], mx, 0, mz, w, 8), ball(0.6, mx, 79, mz, 0xd8b04a));
  }
}

function islamabad(k: Kit): void {
  const paint = [0xe3ded2, 0xcfd3d2, 0xd8c6ab, 0xbfb6a6];
  for (let i = 0; i < 24; i++) {
    const left = i % 3 !== 0;
    const d = 46 + hash(i, 12) * 100;
    block(k, left ? L - d : R + d, -90 - i * 15, 12 + hash(i, 14) * 10, 7 + hash(i, 11) ** 2 * 34, 12 + hash(i, 15) * 8, paint[i % 4]);
  }
}

/** A welcome arch drawn as a huge green board */
function welcome(k: Kit, z: number, latin: string, urdu: string): void {
  board(k, L - 8, z, 11, 4, 2.4, (g) => {
    panel(g, 0, 0, 1024, 372);
    g.textAlign = 'center';
    fit(g, urdu, 512, 112, 900, 120, URDU);
    fit(g, latin, 512, 268, 940, 92, LATIN);
  }, 1024);
}

// ---- the list ---------------------------------------------------------------------

export function landmarks(): Landmark[] {
  const list: Landmark[] = [];
  const add = (s: number, build: Landmark['build'], ahead = 860, behind = 60) => list.push({ s, ahead, behind, build });

  const lanes = [-3.6, 0, 3.6, 10.8, 14.4, 18];
  add(250, lahore, 860, 330);
  add(560, (k) => { gantry(k, 0, null, '', 360); });
  for (const r of RIVERS) {
    add((r.from + r.to) / 2, (k) => riverCrossing(k, r.from, r.to, r.id !== 'jhelum'), 860, (r.to - r.from) / 2 + (r.id === 'ravi' ? 170 : 60));
    if (r.from > 0) add(r.from - 40, (k) => nameBoard(k, r, 0, '#1b4f9c'), 420);
  }
  const ravi = place('raviToll');
  add(ravi.s, (k) => {
    tollPlaza(k, { plaza: PLAZAS[0], lanes, left: L, right: R, title: 'RAVI MOTORWAYS TOLL PLAZA M-2', urdu: ravi.urdu, roof: 'flat', color: '#0b5a3a', lamps: LAMPS.motorway });
    mosque(k, R + 74, -0.6, -8, 0.9);
    block(k, R + 62, -62, 30, 7.5, 15, 0xe3d9c4);
    block(k, L - 62, -34, 26, 5, 12, 0xd9d2c2);
    nameBoard(k, { name: 'M-Tag Registration', urdu: 'ایم ٹیگ رجسٹریشن' }, -24, '#1b4f9c', L - 48);
  }, 860, 300);
  add(kk(7057.5), viaduct, 860, 110);
  for (const p of EXITS) {
    const short = { name: p.name.replace(/ \(.*/, ''), urdu: p.urdu };
    const deck = p.kind === 'junction' ? 13 : 9;
    add(p.s, (k) => overpass(k, 0, deck), 860, 90);
    add(p.s, slipRoads, 640, 190);
    add(p.s - 225, (k) => gantry(k, 0, short, 'Exit 1 km', Math.round(place('islamabad').km - realKm(p.s - 225))), 560);
    add(p.s - 30, (k) => gantry(k, 0, short, p.exit, 0), 560);
    add(p.s + 185, (k) => distances(k, 0, p.s + 185), 420);
  }
  add(place('hiran').s, hiranMinar, 860, 150);
  add(place('hiran').s - 120, (k) => nameBoard(k, place('hiran'), 0, '#6b3f1d'), 420);
  for (const p of PLACES) if (p.kind === 'service') {
    add(p.s, (k) => serviceArea(k, p), 860, 190);
    add(p.s - 300, (k) => nameBoard(k, { name: `${p.name.replace(' Service Area', '')} Services 1 km`, urdu: p.urdu }, 0, '#1b4f9c'), 420);
  }
  for (const s of [1240, 3880, 5260, 6600, 8600, 10250, 12000, 16420, 17800, 18900]) add(at(s), (k) => speedSign(k, 0, '120'), 420);
  for (const s of [1700, 4250, 7950, 10330]) add(at(s), (k) => overpass(k, 0, 6), 860, 90); // village crossings
  for (const [i, s] of CANALS.entries()) {
    add(s, waterway, 860, 40);
    if (i < 2) add(s - 45, (k) => nameBoard(k, i ? { name: 'Lower Jhelum Canal', urdu: 'نہر لوئر جہلم' } : { name: 'Degh Nala', urdu: 'ڈیک نالہ' }, 0, '#1b4f9c'), 420);
  }
  // Lahore's industrial edge, the paper mills near Sheikhupura, grain stores in rice country
  add(at(1180), (k) => factories(k, 1, 4), 860, 150);
  add(at(1900), (k) => factories(k, 9, 3), 860, 120);
  add(at(3760), (k) => { factories(k, 17, 4); nameBoard(k, { name: 'Industrial Estate', urdu: 'صنعتی علاقہ' }, 70, '#1b4f9c'); }, 860, 150);
  add(at(980), (k) => societyGate(k, 'RAVI GARDENS', 'راوی گارڈنز', 5), 860, 170);
  add((RUNWAY.from + RUNWAY.to) / 2, airstrip, 860, 520);
  add(RUNWAY.from - 60, (k) => nameBoard(k, { name: 'Emergency Runway', urdu: 'ہنگامی رن وے' }, 0, '#1b4f9c'), 420);
  for (const s of PADDIES) for (const side of [-1, 1]) add(s, (k) => paddies(k, side), 560, 110);
  add(at(5300), (k) => grainStores(k, L - 150), 860, 60);
  add(at(6800), (k) => grainStores(k, R + 150), 860, 60);
  add(GROVES.from - 30, (k) => nameBoard(k, { name: 'Sargodha: Land of Kinnow', urdu: 'سرگودھا، کینو کا دیس' }, 0, '#c4660f'), 420);
  add(at(10845), bheraTown, 860, 100);
  add(at(10705), (k) => nameBoard(k, { name: 'Bhera Old City', urdu: 'قدیم شہر بھیرہ' }, 0, '#6b3f1d'), 420);
  add(RAILWAY, trainLine, 860, 60);
  add(at(12180), (k) => nameBoard(k, { name: 'Khewra Salt Mine', urdu: 'کھیوڑہ نمک کی کان' }, 0, '#6b3f1d'), 420);
  add(at(14900), (k) => nameBoard(k, { name: 'Katas Raj Temples', urdu: 'کٹاس راج' }, 0, '#6b3f1d'), 420);
  add(at(18640), (k) => societyGate(k, 'CAPITAL SMART CITY', 'کیپیٹل سمارٹ سٹی', 9, true), 860, 170);
  add(at(18700), (k) => nameBoard(k, { name: 'Khairi Murat National Park', urdu: 'کھیری مورت نیشنل پارک' }, 0, '#6b3f1d'), 420);
  add(kk(6060), (k) => { nameBoard(k, place('saltRange'), 0, '#6b3f1d'); }, 420);
  add(kk(6130), (k) => speedSign(k, 0, 'STEEP\nCLIMB', true), 420);
  add(kk(6230), (k) => speedSign(k, 0, '80'), 420);
  add(kk(6390), (k) => speedSign(k, 0, 'SHARP\nBENDS', true), 420);
  const bends: [number, number, boolean][] = [...([[6440, 6580, false], [6670, 6820, true], [6890, 7000, false], [7050, 7150, true], [7340, 7460, false], [7510, 7650, true]] as [number, number, boolean][]).map(([a, b, r]): [number, number, boolean] => [kk(a), kk(b), r]),
    [at(15210), at(15370), false], [at(15560), at(15720), true], [at(16200), at(16340), false], [at(18710), at(18850), true], [at(19400), at(19540), false]];
  for (const [a, b, right] of bends) add((a + b) / 2, (k) => chevrons(k, a - (a + b) / 2, b - (a + b) / 2, right));
  add(kk(7180), (k) => speedSign(k, 0, 'LOW\nGEAR', true), 420);
  add(kk(7270), (k) => nameBoard(k, place('kallarKahar'), 0, '#6b3f1d'), 420);
  add(LAKE.s, lakeShore, 860, 280);
  add(LAKE.s, lakeTown, 860, 280);
  add(LAKE.s, boatsOnLake, 700, 280);
  add(place('balkasar').s + 90, oilField, 800, 130);
  add(place('airport').s, airport, 860, 230);
  add(at(19690), (k) => welcome(k, 0, 'WELCOME TO ISLAMABAD', 'اسلام آباد میں خوش آمدید'));
  const isb = place('islamabad');
  add(isb.s, (k) => tollPlaza(k, { plaza: PLAZAS[1], lanes, left: L, right: R, title: 'ISLAMABAD MOTORWAYS TOLL PLAZA M-2', urdu: isb.urdu, roof: 'ribs', color: '#0b5a3a', lamps: LAMPS.motorway }), 860, 260);
  add(isb.s, islamabad, 860, 700);
  add(isb.s, faisalMosque, 860, 700);
  return list.sort((a, b) => a.s - b.s);
}
export type { Palette };
