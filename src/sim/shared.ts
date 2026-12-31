import type { Game } from './game';
import { Change, DROP_BEHIND, type Friend, ONCOMING_BEHIND, SPAWN_AHEAD, type Vehicle } from './traffic';
import { VEHICLE_TYPES } from './vehicleTypes';

/**
 * Makes nearby players meet the same traffic. Every vehicle is driven by one player's game, normally that of
 * whoever is nearest, which tells the others where it is a few times a second. In between, everybody works out
 * the movement for themselves. A vehicle changes hands when another player comes clearly nearer or hits it.
 */
const RANGE = 1300; // metres between two players from which they start to share
const BEHIND = -240;
const AHEAD = SPAWN_AHEAD + 180;
const CLOSER = 25; // metres nearer you must be before you take a vehicle over, so it is not passed to and fro
const CLAIM = 1.5; // seconds we insist on it, while the news travels
const NEW = 3; // seconds of silence after which two games have to sort out their traffic again
const enum Is { Braking = 1, Wrecked = 2, Claimed = 4, Paying = 8, Busy = 16, Flashing = 32 }

let serial = Math.floor(Math.random() * 5e8); // goes on counting from one drive to the next

export class SharedTraffic {
  private met = new Map<number, number>(); // when each player last told us about their traffic
  private known = new Map<number, Vehicle>();
  private listed = new Set<number>();

  private refreshed = -Infinity;

  /** `together`: everybody starts at the same moment with the same traffic, so it can be given the same numbers. */
  constructor(private game: Game, private slot: number, together: boolean) {
    game.traffic.slot = slot;
    if (together) game.traffic.pool.forEach((v, i) => { if (v.active) v.id = i + 1; });
  }

  private near(): Friend[] {
    return this.game.friends.filter((f) => f.live && Math.abs(f.s - this.game.player.s) < RANGE);
  }

  /** Back after a pause: our traffic stood still while the friends' went on, so theirs is right. */
  refresh(): void {
    if (this.near().length) for (const v of this.game.traffic.pool) v.active = false;
    this.met.clear();
    this.refreshed = this.game.traffic.clock;
  }
  /** We are taking over the friends' traffic, so they must not drop any of it for ours. */
  get fresh(): boolean { return this.game.traffic.clock - this.refreshed < NEW + 2; }

  /** What to tell the others about, or null if nobody is close enough. */
  report(): number[][] | null {
    const { traffic, player } = this.game;
    const near = this.near();
    if (!near.length) return null;
    const rows: number[][] = [];
    for (const v of traffic.pool) {
      if (!v.active) continue;
      if (v.owner >= 0) {
        const theirs = near.find((f) => f.slot === v.owner);
        const mine = Math.abs(v.s - player.s) + CLOSER;
        const settled = v.change === Change.None && !v.wrecked && v.pay <= 0;
        if (!theirs || !settled || mine > Math.abs(v.s - theirs.s) || near.some((f) => mine - CLOSER > Math.abs(v.s - f.s))) continue;
        traffic.take(v, CLAIM);
      }
      if (!near.some((f) => v.s > f.s + BEHIND && v.s < f.s + AHEAD)) continue;
      v.id ||= (this.slot + 1) * 1e9 + ++serial;
      const bits = (v.braking ? Is.Braking : 0) | (v.wrecked ? Is.Wrecked : 0) | (v.claimed > traffic.clock ? Is.Claimed : 0)
        | (v.pay > 0 ? Is.Paying : 0) | (v.change !== Change.None ? Is.Busy : 0) | (v.flash ? Is.Flashing : 0);
      rows.push([v.id, v.type, +v.color.toFixed(4), v.lane, +v.s.toFixed(2), +v.x.toFixed(2), +((v.x - v.prevX) * 60).toFixed(2), +v.v.toFixed(2), +v.wish.toFixed(2), bits]);
    }
    return rows;
  }

