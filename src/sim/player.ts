import { KMH, tune } from '../config';
import { type CarType, pullAt } from './cars';
import { Engine } from './engine';
import { bendAt, type RoadMap } from './maps';

export interface Controls {
  steer: number; // -1 left … 1 right
  gas: boolean;
  brake: boolean;
  horn: boolean;
}

export class Player {
  x = 0;
  s = 0; // distance driven
  v = 0; // forward speed, m/s
  vx = 0; // sideways speed, m/s
  steer = 0;
  accel = 0;
  braking = false;
  scraping = false;
  prevX = 0;
  prevS = 0;

  /** How far the body is swaying. Positive leans left. Compared with the car's stability. */
  lean = 0;
  private leanSpeed = 0;
  /** 0 = all wheels down, 1 = gone over */
  tip = 0;
  tipSide = 1;
  readonly engine = new Engine();

  constructor(readonly car: CarType) {}
  get length(): number { return this.car.length; }
  get width(): number { return this.car.width; }
  get height(): number { return this.car.height; }

  reset(x: number): void {
    this.x = this.prevX = x;
    this.s = this.prevS = 0;
    this.v = tune.driving.startKmh * KMH; // rolling start
    this.vx = this.steer = this.accel = 0;
    this.lean = this.leanSpeed = this.tip = 0;
    this.braking = this.scraping = false;
    this.engine.reset(this.car.tune);
  }

  /** An arcade model: the wheel chases your input, then the car chases the wheel. */
  step(dt: number, c: Controls, map: RoadMap, crashed: boolean): void {
    this.prevX = this.x;
    this.prevS = this.s;
    const t = this.car.tune;

    let a: number;
    if (crashed) a = -13;
    else if (c.brake) a = -t.braking;
    else if (c.gas) a = pullAt(t, this.v);
    else a = -tune.driving.coastDrag - this.v * 0.02;
    this.braking = c.brake && !crashed;
    this.accel = a;
    this.v = Math.max(0, this.v + a * dt);
    this.engine.step(dt, this.v, c.gas && !c.brake, t);

    this.steer += ((crashed ? 0 : c.steer) - this.steer) * (1 - Math.exp(-t.steerResponse * dt));
    const moving = Math.min(1, this.v / 14); // no sideways movement when parked
    const push = -bendAt(map, this.s) * this.v * this.v * tune.driving.curvePull;
    const target = this.steer * t.sideSpeed * moving + push;
    const loose = 1 - tune.rollover.looseness * Math.min(1, this.instability);
    const before = this.vx;
    this.vx += (target - this.vx) * (1 - Math.exp(-(crashed ? 1.5 : t.grip * loose) * dt));
    this.sway(dt, this.vx - before, crashed);

    this.s += this.v * dt;
    this.x += this.vx * dt;

    this.scraping = false;
    if (this.x < map.minX || this.x > map.maxX) {
      this.x = Math.min(map.maxX, Math.max(map.minX, this.x));
      this.scraping = Math.abs(this.vx) > 1 && this.v > 5;
      this.vx = 0;
      if (this.scraping) this.v *= Math.exp(-0.9 * dt);
    }
  }

  /**
   * The body rocks on its springs like a pendulum. One lane change gives it a push;
   * swerving back again at the wrong moment pushes it further. If it sways beyond the
   * car's stability the inside wheels lift, and staying there too long rolls the car.
   */
  private sway(dt: number, dvx: number, crashed: boolean): void {
    const r = tune.rollover;
    const w = r.swaySpeed * Math.PI * 2;
    this.leanSpeed += (dvx / 10) * this.car.tune.bodyRoll * w;
    this.leanSpeed += (-w * w * this.lean - 2 * r.swayDamping * w * this.leanSpeed) * dt;
    this.lean += this.leanSpeed * dt;
    if (crashed) return;

    const over = this.instability > 1;
    if (over && this.tip === 0) this.tipSide = Math.sign(this.lean) || 1;
    if (over && r.enabled > 0) this.tip += dt / Math.max(0.05, r.tipTime);
    else this.tip = Math.max(0, this.tip - dt / Math.max(0.05, r.recoverTime));
  }

  /** 0 = settled, 1 = wheels about to lift. Grows with speed, sway and how tippy the car is. */
  get instability(): number {
    const r = tune.rollover;
    const kmh = this.v / KMH;
    const k = Math.min(1, Math.max(0, (kmh - r.startsAtKmh) / Math.max(1, r.fullAtKmh - r.startsAtKmh)));
    return (Math.abs(this.lean) * k) / Math.max(0.1, this.car.tune.stability);
  }

  /** Direction the nose points, in radians. */
  get yaw(): number {
    return Math.atan2(this.vx, Math.max(this.v, 9));
  }
}
