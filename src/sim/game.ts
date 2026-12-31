import { KMH, m2, online, type TrafficLevel, tune } from '../config';
import type { CarType } from './cars';
import type { RoadMap } from './maps';
import { Player, type Controls } from './player';
import { Potholes } from './potholes';
import { Rng } from './rng';
import { type Stop, YARD, yardAt } from './stops';
import { type Body, type Friend, Traffic } from './traffic';
import { VEHICLE_TYPES } from './vehicleTypes';

export const STEP = 1 / 60;

const COAST: Controls = { steer: 0, gas: false, brake: false, horn: false };

export interface GameEvents {
  nearMiss?(points: number, combo: number, oncoming: boolean): void;
  bump?(): void;
  /** force: 0 = glided over, 1 = hard hit */
  pothole?(force: number, side: number, drop: number): void;
  crash?(rolled: boolean): void;
  arrive?(): void;
  /** back on the road, untouchable for a moment */
  respawn?(seconds: number): void;
  /** drove through a toll plaza */
  toll?(index: number): void;
  /** turned off into a rest area */
  yard?(stop: Stop): void;
  /** stopped there: a checkpoint. `all` = this was the last one missing */
  checkpoint?(stop: Stop, points: number, all: boolean): void;
}

/** Enough to carry on later from a checkpoint. */
export interface Progress { stop: string; score: number; time: number; nearMisses: number; crashes: number; visited: string[] }

/** What different game modes may change. */
export interface GameRules {
  /** true = a crash costs time, not the run */
  respawn: boolean;
}

/**
 * The whole game without any graphics. It runs in fixed 1/60 s steps from a
 * seed plus the player's controls, which keeps it testable and leaves the
 * door open for multiplayer later.
 */
export class Game {
  readonly player: Player;
  readonly traffic: Traffic;
  readonly potholes: Potholes;
  score = 0;
  combo = 0;
  comboTimer = 0;
  nearMisses = 0;
  crashed = false;
  crashSpin = 0;
  rolled = false; // this crash is a rollover
  crashes = 0;
  ghost = 0; // seconds left of being untouchable
  private wait = 0; // seconds until you are put back on the road
  readonly rules: GameRules;
  time = 0;
  joinedLate = false; // did not drive the whole way, so the time does not count
  arrived = false; // reached the end of the road; the car now rolls to a stop by itself
  /** rest areas you have stopped at in this run */
  readonly visited = new Set<string>();
  private yard?: Stop; // the one you are in
  private rested = 0; // seconds you have stood still in it
  private bumpCooldown = 0;
  /** Other players' cars, when you play with friends */
  readonly friends: Friend[] = [];
  private knock = { force: 0, drop: 0, side: 0 };

  constructor(readonly map: RoadMap, readonly car: CarType, seed: number, private events: GameEvents = {}, level?: TrafficLevel, rules: Partial<GameRules> = {}, from?: Progress) {
    this.rules = { respawn: tune.respawn.enabled > 0, ...rules };
    this.player = new Player(car);
    this.potholes = new Potholes(map, seed, level);
    this.traffic = new Traffic(map, new Rng(seed), level, this.potholes);
    const own = map.lanes.filter((l) => l.dir === 1);
    this.player.reset(own[Math.floor(own.length / 2)].x);
    const stop = from && map.stops?.find((q) => q.id === from.stop);
    if (from && stop) { // parked where you left off
      this.player.x = this.player.prevX = YARD.bayX;
      this.player.s = this.player.prevS = stop.s;
      this.player.v = 0;
      this.score = from.score; this.time = from.time; this.nearMisses = from.nearMisses; this.crashes = from.crashes;
      from.visited.forEach((id) => this.visited.add(id));
      this.yard = stop;
    }
    this.traffic.reset(this.player, !!stop);
    this.traffic.friends = this.friends;
  }

  step(controls: Controls): void {
    const dt = STEP;
    this.time += dt;
    this.player.step(dt, this.arrived ? COAST : controls, this.map, this.crashed, this.ghost > 0);
    this.player.bumps(dt, this.potholes, this.knock);
    if (this.knock.drop > 0.004 && !this.crashed) this.events.pothole?.(this.knock.force, this.knock.side, this.knock.drop);
    this.traffic.step(dt, this.player, controls.horn && !this.crashed);
    if (this.crashed && this.rules.respawn && (this.wait -= dt) <= 0) this.respawn();
    if (this.crashed || this.arrived) return;
    if (this.ghost > 0) this.fade(dt);
    this.map.gates.forEach((g, i) => { if (this.player.s >= g.s && this.player.prevS < g.s) this.events.toll?.(i); });
    this.rest(dt);
    if (this.map.length && this.player.s >= this.map.length) {
      this.arrived = true;
      this.score += m2.arriveBonus;
      this.events.arrive?.();
      return;
    }
    if (this.player.tip >= 1) {
      this.rolled = true;
      this.crash();
      return;
    }

    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
    this.bumpCooldown -= dt;
    if (this.ghost <= 0) { this.contacts(); if (!this.crashed) this.friendly(); }
    const kmh = this.player.v / KMH;
    if (kmh > 50) this.score += this.player.v * dt * (kmh / 100); // faster = more per metre
  }

