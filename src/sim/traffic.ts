import { KMH, type TrafficLevel, trafficLevels, tune } from '../config';
import type { RoadMap } from './maps';
import type { Player } from './player';
import { type Pothole, type Potholes, wheelOver } from './potholes';
import { Rng } from './rng';
import { VEHICLE_TYPES } from './vehicleTypes';

export const MAX_VEHICLES = 150;
export const SPAWN_AHEAD = 720; // just beyond the haze, so nothing pops into view
const SPAWN_BEHIND = 170;
export const DROP_BEHIND = 230;
export const ONCOMING_BEHIND = 50;

export const enum Change { None, Signalling, Moving }

/** One slot in the pool. Slots are reused for ever, so driving creates no garbage. */
export class Vehicle {
  active = false;
  type = 0;
  color = 0; // 0..1, the renderer turns this into paint
  dir: 1 | -1 = 1;
  lane = 0;
  x = 0;
  s = 0;
  v = 0; // speed in its own direction, always >= 0
  wish = 0; // the speed this driver would like
  prevX = 0;
  prevS = 0;
  change: Change = Change.None;
  fromX = 0;
  timer = 0;
  moveTime = 2.4;
  think = 0;
  boost = 0;
  braking = false;
  flash = false; // oncoming driver flashing headlights at you
  wrecked = false;
  heardHorn = false;
  // potholes
  careful = false; // looks out for them
  base = 0; // where it would be without dodging
  dodge = 0; // metres aside, always within its own lane
  dodgeTo = 0;
  look = 0; // time until it checks the road ahead again
  ease = 0; // speed it wants to slow to for a hole, 0 = none
  pay = 0; // seconds this driver will stop at the toll booth
  jolt = 0; // seconds of slowing left after a hit
  hop = 9; // seconds since the last hit, for drawing
  hopSize = 0;
  hopSide = 0;
  // playing with friends (see shared.ts)
  id = 0; // the same in everybody's game; 0 = nobody has been told about it yet
  owner = -1; // which player's game drives it; -1 = this one
  heard = 0; // when its owner last told us about it
  claimed = 0; // until when we insist that it is ours now
  vx = 0;
  offS = 0; // still to be corrected, a little at a time
  offX = 0;
}

/** Anybody's car, as traffic sees it. */
export interface Body { x: number; s: number; v: number; width: number; length: number }
/** Another player's car, brought up to date from outside. */
export interface Friend extends Body {
  slot: number;
  live: boolean; // on the road, and we know where
  solid: boolean; // can be touched
  fresh?: boolean; // has just joined, and takes over our traffic as it is
}
const LOST = 1; // seconds without news from its owner after which a vehicle is ours

const AHEAD: Pothole[] = []; // scratch list, reused

export class Traffic {
  readonly pool: Vehicle[] = Array.from({ length: MAX_VEHICLES }, () => new Vehicle());
  private nextGap: number[] = [];
  private wallCheck = 0;
  private typeWeights: number[] = [];
  /** Other players' cars, and which player you are */
  friends: readonly Friend[] = [];
  slot = 0;
  clock = 0;
  private bodies: Body[] = []; // you and your friends

  /** `level` may be swapped while driving: new vehicles and new decisions follow it. */
  constructor(private map: RoadMap, private rng: Rng, public level: TrafficLevel = trafficLevels.normal, private holes?: Potholes) {
    this.typeWeights = VEHICLE_TYPES.map((t) => map.traffic[t.id] ?? 0);
  }

  /** `late` = carrying on from a checkpoint, so there is traffic on both sides of you and no toll queue */
  reset(player: Player, late = false): void {
    for (const v of this.pool) v.active = false;
    const gate = this.map.gates[0]?.s ?? player.s;
    for (let i = 0; i < this.map.lanes.length; i++) {
      this.nextGap[i] = this.rollGap(0, i);
      if (!late && this.map.gates.length && this.map.lanes[i].dir === 1) this.queue(i, player, gate);
      let s = (late ? -SPAWN_BEHIND : gate - player.s + 45) + this.rng.range(0, 90);
      while (s < SPAWN_AHEAD) {
        const clear = !late || Math.abs(s) > 40 || Math.abs(this.map.lanes[i].x - player.x) > 4;
        if (clear && !this.wouldWall(i, player.s + s)) this.spawn(i, player.s + s);
        s += this.rollGap(0, i);
      }
    }
  }

