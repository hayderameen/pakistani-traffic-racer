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
  private fov = 60;
  private jolt = 0;
  private time = 0;

  snap(x: number): void {
    this.x = this.look = x * tune.camera.sideFollow;
    this.jolt = 0;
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

    const follow = bonnet ? 1 : t.sideFollow;
    const ease = bonnet ? 1 : 1 - Math.exp(-t.sideLag * dt);
    this.x += (carX * follow - this.x) * ease;
    // Glance into bends so more of the road is visible
    const bend = bendAt(game.map, p.s) * t.lookAhead * 26;
    this.look += (carX * follow + bend * 0.5 - this.look) * (1 - Math.exp(-t.sideLag * 0.8 * dt));

    this.jolt *= Math.exp(-3.2 * dt);
    const rumble = (fast ** 3 * 0.012 + (p.scraping ? 0.03 : 0) + this.jolt * 0.22) * t.shake;
    const sx = Math.sin(this.time * 47) * rumble;
    const sy = Math.sin(this.time * 61 + 1) * rumble;

    const cam = this.camera;
    const { length, height: tall } = game.car; // the bonnet camera sits just ahead of the windscreen, whatever the car
    const dist = bonnet ? -length * 0.21 : t.distance * (high ? 1.45 : 1) - p.accel * 0.025 * (game.crashed ? 0 : 1);
    const height = bonnet ? tall * 0.86 : t.height * (high ? 1.9 : 1);
    cam.position.set(this.x + sx, height + sy, dist);
    cam.lookAt(this.look + sx * 0.5, bonnet ? 1.1 : t.lookHeight, -t.lookAhead);
    cam.rotateZ(-p.vx * 0.0022);

    const portrait = cam.aspect < 1 ? 14 : 0;
    const wanted = t.fov + portrait + t.fovAtSpeed * fast ** 1.4;
    this.fov += (wanted - this.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(cam.fov - this.fov) > 0.01 || dt === 0) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
