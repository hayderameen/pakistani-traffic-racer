import { describe, expect, it } from 'vitest';
import { KMH, m2 } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game } from '../src/sim/game';
import { CANALS, EXITS, m2Bend, m2Hill, M2_LENGTH, PLACES, realKm, RIVERS, RUNWAY, TOLLS } from '../src/sim/m2';
import { MAPS } from '../src/sim/maps';

const motorway = MAPS.find((m) => m.id === 'motorway')!;
const still = { gas: false, brake: false, steer: 0, horn: false };

/** Drives at a steady speed on an empty road. */
function drive(from: number, kmh: number) {
  let arrivals = 0;
  const g = new Game(motorway, CARS[3], 1, { arrive: () => arrivals++ });
  g.player.s = from;
  for (const v of g.traffic.pool) v.active = false;
  g.traffic.step = () => {};
  let steps = 0;
  while (!g.arrived && steps++ < 60 * 900) { g.player.v = kmh * KMH; g.step(still); }
  return { g, arrivals: () => arrivals };
}

describe('Lahore to Islamabad', () => {
  it('takes about 10 minutes at 120 km/h', () => {
    const { g } = drive(0, 120);
    expect(g.arrived).toBe(true);
    expect(g.time / 60).toBeGreaterThan((m2.lengthKm / 2) * 0.98);
    expect(g.time / 60).toBeLessThan((m2.lengthKm / 2) * 1.02);
  });

  it('arrives once, gives the bonus, then rolls to a stop without crashing', () => {
    const { g, arrivals } = drive(M2_LENGTH - 200, 120);
    const score = g.score;
    expect(score).toBeGreaterThanOrEqual(m2.arriveBonus);
    for (let i = 0; i < 60 * 30; i++) g.step(still);
    expect(arrivals()).toBe(1);
    expect(g.score).toBe(score);
    expect(g.crashed).toBe(false);
    expect(g.player.v).toBeLessThan(1);
  });

  it('has every place in order, in the game and in real life', () => {
    for (let i = 1; i < PLACES.length; i++) {
      expect(PLACES[i].s, PLACES[i].name).toBeGreaterThan(PLACES[i - 1].s);
      expect(PLACES[i].km, PLACES[i].name).toBeGreaterThan(PLACES[i - 1].km);
    }
    expect(PLACES[PLACES.length - 1].s).toBeLessThanOrEqual(M2_LENGTH);
    expect(realKm(M2_LENGTH)).toBe(354);
  });

  it('is straight and level on bridges and at toll plazas', () => {
    const check = (s: number) => { expect(Math.abs(m2Bend(s))).toBeLessThan(1e-6); expect(Math.abs(m2Hill(s))).toBeLessThan(1e-6); };
    for (const r of RIVERS) for (let s = r.from; s <= r.to; s += 10) check(s);
    for (const t of TOLLS) for (let s = t - 40; s <= t + 40; s += 10) check(s);
  });

  it('keeps the runway straight, and room between exits, rivers and canals', () => {
    for (let s = RUNWAY.from; s <= RUNWAY.to; s += 20) expect(Math.abs(m2Bend(s))).toBeLessThan(2e-4);
    for (let i = 1; i < EXITS.length; i++) expect(EXITS[i].s - EXITS[i - 1].s).toBeGreaterThan(400);
    for (const c of CANALS) for (const e of EXITS) expect(Math.abs(c - e.s)).toBeGreaterThan(190);
    for (const r of RIVERS) for (const e of EXITS) expect(Math.min(Math.abs(r.from - e.s), Math.abs(r.to - e.s)), `${r.id} ${e.id}`).toBeGreaterThan(200);
  });
});