  /** Vehicles standing nose to tail before the toll booths, and a few behind you. */
  private queue(lane: number, player: Player, gate: number): void {
    const x = this.map.lanes[lane].x;
    const yours = Math.abs(x - player.x) < 1.8;
    let s = gate - 1;
    while (s > gate - 150) {
      const type = this.pickType(this.laneRank(lane));
      const half = VEHICLE_TYPES[type].length / 2;
      s -= half;
      if (yours && s - half < player.s + player.length / 2 + 3.5 && s + half > player.s - player.length / 2 - 3.5) { s = player.s - player.length / 2 - this.rng.range(3.5, 7); continue; }
      if (this.rng.next() < tune.toll.queue) {
        const v = this.put(lane, s, type, 0);
        if (v) v.think = 3;
      }
      s -= half + this.rng.range(2.6, 5.5);
    }
  }

  /** The fastest anyone should be going here, coming up to a toll plaza. */
  private gateLimit(s: number, dir: number): number {
    let limit = 1e6;
    for (const g of this.map.gates) {
      const d = (g.s - s) * dir;
      if (d > -7 && d < 300) limit = Math.min(limit, Math.sqrt((tune.toll.throughKmh * KMH) ** 2 + 3 * Math.max(0, d - 6)));
    }
    return limit;
  }

  step(dt: number, player: Player, horn: boolean): void {
    this.holes?.update(player.s);
    this.clock += dt;
    this.bodies.length = 0;
    this.bodies.push(player);
    for (const f of this.friends) if (f.live) this.bodies.push(f);
    for (const v of this.pool) {
      if (!v.active) continue;
      v.prevX = v.x;
      v.prevS = v.s;
      if (v.owner >= 0) this.follow(v, dt);
      else {
        this.drive(v, dt, player, horn);
        if (this.holes?.any) this.roughRoad(v, dt);
      }
      const ahead = v.s - player.s;
      if (ahead < (v.dir === 1 ? -DROP_BEHIND : -ONCOMING_BEHIND) || ahead > SPAWN_AHEAD + 180) v.active = v.owner < 0 && this.seenByFriend(v.s);
    }
    this.refill(player);
    this.wallCheck -= dt;
    if (this.wallCheck <= 0) {
      this.wallCheck = 0.5;
      this.breakWalls();
    }
  }

  /** Would this place be in some friend's view? */
  seenByFriend(s: number): boolean {
    return this.friends.some((f) => f.live && s > f.s - DROP_BEHIND && s < f.s + SPAWN_AHEAD);
  }

  /** A vehicle that a friend's game drives: keep it moving between two messages. */
  private follow(v: Vehicle, dt: number): void {
    if (this.clock - v.heard > LOST) { this.take(v); return; }
    const k = 1 - Math.exp(-7 * dt);
    v.s += v.v * v.dir * dt + v.offS * k;
    v.x += v.vx * dt + v.offX * k;
    v.offS -= v.offS * k;
    v.offX -= v.offX * k;
    v.hop += dt;
  }

  /** From now on this game drives it, from exactly where it is. */
  take(v: Vehicle, claim = 0): void {
    if (v.owner < 0) return;
    v.owner = -1;
    v.claimed = claim ? this.clock + claim : 0;
    v.base = v.fromX = v.x;
    v.dodge = v.dodgeTo = v.offS = v.offX = v.timer = v.look = v.pay = 0;
    v.moveTime = 1.8;
    v.think = 1;
    v.change = Math.abs(v.x - this.map.lanes[v.lane].x) > 0.05 ? Change.Moving : Change.None;
  }