  /** Puts the players side by side in rows, so that nobody starts inside somebody else. */
  grid(slot: number, last: number): void {
    const own = this.map.lanes.filter((l) => l.dir === 1);
    const n = own.length;
    const p = this.player;
    p.x = p.prevX = own[((n >> 1) + slot) % n].x;
    const front = Math.floor(last / n) * 8;
    p.s = p.prevS = front - Math.floor(slot / n) * 8;
    for (const v of this.traffic.pool) if (v.dir === 1 && v.s > -9 && v.s < Math.max(24, front) + 9) v.active = false;
  }

  /** Joins a race that is already going: next to somebody, at their speed, and untouchable for a moment. */
  dropIn(beside: { s: number; x: number }, v: number, others: readonly Body[]): void {
    const p = this.player;
    const lanes = this.map.lanes.filter((l) => l.dir === 1).sort((a, b) => Math.abs(a.x - beside.x) - Math.abs(b.x - beside.x));
    const free = (x: number, s: number) => [{ ...beside, width: 1.9, length: 4.6 }, ...others]
      .every((o) => Math.abs(o.x - x) > (o.width + p.width) / 2 + 0.2 || Math.abs(o.s - s) > (o.length + p.length) / 2 + 3);
    let [x, s] = [lanes[0].x, beside.s];
    search: for (let back = 0; back < 120; back += 6) {
      for (const l of lanes) if (free(l.x, beside.s - back)) { x = l.x; s = beside.s - back; break search; }
    }
    p.x = p.prevX = x;
    p.s = p.prevS = Math.max(0, s);
    p.v = Math.min(v, this.car.tune.topSpeedKmh * KMH);
    this.ghost = tune.respawn.untouchable;
    this.joinedLate = true;
    this.traffic.reset(p, true);
  }

  /** Friends' cars give way and push back. Each game moves only its own car, so both sides feel it. */
  private friendly(): void {
    if (online.bumps <= 0) return;
    const p = this.player;
    for (const f of this.friends) {
      if (!f.solid) continue;
      const dx = f.x - p.x;
      const ds = f.s - p.s;
      const overW = ((f.width + p.width) / 2) * 0.94 - Math.abs(dx);
      const overL = ((f.length + p.length) / 2) * 0.97 - Math.abs(ds);
      if (overW <= 0 || overL <= 0) continue;
      if (overW < overL) {
        const side = Math.sign(dx) || (f.slot > this.traffic.slot ? 1 : -1);
        p.x -= side * overW * 0.5;
        if (p.vx * side > -1.2) p.shove(-side * 1.2, 0.8);
        if (this.bumpCooldown <= 0) p.v *= 1 - tune.scoring.sideSwipeSpeedLoss / 2;
        this.bump();
      } else if (ds > 0) {
        p.s -= overL; // you ran into them
        if (p.v > f.v) { p.v = Math.max(0, f.v - 0.5); this.bump(); }
      } else if (f.v > p.v) {
        p.v += Math.min(2, (f.v - p.v) * 0.3); // they push you along
        this.bump();
      }
    }
  }

  /** Should the toll barrier across the lane at x be up? Yes, while anybody who has paid is at it. */
  gateOpen(x: number, s: number): boolean {
    const p = this.player;
    if ([p, ...this.friends].some((q) => Math.abs(q.x - x) < 1.8 && s - q.s < 13 && s - q.s > -7)) return true;
    return this.traffic.pool.some((v) => {
      const d = (s - v.s) * v.dir - VEHICLE_TYPES[v.type].length / 2;
      return v.active && v.pay <= 0 && Math.abs(v.x - x) < 1.8 && d < 9 && d > -VEHICLE_TYPES[v.type].length - 3;
    });
  }

  /** Standing still in the bay of a rest area for a moment makes it a checkpoint. */
  private rest(dt: number): void {
    const p = this.player;
    const stop = yardAt(this.map, p.s, p.x);
    if (stop && stop !== this.yard && !this.visited.has(stop.id)) this.events.yard?.(stop);
    this.yard = stop;
    if (!stop || p.v > 0.5 || Math.abs(p.s - stop.s) > YARD.bayLength || this.visited.has(stop.id)) { this.rested = 0; return; }
    this.rested += dt;
    if (this.rested < m2.stopSeconds) return;
    this.visited.add(stop.id);
    const all = this.visited.size === this.map.stops!.length;
    const points = m2.stopBonus + (all ? m2.allStopsBonus : 0);
    this.score += points;
    this.events.checkpoint?.(stop, points, all);
  }

