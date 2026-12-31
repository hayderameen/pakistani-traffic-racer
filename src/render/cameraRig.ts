import { PerspectiveCamera } from 'three';
import { KMH, tune } from '../config';
import type { Game } from '../sim/game';
import { bendAt } from '../sim/maps';

export const VIEWS = ['Chase', 'High', 'Bonnet'] as const;

export class CameraRig {
  readonly camera = new PerspectiveCamera(60, 1, 0.3, 1000);
  view = 0;
  private x = 0;
  private look = 0;
  private glance = 0;
  private turn = 0; // radians the camera has swung round with the car, and how fast it is swinging
  private turnSpeed = 0;
  private fov = 60;
  private jolt = 0;
  private push = 0; // pedal force, smoothed twice so it neither jumps nor starts abruptly
  private pushSoon = 0;
  private time = 0;

  snap(x: number): void {
    this.x = this.look = x * (this.view === 1 ? tune.camera.sideFollow : 1);
    this.glance = this.turn = this.turnSpeed = 0;
    this.jolt = this.push = this.pushSoon = 0;
  }
  hit(strength: number): void {
    this.jolt = Math.max(this.jolt, strength);
  }

  /** Slowly circles the car on the selection screen. */
  showroom(dt: number, carX: number, length: number): void {
    this.time += dt;
    const cam = this.camera;
    const a = 2.55 + Math.sin(this.time * 0.25) * 0.75; // stays on the front three-quarter view
    const far = (length * 0.75 + 2.6) * Math.max(1, 1.35 / cam.aspect);
    cam.position.set(carX + Math.sin(a) * far, 1.55, Math.cos(a) * far);
    cam.lookAt(carX, cam.aspect > 1.2 ? 0.35 : -1.5, 0);
    this.fov = cam.fov = 42;
    cam.updateProjectionMatrix();
  }

  update(game: Game, dt: number, carX: number): void {
    const t = tune.camera;
    const p = game.player;
    this.time += dt;
    const bonnet = this.view === 2;
    const high = this.view === 1;
    const fast = Math.min(1.1, p.v / (t.highSpeedKmh * KMH));

    // Behind the car and on the bonnet, the camera moves sideways exactly with the car. From above it trails a little.
    const follow = high ? t.sideFollow : 1;
    const ease = high ? 1 - Math.exp(-t.sideLag * dt) : 1;
    this.x += (carX * follow - this.x) * ease;
    // Glance into bends so more of the road is visible
    const bend = bendAt(game.map, p.s) * t.lookAhead * 26;
    this.look += (carX * follow - this.look) * (high ? 1 - Math.exp(-t.sideLag * 0.8 * dt) : 1);
    this.glance += (bend * 0.5 - this.glance) * (1 - Math.exp(-3 * dt));

    this.jolt *= Math.exp(-3.2 * dt);
    const rumble = (fast ** 3 * 0.012 * t.speedShake + (p.scraping ? 0.03 : 0) + this.jolt * 0.22) * t.shake;
    const sx = Math.sin(this.time * 47) * rumble;
    const sy = Math.sin(this.time * 61 + 1) * rumble;

    const soft = 1 - Math.exp((-2 * dt) / Math.max(0.05, t.pedalEase));
    this.pushSoon += ((game.crashed || p.v < 0.1 ? 0 : p.accel) - this.pushSoon) * soft;
    this.push += (this.pushSoon - this.push) * soft;

    // Swings round with the way the car is really going: a spring that never overshoots
    const heading = Math.atan2(p.vx, Math.max(p.v, 4)) * (p.v < 4 ? p.v / 4 : 1);
    const w = 2 / Math.max(0.03, bonnet ? 0.04 : t.turnTime);
    const goal = bonnet ? p.yaw : game.crashed ? this.turn : heading * t.turnWith;
    const hold = Math.exp(-w * dt); // exact at any frame rate
    const off = this.turn - goal;
    const pull = (this.turnSpeed + w * off) * dt;
    this.turn = goal + (off + pull) * hold;
    this.turnSpeed = (this.turnSpeed - w * pull) * hold;

    const cam = this.camera;
    const { length, height: tall } = game.car; // the bonnet camera sits just ahead of the windscreen, whatever the car
    const dist = bonnet ? -length * 0.21 : t.distance * (high ? 1.45 : 1) + this.push * t.pedalMove;
    const height = bonnet ? tall * 0.86 : t.height * (high ? 1.9 : 1);
    const sin = Math.sin(this.turn), cos = Math.cos(this.turn);
    cam.position.set(this.x - sin * dist + sx, height + sy, cos * dist);
    const aside = this.glance + sx * 0.5;
    cam.lookAt(this.look + sin * t.lookAhead + cos * aside, bonnet ? 1.1 : t.lookHeight, sin * aside - cos * t.lookAhead);

    const portrait = cam.aspect < 1 ? 14 : 0;
    const wanted = t.fov + portrait + t.fovAtSpeed * fast ** 1.4;
    this.fov += (wanted - this.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(cam.fov - this.fov) > 0.01 || dt === 0) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
