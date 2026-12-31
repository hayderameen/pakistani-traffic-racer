import { BufferAttribute, BufferGeometry, CanvasTexture, Color, type Mesh, PlaneGeometry, SRGBColorSpace } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { looks } from '../config';
import { VEHICLE_TYPES, type VehicleId } from '../sim/vehicleTypes';
import { type Lamps, loadModel, type ModelSpec, releaseFiles } from './modelLoader';
import { loadFarCar } from './realCars';
import { markWheels } from './rolling';
import { arch, bar, blob, box, compact, cylinder, HEAD_LAMP, join, PAINT, pane, profile, ring, TAIL_LAMP, wheel, wheels } from './shapes';

const GLASS = 0x18222b;
const BLACK = 0x202124;
const RUBBER = 0x161618;
const CHROME = 0xa9adb0;
const PLATE = 0xe9e6d2;
const SKIN = 0x9a6b4a;

export interface Model {
  body: BufferGeometry;
  tail: Lamps;
  head: Lamps;
  colors: Color[];
  /** wheel radius in metres */
  wheel: number;
}
interface Built { parts: BufferGeometry[]; tail: Lamps; head: Lamps }

const plate = (y: number, z: number) => box(0.5, 0.13, 0.03, 0, y, z, PLATE);
/** Half-width that narrows above the waistline, as real cars do. */
const taper = (low: number, waist: number, top: number, high: number) => (y: number) =>
  y <= waist ? low : low + ((y - waist) / (high - waist)) * (top - low);

// ---- Downloaded models ---------------------------------------------------------
// Sizes are in each file's own units. Credits: public/models/CREDITS.md

const DOWNLOADED: Partial<Record<VehicleId, ModelSpec & { plate: [number, number] }>> = {
  pickup: {
    file: 'pickup.glb', half: 1.13, height: 1.85, back: -2.5, front: 2.7, axles: [[-1.24, 0.46], [1.92, 0.46]], plate: [0.72, 2.61],
    roles: { '#4e8aac': 'paint', '#adadad': 0xb4b4b0, '#585858': 0x33373b, '#444444': GLASS, '#7a7a7a': 0x8b8e91, '#1f1f1f': RUBBER, BrakeLight: 'tail', Headlights: 'head' },
  },
  wagon: {
    file: 'wagon.glb', half: 18.8, height: 34.4, back: -40.6, front: 39.7, axles: [[-26, 7.5], [25, 7.5]], plate: [0.56, 2.41],
    roles: { '#0076b3': 'paint', '#bfeaff': GLASS, '#303030': RUBBER, '#808080': 0x66696c, '#ff9915': 'tail', '#eeeeee': 'head' },
  },
  bus: {
    file: 'bus.glb', half: 3.66, height: 9.72, back: -11.86, front: 11.88, axles: [[-8.3, 1.6], [-4.8, 1.6], [6.5, 1.8]], plate: [0.95, 5.5],
    roles: { FFFFFF: 'paint', '039BE5': GLASS, '1A1A1A': RUBBER, '455A64': 0x4c5459, FF9800: 'head', F44336: 'tail' },
  },
};

// ---- Models made in code ---------------------------------------------------------

