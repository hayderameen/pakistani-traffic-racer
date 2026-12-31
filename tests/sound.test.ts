import { placeSound } from '../src/ui/friendSound';
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/sim/cars';
import { Engine } from '../src/sim/engine';
import { ENGINE_RPM, engineLoop, exhaustPipes, firingSides } from '../src/ui/engineSound';

/** How strongly a frequency is present in the sound. */
function strength(d: Float32Array, hz: number, rate: number): number {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) { a += d[i] * Math.cos((2 * Math.PI * hz * i) / rate); b += d[i] * Math.sin((2 * Math.PI * hz * i) / rate); }
  return Math.hypot(a, b) / d.length;
}

it('each engine fires at the right rate for its cylinders, and no two sound the same', () => {
  const rate = 24000;
  const loops = CARS.map((c) => {
    const sides = engineLoop(c.tune.engine, rate);
    return sides[0].map((v, i) => (v + (sides[1]?.[i] ?? 0)) / sides.length);
  });
  const pipes = CARS.map((c) => exhaustPipes(c.tune.engine, rate)[0]);
  const apart = (a: Float32Array, b: Float32Array) => {
    let gap = 0, all = 0;
    for (let i = 0; i < a.length; i++) { gap += (a[i] - b[i]) ** 2; all += a[i] ** 2; }
    return Math.sqrt(gap / all);
  };
  CARS.forEach((c, i) => {
    const fire = (ENGINE_RPM / 120) * c.tune.engine.cylinders;
    expect(strength(loops[i], fire, rate), c.tune.name).toBeGreaterThan(strength(loops[i], fire * 1.37, rate) * 5);
    expect(loops[i].every((v) => Math.abs(v) <= 1)).toBe(true);
    for (let j = 0; j < i; j++) expect(apart(loops[i], loops[j]) + apart(pipes[i], pipes[j]), `${c.tune.name} and ${CARS[j].tune.name}`).toBeGreaterThan(0.1);
  });
});

it('revs stay between idle and redline all the way to top speed', () => {
  for (const c of CARS) {
    const e = new Engine();
    e.reset(c.tune);
    for (let v = 0; v <= c.tune.topSpeedKmh / 3.6; v += 0.03) {
      e.step(1 / 60, v, true, c.tune);
      expect(e.rpm).toBeGreaterThanOrEqual(c.tune.engine.idle - 1);
      expect(e.rpm).toBeLessThanOrEqual(c.tune.engine.redline * 1.02);
    }
  }
});

it('a V8 fires unevenly on each side, which is the burble, and the exhaust keeps it', () => {
  const gaps = (side: number) => {
    const at = firingSides(8).flatMap((s, i) => (s === side ? [i * 90] : []));
    return at.map((a, i) => (at[(i + 1) % at.length] - a + 720) % 720).sort((a, b) => a - b);
  };
  expect(gaps(0)).toEqual([90, 180, 180, 270]);
  expect(gaps(1)).toEqual([90, 180, 180, 270]);

  const rate = 24000;
  const e = CARS.find((c) => c.id === 'c63')!.tune.engine;
  const [a, b] = engineLoop(e, rate);
  const [aLeft, , bLeft] = exhaustPipes(e, rate);
  const n = 4096;
  const ear = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < aLeft.length; k++) {
    const j = (i - k + a.length) % a.length;
    ear[i] += a[j] * aLeft[k] + b[j] * bLeft[k];
  }
  const turn = ENGINE_RPM / 60;
  const burble = Math.max(strength(ear, turn * 1.5, rate), strength(ear, turn * 2.5, rate));
  expect(burble).toBeGreaterThan(strength(ear, turn * 4, rate) * 0.3);
});

describe('friends’ cars', () => {
  it('get louder as they come near, and are silent far away', () => {
    const loud = [0, 10, 30, 80, 149, 151, 5000].map((m) => placeSound(m, 3.6, 30, 30).loud);
    for (let i = 1; i < loud.length; i++) expect(loud[i]).toBeLessThanOrEqual(loud[i - 1]);
    expect(loud[0]).toBe(1);
    expect(loud[2]).toBeGreaterThan(0.15);
    expect(loud[4]).toBeLessThan(0.01);
    expect(loud[5]).toBe(0);
  });
  it('come from their side, and drop in pitch as they pass', () => {
    expect(placeSound(2, 3.6, 30, 30).pan).toBeGreaterThan(0.3);
    expect(placeSound(2, -3.6, 30, 30).pan).toBeLessThan(-0.3);
    const [coming, beside, gone] = [-40, 0, 40].map((m) => placeSound(m, 3.6, 60, 30).pitch);
    expect(coming).toBeGreaterThan(1.05);
    expect(beside).toBeCloseTo(1);
    expect(gone).toBeLessThan(0.95);
  });
});
