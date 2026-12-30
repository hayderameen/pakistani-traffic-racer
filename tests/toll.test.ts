import { describe, expect, it } from 'vitest';
import { cars, dashboards, KMH, trafficLevels } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game } from '../src/sim/game';
import { FIRST_TOWN, TOWNS, townAt, townS } from '../src/sim/gt';
import { m2Bend } from '../src/sim/m2';
import { MAPS } from '../src/sim/maps';

const idle = { steer: 0, gas: false, brake: false, horn: false };

describe.each(MAPS.map((m) => [m.name, m] as const))('%s start', (_, map) => {
  it('begins standing still before the toll plaza, with others waiting', () => {
    for (const level of Object.values(trafficLevels)) for (let seed = 1; seed <= 5; seed++) {
      const g = new Game(map, CARS[2], seed, {}, level);
      expect(g.player.v).toBe(0);
      expect(map.gates[0].s).toBeGreaterThan(g.player.s);
      const queue = g.traffic.pool.filter((v) => v.active && v.dir === 1 && v.s > g.player.s - 20 && v.s < map.gates[0].s + 5);
      expect(queue.length).toBeGreaterThan(1);
    }
  });

  it('the queue differs from run to run, clears by itself, and nobody is stuck', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const g = new Game(map, CARS[2], seed);
      const queue = g.traffic.pool.filter((v) => v.active && v.dir === 1 && v.s > 5 && v.s < map.gates[0].s);
      seen.add(queue.map((v) => `${v.type}@${v.s.toFixed()}`).join());
      const own = new Set(queue);
      g.player.x = -60; // out of everyone's way
      for (let i = 0; i < 60 * 60; i++) { g.traffic.step(1 / 60, g.player, false); for (const v of own) if (!v.active || v.s > map.gates[0].s + 10) own.delete(v); }
      expect(own.size, `seed ${seed}`).toBe(0);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('you can drive through behind the car in front, and the barrier is up when you get there', () => {
    let tolls = 0;
    const g = new Game(map, CARS[2], 3, { toll: () => tolls++ });
    const gate = map.gates[0].s;
    let lifted = false;
    for (let i = 0; i < 60 * 90 && g.player.s < gate + 40; i++) {
      const p = g.player;
      const ahead = Math.min(...g.traffic.pool.filter((v) => v.active && v.dir === 1 && Math.abs(v.x - p.x) < 2 && v.s > p.s).map((v) => v.s - p.s), 999);
      g.step({ ...idle, gas: ahead > 14 && p.v < 25 * KMH, brake: ahead < 11 });
      if (p.s > gate - 1 && p.s < gate) lifted = g.gateOpen(map.lanes.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a)).x, gate);
    }
    expect(g.player.s).toBeGreaterThan(gate);
    expect(g.crashes).toBe(0);
    expect(lifted).toBe(true);
    expect(tolls).toBe(1);
  });
});

it('the motorway curves right then back left after the plaza', () => {
  let turn = 0;
  let most = 0;
  for (let s = 80; s < 440; s++) { turn += (m2Bend(s) * 180) / Math.PI; most = Math.max(most, turn); }
  expect(most).toBeGreaterThan(30);
  expect(Math.abs(turn)).toBeLessThan(2);
});

it('GT Road towns come in their real order', () => {
  for (let i = 1; i < TOWNS.length; i++) expect(TOWNS[i].km).toBeGreaterThan(TOWNS[i - 1].km);
  expect(townS(0)).toBe(FIRST_TOWN);
  expect(townAt(TOWNS.length).name).toBe(TOWNS[0].name); // starts again
});

it('every car has a dashboard that reaches its top speed and red line', () => {
  for (const [id, c] of Object.entries(cars)) {
    const d = dashboards[id as keyof typeof cars];
    expect(d.speedMax, id).toBeGreaterThanOrEqual(c.topSpeedKmh);
    expect(d.rpmMax * 1000, id).toBeGreaterThanOrEqual(c.engine.redline * 0.97);
    expect(Number.isInteger(d.speedMax / d.speedStep), id).toBe(true);
  }
});
