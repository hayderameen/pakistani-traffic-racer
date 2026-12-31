import { describe, expect, it } from 'vitest';
import { online, trafficLevels } from '../src/config';
import { CARS } from '../src/sim/cars';
import { Game, STEP } from '../src/sim/game';
import { MAPS } from '../src/sim/maps';
import { SharedTraffic } from '../src/sim/shared';
import { type Friend, type Vehicle } from '../src/sim/traffic';
import { VEHICLE_TYPES } from '../src/sim/vehicleTypes';

const DELAY = 0.09; // seconds a message takes
interface Side { g: Game; shared: SharedTraffic; kmh: number }

/** Several games that only know about each other through late messages, as over the internet. */
function race(map: (typeof MAPS)[number], speeds: number[], together = true, starts: number[] = []) {
  const sides: Side[] = speeds.map((kmh, slot) => {
    const g = new Game(map, CARS[3], together ? 5 : 5 + slot, {}, trafficLevels.normal);
    if (starts[slot]) { g.player.s = g.player.prevS = starts[slot]; g.traffic.reset(g.player, true); } else g.grid(slot, speeds.length - 1);
    return { g, shared: new SharedTraffic(g, slot, together), kmh };
  });
  sides.forEach((me, i) => sides.forEach((_, j) => { if (i !== j) me.g.friends.push({ slot: j, x: 0, s: 0, v: 0, width: 1.8, length: 4.6, live: true, solid: false }); }));
  const post: { at: number; to: Side; from: number; rows: number[][] }[] = [];
  let time = 0;
  const step = () => {
    time += STEP;
    sides.forEach(({ g, kmh }) => {
      for (const f of g.friends) { const o = sides[f.slot].g.player; Object.assign(f, { x: o.x, s: o.s, v: o.v }); }
      const p = g.player; // glides along, whatever is in the way: this is about the traffic
      p.prevS = p.s; p.prevX = p.x;
      p.v += Math.max(-6 * STEP, Math.min(4 * STEP, kmh / 3.6 - p.v));
      p.s += p.v * STEP;
      g.traffic.step(STEP, p, false);
    });
    if (Math.round(time / STEP) % Math.round(60 / online.trafficPerSecond) === 0) sides.forEach((me, from) => {
      const rows = me.shared.report();
      if (rows) sides.forEach((to, j) => { if (j !== from) post.push({ at: time + DELAY, to, from, rows }); });
    });
    while (post.length && post[0].at <= time) {
      const m = post.shift()!;
      m.to.shared.receive(m.to.g.friends.find((f) => f.slot === m.from)!, DELAY, m.rows);
    }
  };
  return { sides, step, time: () => time };
}
const active = (g: Game) => g.traffic.pool.filter((v) => v.active);

