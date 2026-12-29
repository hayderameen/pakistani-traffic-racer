import { describe, expect, it } from 'vitest';
import { KMH, trafficLevels, tune } from '../src/config';
import { type CarId, CARS } from '../src/sim/cars';
import { Game } from '../src/sim/game';
import { MAPS } from '../src/sim/maps';
import type { Controls } from '../src/sim/player';
import { type Pothole, wheelOver } from '../src/sim/potholes';

const idle: Controls = { steer: 0, gas: false, brake: false, horn: false };
const [motorway, gtRoad] = MAPS;
const car = (id: CarId) => CARS.find((c) => c.id === id)!;
const hole = (r: number, depth: number) => ({ active: true, s: 0, x: 0, rx: r, rz: r, depth, wet: false }) as Pothole;
const force = (r: number, depth: number, kmh: number) => wheelOver(hole(r, depth), 0, kmh * KMH, 0.31, 1)?.force ?? 0;

/** Drives one car over one hole with nothing else about. */
function hit(id: CarId, r: number, depth: number, kmh: number, x = 1) {
  const g = new Game(gtRoad, car(id), 1);
  for (const v of g.traffic.pool) v.active = false;
  for (const h of g.potholes.pool) h.active = false;
  const p = g.player;
  p.v = kmh * KMH;
  p.x = 0;
  Object.assign(g.potholes.pool[0], hole(r, depth), { s: p.s + 12, x: x * p.width * 0.42 });
  let sway = 0, aside = 0, lost = 0;
  for (let i = 0; i < 90; i++) {
    const before = p.v;
    p.bumps(1 / 60, g.potholes, { force: 0, drop: 0, side: 0 });
    lost += before - p.v;
    p.step(1 / 60, { ...idle, gas: true }, gtRoad, false);
    sway = Math.max(sway, Math.abs(p.lean));
    aside = Math.max(aside, Math.abs(p.x));
  }
  return { sway, aside, lost: lost / (kmh * KMH) };
}

describe('potholes', () => {
  it('you glide over a small one at speed but feel it slowly; a crater gets worse with speed', () => {
    expect(force(0.24, 0.06, 110)).toBeLessThan(0.05);
    expect(force(0.24, 0.06, 35)).toBeGreaterThan(0.1);
    expect(force(1, 0.16, 110)).toBeGreaterThan(force(1, 0.16, 40) * 1.7);
    expect(force(1, 0.16, 110)).toBeGreaterThan(0.8);
  });
  it('a bigger hole is never gentler at the same speed', () => {
    for (const kmh of [30, 60, 100, 150]) {
      let last = 0;
      for (let r = 0.2; r <= 1.1; r += 0.1) { const f = force(r, 0.03 + r * 0.14, kmh); expect(f).toBeGreaterThanOrEqual(last - 1e-9); last = f; }
    }
  });
  it('a hard hit slows the car, drags it to that side and rocks it; a Land Cruiser copes better than an Alto', () => {
    const alto = hit('alto', 0.9, 0.15, 100);
    const cruiser = hit('landCruiser300', 0.9, 0.15, 100);
    expect(alto.lost).toBeGreaterThan(0.05);
    expect(alto.lost).toBeLessThan(0.35);
    expect(alto.aside).toBeGreaterThan(0.1);
    expect(alto.sway).toBeGreaterThan(cruiser.sway * 1.5);
    expect(alto.lost).toBeGreaterThan(cruiser.lost);
    const straddled = hit('alto', 0.3, 0.07, 100, 0);
    expect(straddled.lost).toBe(0); // it passed between the wheels
  });
  it('one hole alone never rolls a car that is driving straight', () => {
    for (const c of CARS) for (const kmh of [60, 100, 140]) {
      const g = new Game(gtRoad, c, 1);
      for (const h of g.potholes.pool) h.active = false;
      const p = g.player;
      p.v = kmh * KMH; p.x = 0;
      Object.assign(g.potholes.pool[0], hole(1.1, 0.18), { s: p.s + 12, x: p.width * 0.42 });
      for (let i = 0; i < 180; i++) { p.step(1 / 60, idle, gtRoad, false); p.bumps(1 / 60, g.potholes, { force: 0, drop: 0, side: 0 }); expect(p.tip, `${c.tune.name} at ${kmh}`).toBeLessThan(1); }
    }
  });
  it('they are on GT Road only, in every size, and more of them in chaos', () => {
    const count = (level: keyof typeof trafficLevels, map = gtRoad) => {
      const g = new Game(map, CARS[0], 5, undefined, trafficLevels[level]);
      const seen = new Set<number>(); let small = 0, big = 0;
      for (let s = 0; s < 8000; s += 20) {
        g.potholes.update(s);
        for (const h of g.potholes.pool) if (h.active && !seen.has(h.s)) { seen.add(h.s); if (h.rx < 0.35) small++; if (h.rx > 0.8) big++; }
        expect(g.potholes.pool.filter((h) => h.active).length).toBeLessThan(g.potholes.pool.length); // never runs out of slots
      }
      return { n: seen.size, small, big };
    };
    expect(count('normal', motorway).n).toBe(0);
    const normal = count('normal'), chaos = count('chaos');
    expect(normal.small).toBeGreaterThan(20);
    expect(normal.big).toBeGreaterThan(5);
    expect(chaos.n).toBeGreaterThan(normal.n * 1.4);
  });
  it('careful drivers miss holes that careless ones hit, and nobody leaves their lane to do it', () => {
    const run = (dodgers: number) => {
      const was = tune.potholes.dodgers;
      tune.potholes.dodgers = dodgers;
      let hits = 0;
      for (const seed of [1, 2, 3]) {
        const g = new Game(gtRoad, CARS[3], seed, undefined, trafficLevels.normal);
        const before = new Map<object, number>();
        for (let i = 0; i < 60 * 60; i++) {
          g.player.prevS = g.player.s; g.player.v = 90 * KMH; g.player.x = -60; g.player.s += g.player.v / 60;
          g.traffic.step(1 / 60, g.player, false);
          for (const v of g.traffic.pool) {
            if (!v.active) continue;
            if (v.hop === 0 && before.get(v) !== 0) hits++;
            before.set(v, v.hop);
            expect(Math.abs(v.x - v.base)).toBeLessThan(1.3);
          }
        }
      }
      tune.potholes.dodgers = was;
      return hits;
    };
    const none = run(0), all = run(1);
    expect(none).toBeGreaterThan(50);
    expect(all).toBeLessThan(none * 0.6);
    expect(all).toBeGreaterThan(0);
  });
});