/** Flat-nosed small van, the kind used as a school or shop van */
function carryVan(): Built {
  const w = taper(0.7, 1.0, 0.6, 1.84);
  const side = (a: number, b: number) => profile([[a, 1.08], [a + 0.03, 1.6], [b - 0.03, 1.6], [b, 1.08]], (y) => w(y) + 0.008, GLASS);
  return {
    parts: [
      profile([[-1.58, 0.26], [-1.64, 0.6], [-1.6, 1.02], [-1.3, 1.68], [-1.05, 1.82], [1.4, 1.84], [1.55, 1.74], [1.63, 1.0], [1.6, 0.26],
        ...arch(0.98, 0.31, 0.26).reverse(), ...arch(-1.08, 0.31, 0.26).reverse()], w, PAINT),
      profile([[-1.42, 1.08], [-1.2, 1.6], [-0.62, 1.6], [-0.62, 1.08]], (y) => w(y) + 0.008, GLASS), side(-0.54, 0.42), side(0.5, 1.48),
      pane(-1.58, 1.06, -1.33, 1.62, w, 0.07, -1, GLASS), pane(1.62, 1.12, 1.57, 1.62, w, 0.1, 1, GLASS),
      box(1.46, 0.14, 0.12, 0, 0.27, 1.62, 0x3a3c3f), box(1.46, 0.14, 0.12, 0, 0.27, -1.62, 0x3a3c3f),
      box(0.7, 0.1, 0.03, 0, 0.6, -1.64, BLACK), box(1.42, 0.03, 2.9, 0, 0.78, 0, 0x3a3c3f), box(0.02, 0.6, 0.02, 0, 0.42, 1.64, 0x3a3c3f),
      box(0.13, 0.16, 0.08, -0.76, 1.06, -1.32, BLACK), box(0.13, 0.16, 0.08, 0.76, 1.06, -1.32, BLACK),
      plate(0.48, 1.65), ...wheels(0.26, 0.15, 1.24, -1.08, 0.98),
    ],
    tail: { x: 0.61, y: 0.83, w: 0.12, h: 0.28, z: 1.65 }, head: { x: 0.52, y: 0.64, w: 0.24, h: 0.18, z: -1.64 },
  };
}

/** The rickshaw's driver, added to the downloaded model. */
function rickshawDriver(): BufferGeometry[] {
  const SHIRT = 0xb8c2c4;
  return [
    profile([[-0.42, 0.72], [-0.36, 1.2], [-0.2, 1.22], [-0.14, 0.72]], () => 0.2, SHIRT), blob(0.115, 0, 1.36, -0.32, SKIN), blob(0.12, 0, 1.4, -0.3, 0x1d1512),
    ...[-1, 1].flatMap((x) => [bar([x * 0.2, 1.14, -0.32], [x * 0.24, 0.98, -0.72], 0.05, 0.04, SHIRT), bar([x * 0.1, 0.76, -0.36], [x * 0.14, 0.72, -0.72], 0.08, 0.07, SHIRT)]),
    plate(0.5, 1.33),
  ];
}

/** The motorbike's tyres and its rider in shalwar kameez, added to the downloaded model. */
function bikeRider(): BufferGeometry[] {
  const CLOTH = 0xc9c3b2;
  const tyre = (z: number) => [ring(0.27, 0.04, 0, 0.31, z, RUBBER), ring(0.235, 0.014, 0, 0.31, z, CHROME)];
  const limbs = [-1, 1].flatMap((s) => [
    bar([s * 0.12, 0.88, 0.3], [s * 0.21, 0.8, -0.1], 0.1, 0.085, CLOTH), bar([s * 0.21, 0.8, -0.1], [s * 0.19, 0.4, 0.04], 0.085, 0.06, CLOTH),
    box(0.09, 0.06, 0.24, s * 0.2, 0.33, 0, 0x3a2a20),
    bar([s * 0.19, 1.33, 0.2], [s * 0.29, 1.12, 0.06], 0.07, 0.055, CLOTH), bar([s * 0.29, 1.12, 0.06], [s * 0.28, 1.08, -0.16], 0.055, 0.035, CLOTH), blob(0.045, s * 0.28, 1.08, -0.19, SKIN),
  ]);
  return [
    ...tyre(-0.66), ...tyre(0.66), ...limbs,
    profile([[0.14, 0.84], [0.1, 1.06], [0.12, 1.36], [0.28, 1.39], [0.4, 1.11], [0.48, 0.84], [0.44, 0.76]], (y) => 0.19 + Math.max(0, y - 1.06) * 0.12, CLOTH),
    bar([0, 1.36, 0.19], [0, 1.46, 0.16], 0.05, 0.05, SKIN), blob(0.115, 0, 1.54, 0.14, SKIN, 1.1), blob(0.122, 0, 1.58, 0.17, 0x1d1512), box(0.2, 0.12, 0.02, 0, 0.56, 0.99, PLATE),
  ];
}