  // ---- one driver ---------------------------------------------------------

  private drive(v: Vehicle, dt: number, player: Player, horn: boolean): void {
    const type = VEHICLE_TYPES[v.type];
    const lanes = this.map.lanes;

    // 1. Look for the closest thing in front.
    let gap = 1e6;
    let leadSpeed = 0;
    const destX = v.change === Change.Moving ? lanes[v.lane].x : v.x;
    for (const o of this.pool) {
      if (!o.active || o === v || o.dir !== v.dir) continue;
      const d = (o.s - v.s) * v.dir;
      if (d <= 0 || d > gap + 12) continue; // behind, or further than the closest found so far
      const ot = VEHICLE_TYPES[o.type];
      const reach = (type.width + ot.width) / 2 + 0.25;
      // In our way now, or either of us is moving into the other's path.
      const oDest = o.change === Change.Moving ? lanes[o.lane].x : o.x;
      if (Math.abs(o.x - v.x) > reach && Math.abs(o.x - destX) > reach && Math.abs(oDest - v.x) > reach) continue;
      const g = d - (type.length + ot.length) / 2;
      if (g < gap) { gap = g; leadSpeed = o.v; }
    }
    v.flash = false;
    let maxBrake = tune.traffic.maxBraking;
    const pd = (player.s - v.s) * v.dir;
    for (const p of this.bodies) {
      const d = (p.s - v.s) * v.dir;
      const reach = (type.width + p.width) / 2 + 0.2;
      if (d <= 0 || (Math.abs(p.x - v.x) >= reach && Math.abs(p.x - destX) >= reach)) continue;
      const g = d - (type.length + p.length) / 2;
      if (g < gap) {
        gap = g;
        leadSpeed = p.v * v.dir;
        if (v.dir === -1) {
          maxBrake = 3; // oncoming drivers slow down and flash, but can't save you
          v.flash = g < 190;
        }
      }
    }

    for (const g of this.map.gates) { // paying at the booth
      const d = (g.s - v.s) * v.dir - type.length / 2 + 1.5;
      if (v.pay <= 0 || d < -2 || d > 60) continue;
      if (d < gap) { gap = Math.max(0.5, d); leadSpeed = 0; }
      if (d < 3.6 && v.v < 0.7) v.pay -= dt;
    }

    // 2. Pick a speed: the Intelligent Driver Model, a standard formula for following traffic.
    const accel = type.tune.accel;
    const wish = v.wrecked ? 0.01 : Math.max(1, v.wish * tune.traffic.speedScale * (v.boost > 0 ? 1.35 : 1));
    v.boost -= dt;
    const closing = v.v - leadSpeed;
    const wanted = 2.5 + Math.max(0, v.v * tune.traffic.followTime * this.level.followTime + (v.v * closing) / (2 * Math.sqrt(accel * 3)));
    let a = accel * (1 - Math.pow(v.v / wish, 4) - Math.pow(wanted / Math.max(0.3, gap), 2));
    if (v.ease > 0 && v.v > v.ease) a = Math.min(a, -2.6); // slowing for a pothole
    const limit = this.gateLimit(v.s, v.dir);
    if (v.v > limit) a = Math.min(a, Math.max(-4.5, (limit - v.v) * 2));
    if (v.jolt > 0) { v.jolt -= dt; a = Math.min(a, -3.5); }
    a = Math.max(-maxBrake, Math.min(accel, a));
    v.braking = a < -1.2;
    v.v = Math.max(0, v.v + a * dt);
    v.s += v.v * v.dir * dt;

    // 3. Lane changes: decide → indicate → check again → move across.
    if (v.change === Change.Moving) {
      v.timer += dt;
      const k = Math.min(1, v.timer / v.moveTime);
      v.base = v.fromX + (lanes[v.lane].x - v.fromX) * k * k * (3 - 2 * k);
      v.x = v.base + v.dodge;
      if (k >= 1) v.change = Change.None;
      return;
    }
    if (v.change === Change.Signalling) {
      v.timer -= dt;
      if (v.timer <= 0) {
        if (this.laneFree(v, v.lane)) {
          v.change = Change.Moving;
          v.timer = 0;
          v.fromX = v.base;
          v.dodgeTo = 0;
        } else {
          v.change = Change.None;
          v.lane = this.laneAt(v);
        }
      }
      return;
    }
    if (v.wrecked) return;

    if (horn && !v.heardHorn && v.dir === 1 && pd < 0 && pd > -tune.traffic.hornRange && Math.abs(player.x - v.x) < 2) {
      v.heardHorn = true; // each driver only decides once
      if (this.rng.next() < type.tune.yields) {
        if (this.tryChange(v, -1, 0.35) || this.tryChange(v, 1, 0.35)) return;
        v.boost = 4;
      }
    }

    v.think -= dt;
    if (v.think > 0) return;
    const wait = this.rng.range(0.4, 0.9);
    v.think = wait;
    const signal = this.level.noSignal > 0 && this.rng.next() < this.level.noSignal ? 0.12 : tune.traffic.signalTime * this.level.signalTime;
    const stuck = gap < 12 + v.v * 1.6 && leadSpeed < wish * 0.86;
    if (stuck) {
      // Overtake on the right, or undertake on the left if that is all there is.
      if (!this.tryChange(v, 1, signal)) this.tryChange(v, -1, signal);
    } else if (this.rng.next() < tune.traffic.randomLaneChanges * this.level.laneChanges * wait) {
      this.tryChange(v, this.rng.next() < 0.6 ? -1 : 1, signal);
    }
  }

