import { cleanPlateText } from '../src/render/plate';
import { plates } from '../src/config';
import { expect, it } from 'vitest';
import { KMH } from '../src/config';
import { Game } from '../src/sim/game';
import { type CarId, CARS, type CarType } from '../src/sim/cars';
import { MAPS } from '../src/sim/maps';
import type { Controls } from '../src/sim/player';

const idle: Controls = { steer: 0, gas: false, brake: false, horn: false };

/** An empty road, so only the car itself is being tested. */
function alone(car: CarType) {
  const g = new Game(MAPS[0], car, 1);
  for (const v of g.traffic.pool) v.active = false;
  g.player.x = 0;
  return g.player;
}

/** Swerves left and right `times` times, holding each side for `hold` seconds. Returns true if it rolled. */
function swerve(car: CarType, kmh: number, times: number, hold: number): boolean {
  const p = alone(car);
  p.v = kmh * KMH;
  for (let i = 0; i < 60 * 6; i++) {
    const n = Math.floor(i / 60 / hold);
    p.v = kmh * KMH;
    p.x = 0; // keep it off the barriers
    p.step(1 / 60, { ...idle, steer: n < times ? (n % 2 ? 1 : -1) : 0 }, MAPS[0], false);
    if (p.tip >= 1) return true;
  }
  return false;
}
const car = (id: CarId) => CARS.find((c) => c.id === id)!;

it.each(CARS.map((c) => [c.tune.name, c] as const))('%s matches its settings', (_, c) => {
  const p = alone(c);
  p.v = 0;
  let t = 0;
  while (p.v < 100 * KMH && t < 40) { p.s = 2000; p.step(1 / 60, { ...idle, gas: true }, MAPS[0], false); t += 1 / 60; } // always the same straight bit of road
  expect(Math.abs(t - c.tune.zeroTo100)).toBeLessThan(0.3);
  for (let i = 0; i < 60 * 120; i++) { p.s = 2000; p.step(1 / 60, { ...idle, gas: true }, MAPS[0], false); }
  expect(p.v / KMH).toBeGreaterThan(c.tune.topSpeedKmh * 0.97);
  expect(p.v / KMH).toBeLessThanOrEqual(c.tune.topSpeedKmh);
  for (let i = 0; i < 400; i++) p.step(1 / 60, { ...idle, brake: true }, MAPS[0], false);
  expect(p.v).toBe(0);
});

it('a car held back by a limiter is still pulling hard near top speed', () => {
  const seconds = (id: CarId, kmh: number) => {
    const p = alone(car(id));
    p.v = 0;
    let t = 0;
    while (p.v < kmh * KMH && t < 200) { p.s = 2000; p.step(1 / 60, { ...idle, gas: true }, MAPS[0], false); t += 1 / 60; }
    return t;
  };
  expect(seconds('audiA6', 248)).toBeLessThan(35);
  expect(seconds('havalGT', 100)).toBeCloseTo(4.8, 0);
});

it('the C63 has no limiter: strong to 200, then it takes a while to reach 300', () => {
  const p = alone(car('c63'));
  p.v = 0;
  const at = [200, 290].map(() => 0);
  for (let t = 0; t < 120; t += 1 / 60) {
    p.s = 2000;
    p.step(1 / 60, { ...idle, gas: true }, MAPS[0], false);
    [200, 290].forEach((kmh, i) => { if (!at[i] && p.v >= kmh * KMH) at[i] = t; });
  }
  expect(at[0]).toBeGreaterThan(10);
  expect(at[0]).toBeLessThan(16);
  expect(at[1]).toBeGreaterThan(25);
  expect(at[1]).toBeLessThan(40);
  expect(p.v / KMH).toBeGreaterThan(299);
});

it('one normal lane change never rolls any car', () => {
  for (const c of CARS) expect(swerve(c, c.tune.topSpeedKmh, 1, 0.45), c.tune.name).toBe(false);
});
it('the Alto rolls if thrown side to side at speed, but not in town', () => {
  expect(swerve(car('alto'), 135, 6, 0.6)).toBe(true);
  expect(swerve(car('alto'), 65, 6, 0.6)).toBe(false);
});
it('the Swift can roll too, but takes more abuse than the Alto', () => {
  expect(swerve(car('swift'), 130, 6, 0.65)).toBe(true);
  expect(swerve(car('swift'), 125, 3, 0.65)).toBe(false);
  expect(swerve(car('alto'), 125, 3, 0.65)).toBe(true);
});
it('low, stable cars survive the same abuse', () => {
  expect(swerve(car('civic11'), 135, 6, 0.6)).toBe(false);
  expect(swerve(car('sonataNLine'), 135, 6, 0.6)).toBe(false);
});

it('a close pass scores a near miss', () => {
  let got = 0;
  const g = new Game(MAPS[0], car('civicX'), 1, { nearMiss: (p) => (got += p) });
  for (const v of g.traffic.pool) v.active = false;
  const v = g.traffic.pool[0];
  Object.assign(v, { active: true, type: 1, dir: 1, lane: 1, s: 2040, prevS: 2040, v: 20, wish: 20, think: 99 });
  g.player.s = g.player.prevS = 2000;
  g.player.v = 40;
  g.player.x = v.x = v.prevX = 0;
  g.player.x = -2.3;
  for (let i = 0; i < 180; i++) g.step({ ...idle, gas: true });
  expect(got).toBe(100);
  expect(g.crashed).toBe(false);
});

it('plate text keeps letters and numbers in any language and drops the rest', () => {
  expect(cleanPlateText('  lea-1234 <b>')).toBe('LEA-1234 B');
  expect(cleanPlateText('لاہور ۷۸۶')).toBe('لاہور ۷۸۶');
  expect([...cleanPlateText('A'.repeat(50))].length).toBe(plates.maxLetters);
  for (const s of Object.values(plates.styles)) expect(cleanPlateText(s.example), s.name).toBe(s.example);
});
