import { describe, expect, it } from 'vitest';
import { cars, KMH, trafficLevels } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game } from '../src/sim/game';
import { MAPS } from '../src/sim/maps';

/** Average number of vehicles and lane changes a minute at one level. */
function measure(map: (typeof MAPS)[number], level: keyof typeof trafficLevels) {
  let vehicles = 0, changes = 0, n = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const g = new Game(map, CARS[3], seed, undefined, trafficLevels[level]);
    g.player.s = g.player.prevS = 400; // past the queue at the toll plaza
    g.traffic.reset(g.player);
    const before = new Map<object, number>();
    for (let i = 0; i < 60 * 90; i++) {
      g.player.v = 120 * KMH;
      g.player.x = -60;
      g.traffic.step(1 / 60, g.player, false);
      g.player.s += g.player.v / 60;
      for (const v of g.traffic.pool) {
        if (!v.active) continue;
        vehicles++;
        if (v.change === 2 && before.get(v) !== 2) changes++;
        before.set(v, v.change);
      }
      n++;
    }
  }
  return { vehicles: vehicles / n, changes: changes / 4.5 };
}

describe('traffic levels', () => {
  for (const map of MAPS) {
    it(`${map.name}: each level is fuller and wilder than the last`, () => {
      const [calm, normal, busy, chaos] = (['calm', 'normal', 'busy', 'chaos'] as const).map((l) => measure(map, l));
      console.log(map.name, JSON.stringify({ calm, normal, busy, chaos }));
      expect(normal.vehicles).toBeGreaterThan(calm.vehicles);
      expect(busy.vehicles).toBeGreaterThan(normal.vehicles);
      expect(chaos.vehicles).toBeGreaterThan(busy.vehicles);
      expect(busy.changes).toBeGreaterThan(normal.changes);
      expect(chaos.changes).toBeGreaterThan(busy.changes);
    });
  }

  it('the Sportage L HEV is quicker than the 2.0', () => {
    expect(cars.sportageHev.zeroTo100).toBeLessThan(cars.sportage.zeroTo100);
    expect(cars.sportageHev.topSpeedKmh).toBeGreaterThan(cars.sportage.topSpeedKmh);
  });
});
