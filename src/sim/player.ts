import { KMH, tune } from '../config';
import { type CarType, pullAt } from './cars';
import { Engine } from './engine';
import { bendAt, type RoadMap } from './maps';
import { type Potholes, wheelOver } from './potholes';
import { room } from './stops';

const G = 9.81;
const DEG = Math.PI / 180;
const SUB = 4; // the tyres are worked out this many times per step
const LOCK = 34 * DEG; // furthest the front wheels turn
const STIFF = 14; // tyres grip best about 7 degrees off the way they are rolling
const smooth = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
const toward = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));
/** Sideways pull of a tyre at this angle: rises, peaks, then falls off slightly as it slides. */
const tyre = (angle: number, grip: number) => grip * Math.sin(1.5 * Math.atan(STIFF * angle));
/** The angle that gives this much pull */
const slipFor = (pull: number, grip: number) => Math.tan(Math.asin(Math.max(-0.99, Math.min(0.99, pull / grip))) / 1.5) / STIFF;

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
  vx = 0; // speed across the road, m/s. To push the car sideways use shove().
  /** Where the nose points, compared with the road, in radians. Positive = right. */
  yaw = 0;
  prevYaw = 0;
  /** How fast the car is turning, radians a second */
  spin = 0;
  /** Sideways speed of the car over its own wheels: the slide */
  slip = 0;
  /** Angle of the front wheels, radians */
  wheel = 0;
  /** Cornering force, m/s². Positive = to the right. */
  corner = 0;
  /** 0..1: how close the tyres are to letting go, for the squeal */
  strain = 0;
  /** Where "straight on" is for the driver. It falls behind in a bend, so only steering keeps you in lane. */
  private aim = 0;
  /** -1..1: the steering wheel, following your input */
  steer = 0;
  private hand = 0;
  private gasPedal = 0;
  private brakePedal = 0;
  /** The body on its springs: radians leaning left, and nose up */
  roll = 0;
  pitch = 0;
  private rollSpeed = 0;
  private pitchSpeed = 0;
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
  /** 1 = just hit a pothole hard, fading to 0: the steering is vague meanwhile */
  rattle = 0;
  /** Body bouncing on its springs, for drawing: metres up, and radians nose-down. */
  heave = 0;
  dive = 0;
  private heaveSpeed = 0;
  private diveSpeed = 0;
  readonly engine = new Engine();

  constructor(readonly car: CarType) {}
  get length(): number { return this.car.length; }
  get width(): number { return this.car.width; }
  get height(): number { return this.car.height; }

  reset(x: number): void {
    this.x = this.prevX = x;
    this.s = this.prevS = 0;
    this.v = tune.driving.startKmh * KMH;
    this.vx = this.steer = this.hand = this.accel = this.corner = this.strain = this.gasPedal = this.brakePedal = 0;
    this.yaw = this.prevYaw = this.spin = this.slip = this.wheel = this.aim = 0;
    this.roll = this.pitch = this.rollSpeed = this.pitchSpeed = 0;
    this.lean = this.leanSpeed = this.tip = 0;
    this.rattle = this.heave = this.dive = this.heaveSpeed = this.diveSpeed = 0;
    this.braking = this.scraping = false;
    this.engine.reset(this.car.tune);
  }

  /**
   * A real car model, simplified: the front tyres pull the nose round, the rear tyres follow, and the car goes
   * where that takes it. Each axle has only so much grip, which braking uses up and weight shifting moves about.
   * Your input asks for a turn; how sharp depends on speed and grip, so it is nimble when slow and calm when fast.
   */
  step(dt: number, c: Controls, map: RoadMap, crashed: boolean, ghost = false): void {
    this.prevX = this.x;
    this.prevS = this.s;
    this.prevYaw = this.yaw;
    const t = this.car.tune;
    const d = tune.driving;

    // Pedals take a moment to go down and up
    const foot = dt / Math.max(dt, d.pedalTime);
    this.gasPedal = toward(this.gasPedal, c.gas && !c.brake && !crashed ? 1 : 0, foot);
    this.brakePedal = toward(this.brakePedal, c.brake && !crashed ? 1 : 0, foot);
    const coast = -d.coastDrag - this.v * 0.02;
    let a = coast + (pullAt(t, this.v) - coast) * this.gasPedal;
    a += (-t.braking * d.brakeScale - a) * this.brakePedal;
    if (crashed) a = -13;
    this.braking = c.brake && !crashed;
    this.accel = a;
    this.v = Math.max(0, this.v + a * dt);
    this.engine.step(dt, this.v, c.gas && !c.brake, t);

    // Hands: quick to steer. Let go, and the wheel swings back to the middle by itself, which takes longer.
    const want = crashed ? 0 : Math.max(-1, Math.min(1, c.steer));
    const unwinding = want * this.hand < 0 || Math.abs(want) < Math.abs(this.hand);
    const letGo = want === 0 && !crashed;
    this.hand = toward(this.hand, want, letGo ? dt / Math.max(dt, d.wheelReturn) : (t.steerResponse / Math.sqrt(Math.max(0.5, d.weight))) * (unwinding ? 0.95 : 0.6) * dt);
    this.steer += (this.hand - this.steer) * (1 - Math.exp(-t.steerResponse * 2.2 * dt));

    for (let i = 0; i < SUB; i++) this.turn(dt / SUB, bendAt(map, this.s), crashed);

    this.body(dt);
    this.sway(dt, crashed);
    if (ghost) this.tip = 0; // cannot roll over either

    this.scraping = false;
    const { min, max } = room(map, this.s, this.x);
    if (this.x < min || this.x > max) {
      const into = this.x < min ? -1 : 1;
      this.x = Math.min(max, Math.max(min, this.x));
      if (this.vx * into > 0) {
        this.scraping = Math.abs(this.vx) > 1 && this.v > 5;
        this.alongside(dt);
      }
      if (this.scraping) this.v *= Math.exp(-0.9 * dt);
    }
    this.guide(map);
  }

  private turn(dt: number, bend: number, crashed: boolean): void {
    const t = this.car.tune;
    const d = tune.driving;
    const u = this.v;
    const length = this.car.length * 0.58; // between the axles
    const front = length * 0.46, rear = length * 0.54; // from the middle of its weight to each axle
    const loose = (1 - tune.rollover.looseness * Math.min(1, this.instability)) * (1 - tune.potholes.looseness * Math.min(1, this.rattle));
    const grip = t.grip * d.gripScale * G * loose * (crashed ? 0.35 : 1);

    // What the driver wants: a rate of turn the tyres can really deliver at this speed
    const force = grip * 0.9 * (d.slowTurnForce + (1 - d.slowTurnForce) * smooth(u / Math.max(1, d.fullForceKmh * KMH)));
    const most = Math.min(force / Math.max(u, 0.1), u / (length * 2.1));
    const widest = Math.min(d.maxAngle * DEG, Math.asin(Math.min(1, (d.sideSpeed * t.grip) / 0.85 / Math.max(u, 1))));
    this.aim += (-bend * u - this.aim / Math.max(0.05, d.curvePull)) * dt;
    const side = Math.sign(this.steer);
    const left = Math.min(1, Math.max(0, (widest - this.yaw * side) / (0.04 + most * 0.22))); // eases off towards the widest angle
    const free = 1 - Math.min(1, Math.abs(this.steer));
    const back = Math.max(-most, Math.min(most, (this.aim - this.yaw) * d.straighten));
    const wish = crashed ? 0 : this.steer * (most * left) + (bend * u) * (1 - left) * (1 - free) + (back + bend * u) * free;

    // Weight moves to the front under braking, and pedals use up some of the grip
    const shift = Math.max(-0.14, Math.min(0.14, (-this.accel / G) * 0.16));
    const spare = Math.sqrt(1 - Math.min(0.9, d.brakeTurning * this.brakePedal) ** 2) * (1 - 0.08 * this.gasPedal);
    const gripF = grip * (rear / length + shift) * spare;
    const gripR = grip * (front / length - shift) * spare * 1.08;

    // Front wheels: turned just far enough for the force that is needed, never past the tyres' best angle
    const v = Math.max(u, 2);
    const goingF = Math.atan2(this.slip + front * this.spin, v);
    const heavy = Math.max(0.5, d.weight);
    const inertia = front * rear * heavy;
    const need = (u * wish * rear) / length + ((wish - this.spin) * (9 / heavy) * inertia) / front;
    const slow = 1 - smooth((u - 2) / 5); // at walking pace wheels simply roll where they point
    const angle = goingF + slipFor(need, gripF);
    const rolled = Math.atan(u > 0.5 ? (length * wish) / u : this.steer / 2.1); // parked, the wheels still turn
    const target = Math.max(-LOCK, Math.min(LOCK, angle + (rolled - angle) * slow));
    this.wheel = toward(this.wheel, target, 5 * dt);

    const pullF = tyre(this.wheel - goingF, gripF);
    const pullR = tyre(-Math.atan2(this.slip - rear * this.spin, v), gripR);
    let slip = this.slip + (pullF * Math.cos(this.wheel) + pullR - u * this.spin) * dt;
    let spin = this.spin + ((front * pullF - rear * pullR) / inertia) * dt;
    // Stability control: brakes single wheels when the car turns more than asked
    const sliding = Math.min(1, Math.max(0, Math.abs(Math.atan2(this.slip, v)) - 0.05) / 0.08);
    if (!crashed) spin += (wish - spin) * Math.min(1, d.stability * (0.25 + sliding) * dt);
    const rolling = (u * Math.tan(this.wheel)) / length;
    spin += (rolling - spin) * slow;
    slip += (spin * rear - slip) * slow;

    this.corner += (((slip - this.slip) / dt) * (1 - slow) + u * this.spin - this.corner) * Math.min(1, 25 * dt);
    this.slip = slip;
    this.spin = spin;
    const used = Math.max(Math.abs(pullF) / gripF, Math.abs(pullR) / gripR);
    this.strain += ((u > 8 ? Math.max(0, used - 0.8) * 5 : 0) - this.strain) * Math.min(1, 8 * dt);
    this.v = Math.max(0, this.v - Math.abs(pullF * Math.sin(this.wheel)) * 0.5 * dt); // turning costs a little speed

    this.yaw = Math.max(-0.8, Math.min(0.8, this.yaw + (this.spin - bend * u) * dt));
    this.vx = u * Math.sin(this.yaw) + this.slip * Math.cos(this.yaw);
    this.x += this.vx * dt;
    this.s += Math.max(0, u * Math.cos(this.yaw) - this.slip * Math.sin(this.yaw)) * dt;
  }

  /** Something knocked the car: from now on it moves sideways at this speed, until the tyres grip again. */
  shove(vx: number, straighten = 0.5): void {
    this.yaw *= straighten;
    this.spin *= straighten;
    this.slip = (vx - this.v * Math.sin(this.yaw)) / Math.cos(this.yaw);
    this.vx = vx;
  }

  /** Held by a barrier or kerb: no further sideways, and the nose is pushed back in line. */
  private alongside(dt: number): void {
    this.yaw *= Math.exp(-14 * dt);
    this.spin *= Math.exp(-14 * dt);
    this.slip = -this.v * Math.tan(this.yaw);
    this.vx = 0;
  }

  /** The kerbs of a toll plaza steer you into one lane, narrowing as you come up to the booths. */
  private guide(map: RoadMap): void {
    for (const g of map.gates) {
      const d = g.s - this.s;
      if (d > 60 || d < -10) continue;
      let lane = map.lanes[0].x;
      for (const l of map.lanes) if (Math.abs(l.x - this.x) < Math.abs(lane - this.x)) lane = l.x;
      const room = Math.max(0.12, (3.6 - tune.toll.islandWidth - this.width) / 2) + Math.max(0, d - 10) * 0.072;
      const off = this.x - lane;
      if (Math.abs(off) > room) { this.x = lane + Math.sign(off) * room; if (this.vx * off > 0) this.alongside(1 / 60); }
    }
  }

  /** Back on the road after a crash: upright, in lane, rolling. */
  recover(x: number, v: number): void {
    const { s, prevS } = this;
    this.reset(x);
    this.s = s;
    this.prevS = prevS;
    this.v = v;
  }

  /** Checks every wheel against the holes. Returns the hardest hit (0 if none) and which side it was on. */
  bumps(dt: number, holes: Potholes, out: { force: number; drop: number; side: number }): void {
    const t = tune.potholes;
    const w = Math.PI * 2 * 2.1; // springs: about two bounces a second, dying away quickly
    this.heaveSpeed += (-w * w * this.heave - 0.5 * w * this.heaveSpeed) * dt;
    this.heave += this.heaveSpeed * dt;
    this.diveSpeed += (-w * w * this.dive - 0.55 * w * this.diveSpeed) * dt;
    this.dive += this.diveSpeed * dt;
    this.rattle *= Math.exp(-dt / 0.45);
    out.force = out.drop = out.side = 0;
    if (!holes.any) return;
    const moved = this.s - this.prevS;
    if (moved <= 0) return;
    const { suspension, bodyRoll } = this.car.tune;
    const radius = 0.29 + (this.height - 1.4) * 0.16; // tall cars have bigger wheels
    for (const h of holes.pool) {
      if (!h.active || Math.abs(h.s - this.s) > 4 || Math.abs(h.x - this.x) > 3) continue;
      for (const end of [1, -1]) {
        const at = this.s + end * this.length * 0.29;
        if (at < h.s || at - moved >= h.s) continue; // this axle is not crossing the middle of the hole right now
        for (const side of [-1, 1]) {
          const k = wheelOver(h, this.x + side * this.width * 0.42, this.v, radius, suspension);
          if (!k) continue;
          this.v *= 1 - t.slowdown * Math.min(1.4, k.force);
          const jerk = side * t.pull * k.force * (end === 1 ? 1 : 0.5);
          this.slip += jerk;
          this.spin += jerk * 0.05;
          this.leanSpeed -= side * t.sway * k.force * bodyRoll;
          this.rattle = Math.min(1.3, Math.max(this.rattle, k.force * 1.3));
          this.heaveSpeed -= k.force * 0.55 + k.drop * 2;
          this.diveSpeed += end * (k.force * 0.55 + k.drop * 2);
          out.drop = Math.max(out.drop, k.drop);
          if (k.force > out.force) { out.force = k.force; out.side = side; }
        }
      }
    }
  }

  /** Springs: the body leans out of a turn, dips under braking and lifts under power, and settles again. */
  private body(dt: number): void {
    const b = tune.body;
    const soft = this.car.tune.bodyRoll;
    const w = Math.PI * 2 * b.springs * (1.2 - 0.2 * soft); // soft cars also move more slowly
    const still = this.v < 0.1 && this.accel < 0;
    const lean = (this.corner / G) * b.leanPerG * soft * DEG * smooth(this.v / Math.max(1, b.calmBelowKmh * KMH));
    const nose = still ? 0 : (this.accel / G) * b.divePerG * soft * DEG;
    this.rollSpeed += (w * w * (lean - this.roll) - 2 * b.damping * w * this.rollSpeed) * dt;
    this.roll += this.rollSpeed * dt;
    this.pitchSpeed += (w * w * (nose - this.pitch) - 2 * b.damping * w * this.pitchSpeed) * dt;
    this.pitch += this.pitchSpeed * dt;
  }

  /**
   * The body rocks on its springs like a pendulum. One lane change gives it a push;
   * swerving back again at the wrong moment pushes it further. If it sways beyond the
   * car's stability the inside wheels lift, and staying there too long rolls the car.
   */
  private sway(dt: number, crashed: boolean): void {
    const r = tune.rollover;
    const w = r.swaySpeed * Math.PI * 2;
    this.leanSpeed += ((this.corner * dt) / 10) * this.car.tune.bodyRoll * w * r.push;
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
}
