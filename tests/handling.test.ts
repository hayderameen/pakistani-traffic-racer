import { describe, expect, it } from 'vitest';
import { KMH, tune } from '../src/config';
import { CARS, type CarType } from '../src/sim/cars';
import { MAPS, type RoadMap } from '../src/sim/maps';
import { Player } from '../src/sim/player';

const DEG = 180 / Math.PI;
/** A straight, endless, empty road */
const road: RoadMap = { ...MAPS[0], gates: [], stops: [], shape: undefined, bend: 0, minX: -1e4, maxX: 1e4 };
const start = (car: CarType, kmh: number) => { const p = new Player(car); p.reset(0); p.v = kmh * KMH; p.s = p.prevS = 3000; return p; };
const run = (p: Player, seconds: number, steer: number, each?: () => void, brake = false) => {
  const v = p.v;
  for (let i = 0; i < seconds * 60; i++) { if (!brake) p.v = v; p.step(1 / 60, { steer, gas: false, brake, horn: false }, road, false); each?.(); }
};
const run80 = (p: Player, map: RoadMap) => { p.v = 80 * KMH; p.step(1 / 60, { steer: Math.max(-1, Math.min(1, -p.x * 0.9 - p.vx * 0.6)), gas: false, brake: false, horn: false }, map, false); };
const slide = (p: Player) => Math.abs(Math.atan2(p.slip, Math.max(p.v, 2))) * DEG;

describe.each(CARS.map((c) => [c.tune.name, c] as const))('%s', (_, car) => {
  it('goes where its nose points, instead of sliding sideways', () => {
    for (const kmh of [40, 80, 130, 170]) { const p = start(car, kmh); run(p, 1.5, 1, () => expect(slide(p), `${kmh}`).toBeLessThan(8)); }
  });

  it('stays flat and turns its nose gradually at town speed', () => {
    for (const kmh of [8, 15, 20]) {
      const p = start(car, kmh);
      run(p, 1.5, 1, () => {
        expect(Math.abs(p.roll) * DEG).toBeLessThan(0.8);
        expect(Math.abs(p.yaw - p.prevYaw) * DEG * 60, 'degrees a second').toBeLessThan(75);
      });
      expect(p.x).toBeGreaterThan(1); // but it does turn
    }
  });

  it('leans out of a fast turn by a believable amount, and settles', () => {
    const p = start(car, 100);
    let most = 0;
    run(p, 1, 1, () => { most = Math.max(most, p.roll * DEG); });
    expect(most).toBeGreaterThan(0.8);
    expect(most).toBeLessThan(6.5);
    run(p, 4, 0);
    expect(Math.abs(p.roll) * DEG).toBeLessThan(0.1);
    expect(Math.abs(p.yaw) * DEG).toBeLessThan(0.3);
    expect(Math.abs(p.vx)).toBeLessThan(0.1);
  });

  it('changes lane in under two seconds, and never spins under any mix of steering and braking', () => {
    const p = start(car, 110);
    let t = 0;
    while (p.x < 3.4 && t < 4) { run(p, 1 / 60, 1); t += 1 / 60; }
    expect(t).toBeLessThan(1.4);
    for (const kmh of [50, 100, 160]) {
      const q = start(car, kmh);
      for (let i = 0; i < 40; i++) run(q, 0.1, [1, -1, 1, 0, -1][Math.floor(i / 4) % 5], () => { expect(slide(q)).toBeLessThan(26); expect(Number.isFinite(q.x)).toBe(true); }, i % 7 > 3);
    }
  });

  it('stands still when parked, however you steer', () => {
    const p = start(car, 0);
    run(p, 1, 1);
    expect(p.x).toBe(0);
    expect(p.yaw).toBeCloseTo(0, 6);
    expect(p.wheel).toBeGreaterThan(0); // only the wheels turn
  });
});

it('a sports car corners harder than a tall SUV', () => {
  const across = (id: string) => { const p = start(CARS.find((c) => c.id === id)!, 110); run(p, 0.8, 1); return p.x; };
  expect(across('c63')).toBeGreaterThan(across('landCruiser300') * 1.25);
});
it.each([40, 80, 120])('letting go at %i km/h straightens the car gradually, and steering back is quicker', (kmh) => {
  for (const car of CARS) {
    const half = (steer: number) => {
      const p = start(car, kmh);
      run(p, 0.4, 1);
      const from = p.yaw;
      let t = 0;
      while (p.yaw > from / 2 && t < 5) { run(p, 1 / 60, steer); t += 1 / 60; }
      return t;
    };
    expect(half(0), car.tune.name).toBeGreaterThan(0.45);
    expect(half(0), car.tune.name).toBeLessThan(1.2);
    expect(half(-1), car.tune.name).toBeLessThan(half(0) * 0.8);
  }
});
it('a heavier car starts turning later', () => {
  const before = tune.driving.weight;
  const across = (weight: number) => { tune.driving.weight = weight; const p = start(CARS[3], 100); run(p, 0.5, 1); return p.x; };
  try { expect(across(2)).toBeLessThan(across(1) * 0.9); } finally { tune.driving.weight = before; }
});
it('every car holds the tightest bend at the speed on the signs', () => {
  const map = { ...MAPS[0], gates: [], stops: [], minX: -99, maxX: 99 };
  for (const car of CARS) {
    const p = start(car, 80);
    p.s = 12800;
    while (p.s < 13700) { run80(p, map); expect(Math.abs(p.x), car.tune.name).toBeLessThan(1.8); }
  }
});
it('hard braking leaves less grip for turning', () => {
  const turn = (brake: boolean) => { const p = start(CARS[3], 140); run(p, 0.6, 1, undefined, brake); return Math.abs(p.corner); };
  expect(tune.driving.brakeTurning).toBeGreaterThan(0);
  expect(turn(true)).toBeLessThan(turn(false));
});
it('a barrier straightens the car up instead of holding it at an angle', () => {
  const p = new Player(CARS[3]);
  p.reset(6); p.v = 30; p.s = 3000;
  const right = { ...road, maxX: 7 };
  for (let i = 0; i < 120; i++) { p.v = 30; p.step(1 / 60, { steer: 1, gas: false, brake: false, horn: false }, right, false); expect(p.x).toBeLessThanOrEqual(7); }
  expect(Math.abs(p.yaw) * DEG).toBeLessThan(3);
});
