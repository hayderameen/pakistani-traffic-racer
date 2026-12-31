// @ts-expect-error the project has no type list for Node itself, which only this test needs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { BufferGeometry, Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { markWheels } from '../src/render/rolling';
import { box, compact, join, PAINT, wheels } from '../src/render/shapes';

const dir = new URL('../public/models/cars/', import.meta.url).pathname;
const cars: string[] = existsSync(dir) ? readdirSync(dir).filter((f: string) => f.endsWith('-far.glb')) : [];
const load = async (file: string): Promise<BufferGeometry> => {
  const b = readFileSync(dir + file);
  const { scene } = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
  return (scene.getObjectByProperty('isMesh', true) as Mesh).geometry;
};

describe.each(cars.filter((f) => !f.startsWith('bike')))('%s', (file) => { // the bike gets its tyres in the game
  it('has a front and a rear axle whose corners stay inside the wheel', async () => {
    const g = await load(file);
    const axles = markWheels(g);
    expect(axles.length).toBe(2);
    expect(Math.min(...axles.map((a) => a.z))).toBeLessThan(-0.5);
    expect(Math.max(...axles.map((a) => a.z))).toBeGreaterThan(0.5);
    const { hub, position: p } = g.attributes;
    let marked = 0;
    for (let i = 0; i < p.count; i++) {
      if (!hub.getY(i)) continue;
      marked++;
      expect(Math.hypot(p.getY(i) - hub.getY(i) / 1000, p.getZ(i) - hub.getX(i) / 1000)).toBeLessThan(0.5);
    }
    expect(marked).toBeGreaterThan(80);
    expect(marked).toBeLessThan(p.count * 0.35); // the body itself never turns
  });
});

it('marks only the wheels of a vehicle made in code, and gives plain hubs spokes you can see turning', () => {
  const g = compact(join([box(2, 1, 5, 0, 0.6, 0, PAINT), ...wheels(0.4, 0.2, 1.8, -1.5, 1.5)]));
  expect(markWheels(g)).toHaveLength(2);
  const { hub, color, position } = g.attributes;
  const shades = new Set<number>();
  for (let i = 0; i < position.count; i++) {
    if (color.getW(i) === 1) expect(hub.getY(i)).toBe(0);
    else { expect(hub.getY(i)).toBe(400); shades.add(Math.round(color.getX(i) * 255)); }
  }
  expect(shades.size).toBe(3); // tyre, light and dark slices
});
