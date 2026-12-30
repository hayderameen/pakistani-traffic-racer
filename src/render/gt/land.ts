import { FIRST_TOWN, GT_RIVER, GT_TOLL, town, TOWN_GAP } from '../../sim/gt';
import { hash, noise, ramp } from '../m2/land';
import { flare, type Plaza } from '../m2/materials';

/** The shape of the land beside GT Road. Pure sums, so the ground, trees and buildings always agree. */
export const LEFT = -9.6;
export const RIGHT = 9.6;
export const PLAZA: Plaza = { s: GT_TOLL, extra: 11, grow: [-70, 10], shrink: [125, 215] };

export const beside = (x: number) => (x < LEFT ? LEFT - x : x > RIGHT ? x - RIGHT : 0);
export const river = (s: number) => ramp(GT_RIVER.from - 14, GT_RIVER.from + 22, s) * (1 - ramp(GT_RIVER.to - 22, GT_RIVER.to + 10, s));

/** What stands in the open country after each town: metres past the town's middle, and on which side. */
export const pumpAt = (n: number) => ({ s: FIRST_TOWN + n * TOWN_GAP + 470, left: hash(n, 301) < 0.6 });
export const dhabaAt = (n: number) => ({ s: FIRST_TOWN + n * TOWN_GAP + 830, left: hash(n, 302) < 0.6 });
export const sightAt = (n: number) => FIRST_TOWN + n * TOWN_GAP + 1130;

/** Level, bare ground: 1 in towns, at pumps, dhabas and the toll plaza */
export function pad(x: number, s: number): number {
  const d = beside(x);
  let k = town(s) * (1 - ramp(26, 44, d));
  const n = Math.floor((s - FIRST_TOWN) / TOWN_GAP);
  if (n >= 0) for (const [p, long] of [[pumpAt(n), 34], [dhabaAt(n), 44]] as const) {
    if (p.left === x < 0) k = Math.max(k, (1 - ramp(long, long + 14, Math.abs(s - p.s))) * (1 - ramp(32, 46, d)));
  }
  const wide = flare(PLAZA, s);
  if (wide > 0) k = Math.max(k, Math.min(1, wide / 4) * (1 - ramp(wide + 5, wide + 17, d)));
  return k;
}
/** 0 on the river plain, 1 on the broken Pothohar plateau from Dina onwards */
export const rough = (s: number) => ramp(1100, 2300, s);

export function height(x: number, s: number): number {
  const d = beside(x);
  if (x > LEFT + 0.3 && x < RIGHT - 0.3) return -0.08;
  let y = -0.06 - 0.6 * ramp(3.5, 9, d) + ramp(12, 50, d) * (noise(x / 34, s / 34) - 0.5) * 1.1;
  const p = rough(s);
  if (p > 0) {
    // gullies cut by the monsoon, and low hills behind them
    const gully = Math.abs(noise(x / 46, s / 46 + 20) - 0.5) * 2;
    y += p * ramp(16, 60, d) * ((noise(x / 60, s / 60) - 0.4) * 9 - (1 - ramp(0, 0.2, gully)) * 5);
    y += p * ramp(150, 480, d) * 46 * noise(x / 170, s / 210);
  }
  const r = river(s);
  if (r > 0) y += (-7.6 + (noise(x / 60, s / 24) - 0.5) * 4.6 - y) * r;
  return y + (-0.07 - y) * pad(x, s);
}

export function cover(x: number, s: number, steep: number, out: number[]): void {
  const d = beside(x);
  const n = noise(x / 14, s / 14);
  const p = rough(s);
  const level = pad(x, s);
  const verge = 1 - ramp(2.2, 5.5, d + (n - 0.5) * 2); // dust where lorries pull off
  let turf = (0.6 + n * 0.5) * (1 - verge) * (1 - level) * (1 - 0.3 * p);
  let dry = 0.3 + (1 - n) * 0.45 + verge * 0.7 + p * 0.25;
  let soil = verge * 1.5 + level * 1.6 + p * 0.9 * ramp(0.22, 0.5, steep) + 0.1;
  const rock = p * ramp(0.5, 0.9, steep) * 0.8;
  const r = river(s);
  if (r > 0) { dry += r * 3; turf *= 1 - r * 0.8; soil += r * 0.6; }
  const sum = turf + dry + soil + rock;
  out[0] = turf / sum; out[1] = dry / sum; out[2] = soil / sum; out[3] = rock / sum;
  out[4] = ramp(20, 26, d) * (1 - 0.55 * p) * (1 - ramp(0, 0.2, r)) * (1 - level) * (1 - ramp(0.12, 0.3, steep));
}
