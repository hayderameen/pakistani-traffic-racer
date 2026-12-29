import { KMH } from '../config';
import type { CarTune } from './cars';

/** Engine speed for the sound, worked out from road speed and gears. It does not affect the driving. */
export class Engine {
  rpm = 800;
  gear = 0;

  reset(t: CarTune): void {
    this.rpm = t.engine.idle;
    this.gear = 0;
  }

  step(dt: number, v: number, gas: boolean, t: CarTune): void {
    const e = t.engine;
    const kmh = v / KMH;
    let settle = 9; // how quickly the revs reach their new place
    let target: number;
    if (e.gearbox === 'cvt' || e.gears <= 1) {
      // CVT: revs jump up under power and stay there while speed catches up
      const share = Math.min(1, kmh / t.topSpeedKmh);
      target = gas ? e.redline * (0.55 + 0.35 * share) : e.idle + (e.redline * 0.5 - e.idle) * share;
    } else {
      const n = Math.round(e.gears);
      const top = (g: number) => t.topSpeedKmh * 1.04 * Math.pow(0.22, (n - 1 - g) / (n - 1)); // top speed in each gear
      const upAt = gas ? 0.96 : 0.6;
      while (this.gear < n - 1 && kmh > top(this.gear) * upAt) this.gear++;
      while (this.gear > 0 && kmh < top(this.gear - 1) * (gas ? 0.8 : 0.45)) this.gear--;
      settle = { manual: 6, auto: 9, sport: 17, dct: 26, cvt: 9 }[e.gearbox];
      target = Math.max(e.idle, (kmh / top(this.gear)) * e.redline);
    }
    this.rpm += (target - this.rpm) * (1 - Math.exp(-settle * dt));
  }
}