/** Used only when the CG 125 model file is missing. */
function plainBike(): Built {
  return {
    parts: [...bikeRider(), box(0.24, 0.2, 0.5, 0, 0.72, -0.24, PAINT), box(0.24, 0.1, 0.62, 0, 0.72, 0.34, BLACK), box(0.26, 0.3, 0.36, 0, 0.3, 0, CHROME),
      bar([0, 0.31, -0.66], [0, 0.98, -0.42], 0.05, 0.05, CHROME), bar([0, 0.31, 0.66], [0, 0.72, 0.3], 0.05, 0.05, CHROME), box(0.6, 0.04, 0.04, 0, 1.02, -0.38, BLACK),
      box(0.14, 0.1, 0.05, 0, 0.72, 0.68, TAIL_LAMP), box(0.18, 0.18, 0.08, 0, 0.82, -0.58, HEAD_LAMP)],
    tail: { x: 0.12, y: 0.77, w: 0.08, h: 0.1, z: 0.71 }, head: { x: 0.02, y: 0.9, w: 0.14, h: 0.16, z: -0.62 },
  };
}

/** What sits under the truck's painted panels: frame, bed, lamps, wheels and hanging chains. */
function truck(): Built {
  const chains = Array.from({ length: 13 }, (_, i) => bar([-1.08 + i * 0.18, 0.7, 3.93], [-1.08 + i * 0.18, 0.36, 3.93], 0.012, 0.02, CHROME, 3));
  return {
    parts: [
      box(1.0, 0.24, 7.6, 0, 0.7, 0, PAINT), box(2.3, 0.1, 4.7, 0, 1.25, 1.5, PAINT), box(2.3, 1.1, 0.06, 0, 2.2, -0.75, PAINT),
      box(2.4, 0.16, 0.1, 0, 0.66, 3.9, CHROME), ...chains,
      ...[-0.88, 0.88].flatMap((x) => [box(0.58, 0.5, 0.04, x, 0.2, 3.7, BLACK), box(0.4, 0.2, 0.045, x, 0.36, 3.705, 0xd6282f)]),
      plate(0.86, 3.96), ...wheels(0.5, 0.32, 2.05, -2.58, 2.25),
    ],
    tail: { x: 1.02, y: 0.78, w: 0.2, h: 0.14, z: 3.96 }, head: { x: 0.8, y: 1.6, w: 0.34, h: 0.26, z: -3.86 },
  };
}

const IN_CODE: Partial<Record<VehicleId, () => Built>> = { carryVan, truck };

/** Traffic that uses the light version of a real model: public/models/cars/<name>-far.glb */
const TRAFFIC_CARS: Partial<Record<VehicleId, string>> = {
  hatchback: 'alto', sedan: 'corolla', swift: 'swift', civic: 'civic11', suv: 'tucson', rickshaw: 'rickshaw', bike: 'bike',
  city: 'city', sportage: 'sportage', havalGT: 'havalGT', c63: 'c63', audiA6: 'audiA6', fortuner: 'fortuner', prado: 'prado', landCruiser200: 'landCruiser200', landCruiser300: 'landCruiser300',
};
const PEOPLE: Partial<Record<VehicleId, () => BufferGeometry[]>> = { rickshaw: rickshawDriver, bike: bikeRider };