  // ---- potholes -----------------------------------------------------------

  /** Steers round holes where it can, slows for the ones it can't, and bounces through the rest. */
  private roughRoad(v: Vehicle, dt: number): void {
    const type = VEHICLE_TYPES[v.type];
    const track = type.width > 1 ? type.width * 0.42 : 0; // a motorbike has its wheels in line
    v.hop += dt;
    v.look -= dt;
    if (v.look <= 0 && !v.wrecked) {
      v.look = 0.2;
      v.ease = 0;
      if (v.careful && v.change !== Change.Moving) this.pickLine(v, track);
      else v.dodgeTo = 0;
    }
    const step = 1.7 * dt * Math.min(1, v.v / 5);
    v.dodge += Math.max(-step, Math.min(step, v.dodgeTo - v.dodge));
    v.x = v.base + v.dodge;

    const moved = Math.abs(v.s - v.prevS);
    for (const h of this.holes!.pool) {
      if (!h.active || Math.abs(h.s - v.s) > type.length || Math.abs(h.x - v.x) > 2.6) continue;
      for (const end of [1, -1]) {
        const past = (v.s - h.s) * v.dir + end * type.length * 0.3;
        if (past < 0 || past >= moved) continue;
        for (const side of track ? [-1, 1] : [1]) {
          const k = wheelOver(h, v.x + side * track, v.v, type.length > 7 ? 0.5 : 0.3, type.toughness);
          if (!k || k.force < 0.03) continue;
          v.jolt = Math.max(v.jolt, Math.min(0.7, k.force * 0.6));
          if (v.hop > 0.25 || k.force > v.hopSize) { v.hopSize = Math.min(1.3, k.force); v.hopSide = side * (track ? 1 : 0.4); v.hop = 0; }
        }
      }
    }
  }

