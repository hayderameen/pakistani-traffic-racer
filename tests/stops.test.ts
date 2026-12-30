import { describe, expect, it } from 'vitest';
import { KMH, m2 } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game, type Progress } from '../src/sim/game';
import { MAPS } from '../src/sim/maps';
import { room, type Stop, YARD } from '../src/sim/stops';

const idle = { steer: 0, gas: false, brake: false, horn: false };
const map = MAPS[0];
const stops = map.stops!;
const at = (stop: Stop, a: number, x: number, car = CARS[3], from?: Progress, seen: { yard: string[]; saved: string[] } = { yard: [], saved: [] }) => {
  const g = new Game(map, car, 1, { yard: (q) => seen.yard.push(q.id), checkpoint: (q) => seen.saved.push(q.id) }, undefined, {}, from);
  for (const v of g.traffic.pool) v.active = false;
  g.traffic.step = () => {};
  g.player.s = g.player.prevS = stop.s + a;
  g.player.x = g.player.prevX = x;
  return g;
};
const towards = (g: Game, x: number) => Math.max(-1, Math.min(1, (x - g.player.x) * 0.5 - g.player.vx * 0.2));

describe('rest areas', () => {
  it('are the five real ones, in order', () => {
    expect(stops.map((s) => s.name)).toEqual(['Sukheki', 'Sial', 'Bhera', 'Kallar Kahar', 'Chakri']);
  });

  it('every car can pull in from 110 km/h, stop in the bay, and drive out again', () => {
    for (const car of CARS) for (const stop of stops) {
      const seen = { yard: [] as string[], saved: [] as string[] };
      const g = at(stop, -230, -3.6, car, undefined, seen);
      const p = g.player;
      p.v = 110 * KMH;
      for (let i = 0; i < 60 * 40 && !seen.saved.length; i++) {
        const left = stop.s - p.s;
        const wish = left < 25 ? 0 : Math.min(60, 18 + left * 0.25) * KMH;
        g.step({ ...idle, steer: p.s > stop.s - 165 ? towards(g, YARD.bayX) : 0, brake: p.v > wish, gas: p.v < wish - 1 });
      }
      expect(seen, `${car.tune.name} at ${stop.name}`).toEqual({ yard: [stop.id], saved: [stop.id] });
      expect(Math.abs(p.x - YARD.bayX)).toBeLessThan(2.5);
      expect(g.crashes).toBe(0);
      for (let i = 0; i < 60 * 60 && p.s < stop.s + 200; i++) g.step({ ...idle, gas: p.v < 60 * KMH, steer: towards(g, p.s < stop.s + 88 ? -20 : -3.6) });
      expect(p.s).toBeGreaterThanOrEqual(stop.s + 200);
      expect(p.x).toBeGreaterThan(-7.41);
    }
  });

  it('driving past on the motorway is unchanged, and never lets you through the island', () => {
    for (let a = -220; a <= 220; a += 1) {
      expect(room(map, stops[1].s + a, 0)).toEqual(expect.objectContaining({ max: map.maxX }));
      for (const x of [-7.4, -11.5, -14.2, -30]) { const { min, max } = room(map, stops[1].s + a, x); expect(max).toBeGreaterThanOrEqual(min); }
    }
    const g = at(stops[1], -60, -7);
    for (let i = 0; i < 120; i++) { g.player.v = 20; g.step({ ...idle, steer: -1 }); }
    expect(g.player.s).toBeLessThan(stops[1].s + 60);
    expect(g.player.x).toBeGreaterThan(-7.41);
  });

  it('saves only when you stand still in the bay, and only once', () => {
    const seen = { yard: [] as string[], saved: [] as string[] };
    const g = at(stops[2], 0, YARD.bayX, undefined, undefined, seen);
    for (let i = 0; i < 60; i++) { g.player.v = 5; g.step(idle); }
    expect(seen.saved).toEqual([]);
    g.player.s = stops[2].s;
    for (let i = 0; i < 600; i++) g.step({ ...idle, brake: true });
    expect(seen.saved).toEqual(['bheraServices']);
    expect(g.score).toBeGreaterThanOrEqual(m2.stopBonus);
    expect(g.score).toBeLessThan(m2.stopBonus + 200);
  });

  it('carries on from a checkpoint with the score, time and stops you had, among normal traffic', () => {
    const first = at(stops[0], 0, YARD.bayX);
    first.score = 4321; first.time = 200;
    for (let i = 0; i < 90; i++) first.step({ ...idle, brake: true });
    const saved = JSON.parse(JSON.stringify(first.progress(stops[0]))) as Progress;
    const g = new Game(map, CARS[5], 9, {}, undefined, {}, saved);
    expect(g.player.s).toBe(stops[0].s);
    expect(g.player.v).toBe(0);
    expect(g.score).toBe(saved.score);
    expect(g.time).toBe(saved.time);
    expect([...g.visited]).toEqual(['sukheki']);
    const near = g.traffic.pool.filter((v) => v.active && Math.abs(v.s - g.player.s) < 720).length;
    expect(near).toBeGreaterThan(8);
    expect(g.traffic.pool.filter((v) => v.active && v.s < g.player.s - 400)).toEqual([]);
    for (let i = 0; i < 60 * 20; i++) g.step(idle);
    expect(g.crashes).toBe(0);
  });

  it('pays extra for stopping at all five', () => {
    const visited = stops.slice(0, 4).map((s) => s.id);
    const g = at(stops[4], 0, YARD.bayX, undefined, { stop: stops[4].id, score: 0, time: 0, nearMisses: 0, crashes: 0, visited });
    for (let i = 0; i < 90; i++) g.step({ ...idle, brake: true });
    expect(g.score).toBe(m2.stopBonus + m2.allStopsBonus);
  });
});
