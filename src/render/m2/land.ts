import { at, CANALS, EXITS, kk, place, PLACES, plateau, RAILWAY, remember, RIVERS, RUNWAY, saltRange, TOLLS, VIADUCT } from '../../sim/m2';
import { flare, type Plaza } from './materials';

/** The shape of the land beside the motorway. Pure sums, so the ground, trees and grass always agree. */
export const LEFT = -8.8;
export const RIGHT = 23.2;

export const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hash = (n: number, salt = 0) => { const h = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453; return h - Math.floor(h); };
const corner = (i: number, j: number) => { const h = Math.sin(i * 127.1 + j * 269.5) * 43758.5453; return h - Math.floor(h); };
/** Smooth random hills, 0..1 */
export function noise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  return (corner(i, j) * (1 - a) + corner(i + 1, j) * a) * (1 - b) + (corner(i, j + 1) * (1 - a) + corner(i + 1, j + 1) * a) * b;
}

export const PLAZAS: Plaza[] = [
  { s: TOLLS[0], extra: 34, grow: [-95, -15], shrink: [115, 335] },
  { s: TOLLS[1], extra: 25, grow: [TOLLS[1] - 210, TOLLS[1] - 60], shrink: [TOLLS[1] + 70, TOLLS[1] + 240] },
];
/** Everything with a concrete deck */
export const SPANS = [...RIVERS, VIADUCT];

/** In the Salt Range each side is either a rock cutting (1) or a drop into the valley (-1). */
const line = (pts: [number, number][]) => (s: number) => {
  if (s <= kk(pts[0][0])) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [b, vb] = pts[i];
    const [a, va] = pts[i - 1];
    if (s <= kk(b)) return va + (vb - va) * ramp(kk(a), kk(b), s);
  }
  return pts[pts.length - 1][1];
};
const leftSide = line([[6080, 0], [6260, 1], [6590, 1], [6660, -1], [6850, -1], [6905, 1], [6965, 1], [7010, -1], [7110, -1], [7165, 0.8], [7420, 0.7], [7520, 0], [8050, 0]]);
const rightSide = line([[6080, 0], [6240, 1], [6370, 1], [6440, -1], [6620, -1], [6685, 1], [6850, 1], [6920, -1], [7110, -1], [7165, 1], [7680, 1], [7820, 0.62], [7960, 0.5], [8050, 0]]);
/** 1 = rock wall, -1 = valley, 0 = level ground */
const leftHill = remember((s) => saltRange(s) && saltRange(s) * leftSide(s));
const rightHill = remember((s) => saltRange(s) && saltRange(s) * rightSide(s));
export const hillSide = (s: number, left: boolean) => (left ? leftHill(s) : rightHill(s));

export const river = remember((s) => Math.max(...RIVERS.map((r) => ramp(r.from - 14, r.from + 22, s) * (1 - ramp(r.to - 22, r.to + 14, s)))));
/** The gorge under the viaduct */
export const gorge = (s: number) => ramp(VIADUCT.from - 6, VIADUCT.from + 24, s) * (1 - ramp(VIADUCT.to - 24, VIADUCT.to + 6, s));
export const onBridge = (s: number) => SPANS.some((r) => s > r.from - 8 && s < r.to + 8) || CANALS.some((c) => Math.abs(s - c) < 14);
/** 1 in the bed of a canal or stream that passes under the road */
export const canal = remember((s) => Math.max(...CANALS.map((c) => 1 - ramp(6, 11, Math.abs(s - c)))));

// ---- interchanges, fields and other things the plants must keep off -------------

