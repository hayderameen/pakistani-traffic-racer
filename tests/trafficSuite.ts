import { describe, expect, it } from 'vitest';
import { KMH, type TrafficLevelId, trafficLevels } from '../src/config';
import { Game } from '../src/sim/game';
import { CARS } from '../src/sim/cars';
import type { RoadMap } from '../src/sim/maps';
import type { Controls } from '../src/sim/player';
import { MAX_VEHICLES } from '../src/sim/traffic';
import { VEHICLE_TYPES } from '../src/sim/vehicleTypes';

const idle: Controls = { steer: 0, gas: false, brake: false, horn: false };
const active = (g: Game) => g.traffic.pool.filter((v) => v.active);

/** Drives for a while with the player held out of the way at a set speed. */
function cruise(g: Game, seconds: number, kmh: number, each: () => void) {
  for (let i = 0; i < seconds * 60; i++) {
    g.player.v = kmh * KMH;
    g.player.x = -60; // off the map: watch the traffic on its own
    g.traffic.step(1 / 60, g.player, false);
    g.player.prevS = g.player.s;
    g.player.s += g.player.v / 60;
    each();
  }
}

export function overlapSuite(map: RoadMap, kmh: number, level: TrafficLevelId = 'normal') {
  describe(`${map.name}, ${level} traffic`, () => {
    {
      it(`traffic never drives through itself (you at ${kmh} km/h)`, () => {
        for (let seed = 1; seed <= 4; seed++) {
          const g = new Game(map, CARS[3], seed, undefined, trafficLevels[level]);
          let hits = 0, changes = 0, most = 0;
          cruise(g, 240, kmh, () => {
            const a = active(g);
            most = Math.max(most, a.length);
            for (let i = 0; i < a.length; i++) {
              if (a[i].change === 2) changes++;
              for (let j = i + 1; j < a.length; j++) {
                if (Math.abs(a[i].s - a[j].s) > 11) continue; // longer than any vehicle
                const p = VEHICLE_TYPES[a[i].type], q = VEHICLE_TYPES[a[j].type];
                if (Math.abs(a[i].x - a[j].x) < (p.width + q.width) / 2 &&
                    Math.abs(a[i].s - a[j].s) < (p.length + q.length) / 2) hits++;
              }
            }
          });
          expect(hits).toBe(0);
          expect(changes).toBeGreaterThan(0);
          expect(most).toBeLessThan(MAX_VEHICLES);
          expect(a_nan(g)).toBe(false);
        }
      });
    }

  });
}

export function roadSuite(map: RoadMap, level: TrafficLevelId = 'normal') {
  describe(`${map.name}, ${level} traffic`, () => {
    it('there is nearly always a way through', () => {
      const own = map.lanes.map((l, i) => ({ ...l, i })).filter((l) => l.dir === 1);
      let walls = 0, samples = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const g = new Game(map, CARS[3], seed, undefined, trafficLevels[level]);
        g.player.s = g.player.prevS = 400; // the queue at the toll plaza is meant to be a wall
        g.traffic.reset(g.player);
        let n = 0;
        cruise(g, 240, 150, () => {
          if (n++ % 30) return;
          samples++;
          const near = active(g).filter((v) => v.dir === 1 && Math.abs(v.s - g.player.s - 60) < 5);
          if (own.every((l) => near.some((v) => Math.abs(v.x - l.x) < 2))) walls++;
        });
      }
      expect(walls / samples).toBeLessThan(0.02);
    });

    it('crashes if you never steer, and can be replayed exactly', () => {
      const run = () => {
        const g = new Game(map, CARS[3], 7, undefined, trafficLevels[level]);
        let n = 0;
        while (!g.crashed && n++ < 60 * 120) g.step({ ...idle, gas: true });
        return [g.crashed, n, g.score];
      };
      const a = run();
      expect(a[0]).toBe(true);
      expect(run()).toEqual(a);
    });
  });
}

const a_nan = (g: Game) => active(g).some((v) => !Number.isFinite(v.x + v.s + v.v));

