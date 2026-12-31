import { online } from '../config';

/** One report of a car: exactly what travels over the internet, in this order. */
export interface Pose {
  t: number; // when, on the sender's own clock (ms)
  lag: number; // how long the sender's messages take to reach the server (ms)
  s: number; x: number;
  v: number; // metres a second along the road
  a: number; // getting faster or slower
  vx: number; // metres a second across it
  turn: number; tilt: number; // the whole car: which way it points, and rolled over
  lean: number; pitch: number; // the body on its springs
  steer: number;
  bits: number;
}
export const enum Is { Braking = 1, Ghost = 2, Horn = 4, Gas = 8, Fresh = 16 }

const KEYS = ['t', 'lag', 's', 'x', 'v', 'a', 'vx', 'turn', 'tilt', 'lean', 'pitch', 'steer', 'bits'] as const;
const DIGITS = [0, 0, 2, 2, 2, 1, 2, 3, 2, 3, 3, 2, 0];
export const pack = (p: Pose): number[] => KEYS.map((k, i) => +p[k].toFixed(DIGITS[i]));
export const unpack = (row: number[]): Pose => Object.fromEntries(KEYS.map((k, i) => [k, row[i]])) as unknown as Pose;

/**
 * Translates another computer's clock into ours. The quickest message ever received is the best clue,
 * so messages that were held up for a moment do not make a car jump back. That clue is dropped when their clock
 * itself changes: it starts again when they reload the page, and stands still while a phone sleeps.
 */
export class Clock {
  private off = Infinity;
  private last = -Infinity;
  private low = Infinity; // the best clue of the last two seconds
  private since = 0;
  /** How old something is that was sent at `t` on their clock. `lag` = the usual travel time. Seconds. */
  heard(t: number, now: number): void {
    const off = now - t;
    if (t < this.last) { this.off = this.low = Infinity; this.since = now; }
    this.last = t;
    this.low = Math.min(this.low, off);
    if (now - this.since > 2000) {
      if (this.low - this.off > 300) this.off = this.low; // too much, for too long, to be a slow message
      this.low = off;
      this.since = now;
    }
    if (off < this.off) this.off = off;
    else this.off += Math.min(off - this.off, 200) * 0.005; // clocks drift, and routes change
  }
  age(t: number, lag: number, now: number): number { return Math.max(0, (now - t - this.off + lag) / 1000); }
}

const STALE = 1.2; // seconds without news after which nobody can say where a car is

/** Where a friend's car is right now, worked out from its last report. Corrections are blended in, never jumped to. */
export class Motion {
  readonly clock = new Clock();
  pose?: Pose;
  private lag = 0;
  private offS = 0;
  private offX = 0;
  private since = 0;
  private heard = -Infinity;

  /** `lag`: how long the server's messages take to reach us (ms) */
  set(p: Pose, lag: number, now: number): void {
    if (this.pose && p.t === this.pose.t) return; // the same news again
    this.heard = now;
    const before = this.pose && this.at(now);
    this.clock.heard(p.t, now);
    this.pose = p;
    this.lag = lag;
    this.offS = this.offX = 0;
    if (!before) return;
    const after = this.at(now);
    const [ds, dx] = [before.s - after.s, before.x - after.x];
    if (Math.abs(ds) > 25 || Math.abs(dx) > 6) return; // back on the road somewhere else
    this.offS = ds;
    this.offX = dx;
    this.since = now;
  }
  age(now: number): number { return this.pose ? this.clock.age(this.pose.t, this.pose.lag + this.lag, now) : Infinity; }
  fresh(now: number): boolean { return now - this.heard < STALE * 1000; } // whatever their clock says

  at(now: number): { s: number; x: number } {
    const p = this.pose!;
    const age = Math.min(this.age(now), STALE);
    const a = Math.min(age, 0.25); // nobody accelerates or swerves the same way for long
    const blend = Math.exp(-(now - this.since) / 1000 / Math.max(0.01, online.smoothing));
    const gone = p.a < 0 && p.v + p.a * a < 0 ? (p.v * p.v) / (-2 * p.a) : p.v * a + 0.5 * p.a * a * a + Math.max(0, p.v + p.a * a) * (age - a);
    return { s: p.s + gone + this.offS * blend, x: p.x + p.vx * a + this.offX * blend };
  }
}