  /** Finds the smallest swerve inside its own lane that misses every hole just ahead. */
  private pickLine(v: Vehicle, track: number): void {
    const t = tune.potholes;
    const type = VEHICLE_TYPES[v.type];
    const reach = Math.min(70, 10 + v.v * t.noticeTime);
    AHEAD.length = 0;
    for (const h of this.holes!.pool) {
      const d = (h.s - v.s) * v.dir;
      if (h.active && d > -type.length * 0.4 && d < reach && Math.abs(h.x - v.base) < 3.2) AHEAD.push(h);
    }
    if (!AHEAD.length) { v.dodgeTo = 0; return; }
    const room = Math.max(0, Math.min(1.25, (3.6 - type.width) / 2 - 0.08));
    const cost = (offset: number): number => {
      const x = v.base + offset;
      for (const p of this.bodies) { // never towards a player who is alongside
        if (Math.abs(p.s - v.s) < (type.length + p.length) / 2 + 8 && Math.abs(p.x - x) < (type.width + p.width) / 2 + 0.35 && Math.abs(p.x - x) < Math.abs(p.x - v.x)) return 1e6;
      }
      let bad = 0;
      for (const h of AHEAD) {
        for (const side of track ? [-1, 1] : [1]) if (Math.abs(x + side * track - h.x) < h.rx + 0.16) bad += h.rx;
      }
      return bad;
    };
    let best = 0;
    let least = Infinity;
    for (let i = 0; i <= 14; i++) {
      const offset = (i / 7 - 1) * room;
      const c = cost(offset) * 10 + Math.abs(offset - v.dodge) * 0.5 + Math.abs(offset) * 0.1;
      if (c < least) { least = c; best = offset; }
    }
    v.dodgeTo = best;
    if (least > 3.5 && least < 1e6) {
      // A big one it cannot miss: slow down, unless that would block the road alongside someone else
      const beside = this.pool.some((o) => o.active && o !== v && o.dir === v.dir && o.lane !== v.lane && Math.abs(o.s - v.s) < 26);
      if (!beside) v.ease = t.crawlKmh * KMH;
    }
  }

  /** side: -1 = the driver's left, 1 = the driver's right */
  private tryChange(v: Vehicle, side: 1 | -1, signalTime: number): boolean {
    const target = v.lane + side * v.dir;
    const lane = this.map.lanes[target];
    if (!lane || lane.dir !== v.dir) return false;
    for (const g of this.map.gates) { // no changing between the kerbs
      const d = (g.s - v.s) * v.dir;
      if (d > -14 && d < 30 + v.v * 5) return false;
    }
    // Trucks and rickshaws stay out of the fast lane when the road has three or more.
    const beyond = this.map.lanes[target + v.dir];
    const fastest = !beyond || beyond.dir !== v.dir;
    const slowest = this.map.lanes[target - v.dir]?.dir !== v.dir;
    if (side === 1 && fastest && !slowest && VEHICLE_TYPES[v.type].tune.keepLeft > 0.8 && this.laneRank(target) > 1) return false;
    if (!this.laneFree(v, target)) return false;
    v.lane = target;
    v.change = Change.Signalling;
    v.timer = signalTime;
    v.moveTime = this.rng.range(tune.traffic.laneChangeMin, tune.traffic.laneChangeMax);
    return true;
  }

  private laneFree(v: Vehicle, lane: number): boolean {
    const x = this.map.lanes[lane].x;
    const type = VEHICLE_TYPES[v.type];
    for (const o of this.pool) {
      if (!o.active || o === v || o.dir !== v.dir) continue;
      const ot = VEHICLE_TYPES[o.type];
      if (o.lane !== lane && Math.abs(o.x - x) > (type.width + ot.width) / 2 + 0.3) continue;
      if (!this.roomFor(v, (o.s - v.s) * v.dir, (type.length + ot.length) / 2, o.v, 2)) return false;
    }
    for (const p of this.bodies) {
      if (Math.abs(p.x - x) >= (type.width + p.width) / 2 + 0.5) continue;
      const d = (p.s - v.s) * v.dir;
      const half = (type.length + p.length) / 2;
      if (!this.roomFor(v, d, half, p.v * v.dir, tune.traffic.cutInFairness * this.level.fairness)) return false;
    }
    return true;
  }

  private roomFor(v: Vehicle, d: number, half: number, otherSpeed: number, seconds: number): boolean {
    const closing = d > 0 ? v.v - otherSpeed : otherSpeed - v.v;
    return Math.abs(d) - half > 6 + Math.max(0, closing) * seconds;
  }