  /** What another player's game says about its vehicles, `age` seconds ago. */
  receive(from: Friend, age: number, rows: readonly number[][]): void {
    const { traffic, player, map } = this.game;
    const { known, listed } = this;
    const first = traffic.clock - (this.met.get(from.slot) ?? -NEW) >= NEW;
    this.met.set(from.slot, traffic.clock);
    known.clear();
    listed.clear();
    for (const v of traffic.pool) if (v.active && v.id) known.set(v.id, v);

    for (const row of rows) {
      const [id, type, , laneNo, s0, x0, vx, speed, , bits] = row;
      const lane = map.lanes[laneNo];
      if (!lane || !VEHICLE_TYPES[type] || !(id > 0) || !(speed >= 0)) continue;
      const s = s0 + speed * lane.dir * Math.min(age, 1);
      const x = x0 + vx * Math.min(age, 0.3);
      if (s < player.s + (lane.dir === 1 ? -DROP_BEHIND : -ONCOMING_BEHIND) + 5 || s > player.s + AHEAD - 20) continue; // we would drop it at once
      listed.add(id);
      let v = known.get(id);
      if (v && v.owner !== from.slot) {
        const insisting = v.owner < 0 && v.claimed > traffic.clock;
        if (bits & Is.Claimed) { if (insisting && this.slot < from.slot) continue; }
        else if (v.owner >= 0 || insisting || this.slot < from.slot) continue; // both think it is theirs: the first player keeps it
      }
      if (!v) {
        const other = this.inTheWay(type, s, x);
        if (other) {
          const [mine, theirs] = [Math.abs(other.s - player.s), Math.abs(other.s - from.s)];
          const keep = other.owner >= 0 || (Math.abs(mine - theirs) > 5 ? mine < theirs : this.slot < from.slot);
          if (keep) continue;
          other.active = false;
        }
        v = traffic.spare();
        if (!v) continue;
        v.active = true;
        v.id = id;
        v.s = v.prevS = s;
        v.x = v.prevX = x;
        v.hop = 9;
        v.hopSize = v.boost = v.jolt = v.ease = 0;
        v.heardHorn = false;
        v.careful = true;
      }
      this.update(v, from.slot, row, s, x, lane.dir);
    }

    for (const v of traffic.pool) {
      if (!v.active || listed.has(v.id)) continue;
      if (v.owner === from.slot) v.active = false;
      // The first time we meet, each keeps the traffic nearest to them, or there would be twice as much
      else if (first && !from.fresh && v.owner < 0 && v.s > from.s + BEHIND && v.s < from.s + SPAWN_AHEAD && Math.abs(v.s - from.s) < Math.abs(v.s - player.s)) v.active = false;
    }
  }

  private update(v: Vehicle, owner: number, row: readonly number[], s: number, x: number, dir: 1 | -1): void {
    const [, type, color, lane, , , vx, speed, wish, bits] = row;
    v.owner = owner;
    v.heard = this.game.traffic.clock;
    v.claimed = 0;
    v.type = type;
    v.color = Math.min(0.9999, Math.max(0, color));
    v.lane = lane;
    v.dir = dir;
    v.v = speed;
    v.vx = vx;
    v.wish = Math.max(1, wish);
    v.offS = s - v.s;
    v.offX = x - v.x;
    if (Math.abs(v.offS) > 25) { v.s = v.prevS = s; v.x = v.prevX = x; v.offS = v.offX = 0; }
    v.braking = !!(bits & Is.Braking);
    v.wrecked = !!(bits & Is.Wrecked);
    v.flash = !!(bits & Is.Flashing);
    v.pay = bits & Is.Paying ? 1 : 0;
    v.change = bits & Is.Busy ? Change.Signalling : Change.None; // so that its indicator blinks
  }

  private inTheWay(type: number, s: number, x: number): Vehicle | undefined {
    const t = VEHICLE_TYPES[type];
    return this.game.traffic.pool.find((o) => o.active && Math.abs(o.x - x) < (VEHICLE_TYPES[o.type].width + t.width) / 2 - 0.15
      && Math.abs(o.s - s) < (VEHICLE_TYPES[o.type].length + t.length) / 2 - 0.3);
  }
}
