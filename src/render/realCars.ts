import {
  BackSide, type BufferGeometry, Color, Float32BufferAttribute, FrontSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PMREMGenerator,
  Scene, SphereGeometry, type Texture, type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarType } from '../sim/cars';
import { bendable, mirrored as mirror, playerPaint } from './bend';
import type { Lamps } from './modelLoader';

/** The car you drive. Wheels are separate so they can turn. */
export interface CarModel {
  body: Object3D[];
  wheels: { object: Object3D; front: boolean }[];
  wheelRadius: number;
  /** lamps that light up under braking */
  tails: MeshStandardMaterial[];
  dispose(): void;
}

const url = (id: string) => `${import.meta.env.BASE_URL}models/cars/${id}.glb`;

let reflections: Texture | undefined;
/** A tiny picture of sky and road for the paint and glass to reflect. Made once, shared by every car. */
export function makeReflections(renderer: WebGLRenderer, clouds: Texture): Texture {
  const scene = new Scene();
  const ball = new SphereGeometry(10, 32, 32);
  const sky = [[-1, 0x24272a], [-0.06, 0x3a3e40], [0.0, 0x8b9087], [0.03, 0xe8eef0], [0.3, 0xa9c6e0], [1, 0x4f83bd]] as const;
  const p = ball.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 10;
    let k = 1;
    while (k < sky.length - 1 && sky[k][0] < h) k++;
    const [a, b] = [sky[k - 1], sky[k]];
    c.set(a[1]).lerp(new Color(b[1]), Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])))).toArray(col, i * 3);
  }
  ball.setAttribute('color', new Float32BufferAttribute(col, 3));
  const sun = new Mesh(new SphereGeometry(1.1, 12, 8), new MeshBasicMaterial({ color: new Color(14, 12.5, 10) }));
  sun.position.set(-4, 7, 3);
  const dome = new Mesh(ball, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
  // the photographed sky covers the upper half
  const photo = new Mesh(new SphereGeometry(9.8, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2 - 0.03), new MeshBasicMaterial({ map: clouds, side: BackSide, color: new Color(1.25, 1.25, 1.25) }));
  scene.add(dome, photo, sun);
  const maker = new PMREMGenerator(renderer);
  reflections = maker.fromScene(scene, 0.01, 0.1, 100, { size: 128 }).texture;
  maker.dispose();
  for (const m of [dome, photo, sun]) { m.geometry.dispose(); m.material.dispose(); }
  return reflections;
}

/**
 * Loads one car made by tools/build-cars.mjs. Without `paint` it is the car you drive.
 * With it, it is a friend's: its own colour, and it follows the curves and hills of the road.
 */
export async function loadRealCar(car: CarType, paint?: Color): Promise<CarModel> {
  const mirrored = paint ? () => undefined : mirror; // only your own car mirrors what is around it
  const { scene } = await new GLTFLoader().loadAsync(url(car.model));
  const materials = new Set<MeshStandardMaterial>();
  const tails: MeshStandardMaterial[] = [];
  const shapes: BufferGeometry[] = [];
  scene.traverse((o) => {
    const mesh = o as Mesh<BufferGeometry, MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    const m = mesh.material;
    if (m.name === 'paint' || m.name === 'glass' || m.name === 'tint') { // some models came with faceted panels, which spoils reflections
      const faceted = mesh.geometry;
      mesh.geometry = toCreasedNormals(faceted, 0.62);
      faceted.dispose();
    }
    shapes.push(mesh.geometry);
    if (['glass', 'lens', 'redlens'].includes(m.name)) mesh.renderOrder = m.name === 'glass' ? 2 : 1;
    if (materials.has(m)) return;
    materials.add(m);
    m.envMap = reflections ?? null;
    m.envMapIntensity = 0.55;
    if (m.name === 'paint') {
      m.color = paint ?? playerPaint.value; // shared, so a colour change shows at once
      m.roughness = 0.24;
      m.metalness = 0.12;
      m.envMapIntensity = 0.75;
      mirrored(m, 0.9);
    } else if (m.name === 'glass') {
      m.color.set(0x0b1013);
      Object.assign(m, { transparent: true, opacity: 0.72, roughness: 0.04, metalness: 0, side: FrontSide, depthWrite: false, envMapIntensity: 1 });
      mirrored(m, 1);
    } else if (m.name === 'lens') {
      m.color.set(0xffffff);
      Object.assign(m, { transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0, side: FrontSide, depthWrite: false, envMapIntensity: 1 });
    } else if (m.name === 'tint') {
      m.color.set(0x07090b);
      Object.assign(m, { roughness: 0.08, metalness: 0, envMapIntensity: 0.9 });
      mirrored(m, 1);
    } else if (m.name === 'redlens') {
      m.color.set(0x5a0508);
      m.emissive.set(0xff1408);
      m.emissiveIntensity = 0;
      Object.assign(m, { transparent: true, opacity: 0.6, roughness: 0.06, metalness: 0, side: FrontSide, depthWrite: false, envMapIntensity: 0.9 });
      tails.push(m);
    } else if (m.name === 'tail') {
      m.emissive.set(0xff1408);
      m.emissiveMap = m.map;
      m.emissiveIntensity = 0;
      tails.push(m);
    } else if (m.name === 'head') {
      m.emissive.set(0xffffff);
      m.emissiveMap = m.map;
      m.emissiveIntensity = 0.25;
    }
    if (paint) bendable(m);
  });
  const nodes = [...scene.children];
  const wheels = nodes.filter((n) => n.name.startsWith('wheel'));
  return {
    body: nodes.filter((n) => !n.name.startsWith('wheel')),
    wheels: wheels.map((object) => ({ object, front: object.position.z < 0 })),
    wheelRadius: Math.max(...wheels.map((w) => w.position.y)),
    tails,
    dispose: () => {
      shapes.forEach((g) => g.dispose());
      for (const m of materials) { m.map?.dispose(); m.dispose(); }
    },
  };
}

/** The light one-piece version used for traffic, stretched to the traffic vehicle's exact size. */
export async function loadFarCar(id: string, size: { width: number; height: number; length: number }): Promise<{ body: BufferGeometry; tail: Lamps; head: Lamps }> {
  const { scene } = await new GLTFLoader().loadAsync(url(`${id}-far`));
  const mesh = scene.getObjectByProperty('isMesh', true) as Mesh<BufferGeometry, MeshStandardMaterial>;
  const { tail, head } = (scene.getObjectByName('far') ?? mesh).userData as Record<'tail' | 'head', { x: number; y: number; w: number; h: number; back: number; front: number }>;
  const body = mesh.geometry;
  mesh.material.dispose();
  body.computeBoundingBox();
  const b = body.boundingBox!;
  const k = size.length / (b.max.z - b.min.z);
  body.scale(k, k, k);
  const lamp = (l: typeof tail, z: number): Lamps => ({ x: l.x * k, y: l.y * k, w: l.w * k, h: l.h * k, z: z * k });
  return { body, tail: lamp(tail, tail.back), head: lamp(head, head.front) };
}