describe('traffic shared between friends', () => {
  for (const map of MAPS) {
    it(`${map.id}: nearby players see the same vehicles in the same places`, () => {
      const { sides: [a, b, c], step } = race(map, [105, 95, 120]);
      let compared = 0, missing = 0, worst = 0, off = 0;
      for (let i = 0; i < 60 * 75; i++) {
        step();
        if (i < 180 || i % 30) continue;
        for (const [m, n] of [[a, b], [b, a], [a, c], [c, b]]) for (const v of active(m.g)) {
          const near = [m, n].every(({ g }) => v.s > g.player.s - (v.dir === 1 ? 150 : 35) && v.s < g.player.s + 500);
          if (!near) continue;
          compared++;
          const w = active(n.g).find((q) => q.id === v.id);
          if (!w) { missing++; continue; }
          const d = Math.hypot(w.s - v.s, w.x - v.x);
          off += d;
          worst = Math.max(worst, d);
        }
      }
      expect(compared).toBeGreaterThan(2000);
      expect(missing / compared).toBeLessThan(0.01);
      expect(off / compared).toBeLessThan(0.3);
      expect(worst).toBeLessThan(4);
    });

    it(`${map.id}: no more traffic than when you are alone, nothing pops up close by, and none of it overlaps`, () => {
      const alone = race(map, [100]);
      const { sides, step } = race(map, [100, 100, 104]);
      let [solo, joint, popped, inside, moments] = [0, 0, 0, 0, 0];
      const seen = sides.map(() => new Map<Vehicle, number>());
      for (let i = 0; i < 60 * 75; i++) {
        alone.step();
        step();
        sides.forEach(({ g }, k) => {
          for (const v of g.traffic.pool) {
            const was = seen[k].get(v);
            const now = v.active ? v.id || -1 : 0;
            const swapped = was !== undefined && was !== now && !(was === -1 && now > 0);
            if (i > 60 && swapped && v.s > g.player.s - (v.dir === 1 ? 100 : 40) && v.s < g.player.s + 250) popped++;
            seen[k].set(v, now);
          }
        });
        if (i < 600 || i % 60) continue;
        moments++;
        solo += active(alone.sides[0].g).length;
        const list = active(sides[0].g);
        joint += list.filter((v) => v.s > sides[0].g.player.s - 230 && v.s < sides[0].g.player.s + 900).length;
        for (const v of list) for (const w of list) {
          if (v.id < w.id && Math.abs(v.x - w.x) < (VEHICLE_TYPES[v.type].width + VEHICLE_TYPES[w.type].width) / 2 - 0.15 && Math.abs(v.s - w.s) < (VEHICLE_TYPES[v.type].length + VEHICLE_TYPES[w.type].length) / 2 - 0.3) inside++;
        }
      }
      expect(joint / solo).toBeGreaterThan(0.75);
      expect(joint / solo).toBeLessThan(1.25);
      expect(popped).toBeLessThanOrEqual(2);
      expect(inside).toBeLessThanOrEqual(moments * 0.05);
    });
  }

  it('settles again when somebody catches up from far behind', () => {
    const { sides, step } = race(MAPS[0], [70, 200], false, [6000, 3500]);
    let popped = 0;
    const seen = sides.map(() => new Map<Vehicle, number>());
    let met = false;
    for (let i = 0; i < 60 * 80; i++) {
      step();
      sides.forEach(({ g }, k) => { for (const v of g.traffic.pool) {
        const was = seen[k].get(v), now = v.active ? v.id || -1 : 0;
        if (was !== undefined && was !== now && !(was === -1 && now > 0) && v.s > g.player.s - (v.dir === 1 ? 100 : 40) && v.s < g.player.s + 250) popped++;
        seen[k].set(v, now);
      } });
      met ||= sides[1].g.player.s > sides[0].g.player.s;
    }
    expect(met).toBe(true);
    expect(popped).toBeLessThanOrEqual(4);
  });

  it('gives a vehicle to whoever hits it, and carries on when a friend disappears', () => {
    const { sides: [a, b], step } = race(MAPS[0], [90, 90]);
    for (let i = 0; i < 300; i++) step();
    const v = active(b.g).find((q) => q.owner === 0)!;
    b.g.traffic.take(v, 1.5);
    v.wrecked = true;
    for (let i = 0; i < 40; i++) step();
    const same = active(a.g).find((q) => q.id === v.id)!;
    expect(same.owner).toBe(1);
    expect(same.wrecked).toBe(true);
    b.g.friends[0].live = false;
    a.shared.report = () => null;
    const count = active(b.g).length;
    for (let i = 0; i < 90; i++) { step(); b.g.friends[0].live = false; }
    expect(active(b.g).every((q) => q.owner === -1)).toBe(true);
    expect(active(b.g).length).toBeGreaterThan(count * 0.7);
  });

  it('ignores nonsense from another computer', () => {
    const { sides: [a] } = race(MAPS[0], [90, 90]);
    const before = active(a.g).length;
    const f: Friend = a.g.friends[0];
    a.shared.receive(f, 0.1, [[], [1e12, 999, 0, 0, 10, 0, 0, 5, 5, 0], [1e12, 1, 0, 77, 10, 0, 0, 5, 5, 0], [-4, 1, 0, 0, 10, 0, 0, 5, 5, 0], [1e12, 1, 5, 0, 1e9, 0, 0, 5, 5, 0], [1e12, 1.5, 0, 0.5, 10, 0, 0, 5, 5, 0]]);
    expect(active(a.g).length).toBeLessThanOrEqual(before);
    a.g.traffic.step(STEP, a.g.player, false);
    expect(active(a.g).every((v) => Number.isFinite(v.s) && VEHICLE_TYPES[v.type])).toBe(true);
  });
});

describe('friends’ cars on the road', () => {
  const pair = () => {
    const g = new Game(MAPS[0], CARS[3], 1);
    for (const v of g.traffic.pool) v.active = false;
    g.traffic.step = () => {};
    const f: Friend = { slot: 1, x: 0, s: 0, v: 0, width: 1.8, length: 4.6, live: true, solid: true };
    g.friends.push(f);
    g.player.s = g.player.prevS = 3000;
    g.player.v = 30;
    return { g, f };
  };
  const go = { steer: 0, gas: true, brake: false, horn: false };

  it('push you aside without a crash', () => {
    const { g, f } = pair();
    Object.assign(f, { x: g.player.x + 1.4, s: 3000, v: 30 });
    for (let i = 0; i < 30; i++) { f.s = g.player.s; g.step(go); }
    expect(g.crashed).toBe(false);
    expect(f.x - g.player.x).toBeGreaterThan(1.6);
  });
  it('stop you from driving through them from behind', () => {
    const { g, f } = pair();
    Object.assign(f, { x: g.player.x, s: 3020, v: 10 });
    for (let i = 0; i < 180; i++) { f.s += 10 / 60; f.x = g.player.x; g.step(go); expect(f.s - g.player.s).toBeGreaterThan(4); }
    expect(g.crashed).toBe(false);
  });
  it('start side by side in rows', () => {
    for (const map of MAPS) {
      const spots = online.colors.map((_, slot) => { const g = new Game(map, CARS[3], 1); g.grid(slot, online.colors.length - 1); return g.player; });
      for (const p of spots) for (const q of spots) if (p !== q) expect(Math.abs(p.x - q.x) > 3 || Math.abs(p.s - q.s) > 7).toBe(true);
    }
  });
  it('keep the whole grid clear of traffic', () => {
    const last = online.colors.length - 1;
    for (const map of MAPS) for (let seed = 1; seed <= 10; seed++) {
      const g = new Game(map, CARS[3], seed, {}, trafficLevels.chaos);
      g.grid(0, last);
      const front = g.player.s;
      expect(g.traffic.pool.some((v) => v.active && v.dir === 1 && v.s > -9 && v.s < front + 9), `${map.id} ${seed}`).toBe(false);
    }
  });
});

