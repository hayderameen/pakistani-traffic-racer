import { type TrafficLevel, trafficLevels, tune } from '../config';
import type { RoadMap } from './maps';
import { Rng } from './rng';

export const MAX_POTHOLES = 96;
const AHEAD = 900; // further than traffic appears, so every driver has holes to deal with
const BEHIND = 90;

/** One hole. Slots are reused, so driving creates no garbage. */
export class Pothole {
  active = false;
  s = 0;
  x = 0;
  rx = 0.3; // half its width, metres
  rz = 0.3; // half its length
  depth = 0.05;
  wet = false; // full of rain water
}

/** What one wheel feels. */
export interface Knock {
  drop: number; // how far the wheel fell in, metres
  force: number; // 0 = nothing, 1 = a hard hit, more = brutal
}
const KNOCK: Knock = { drop: 0, force: 0 };

/**
 * The physics of one wheel crossing one hole.
 *  - The spring needs time to push the wheel down, so the faster you go the less it falls: fast + small = you glide over.
 *  - A wheel is round and cannot drop into a hole much shorter than itself.
 *  - It then hits the far edge. The deeper it is and the faster you are going, the harder the hit.
 * So a small hole is worst slowly, and a big one is worst fast.
 */
export function wheelOver(h: Pothole, wheelX: number, speed: number, wheelRadius: number, toughness: number): Knock | null {
  const t = tune.potholes;
  const across = (wheelX - h.x) / (h.rx + 0.09); // the tyre has some width too
  const chord = 1 - across * across;
  if (chord <= 0 || speed < 0.5) return null;
  const length = 2 * h.rz * Math.sqrt(chord);
  const time = length / speed;
  const falls = 0.5 * t.springPush * time * time;
  const half = length / 2;
  const fits = half >= wheelRadius ? wheelRadius : wheelRadius - Math.sqrt(wheelRadius * wheelRadius - half * half);
  const drop = Math.min(h.depth * Math.min(1, chord * 1.6), falls, fits);
  const k = Math.min(1, Math.max(0, (drop - t.glideDepth) / 0.022));
  KNOCK.drop = drop;
  KNOCK.force = Math.min(1.6, (speed * Math.sqrt((2 * drop) / wheelRadius)) / 22) * k * k * (3 - 2 * k) / Math.max(0.2, toughness);
  return KNOCK;
}

/** All the holes near you. They come from the run's seed, so a run can still be replayed exactly. */
export class Potholes {
  readonly pool: Pothole[] = Array.from({ length: MAX_POTHOLES }, () => new Pothole());
  private rng: Rng;
  private next = 0;
  readonly any: boolean;

  constructor(private map: RoadMap, seed: number, public level: TrafficLevel = trafficLevels.normal) {
    this.rng = new Rng(seed ^ 0x5f3759df);
    this.any = map.potholesPerKm > 0;
    this.next = 170; // a clean start
  }

  update(playerS: number): void {
    if (!this.any) return;
    for (const h of this.pool) if (h.active && h.s < playerS - BEHIND) h.active = false;
    while (this.next < playerS + AHEAD) {
      const { rng } = this;
      const perKm = Math.max(0.01, this.map.potholesPerKm * this.level.potholes * tune.potholes.amount);
      this.add(this.next, this.map.roadLeft + 0.9 + rng.next() * (this.map.roadRight - this.map.roadLeft - 1.8));
      // Bad patches: where there is one there are often more
      if (rng.next() < tune.potholes.patches) {
        const n = 1 + Math.floor(rng.next() * 3);
        const x = this.map.lanes[Math.floor(rng.next() * this.map.lanes.length)].x;
        for (let i = 0; i < n; i++) this.add(this.next + 2 + rng.next() * 12, x + rng.range(-1.6, 1.6));
      }
      this.next += (1000 / perKm) * rng.range(0.35, 1.65);
    }
  }

  private add(s: number, x: number): void {
    const h = this.pool.find((p) => !p.active);
    const { rng } = this;
    const size = rng.next();
    const stretch = rng.range(0.75, 1.45);
    const deep = rng.range(0.75, 1.25);
    const wet = rng.next();
    if (!h) return;
    const t = tune.potholes;
    const r = t.smallest + (t.biggest - t.smallest) * size ** 2; // mostly small, a few craters
    h.active = true;
    h.s = s;
    h.x = x;
    h.rx = r;
    h.rz = r * stretch;
    h.depth = Math.min(0.2, 0.03 + r * 0.14 * deep);
    h.wet = r > 0.4 && wet < t.wet;
  }
}
