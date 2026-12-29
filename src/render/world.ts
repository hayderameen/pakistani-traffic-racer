import {
  BackSide, BoxGeometry, type BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Fog, HemisphereLight, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry,
  Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { BufferGeometry as Geometry } from 'three';
import { bendAt, hillAt, LANE_WIDTH, type RoadMap } from '../sim/maps';
import { bendable, bendUniform } from './bend';
import { blob, box, cone, cylinder, join } from './shapes';

const NEAR_Z = 30;
const FAR = 860;
const TILE = 24; // metres of road per texture repeat

/** Repeating roadside objects. Only `count` exist; they hop forward as you pass them. */
interface Row {
  mesh: InstancedMesh;
  spacing: number;
  count: number;
  base: number;
  place(index: number, out: Matrix4): void;
}

const hash = (n: number, salt: number) => {
  const h = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

export class World {
  readonly scene = new Scene();
  private road: CanvasTexture;
  private ground: CanvasTexture;
  private rows: Row[] = [];
  private backdrop: Mesh[] = [];
  private heading = 0;
  private lastS = 0;

  constructor(private map: RoadMap, maxAnisotropy: number) {
    const look = map.look;
    const scene = this.scene;
    scene.fog = new Fog(look.horizon, 160, 700);
    scene.background = new Color(look.horizon);
    scene.add(new HemisphereLight(0xffffff, look.ground, 2.1));
    const sun = new DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-4, 7, 5);
    scene.add(sun);

    this.addBackdrop();

    this.road = this.roadTexture();
    this.road.anisotropy = maxAnisotropy;
    this.strip(map.roadLeft, map.roadRight, 0, new MeshLambertMaterial({ map: this.road }));
    this.ground = this.groundTexture();
    this.ground.anisotropy = 4;
    const groundMat = new MeshLambertMaterial({ map: this.ground });
    this.strip(-700, map.roadLeft, -0.02, groundMat, 40);
    this.strip(map.roadRight, 700, -0.02, groundMat, 40);

    if (map.medianX !== null) this.addMedian(map.medianX);
    this.addScenery();
  }

  /** Slides the scenery so that distance `s` sits under the car. */
  update(s: number): void {
    bendUniform.value.set(bendAt(this.map, s), hillAt(this.map, s));
    this.heading += bendAt(this.map, s) * (s - this.lastS);
    this.lastS = s;
    for (const m of this.backdrop) m.rotation.y = this.heading;
    this.road.offset.y = (s / TILE) % 1;
    this.ground.offset.y = (s / 40) % 1;
    for (const r of this.rows) {
      const base = Math.floor((s - NEAR_Z) / r.spacing);
      if (base !== r.base) {
        r.base = base;
        for (let i = 0; i < r.count; i++) {
          r.place(base + i, M);
          M.elements[14] = -i * r.spacing + M.elements[14];
          r.mesh.setMatrixAt(i, M);
        }
        r.mesh.instanceMatrix.needsUpdate = true;
      }
      r.mesh.position.z = s - base * r.spacing;
    }
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (!m.userData.shared) m.geometry.dispose(); // vehicle shapes are kept for the next road
      (m.material as Material).dispose();
      if (m instanceof InstancedMesh) m.dispose();
    });
    this.road.dispose();
    this.ground.dispose();
  }

  // ---- pieces --------------------------------------------------------------

  private strip(x0: number, x1: number, y: number, mat: Material, uTile = 0): void {
    const len = FAR + NEAR_Z;
    const g = new PlaneGeometry(x1 - x0, len, 1, 110).rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, NEAR_Z - len / 2);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    const tile = uTile || TILE;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, uTile ? p.getX(i) / uTile : uv.getX(i), -p.getZ(i) / tile);
    }
    this.add(new Mesh(g, bendable(mat)));
  }

  private add(m: Mesh): void {
    m.frustumCulled = false; // bending moves things away from where three.js thinks they are
    this.scene.add(m);
  }

  private row(geo: BufferGeometry, spacing: number, place: Row['place']): void {
    const count = Math.ceil((FAR - 120) / spacing);
    const mesh = new InstancedMesh(geo, bendable(new MeshLambertMaterial({ vertexColors: true })), count);
    this.add(mesh);
    this.rows.push({ mesh, spacing, count, base: NaN, place });
  }

  private addMedian(x: number): void {
    const len = FAR + NEAR_Z;
    const g = new BoxGeometry(0.5, 0.85, len, 1, 1, 110).translate(x, 0.42, NEAR_Z - len / 2);
    this.add(new Mesh(g, bendable(new MeshLambertMaterial({ color: 0xb9b6ad }))));
    // Painted blocks along the top give the eye something to measure speed by.
    this.row(join([box(0.54, 0.3, 1.2, x, 0.56, 0, 0x2a2b2d), box(0.1, 0.3, 0.1, x, 0.86, 0, 0xf4c430)]), 6, (_, m) => m.identity());
  }

  private addScenery(): void {
    const { roadLeft: L, roadRight: R, look } = this.map;
    const scatter = (salt: number, near: number, far: number, minScale: number, jitter: number): Row['place'] => (i, m) => {
      const left = hash(i, salt) < 0.5;
      const off = near + hash(i, salt + 1) ** 1.6 * (far - near);
      const sc = minScale + hash(i, salt + 2) * 0.6;
      Q.setFromAxisAngle(UP, hash(i, salt + 3) * 6.28);
      m.compose(P.set(left ? L - off : R + off, 0, (hash(i, salt + 4) - 0.5) * jitter), Q, S.setScalar(sc));
    };
    const tree = look.trees === 'eucalyptus'
      ? join([cylinder(0.1, 0.18, 5, 0, 0, 0, 0xb5a58c), blob(1.5, 0, 6, 0, 0x5f7d47, 1.5), blob(1.1, 0.7, 4.6, 0.3, 0x6d8a50, 1.2)])
      : join([cylinder(0.2, 0.32, 3, 0, 0, 0, 0x5f4a36), blob(2.3, 0, 4.6, 0, 0x4e6b35, 0.85), blob(1.6, 1.4, 3.9, 0.5, 0x5b7a3e, 0.8)]);
    this.row(tree, 7, scatter(1, 4, 60, 0.8, 6));
    this.row(join([blob(0.9, 0, 0.35, 0, 0x7c8a48, 0.6), blob(0.6, 0.8, 0.25, 0.3, 0x8c9354, 0.6)]), 5, scatter(20, 2.2, 22, 0.5, 4));

    // Marker posts on both edges
    this.row(join([box(0.12, 0.9, 0.12, L - 0.6, 0, 0, 0xf2f2ee), box(0.13, 0.2, 0.13, L - 0.6, 0.62, 0, 0xd6282f),
      box(0.12, 0.9, 0.12, R + 0.6, 0, 0, 0xf2f2ee), box(0.13, 0.2, 0.13, R + 0.6, 0.62, 0, 0xd6282f)]), 20, (_, m) => m.identity());

    // Electricity poles
    const px = L - 7;
    this.row(join([cylinder(0.12, 0.18, 9, px, 0, 0, 0xa7a39a), box(2.2, 0.12, 0.12, px, 8.2, 0, 0x6b665c), box(1.6, 0.1, 0.1, px, 7.4, 0, 0x6b665c)]), 45, (_, m) => m.identity());

    if (look.houses) {
      const brick = join([
        box(7, 3.4, 8, 0, 0, 0, 0xb5714f), box(7.3, 0.25, 8.3, 0, 3.4, 0, 0xd8cbb0), box(1.2, 2.2, 0.1, 3.52, 0, 1.5, 0x3c5a4a),
        box(0.08, 2.2, 1.2, 3.52, 0, -1.6, 0x2f6b52), box(0.08, 1, 1.3, 3.52, 1.3, 1.8, 0x2a2f33), box(2, 1.5, 2, -1.5, 3.6, -2, 0xc58a66),
      ]);
      this.row(brick, 38, (i, m) => {
        const left = hash(i, 50) < 0.5;
        const off = 13 + hash(i, 51) * 26;
        Q.setFromAxisAngle(UP, (left ? 0 : Math.PI) + (hash(i, 52) - 0.5) * 0.3);
        m.compose(P.set(left ? L - off : R + off, 0, (hash(i, 53) - 0.5) * 14), Q, S.set(1, hash(i, 54) < 0.3 ? 1.8 : 1, 0.8 + hash(i, 55) * 0.5));
      });
      const kiln = join([cylinder(0.9, 1.7, 26, 0, 0, 0, 0xa5583c, 10), cylinder(1, 1, 1.2, 0, 24.4, 0, 0xe9e1d0, 10)]);
      this.row(kiln, 370, (i, m) => m.makeTranslation(hash(i, 60) < 0.5 ? L - 90 : R + 85, 0, 0));
    } else {
      // Motorway sign gantries: blank blue-green boards for now
      const w = 7.2 - L;
      const cx = (7.2 + L) / 2;
      this.row(join([box(0.3, 7, 0.3, L - 0.9, 0, 0, 0x8f9498), box(0.3, 7, 0.3, 7.2, 0, 0, 0x8f9498), box(w + 1, 0.35, 0.3, cx, 6.6, 0, 0x8f9498),
        box(5.4, 2, 0.12, cx - 3, 5.9, 0.25, 0x0d6b45), box(5, 0.09, 0.02, cx - 3, 7.55, 0.33, 0xf2f2ee), box(5, 0.09, 0.02, cx - 3, 6.15, 0.33, 0xf2f2ee),
        box(3.2, 0.24, 0.02, cx - 3.5, 7.05, 0.33, 0xf2f2ee), box(2.4, 0.24, 0.02, cx - 3.9, 6.55, 0.33, 0xf2f2ee)]), 740, (_, m) => m.identity());
      this.row(cone(1.2, 7, 0, 0, 0, 0x3f5b39), 60, scatter(70, 8, 40, 0.8, 20));
    }
  }

  private addBackdrop(): void {
    const look = this.map.look;
    const horizon = new Color(look.horizon);
    const top = new Color(look.skyTop);
    const tmp = new Color();
    const sky = new SphereGeometry(900, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const p = sky.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const h = Math.min(1, Math.max(0, p.getY(i) / 900 - 0.02) * 1.7);
      tmp.copy(horizon).lerp(top, h ** 0.7).toArray(col, i * 3);
    }
    sky.setAttribute('color', new Float32BufferAttribute(col, 3));
    const flat = { vertexColors: true, fog: false, depthWrite: false, depthTest: false } as const;
    const dome = new Mesh(sky, new MeshBasicMaterial({ ...flat, side: BackSide }));
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.scene.add(dome);

    // Hazy hills on the horizon; they turn as the road bends
    for (let layer = 0; layer < 2; layer++) {
      const N = 140;
      const pos: number[] = [];
      const c: number[] = [];
      const idx: number[] = [];
      const crest = new Color(look.hills).lerp(horizon, layer ? 0.15 : 0.5);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const h = look.hillHeight * (layer ? 0.55 : 1) *
          (0.45 + 0.3 * Math.sin(a * 7 + layer * 2) + 0.17 * Math.sin(a * 17 + layer) + 0.1 * Math.sin(a * 41));
        const x = Math.sin(a) * 850;
        const z = Math.cos(a) * 850;
        pos.push(x, -30, z, x, Math.max(2, h), z);
        horizon.toArray(c, c.length);
        crest.toArray(c, c.length);
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new Geometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      const m = new Mesh(g, new MeshBasicMaterial({ ...flat, side: DoubleSide }));
      m.renderOrder = -9 + layer;
      m.frustumCulled = false;
      this.scene.add(m);
      this.backdrop.push(m);
    }
  }

  /** Draws one 24 m tile of tarmac with its markings. */
  private roadTexture(): CanvasTexture {
    const { roadLeft: L, roadRight: R, lanes, medianX } = this.map;
    const W = 1024;
    const H = 512;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    const px = (x: number) => ((x - L) / (R - L)) * W;
    const m = W / (R - L);
    g.fillStyle = '#5a5b5d';
    g.fillRect(0, 0, W, H);
    for (const lane of lanes) { // darker where tyres run
      g.fillStyle = 'rgba(25,25,28,0.13)';
      for (const o of [-0.8, 0.8]) g.fillRect(px(lane.x + o) - 0.35 * m, 0, 0.7 * m, H);
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = hash(i, 5) < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      g.fillRect(hash(i, 1) * W, hash(i, 2) * H, 2, 2);
    }
    const line = (x: number, color: string, dashed: boolean, w = 0.16) => {
      g.fillStyle = color;
      const pw = Math.max(4, w * m);
      if (!dashed) g.fillRect(px(x) - pw / 2, 0, pw, H);
      else for (let k = 0; k < 2; k++) g.fillRect(px(x) - pw / 2, (k * H) / 2, pw, H / 5);
    };
    const white = '#eeeeea';
    const yellow = '#e6b422';
    for (let i = 0; i < lanes.length; i++) {
      const a = lanes[i];
      const b = lanes[i + 1];
      if (b && b.dir === a.dir) line((a.x + b.x) / 2, white, true);
      else if (b && medianX === null) { line((a.x + b.x) / 2 - 0.16, yellow, false); line((a.x + b.x) / 2 + 0.16, yellow, false); }
      else if (b) { line(a.x + LANE_WIDTH / 2, yellow, false); line(b.x - LANE_WIDTH / 2, yellow, false); }
    }
    line(lanes[0].x - LANE_WIDTH / 2, white, false);
    line(lanes[lanes.length - 1].x + LANE_WIDTH / 2, white, false);
    return this.texture(cv);
  }

  private groundTexture(): CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d')!;
    const a = new Color(this.map.look.ground);
    const b = new Color(this.map.look.groundFar);
    g.fillStyle = `#${a.getHexString()}`;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      g.globalAlpha = 0.25;
      g.fillStyle = hash(i, 8) < 0.6 ? `#${b.getHexString()}` : '#5f6b3a';
      const r = 2 + hash(i, 9) * 7;
      g.fillRect(hash(i, 6) * 256, hash(i, 7) * 256, r, r * 0.7);
    }
    return this.texture(cv);
  }

  private texture(cv: HTMLCanvasElement): CanvasTexture {
    const t = new CanvasTexture(cv);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    return t;
  }
}

const M = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const S = new Vector3();
const UP = new Vector3(0, 1, 0);