/** How far a slip road is from the tarmac, `away` metres before or after the bridge it leads to. */
export const slipAt = (away: number) => 92 * Math.max(0, (172 - away) / 168) ** 1.9 + 2.5;
const exitNear = remember((s) => { let k = 0; for (const e of EXITS) k = Math.max(k, 1 - ramp(185, 215, Math.abs(s - e.s))); return k; });
const onSlip = (d: number, s: number) => EXITS.some((e) => { const a = Math.abs(s - e.s); return a < 176 && Math.abs(d - slipAt(a)) < 6.5; });
/** Flooded rice fields between Sheikhupura and the Chenab, two hundred metres at a time */
export const PADDIES = [4770, 5440, 6150, 6680].map(at);
const paddyAlong = remember((s) => Math.max(...PADDIES.map((m) => 1 - ramp(78, 88, Math.abs(s - m)))));
const paddy = (d: number, s: number) => paddyAlong(s) && paddyAlong(s) * ramp(22, 27, d) * (1 - ramp(128, 140, d));
/** Kinnow country: orange groves either side of Kot Momin */
export const GROVES = { from: at(8870), to: at(9900) };
export const grove = (s: number) => ramp(GROVES.from, GROVES.from + 15, s) * (1 - ramp(GROVES.to - 15, GROVES.to, s));
/** Dry, salty ground under the Salt Range */
export const arid = (s: number) => ramp(at(11750), at(12050), s) * (1 - ramp(kk(6150), kk(6300), s));
/** The air force's standing ground beside the runway */
const apron = (d: number, s: number) => (1 - ramp(58, 66, Math.abs(s - (RUNWAY.from + 470)))) * (1 - ramp(64, 78, d));
export const runway = (s: number) => s > RUNWAY.from && s < RUNWAY.to;
/** Khairi Murat, the wooded ridge that comes down to the road before Thalian */
export const ridge = remember((s) => ramp(at(18520), at(18760), s) * (1 - ramp(at(18980), at(19110), s)));
export const railway = (s: number) => 1 - ramp(5, 9, Math.abs(s - RAILWAY));
/** Places worth seeing from the road: [position, half length, side: -1 left, 1 right, 0 both]. Few trees stand in front of them. */
const VIEWS: [number, number, number][] = [
  [at(980), 110, 1], [at(1180), 130, 0], [at(1900), 100, 0], [RUNWAY.from + 440, 130, -1], [at(3700), 150, 0], ...PADDIES.map((s): [number, number, number] => [s, 110, 0]),
  [at(5270), 50, -1], [at(6770), 50, 1], [at(10800), 150, 1], [at(18620), 130, 1],
];
export const openView = (s: number, left: boolean) => VIEWS.some(([m, half, side]) => Math.abs(s - m) < half && (side === 0 || (side < 0) === left));
/** true where nothing wild may grow */
export function taken(d: number, s: number, left: boolean): boolean {
  if (canal(s) > 0.05 || onSlip(d, s) || paddy(d, s) > 0.02) return true;
  if (railway(s) > 0) return true;
  if (grove(s) > 0 && d > 10 && d < 58) return true;
  return left && apron(d, s) > 0.02;
}
export const LAKE = { s: place('kallarKahar').s, d: 146, rs: 195, rd: 116, level: -7.6 };
const lake = (d: number, s: number) => ramp(-0.35, 0.12, 1 - ((d - LAKE.d) / LAKE.rd) ** 2 - ((s - LAKE.s) / LAKE.rs) ** 2);
export const lakeside = (s: number) => 1 - ramp(210, 330, Math.abs(s - LAKE.s));

const services = PLACES.filter((p) => p.kind === 'service');
const servicesNear = remember((s) => Math.max(...services.map((p) => 1 - ramp(172, 196, Math.abs(s - p.s)))));
const plazaWidths = remember((s) => PLAZAS.map((t) => flare(t, s)));
/** Level, paved ground: 1 inside a service area or toll plaza */
export function pad(d: number, s: number, left = false): number {
  let k = 0;
  const paved = servicesNear(s);
  if (paved > 0) k = paved * (1 - ramp(80, 102, d));
  if (left) k = Math.max(k, apron(d, s));
  for (const wide of plazaWidths(s)) { if (wide > 0) k = Math.max(k, Math.min(1, wide / 4) * (1 - ramp(wide + 5, wide + 17, d))); }
  return k;
}

/** Distance from the tarmac; 0 on the road. */
export const beside = (x: number) => (x < LEFT ? LEFT - x : x > RIGHT ? x - RIGHT : 0);

