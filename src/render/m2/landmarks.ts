import { type BufferGeometry, Float32BufferAttribute, type MeshStandardMaterial, type Object3D, PlaneGeometry } from 'three';
import { BufferGeometry as Geometry } from 'three';
import { at, type Place, place, PLACES, realKm, RIVERS, VIADUCT } from '../../sim/m2';
import { palm } from '../props';
import { LAMPS, tollPlaza } from '../toll';
import { bar, box, cylinder } from '../shapes';
import { ball, drum, Kit, type Tile, lathe, onion, type Palette } from './kit';
import { hash, height, LAKE, LEFT as L, PLAZAS, RIGHT as R } from './land';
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

function kallarKahar(k: Kit): (s: number, time: number) => void {
  const Z = (s: number) => LAKE.s - s; // along the road, from the lake's middle
  const ground = (x: number, z: number) => height(x, LAKE.s - z);
  const water = LAKE.level;
  k.add(new PlaneGeometry(LAKE.rd * 2.7, LAKE.rs * 2.5, 1, 24).rotateX(-Math.PI / 2).translate(L - LAKE.d, water, 0), k.use.lake);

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

  // Jetty and the boat club on the near shore
  const jz = Z(at(7730));
  k.stone.push(box(26, 0.25, 2.6, L - 47, water + 0.75, jz, 0x8a6a48), box(9, 0.25, 9, L - 62, water + 0.75, jz, 0x8a6a48));
  for (let i = 0; i < 9; i++) for (const o of [-1.1, 1.1]) k.stone.push(cylinder(0.1, 0.1, 3.2, L - 36 - i * 3, water - 1.4, jz + o, 0x5f4a36, 6));
  k.stone.push(drum(3.4, 3.4, 0.2, L - 62, water + 3.7, jz, 0x9c4a36, 8), lathe([[4.2, 0], [0.2, 1.9], [0.001, 2]], L - 62, water + 3.9, jz, 0x9c4a36, 8));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; k.stone.push(cylinder(0.11, 0.11, 3, L - 62 + Math.cos(a) * 3, water + 0.9, jz + Math.sin(a) * 3, PALE, 6)); }

  // Lakeside garden: palms, a wall walk and white lamps
  for (let i = 0; i < 17; i++) {
    const x = L - 19 - hash(i, 7) * 12;
    const z = Z(at(7655)) - i * 15.5;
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
  const tz = Z(at(7640));
  const ty = ground(tx, tz) - 0.4;
  k.stone.push(drum(5.6, 7, 2, tx, ty, tz, 0xa89a80, 9), box(5.4, 0.7, 4.4, tx, ty + 2, tz, 0xbdb096), box(3.6, 0.7, 3, tx, ty + 2.7, tz - 0.3, 0xc7bba2), box(3.4, 1.5, 0.6, tx, ty + 3.4, tz - 1.6, 0xb5a88e));
  for (let i = 0; i < 6; i++) k.stone.push(box(1.7, 0.36, 0.5, tx, ty + 0.3 + i * 0.36, tz + 5.4 - i * 0.55, 0xc7bba2));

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
    const z = Z(at(7575)) + (i % 2) * 8;
    const y = ground(x, z) - 1;
    k.stone.push(box(21, 7.5, 11, x, y, z, 0xf0ebdf), box(22.5, 0.5, 13, x, y + 7.5, z, 0x9c4a36, 1, 1), box(20, 2, 7, x, y + 8, z, 0x9c4a36, 0.9, 0.15));
    k.glass.push(box(18, 1.7, 0.12, x, y + 2, z - 5.5, 0), box(18, 1.7, 0.12, x, y + 5, z - 5.5, 0));
  }

  // The darbar with its green dome, up on the hill to the right, and a stair of flags
  const sx = R + 58;
  const sz = Z(at(7850));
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
    const z = Z(at(s));
    const y = ground(x, z);
    k.stone.push(...peacock(x, y, z, i % 2 === 0, hash(i, 31) * 6.28));
  });
  nameBoard(k, { name: 'Takht-e-Babri', urdu: 'تخت بابری' }, tz + 9, '#6b3f1d');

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
    if (r.from > 0) add(r.from - 40, (k) => nameBoard(k, r, 0, '#1b4f9c'));
  }
  const ravi = place('raviToll');
  add(ravi.s, (k) => {
    tollPlaza(k, { plaza: PLAZAS[0], lanes, left: L, right: R, title: 'RAVI MOTORWAYS TOLL PLAZA M-2', urdu: ravi.urdu, roof: 'flat', color: '#0b5a3a', lamps: LAMPS.motorway });
    mosque(k, R + 74, -0.6, -8, 0.9);
    block(k, R + 62, -62, 30, 7.5, 15, 0xe3d9c4);
    block(k, L - 62, -34, 26, 5, 12, 0xd9d2c2);
    nameBoard(k, { name: 'M-Tag Registration', urdu: 'ایم ٹیگ رجسٹریشن' }, -24, '#1b4f9c', L - 48);
  }, 860, 300);
  add(at(7057.5), viaduct, 860, 110);
  let n = 3;
  for (const p of PLACES) {
    if (p.kind !== 'exit' && p.kind !== 'junction') continue;
    const short = { name: p.name.replace(/ \(.*/, ''), urdu: p.urdu };
    add(p.s, (k) => overpass(k, 0, p.kind === 'junction' ? 13 : 9), 860, 90);
    add(p.s - 190, (k) => gantry(k, 0, short, 'Exit 1 km', Math.round(375 - realKm(p.s - 190))));
    add(p.s - 30, (k) => gantry(k, 0, short, `Exit ${n++}`, 0));
    add(p.s + 110, (k) => distances(k, 0, p.s + 110));
  }
  add(place('hiran').s, hiranMinar, 860, 150);
  add(place('hiran').s - 120, (k) => nameBoard(k, place('hiran'), 0, '#6b3f1d'));
  for (const p of PLACES) if (p.kind === 'service') {
    add(p.s, (k) => serviceArea(k, p), 860, 190);
    add(p.s - 300, (k) => nameBoard(k, { name: `${p.name.replace(' Service Area', '')} Services 1 km`, urdu: p.urdu }, 0, '#1b4f9c'));
  }
  for (const s of [1130, 1950, 3250, 4100, 5300, 8680, 9330]) add(at(s), (k) => speedSign(k, 0, '120'));
  for (const s of [2420, 4480, 8970]) add(at(s), (k) => overpass(k, 0, 6), 860, 90); // village crossings
  add(at(6060), (k) => { nameBoard(k, place('saltRange'), 0, '#6b3f1d'); });
  add(at(6130), (k) => speedSign(k, 0, 'STEEP\nCLIMB', true));
  add(at(6230), (k) => speedSign(k, 0, '80'));
  add(at(6390), (k) => speedSign(k, 0, 'SHARP\nBENDS', true));
  for (const [a, b, right] of [[6440, 6580, false], [6670, 6820, true], [6890, 7000, false], [7050, 7150, true], [7340, 7460, false], [7510, 7650, true]] as const) add(at((a + b) / 2), (k) => chevrons(k, at(a) - at((a + b) / 2), at(b) - at((a + b) / 2), right));
  add(at(7180), (k) => speedSign(k, 0, 'LOW\nGEAR', true));
  add(at(7270), (k) => nameBoard(k, place('kallarKahar'), 0, '#6b3f1d'));
  add(LAKE.s, kallarKahar, 860, 280);
  add(place('balkasar').s + 90, oilField, 800, 130);
  add(place('airport').s, airport, 860, 230);
  add(at(9700), (k) => welcome(k, 0, 'WELCOME TO ISLAMABAD', 'اسلام آباد میں خوش آمدید'));
  const isb = place('islamabad');
  add(isb.s, (k) => tollPlaza(k, { plaza: PLAZAS[1], lanes, left: L, right: R, title: 'ISLAMABAD MOTORWAYS TOLL PLAZA M-2', urdu: isb.urdu, roof: 'ribs', color: '#0b5a3a', lamps: LAMPS.motorway }), 860, 260);
  add(isb.s, islamabad, 860, 700);
  add(isb.s, faisalMosque, 860, 700);
  return list.sort((a, b) => a.s - b.s);
}
export type { Palette };