/** Adds hand-made shapes to a downloaded one, so both are drawn together. */
function withExtra(body: BufferGeometry, parts: BufferGeometry[]): BufferGeometry {
  const extra = compact(join(parts));
  const [n, m] = [body.attributes.position.count, extra.attributes.position.count];
  const out = new BufferGeometry();
  const pos = new Float32Array((n + m) * 3);
  const normal = new Int8Array((n + m) * 4);
  const color = new Uint8Array((n + m) * 4);
  for (const [g, from] of [[body, 0], [extra, n]] as const) {
    const { position: p, normal: q, color: c } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      for (let k = 0; k < 3; k++) {
        pos[(from + i) * 3 + k] = p.getComponent(i, k);
        normal[(from + i) * 4 + k] = Math.round(q.getComponent(i, k) * 127);
      }
      for (let k = 0; k < 4; k++) color[(from + i) * 4 + k] = Math.round(c.getComponent(i, k) * 255);
    }
  }
  const index = new Uint16Array(body.index!.count + m);
  index.set(body.index!.array);
  for (let i = 0; i < m; i++) index[body.index!.count + i] = n + i;
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(normal, 4, true));
  out.setAttribute('color', new BufferAttribute(color, 4, true));
  out.setIndex(new BufferAttribute(index, 1));
  body.dispose();
  extra.dispose();
  return out;
}

export type Models = Record<VehicleId, Model> & { truckArt: { shape: BufferGeometry; picture: CanvasTexture } };

/** Loads the downloaded models and builds the rest. Runs once, when the game opens. */
export async function loadVehicles(): Promise<Models> {
  const entries = await Promise.all(VEHICLE_TYPES.map(async (t): Promise<[VehicleId, Omit<Model, 'wheel'>]> => {
    const colors = looks.traffic[t.id].map((c) => new Color(c));
    const real = TRAFFIC_CARS[t.id];
    if (real) {
      const extra = PEOPLE[t.id];
      // Two models may not be shared publicly (see README), so a fresh copy of the project uses stand-ins
      const far = await loadFarCar(real, t).catch((e: unknown) => {
        if (t.id === 'audiA6') return loadFarCar('corolla', t);
        if (t.id === 'bike') return null;
        throw e;
      });
      if (!far) {
        const { parts, tail, head } = plainBike();
        return [t.id, { body: compact(join(parts)), tail, head, colors }];
      }
      return [t.id, { ...far, body: extra ? withExtra(far.body, extra()) : far.body, colors }];
    }
    const spec = DOWNLOADED[t.id];
    if (spec) {
      const m = await loadModel(spec, t);
      return [t.id, { ...m, body: compact(join([m.body, plate(...spec.plate)])), colors }];
    }
    const { parts, tail, head } = IN_CODE[t.id]!();
    for (const x of [-1, 1]) {
      parts.push(box(tail.w, tail.h, 0.04, x * tail.x, tail.y - tail.h / 2, tail.z, TAIL_LAMP));
      parts.push(box(head.w, head.h, 0.04, x * head.x, head.y - head.h / 2, head.z, HEAD_LAMP));
    }
    return [t.id, { body: compact(join(parts)), tail, head, colors }];
  }));

  const done = entries.map(([id, m]) => [id, { ...m, wheel: markWheels(m.body)[0]?.radius ?? 0.33 }]);
  const truckArt = await loadTruckArt();
  await releaseFiles();
  return { ...(Object.fromEntries(done) as Record<VehicleId, Model>), truckArt };
}

const picture = (file: string) => new Promise<HTMLImageElement>((done, fail) => {
  const im = new Image();
  im.onload = () => done(im);
  im.onerror = () => fail(new Error(`${file} is missing`));
  im.src = `${import.meta.env.BASE_URL}models/${file}`;
});

