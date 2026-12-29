import {
  type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry, type Material, Mesh, PlaneGeometry, SphereGeometry, type Texture, Vector2,
} from 'three';
import { MeshStandardMaterial } from 'three';
import { bendable } from '../bend';
import { join } from '../shapes';

const c = new Color();
/** Colours a rounded shape while keeping it smooth (paint() in shapes.ts makes it faceted). */
export function smooth(g: BufferGeometry, color: number): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  c.set(color);
  const a = new Float32Array(out.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  out.setAttribute('color', new Float32BufferAttribute(a, 3));
  return out;
}
/** Spins an outline [radius, height] round the middle: towers, domes, minarets. */
export const lathe = (outline: [number, number][], x: number, y: number, z: number, color: number, sides = 20): BufferGeometry =>
  smooth(new LatheGeometry(outline.map(([r, h]) => new Vector2(r, h)), sides).translate(x, y, z), color);
/** The swelling, pointed dome of a Mughal mosque. */
export const onion = (r: number, x: number, y: number, z: number, color: number): BufferGeometry =>
  lathe([[r * 0.86, 0], [r * 1.0, r * 0.28], [r * 1.03, r * 0.55], [r * 0.92, r * 0.95], [r * 0.66, r * 1.32], [r * 0.32, r * 1.6], [r * 0.1, r * 1.78], [r * 0.05, r * 2.1], [0.001, r * 2.25]], x, y, z, color, 18);
export const ball = (r: number, x: number, y: number, z: number, color: number, sy = 1): BufferGeometry => smooth(new SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y, z), color);
export const drum = (rTop: number, rBottom: number, h: number, x: number, y: number, z: number, color: number, sides = 16): BufferGeometry =>
  smooth(new CylinderGeometry(rTop, rBottom, h, sides).translate(x, y + h / 2, z), color);

export interface Palette { stone: Material; metal: Material; glass: Material; water: Material; ground: Material; sky: Texture | null }

/** Collects the pieces of one landmark, then turns them into as few objects as possible. */
export class Kit {
  readonly stone: BufferGeometry[] = [];
  readonly metal: BufferGeometry[] = [];
  readonly glass: BufferGeometry[] = [];
  readonly group = new Group();
  private own: { dispose(): void }[] = [];

  constructor(readonly use: Palette) {}

  /** A flat picture such as a sign. Faces the driver (+z) unless turned. */
  picture(t: Texture, w: number, h: number, x: number, y: number, z: number, turn = 0, glow = 0): Mesh {
    const m = bendable(new MeshStandardMaterial({ map: t, roughness: 0.55, envMap: this.use.sky, envMapIntensity: 0.4, emissive: glow ? 0xffffff : 0, emissiveMap: glow ? t : null, emissiveIntensity: glow }));
    const mesh = new Mesh(new PlaneGeometry(w, h).rotateY(turn).translate(x, y + h / 2, z), m);
    this.own.push(t, m, mesh.geometry);
    this.group.add(mesh);
    return mesh;
  }
  add(g: BufferGeometry, m: Material, shadow = false): Mesh {
    const mesh = new Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow;
    this.own.push(g);
    this.group.add(mesh);
    return mesh;
  }
  /** Everything here is placed with z = 0 at the landmark, minus z being further along the road. */
  finish(): Group {
    for (const kind of ['stone', 'metal', 'glass'] as const) if (this[kind].length) this.add(join(this[kind].map((g) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); if (kind === 'glass') f.deleteAttribute('color'); return f; })), this.use[kind], true);
    this.group.traverse((o) => { o.frustumCulled = false; });
    return this.group;
  }
  dispose(): void { for (const o of this.own) o.dispose(); }
}