export function height(x: number, s: number): number {
  const left = x < 7;
  const d = left ? LEFT - x : x - RIGHT;
  if (d < -0.3) return -0.08;
  const calm = 1 - exitNear(s) * (1 - ramp(105, 150, d)); // level ground for slip roads
  const flat = -0.06 - 1.15 * ramp(2.4, 9, d) + ramp(10, 45, d) * (noise(x / 34, s / 34) - 0.5) * 0.9 * calm;
  let y = flat;

  const v = hillSide(s, left);
  if (v > 0) {
    const wall = 5 + 13 * noise(s / 62, left ? 3 : 9) ;
    const crag = (noise(x / 3.7, s / 5.3) - 0.5) * 2.4 + (noise(x / 9, s / 13 + 40) - 0.5) * 4;
    // cut back in steps, as road builders do, with broken ledges
    const t = Math.min(1, Math.max(0, (d - 4.4 + (noise(s / 6, 2) - 0.5) * 1.6) / 9));
    const step = t * 3;
    const stairs = (Math.floor(step) + ramp(0, 0.62, step - Math.floor(step))) / 3;
    const face = Math.min(1, stairs) * wall + ramp(5, 9, d) * crag;
    const slope = Math.max(0, d - 13) * (0.24 + 0.36 * noise(x / 130, s / 130)) + ramp(14, 60, d) * (noise(x / 38, s / 38) - 0.4) * 17;
    y += v * (face + Math.min(slope, 95 + 40 * noise(x / 90, s / 90)) + 1.1 * ramp(2.4, 6, d));
  } else if (v < 0) {
    const fall = ramp(3.2, 70, d) * 24 + ramp(20, 120, d) * (noise(x / 40, s / 40) - 0.3) * 14;
    y += v * fall - v * ramp(170, 480, d) * (60 + 70 * noise(x / 160, s / 160));
  }
  const p = plateau(s);
  if (p > 0) y += p * calm * ramp(9, 55, d) * ((noise(x / 42, s / 42) - 0.45) * 8 + (noise(x / 15, s / 15) - 0.5) * 2.4);
  if (left) {
    const up = ridge(s);
    if (up > 0) y += up * (ramp(16, 190, d) * (58 + 26 * noise(s / 70, 4)) + ramp(20, 60, d) * (noise(x / 24, s / 24) - 0.5) * 11);
    const near = lakeside(s);
    if (near > 0) {
      // down to the water, then up through the town on the far shore
      y += near * (ramp(6, 34, d) * -5.6 + ramp(255, 520, d) * 62 + ramp(270, 400, d) * (noise(x / 40, s / 40) - 0.5) * 12);
      y += (LAKE.level - 3 - y) * lake(d, s);
    }
  }
  const drop = gorge(s);
  if (drop > 0) y += (-34 + (noise(x / 26, s / 17) - 0.5) * 15 - y) * drop * (1 - ramp(150, 420, d) * 0.7);
  const r = river(s);
  if (r > 0) y += (-7.6 + (noise(x / 60, s / 24) - 0.5) * 4.6 - y) * r;
  const c = canal(s);
  if (c > 0) y += (-3.4 - y) * c * ramp(0.7, 2.2, d);
  const wet = paddy(d, s);
  if (wet > 0) y += (-1.75 - y) * wet;
  const k = pad(d, s, left);
  return y + (-0.07 - y) * k;
}

/** What the ground is made of: grass, dry grass, bare soil, rock, and farmland. */
export function cover(x: number, s: number, steep: number, out: number[]): void {
  const left = x < 7;
  const d = left ? LEFT - x : x - RIGHT;
  const hill = saltRange(s);
  const p = plateau(s);
  const n = noise(x / 14, s / 14);
  const gravel = 1 - ramp(0.9, 2.2, d);
  let turf = 0.75 + n * 0.5;
  let dry = 0.25 + (1 - n) * 0.35;
  let soil = gravel * 0.8;
  let rock = 0;
  dry += gravel * 1.6;
  turf *= 1 - gravel;
  if (hill > 0) {
    rock = hill * ramp(0.3 + 0.4 * ramp(16, 60, d), 0.62 + 0.4 * ramp(16, 60, d), steep) * 9;
    dry += hill * 0.5;
    soil += hill * 0.45 * noise(x / 23 + 9, s / 23);
  }
  if (p > 0) { soil += p * (0.35 + 0.9 * ramp(0.5, 0.8, noise(x / 27, s / 31))); dry += p * 0.35; turf *= 1 - 0.35 * p; }
  const salt = arid(s);
  if (salt > 0) { dry += salt * 0.9; soil += salt * 1.1 * ramp(0.35, 0.7, noise(x / 31 + 3, s / 37)); turf *= 1 - 0.8 * salt; }
  if (left && ridge(s) > 0) { turf += ridge(s) * 0.6; rock += ridge(s) * ramp(0.35, 0.7, steep) * 3; }
  const mud = Math.max(paddy(d, s), canal(s));
  if (mud > 0) { soil += mud * 3; turf *= 1 - mud * 0.6; }
  const r = river(s);
  if (r > 0) { dry += r * 3; turf *= 1 - r * 0.8; soil += r * 0.6; }
  if (left && lakeside(s) > 0) dry += lake(d, s) * 2;
  const sum = turf + dry + soil + rock;
  out[0] = turf / sum;
  out[1] = dry / sum;
  out[2] = soil / sum;
  out[3] = rock / sum;
  out[4] = ramp(25, 30, d) * (1 - ramp(0, 0.4, hill)) * (1 - ramp(0, 0.7, p)) * (1 - ramp(0, 0.2, r)) * (1 - pad(d, s, left)) * (1 - 0.8 * salt) * (1 - mud) * (left ? 1 - ramp(0, 0.3, ridge(s)) : 1);
}