  private laneAt(v: Vehicle): number {
    let best = v.lane;
    let bestD = 1e9;
    for (let i = 0; i < this.map.lanes.length; i++) {
      const d = Math.abs(this.map.lanes[i].x - v.x);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** 0 = slow lane, counting up towards the fast lane */
  private laneRank(i: number): number {
    const dir = this.map.lanes[i].dir;
    let rank = 0;
    for (let j = i - dir; this.map.lanes[j]?.dir === dir; j -= dir) rank++;
    return rank;
  }

  // ---- adding vehicles ----------------------------------------------------

  private rollGap(distance: number, lane: number): number {
    const t = tune.traffic;
    const ramp = Math.min(1, distance / (t.rampKm * 1000));
    // Traffic behind a median only costs drawing time, so it never goes above normal
    const share = this.map.medianX !== null && this.map.lanes[lane].dir === -1 ? Math.min(1, this.level.density) : this.level.density;
    const density = Math.max(0.5, (t.densityStart + (t.densityMax - t.densityStart) * ramp) * share);
    return (1000 / density) * this.rng.range(0.45, 1.55) + 8;
  }

  private refill(player: Player): void {
    for (let i = 0; i < this.map.lanes.length; i++) {
      let far = -1e9;
      let near = 1e9;
      let beyond = 1e9; // closest one already past the point where new ones appear
      for (const v of this.pool) {
        // Someone indicating to leave is still in this lane, so look at position too.
        if (!v.active || (v.lane !== i && Math.abs(v.x - this.map.lanes[i].x) > 2.8)) continue;
        const d = v.s - player.s;
        if (d > SPAWN_AHEAD) beyond = Math.min(beyond, d);
        else if (d > far) far = d;
        if (d < near) near = d;
      }
      if (far < SPAWN_AHEAD - this.nextGap[i] && beyond > SPAWN_AHEAD + this.nextGap[i]) {
        if (this.wouldWall(i, player.s + SPAWN_AHEAD) || this.friendsPart(player.s, player.s + SPAWN_AHEAD)) continue;
        this.spawn(i, player.s + SPAWN_AHEAD);
        this.nextGap[i] = this.rollGap(player.s, i);
      } else if (this.map.lanes[i].dir === 1 && player.v < 20 && near > -SPAWN_BEHIND + this.nextGap[i] && !this.friendsPart(player.s, player.s - SPAWN_BEHIND)) {
        // You are slower than traffic, so let it catch you up from behind.
        this.spawn(i, player.s - SPAWN_BEHIND);
        this.nextGap[i] = this.rollGap(player.s, i);
      }
    }
  }

  /** New vehicles must not pop up where a friend can see it, and when you are side by side only one of you adds them. */
  private friendsPart(mine: number, s: number): boolean {
    return this.friends.some((f) => f.live && (Math.abs(f.s - mine) < 20 ? f.slot < this.slot : s > f.s - SPAWN_BEHIND + 5 && s < f.s + SPAWN_AHEAD - 20));
  }

  /** True if a vehicle here would leave no free lane in this direction. */
  private wouldWall(lane: number, s: number): boolean {
    const lanes = this.map.lanes;
    for (let i = 0; i < lanes.length; i++) {
      if (i === lane || lanes[i].dir !== lanes[lane].dir) continue;
      let blocked = false;
      for (const v of this.pool) {
        if (v.active && v.lane === i && Math.abs(v.s - s) < 24) { blocked = true; break; }
      }
      if (!blocked) return false;
    }
    return true;
  }

  /** If drivers end up side by side across every lane, the fast-lane one speeds up to open a gap. */
  private breakWalls(): void {
    const lanes = this.map.lanes;
    for (const v of this.pool) {
      if (!v.active || v.dir !== 1 || lanes[v.lane + 1]?.dir === 1) continue;
      let wall = true;
      for (let i = 0; i < lanes.length && wall; i++) {
        if (i === v.lane || lanes[i].dir !== 1) continue;
        wall = this.pool.some((o) => o.active && o.lane === i && Math.abs(o.s - v.s) < 16);
      }
      if (wall) v.boost = 3;
    }
  }

  private spawn(lane: number, s: number): void {
    const L = this.map.lanes[lane];
    let safeSpeed = 1e6; // slow enough to brake gently behind whoever is in front
    for (const o of this.pool) {
      if (!o.active || (o.lane !== lane && Math.abs(o.x - L.x) > 2.8)) continue;
      const d = (o.s - s) * L.dir;
      if (Math.abs(d) < 16) return;
      if (d > 0) safeSpeed = Math.min(safeSpeed, Math.sqrt(o.v * o.v + 2 * 2.5 * (d - 12)));
    }
    const type = this.pickType(this.laneRank(lane));
    const wish = this.wishFor(type, L.speed);
    const speed = Math.min(safeSpeed, this.gateLimit(s, L.dir), wish * tune.traffic.speedScale * 0.95);
    // Never appear right in front of someone too fast to slow down for us
    for (const o of this.pool) {
      if (!o.active || (o.lane !== lane && Math.abs(o.x - L.x) > 2.8)) continue;
      const back = (s - o.s) * L.dir;
      const closing = o.v - speed;
      if (back > 0 && closing > 0 && back < 16 + (closing * closing) / (2 * 2.5)) return;
    }
    this.put(lane, s, type, speed, wish);
  }

  private wishFor(type: number, laneSpeed: number): number {
    const { tune: t } = VEHICLE_TYPES[type];
    const wish = this.rng.range(t.minKmh, t.maxKmh) * KMH * laneSpeed;
    return this.level.speedSpread > 0 ? wish * (1 + this.rng.range(-1, 1) * this.level.speedSpread) : wish;
  }

  private pickType(rank: number): number {
    let total = 0;
    for (let i = 0; i < VEHICLE_TYPES.length; i++) total += this.weight(i, rank);
    let pick = this.rng.next() * total;
    let type = 0;
    for (let i = 0; i < VEHICLE_TYPES.length; i++) {
      const w = this.weight(i, rank);
      if (w <= 0) continue;
      type = i;
      pick -= w;
      if (pick <= 0) break;
    }
    return type;
  }

  /** A slot for somebody else's vehicle. */
  spare(): Vehicle | undefined { return this.pool.find((p) => !p.active); }

  private put(lane: number, s: number, type: number, speed: number, wish = this.wishFor(type, this.map.lanes[lane].speed)): Vehicle | undefined {
    const v = this.pool.find((p) => !p.active);
    if (!v) return;
    const L = this.map.lanes[lane];
    v.active = true;
    v.type = type;
    v.color = this.rng.next();
    v.dir = L.dir;
    v.lane = lane;
    v.x = v.prevX = v.base = L.x;
    v.dodge = v.dodgeTo = v.look = v.ease = v.jolt = v.hopSize = 0;
    v.hop = 9;
    v.careful = ((v.color * 97) % 1) < tune.potholes.dodgers;
    v.s = v.prevS = s;
    v.wish = wish;
    v.v = speed;
    v.id = v.claimed = v.offS = v.offX = v.vx = 0;
    v.owner = -1;
    v.change = Change.None;
    v.think = this.rng.range(0.5, 2);
    v.timer = v.boost = 0;
    v.braking = v.flash = v.wrecked = v.heardHorn = false;
    const cash = this.map.gates.some((g) => g.cash && (g.s - s) * L.dir > 0);
    v.pay = cash && this.rng.next() < tune.toll.cash ? this.rng.range(tune.toll.payMin, tune.toll.payMax) : 0;
    return v;
  }

  private weight(type: number, rank: number): number {
    const k = VEHICLE_TYPES[type].tune.keepLeft;
    return this.typeWeights[type] * (rank === 0 ? 1 : 1 - k * (rank === 1 ? 0.75 : 1));
  }
}
