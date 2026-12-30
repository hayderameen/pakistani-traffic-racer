import { describe, expect, it } from 'vitest';
import { KMH, tune } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game, type GameEvents, type GameRules } from '../src/sim/game';
import { MAPS } from '../src/sim/maps';

const idle = { steer: 0, gas: false, brake: false, horn: false };

/** Drives into something standing still. */
function crash(events: GameEvents = {}, rules?: Partial<GameRules>) {
  const g = new Game(MAPS[0], CARS[3], 1, events, undefined, rules);
  for (const v of g.traffic.pool) v.active = false;
  g.traffic.step = () => {};
  const wall = g.traffic.pool[0];
  Object.assign(wall, { active: true, type: 1, dir: 1, lane: 1, x: 0, prevX: 0, s: 2030, prevS: 2030, v: 0 });
  Object.assign(g.player, { s: 2000, prevS: 2000, x: 0, prevX: 0, v: 100 * KMH });
  let n = 0;
  while (!g.crashed && n++ < 300) g.step({ ...idle, gas: true });
  return { g, wall };
}

describe('after a crash', () => {
  it('you come back rolling, untouchable for 3 seconds, and the run goes on', () => {
    let seconds = 0;
    const { g } = crash({ respawn: (t) => { seconds = t; } });
    expect(g.crashed).toBe(true);
    const score = g.score;
    for (let i = 0; i < tune.respawn.waitAfterCrash * 60 + 2; i++) g.step(idle);
    expect(g.crashed).toBe(false);
    expect(seconds).toBe(3);
    expect(g.ghost).toBeGreaterThan(2.9);
    expect(g.player.v / KMH).toBeGreaterThan(tune.respawn.kmh * 0.9);
    expect(g.score).toBeGreaterThanOrEqual(score);
    for (let i = 0; i < 60 * 3; i++) g.step({ ...idle, gas: true });
    expect(g.ghost).toBe(0);
  });

  it('you pass straight through others meanwhile, and never turn solid inside one', () => {
    const { g, wall } = crash();
    g.respawn();
    wall.s = wall.prevS = g.player.s + 30;
    for (let i = 0; i < 60 * 2.5; i++) g.step({ ...idle, gas: true });
    expect(g.player.s).toBeGreaterThan(wall.s + 5);
    expect(g.crashed).toBe(false);
    g.respawn();
    for (let i = 0; i < 60 * 5; i++) { wall.s = wall.prevS = g.player.s; wall.x = g.player.x; g.step(idle); }
    expect(g.ghost).toBeGreaterThan(0);
    wall.active = false;
    for (let i = 0; i < 10; i++) g.step(idle);
    expect(g.ghost).toBe(0);
  });

  it('a mode without respawning stays crashed', () => {
    const { g } = crash({}, { respawn: false });
    for (let i = 0; i < 60 * 6; i++) g.step(idle);
    expect(g.crashed).toBe(true);
    expect(g.crashes).toBe(1);
  });
});