  /** What to keep so that a later run can start at this checkpoint. */
  progress(stop: Stop): Progress {
    const { score, time, nearMisses, crashes, visited } = this;
    return { stop: stop.id, score, time, nearMisses, crashes, visited: [...visited] };
  }

  private crash(): void {
    this.crashed = true;
    this.crashes++;
    this.combo = 0;
    this.wait = this.rolled ? tune.respawn.waitAfterRoll : tune.respawn.waitAfterCrash;
    this.events.crash?.(this.rolled);
  }

  /** Puts you back in the nearest lane going your way. Nothing can touch you for a few seconds. */
  respawn(seconds = tune.respawn.untouchable): void {
    const p = this.player;
    const own = this.map.lanes.filter((l) => l.dir === 1);
    const lane = own.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
    p.recover(lane.x, tune.respawn.kmh * KMH);
    this.crashed = this.rolled = false;
    this.crashSpin = 0;
    this.ghost = seconds;
    this.events.respawn?.(seconds);
  }

  /** Counts the untouchable time down, but never ends it while you are inside another vehicle. */
  private fade(dt: number): void {
    this.ghost -= dt;
    if (this.ghost > 0) return;
    const p = this.player;
    const inside = this.traffic.pool.some((v) => v.active
      && Math.abs(v.x - p.x) < (VEHICLE_TYPES[v.type].width + p.width) / 2 + 0.1
      && Math.abs(v.s - p.s) < (VEHICLE_TYPES[v.type].length + p.length) / 2 + 0.5);
    const friend = this.friends.some((f) => f.solid && Math.abs(f.x - p.x) < (f.width + p.width) / 2 + 0.1 && Math.abs(f.s - p.s) < (f.length + p.length) / 2 + 0.5);
    this.ghost = inside || friend ? 0.05 : 0;
  }

  private contacts(): void {
    const p = this.player;
    for (const v of this.traffic.pool) {
      if (!v.active) continue;
      const type = VEHICLE_TYPES[v.type];
      const dx = v.x - p.x;
      const ds = v.s - p.s;
      const prevDs = v.prevS - p.prevS;
      const halfW = (type.width + p.width * Math.cos(p.yaw) + p.length * 0.8 * Math.abs(Math.sin(p.yaw))) / 2; // a car at an angle is wider
      const halfL = (type.length + p.length) / 2;

      // Slightly smaller than the bodywork, so a paint-scraping pass counts as a pass.
      const overW = halfW * 0.94 - Math.abs(dx);
      const overL = halfL * 0.97 - Math.abs(ds);
      if (overW > 0 && overL > 0) {
        this.touch(v, dx, ds, overW, overL, Math.abs(prevDs) < halfL * 0.97);
        if (this.crashed) return;
      } else if (prevDs > 0 && ds <= 0) {
        const gap = Math.abs(dx) - halfW;
        if (gap < tune.scoring.nearMissGap && p.v > tune.scoring.nearMissMinKmh * KMH && this.bumpCooldown <= 0) {
          this.combo++;
          this.nearMisses++;
          this.comboTimer = tune.scoring.comboWindow;
          const points = tune.scoring.nearMissPoints * Math.min(this.combo, tune.scoring.maxCombo)
            * (v.dir === -1 ? tune.scoring.oncomingBonus : 1);
          this.score += points;
          this.events.nearMiss?.(points, this.combo, v.dir === -1);
        }
      }
    }
  }

  private touch(
    v: Traffic['pool'][number], dx: number, ds: number, overW: number, overL: number, alongside: boolean,
  ): void {
    const p = this.player;
    const closing = p.v - v.v * v.dir;
    const side = Math.sign(dx) || 1;
    if (v.dir === 1 && (alongside || overW < 0.22)) {
      // Side-swipe: shoved away, some speed lost.
      p.x -= side * overW;
      p.shove(-side * 3);
      if (this.bumpCooldown <= 0) p.v *= 1 - tune.scoring.sideSwipeSpeedLoss;
      this.bump();
    } else if (ds < 0) {
      this.traffic.take(v, 1.5);
      v.v = Math.max(0, p.v - 1); // they ran into you
      v.s -= overL;
      this.bump();
    } else if (closing > tune.scoring.crashKmh * KMH) {
      this.crashSpin = -side;
      p.s -= overL;
      p.v *= 0.4;
      p.shove(-side * 3);
      this.traffic.take(v, 1.5); // whoever hits a vehicle decides what happens to it
      v.wrecked = true;
      v.v = v.dir === 1 ? v.v + closing * 0.3 : v.v * 0.2;
      this.crash();
    } else {
      p.s -= overL; // gentle nudge from behind
      p.v = Math.max(0, v.v * v.dir - 1);
      this.bump();
    }
  }

  private bump(): void {
    this.combo = 0;
    if (this.bumpCooldown <= 0) this.events.bump?.();
    this.bumpCooldown = 0.6;
  }
}