describe('joining a race beside a friend', () => {
  it('puts you next to them, in a free lane going your way, at their speed', () => {
    for (const map of MAPS) for (const x of map.lanes.map((l) => l.x)) {
      const g = new Game(map, CARS[3], 9, {}, trafficLevels.chaos);
      const other: Friend = { slot: 2, s: 5002, x: map.lanes.find((l) => l.dir === 1)!.x, v: 30, width: 1.9, length: 4.7, live: true, solid: true };
      g.dropIn({ s: 5000, x }, 33, [other]);
      const p = g.player;
      expect(map.lanes.some((l) => l.dir === 1 && l.x === p.x)).toBe(true);
      expect(5000 - p.s).toBeLessThan(20);
      for (const o of [{ s: 5000, x }, other]) expect(Math.abs(o.x - p.x) > 1.9 || Math.abs(o.s - p.s) > 5, `${map.id} ${x}`).toBe(true);
      expect(p.v).toBe(33);
      expect(g.ghost).toBeGreaterThan(0);
      expect(g.joinedLate).toBe(true);
      for (let i = 0; i < 120; i++) g.step({ steer: 0, gas: true, brake: false, horn: false });
      expect(g.crashed).toBe(false);
    }
  });
  it('never asks a slow car for more than it can do, or starts before the road does', () => {
    const slow = CARS.reduce((a, b) => (b.tune.topSpeedKmh < a.tune.topSpeedKmh ? b : a));
    const g = new Game(MAPS[1], slow, 9, {}, trafficLevels.normal);
    g.dropIn({ s: 2, x: g.player.x }, 90, []);
    expect(g.player.v * 3.6).toBeLessThanOrEqual(slow.tune.topSpeedKmh + 0.01);
    expect(g.player.s).toBeGreaterThanOrEqual(0);
  });
});

it('somebody who joins beside you sees your traffic, and none of yours disappears', () => {
  for (const map of MAPS) for (const seed of [3, 8]) {
    const make = (slot: number) => { const g = new Game(map, CARS[3], seed, {}, trafficLevels.normal); return { g, shared: new SharedTraffic(g, slot, false), slot }; };
    const own = map.lanes.filter((l) => l.dir === 1);
    const host = make(0);
    let late: ReturnType<typeof make> | undefined;
    const post: { at: number; to: typeof host; from: typeof host; rows: number[][]; fresh: boolean }[] = [];
    const meet = (me: typeof host, o: typeof host, fresh = false) => {
      const p = o.g.player;
      me.g.friends.splice(0, 9, { slot: o.slot, s: p.s, x: p.x, v: p.v, width: 1.8, length: 4.6, live: true, solid: false, fresh });
    };
    const view = (q: typeof host) => new Set(active(q.g).filter((v) => v.s > q.g.player.s - (v.dir === 1 ? 100 : 30) && v.s < q.g.player.s + 450).map((v) => v.id));
    let vanished = 0;
    for (let i = 0; i < 60 * 24; i++) {
      const time = i * STEP;
      if (i === 60 * 20) {
        late = make(1);
        meet(late, host);
        late.g.dropIn({ s: host.g.player.s, x: host.g.player.x }, 28, []);
        late.shared.refresh();
      }
      for (const me of late ? [host, late] : [host]) {
        const o = me === host ? late : host;
        if (o) meet(me, o, o.shared.fresh);
        me.g.ghost = 9;
        me.g.player.v = 28;
        me.g.player.x = me.g.player.prevX = own[me.slot].x;
        me.g.step({ steer: 0, gas: false, brake: false, horn: false });
        const rows = o && i % 12 === me.slot * 5 ? me.shared.report() : null;
        if (rows) post.push({ at: time + DELAY, to: o!, from: me, rows, fresh: me.shared.fresh });
      }
      while (post.length && post[0].at <= time) {
        const m = post.shift()!;
        const before = view(m.to);
        m.to.shared.receive(m.to.g.friends[0], DELAY, m.rows);
        if (m.to === host) for (const id of before) if (id && !view(host).has(id)) vanished++;
      }
    }
    expect(vanished, `${map.id} ${seed}`).toBe(0);
    const [mine, theirs] = [view(host), view(late!)];
    expect([...mine].filter((id) => theirs.has(id)).length / mine.size).toBeGreaterThan(0.9);
  }
});
