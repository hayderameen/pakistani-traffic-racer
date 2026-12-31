import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KMH, tune } from '../src/config';
import { CameraRig } from '../src/render/cameraRig';
import { CARS } from '../src/sim/cars';
import { Game } from '../src/sim/game';
import { kk } from '../src/sim/m2';
import { bendAt, MAPS } from '../src/sim/maps';

const idle = { steer: 0, gas: false, brake: false, horn: false };
const motorway = MAPS[0];
const empty = (car = CARS[3]) => {
  const g = new Game(motorway, car, 1);
  for (const v of g.traffic.pool) v.active = false;
  g.traffic.step = () => {};
  return g;
};
const BEND = kk(6585); // just before the tight right-hander of the Salt Range

describe('bends', () => {
  it('carry you out of your lane if you do not steer', () => {
    const g = empty();
    const p = g.player;
    p.s = p.prevS = BEND;
    p.x = p.prevX = 0;
    while (p.s < kk(6800)) { p.v = 80 * KMH; g.step(idle); }
    expect(p.x).toBeLessThan(-3.5); // a whole lane, to the outside
  });

  it('can be held by every car at 90 km/h', () => {
    for (const car of CARS) {
      const g = empty(car);
      const p = g.player;
      p.s = p.prevS = BEND;
      let worst = 0;
      while (p.s < kk(7700)) {
        p.v = 90 * KMH;
        const steer = Math.max(-1, Math.min(1, -p.x * 0.9 - p.vx * 0.35));
        g.step({ ...idle, steer });
        worst = Math.max(worst, Math.abs(p.x));
      }
      expect(worst, car.tune.name).toBeLessThan(1.8);
      expect(p.tip, car.tune.name).toBe(0);
    }
  });

  it('leave you alone on the straights', () => {
    const g = empty();
    const p = g.player;
    p.s = p.prevS = 3000;
    p.x = p.prevX = 0;
    expect(Math.abs(bendAt(motorway, 3200))).toBeLessThan(2e-4);
    for (let i = 0; i < 60 * 8; i++) { p.v = 120 * KMH; g.step(idle); }
    expect(Math.abs(p.x)).toBeLessThan(0.5);
  });
});

describe('chase camera', () => {
  const frames = (each: (g: Game, i: number) => typeof idle) => {
    const g = empty();
    const rig = new CameraRig();
    const p = g.player;
    p.s = p.prevS = 3000;
    p.x = p.prevX = 0;
    p.v = 200 * KMH;
    rig.snap(0);
    const out: { z: number; side: number; fov: number }[] = [];
    for (let i = 0; i < 60 * 9; i++) {
      g.step(each(g, i));
      rig.update(g, 1 / 60, p.x);
      rig.camera.updateMatrixWorld();
      const seen = new Vector3(p.x, 1, 0).project(rig.camera).x; // where on the screen the car is: 0 = middle, 1 = edge
      out.push({ z: rig.camera.position.z, side: seen, fov: rig.camera.fov });
    }
    return out;
  };

  it('never jumps when you brake, stop or let go', () => {
    const f = frames((_, i) => ({ ...idle, gas: i < 120, brake: i >= 120 && i < 480 }));
    for (let i = 60; i < f.length; i++) { // the first second is the camera settling in
      expect(Math.abs(f[i].z - f[i - 1].z)).toBeLessThan(0.02);
      // and it starts moving gently: the change itself never jumps either
      expect(Math.abs(f[i].z - 2 * f[i - 1].z + f[i - 2].z)).toBeLessThan(0.0035);
      expect(Math.abs(f[i].fov - f[i - 1].fov)).toBeLessThan(0.25);
    }
  });

  it('keeps the car in the middle of the screen in a swerve, without buzzing at speed', () => {
    const f = frames((_, i) => ({ ...idle, gas: true, steer: i > 60 && i < 85 ? 1 : i > 160 && i < 185 ? -1 : 0 }));
    expect(tune.camera.speedShake).toBe(0);
    for (const q of f) expect(Math.abs(q.side)).toBeLessThan(0.02);
  });
});