/** The painted lorry: downloaded panels plus our own tailgate, all sharing one picture. */
async function loadTruckArt(): Promise<Models['truckArt']> {
  const [{ scene }, art, cut] = await Promise.all([new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/truck.glb`), picture('truck.jpg'), picture('truck-cut.png')]);
  const panels = (scene.getObjectByProperty('isMesh', true) as Mesh).geometry;
  const P = panels.attributes;
  const back = new PlaneGeometry(2.3, 2.1).translate(0, 1.9, 3.94);
  const B = back.attributes;
  const [n, m] = [P.position.count, B.position.count];
  const pos = new Float32Array((n + m) * 3);
  const normal = new Float32Array((n + m) * 3);
  const uv = new Float32Array((n + m) * 2);
  for (const [a, from] of [[P, 0], [B, n]] as const) {
    for (let i = 0; i < a.position.count; i++) {
      for (let k = 0; k < 3; k++) { pos[(from + i) * 3 + k] = a.position.getComponent(i, k); normal[(from + i) * 3 + k] = a.normal.getComponent(i, k); }
      const [u, v] = [a.uv.getX(i), a.uv.getY(i)];
      uv[(from + i) * 2] = from ? (u * 318 + 1) / 1024 : u; // the tailgate has its own square, see drawTailgate
      uv[(from + i) * 2 + 1] = from ? (512 + 1 + (1 - v) * 318) / 1024 : v;
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(pos, 3));
  shape.setAttribute('normal', new BufferAttribute(normal, 3));
  shape.setAttribute('uv', new BufferAttribute(uv, 2));
  shape.setIndex([...panels.index!.array, ...Array.from(back.index!.array, (i) => i + n)]);
  panels.dispose();
  back.dispose();

  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  // The cut-out picture is black where there is nothing
  g.drawImage(cut, 0, 0, 1024, 1024);
  const mask = g.getImageData(0, 0, 1024, 1024).data;
  g.drawImage(art, 0, 0);
  const image = g.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < mask.length; i += 4) image.data[i + 3] = mask[i];
  g.putImageData(image, 0, 0);
  g.setTransform(320 / 512, 0, 0, 320 / 512, 0, 512);
  drawTailgate(g);
  const tex = new CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return { shape, picture: tex };
}

/** "Horn please, give way" on a painted panel, 512 units square. */
function drawTailgate(g: CanvasRenderingContext2D): void {
  const S = 512;
  const flower = (x: number, y: number, r: number, petals: string, core: string) => {
    g.fillStyle = petals;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, r * 0.22, a, 0, 7);
      g.fill();
    }
    g.fillStyle = core;
    g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill();
  };
  const border = (x: number, w: number) => {
    g.fillStyle = '#f4c430'; g.fillRect(x, 0, w, S);
    const cols = ['#d6282f', '#1e8c5a', '#1f5fa8', '#e86f1c'];
    const n = Math.round(w / 32);
    for (let i = 0; i < n; i++) {
      for (const y of [16, S - 16]) diamond(x + (i + 0.5) * (w / n), y, 14, cols[i % 4]);
    }
    for (let i = 1; i < 15; i++) for (const xx of [x + 16, x + w - 16]) diamond(xx, i * 34.1 + 1, 14, cols[i % 4]);
  };
  const diamond = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill();
  };

  // back panel
  border(0, S);
  g.fillStyle = '#0f6b57'; g.fillRect(32, 32, S - 64, S - 64);
  g.fillStyle = '#d6282f'; g.beginPath(); g.arc(256, 212, 148, 0, 7); g.fill();
  g.fillStyle = '#f7e7b0'; g.beginPath(); g.arc(256, 212, 130, 0, 7); g.fill();
  g.fillStyle = '#1f5fa8'; g.beginPath(); g.arc(256, 212, 114, 0, 7); g.fill();
  flower(256, 212, 100, '#f7a8b8', '#f4c430');
  for (const [x, y] of [[80, 82], [432, 82], [80, 338], [432, 338]]) flower(x, y, 42, '#ffffff', '#e86f1c');
  g.fillStyle = '#f4c430'; g.fillRect(44, 388, S - 88, 78);
  g.fillStyle = '#8c1218'; g.font = 'bold 46px "Noto Nastaliq Urdu", "Geeza Pro", Tahoma, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ہارن دیں، راستہ لیں', 256, 424);
}
