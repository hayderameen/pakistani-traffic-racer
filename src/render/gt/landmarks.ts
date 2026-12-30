import { GT_RIVER, GT_TOLL, type Town, townAt, townS } from '../../sim/gt';
import type { VehicleId } from '../../sim/vehicleTypes';
import { ball, drum, type Kit, lathe, type Tile } from '../m2/kit';
import { hash } from '../m2/land';
import { arrow, block, CONCRETE, fit, type Landmark, LATIN, mast, mosque, nameBoard, PALE, panel, riverCrossing, STEEL, URDU } from '../m2/landmarks';
import { palm } from '../props';
import { bar, box, cylinder } from '../shapes';
import { LAMPS, tollPlaza } from '../toll';
import { dhabaAt, height, LEFT as L, PLAZA, pumpAt, RIGHT as R, sightAt } from './land';

/** Every shop name appears in both scripts, as on the real road. All are made up. */
const SHOPS: [string, string, string, string][] = [ // background, ink, English, Urdu
  ['#b3141d', '#fff', 'AL-MADINA SWEETS', 'المدینہ سویٹس'], ['#0f6b47', '#fff', 'BISMILLAH HOTEL', 'بسم اللہ ہوٹل'], ['#f2c21a', '#111', 'CHAUDHRY TYRES', 'چوہدری ٹائر'],
  ['#17407a', '#fff', 'SHAHEEN MOBILE', 'شاہین موبائل'], ['#f4f4ee', '#b3141d', 'PUNJAB PHARMACY', 'پنجاب فارمیسی'], ['#5a2a82', '#fff', 'ROYAL TAILORS', 'رائل ٹیلرز'],
  ['#d8660f', '#fff', 'KARAHI CORNER', 'کڑاہی کارنر'], ['#111', '#f2c21a', 'AUTO SPARE PARTS', 'آٹو سپئیر پارٹس'], ['#0d7a9c', '#fff', 'BABA ICE CREAM', 'بابا آئس کریم'],
  ['#7a1420', '#fff', 'QURESHI CLOTH HOUSE', 'قریشی کلاتھ ہاؤس'], ['#f4f4ee', '#0f6b47', 'GENERAL STORE', 'جنرل سٹور'], ['#1d6b3a', '#f2c21a', 'KISAN SEEDS', 'کسان سیڈز'],
  ['#2c2f34', '#fff', 'STEEL & CEMENT', 'سریا سیمنٹ'], ['#c8161d', '#fff', 'BURGER POINT', 'برگر پوائنٹ'], ['#17407a', '#f2c21a', 'ENGLISH ACADEMY', 'انگلش اکیڈمی'], ['#f2c21a', '#17407a', 'PAINT HOUSE', 'پینٹ ہاؤس'],
];
const side = (left: boolean) => (d: number) => (left ? L - d : R + d);
const facing = (left: boolean) => (left ? Math.PI / 2 : -Math.PI / 2);

/** Blue highway boards across the road, like the National Highway Authority's. */
function sign(k: Kit, rows: [string, string, number][]): void {
  for (const x of [L - 1.2, R + 1.2]) k.metal.push(cylinder(0.16, 0.2, 7.4, x, 0, 0, STEEL, 10));
  for (const y of [5.7, 7.2]) k.metal.push(box(R - L + 2.6, 0.14, 0.14, 0, y, -0.25, STEEL));
  for (let i = 0; i < 12; i++) k.metal.push(bar([L - 1 + i * 1.76, i % 2 ? 7.2 : 5.75, -0.25], [L + 0.76 + i * 1.76, i % 2 ? 5.75 : 7.2, -0.25], 0.045, 0.045, STEEL, 4));
  k.sheet(1, 1, 1280, 300, (g) => {
    panel(g, 0, 0, 1280, 300, '#17348c');
    rows.forEach(([name, urdu, km], i) => {
      const x = 215 + i * 425;
      g.textAlign = 'center';
      fit(g, urdu, x + 20, 88, 330, 68, URDU);
      fit(g, name, x + 20, 180, 330, 58, LATIN);
      fit(g, `${km} km`, x + 20, 246, 220, 44, LATIN, 500);
      if (i === 0) { g.save(); g.translate(44, 170); arrow(g, 0.6); g.restore(); }
      if (i) { g.fillStyle = '#ffffff88'; g.fillRect(i * 425, 30, 4, 240); g.fillStyle = '#f7f7f2'; }
    });
  }, [{ i: 0, w: 12.4, h: 2.9, x: -2.4, y: 5.05, z: 0 }]);
  k.metal.push(box(12.4, 2.9, 0.05, -2.4, 5.05, -0.05, STEEL));
}

/** One side of a bazaar: a row of narrow shops with flats above, each under its own painted sign. */
function bazaar(k: Kit, left: boolean, n: number, s0: number, signs: Tile[]): void {
  const X = side(left);
  const paint = [0xd9ccb2, 0xc79a7c, 0xe6dfcf, 0xb98f73, 0xa9bcbc, 0xd8c08a, 0xc7a7a0];
  let z = 205;
  for (let i = 0; z > -205; i++) {
    const k0 = n * 131 + i * 2 + (left ? 0 : 1);
    const w = 5 + hash(k0, 401) * 3.5;
    if (hash(k0, 402) < 0.1) { z -= w; continue; } // an alley
    const floors = hash(k0, 403) < 0.35 ? 1 : hash(k0, 403) < 0.85 ? 2 : 3;
    const h = 3.5 * floors + 0.6;
    const back = 9.5 + hash(k0, 404) * 1.6;
    const c = paint[Math.floor(hash(k0, 405) * paint.length)];
    const mid = z - w / 2;
    k.stone.push(box(9, h, w - 0.12, X(back + 4.5), -0.1, mid, c), box(9.2, 0.7, w, X(back + 4.5), h - 0.1, mid, 0xd2cabb));
    // shop front, step, awning
    k.glass.push(box(0.12, 2.3, w - 1, X(back - 0.02), 0.35, mid, 0));
    k.stone.push(box(1.3, 0.3, w - 0.3, X(back - 0.6), -0.07, mid, 0xa39e93));
    if (hash(k0, 406) < 0.5) {
      const cloth = [0xb3202a, 0x1d6b3a, 0x2b62ad, 0xd8a020][Math.floor(hash(k0, 407) * 4)];
      k.stone.push(box(2.2, 0.06, w - 0.5, 0, 0, 0, cloth).rotateZ((left ? -1 : 1) * 0.26).translate(X(back - 1.1), 2.85, mid));
    }
    signs.push({ i: Math.floor(hash(k0, 408) * 16), w: w - 0.5, h: 0.95, x: X(back - 0.1), y: 2.95, z: mid, turn: facing(left) });
    for (let f = 1; f < floors; f++) {
      k.glass.push(box(0.1, 1.3, w * 0.3, X(back), f * 3.5 + 1, mid - w * 0.22, 0), box(0.1, 1.3, w * 0.3, X(back), f * 3.5 + 1, mid + w * 0.22, 0));
      k.stone.push(box(1, 0.14, w - 0.4, X(back - 0.5), f * 3.5 + 0.35, mid, 0xcac3b4), box(0.06, 0.7, w - 0.4, X(back - 0.97), f * 3.5 + 0.5, mid, [0x7a6a55, 0x3f6f6a, 0x8a3a30][i % 3]));
    }
    if (hash(k0, 409) < 0.5) k.stone.push(drum(0.7, 0.7, 1.3, X(back + 5), h + 0.5, mid, 0x2a5fa8, 9));
    // goods, a cart, or something parked outside
    const what = hash(k0, 410);
    if (what < 0.24) for (let j = 0; j < 3; j++) k.stone.push(box(0.7, 0.45, 0.7, X(back - 1.7), -0.05 + (j === 2 ? 0.45 : 0), mid + (j - 0.5) * 0.75 * (j === 2 ? 0.3 : 1), [0xd8660f, 0x4f8a2f, 0xc7a02a][j]));
    else if (what < 0.75) {
      const type: VehicleId = (['bike', 'bike', 'rickshaw', 'hatchback', 'carryVan', 'pickup', 'bike'] as const)[Math.floor(hash(k0, 411) * 7)];
      k.parked.push({ type, x: X(type === 'bike' ? 6.6 : 5.2), y: -0.05, s: s0 - mid, turn: type === 'bike' ? facing(left) + 0.35 : left ? 0 : Math.PI, color: hash(k0, 412) });
    } else if (what < 0.86) fruitCart(k, X(5.6), mid);
    z -= w;
  }
}
/** Wooden handcart under a cloth, piled with fruit */
function fruitCart(k: Kit, x: number, z: number): void {
  k.stone.push(box(1.3, 0.1, 2.3, x, 0.8, z, 0x7a5636), box(1.4, 0.06, 2.5, x, 2.35, z, 0x2f7f9a));
  for (const [a, b] of [[-0.55, -1], [0.55, -1], [-0.55, 1], [0.55, 1]]) k.stone.push(cylinder(0.03, 0.03, 1.5, x + a, 0.85, z + b, 0x5f4a36, 5), drum(0.3, 0.3, 0.08, 0, 0, 0, 0x2a2420, 10).rotateZ(Math.PI / 2).translate(x + a * 1.15, 0.3, z + b * 0.7));
  for (let i = 0; i < 12; i++) k.stone.push(ball(0.17, x + (hash(i, 1) - 0.5) * 0.9, 0.98 + (i > 8 ? 0.2 : 0), z + (hash(i, 2) - 0.5) * 1.8, [0xe07a1c, 0xc7262c, 0xe0c02a, 0x5f9a2f][i % 4]));
}

function townCentre(k: Kit, n: number, t: Town): void {
  const s0 = townS(n);
  const signs: Tile[] = [];
  bazaar(k, true, n, s0, signs);
  bazaar(k, false, n, s0, signs);
  k.sheet(2, 8, 512, 96, (g, i) => {
    const [bg, ink, latin, urdu] = SHOPS[i];
    g.fillStyle = bg; g.fillRect(0, 0, 512, 96);
    g.fillStyle = ink; g.textBaseline = 'middle';
    g.textAlign = 'left'; fit(g, latin, 16, 51, 285, 46, LATIN, 800);
    g.textAlign = 'right'; fit(g, urdu, 498, 48, 185, 42, URDU);
  }, signs);
  // Steel footbridge
  const bz = 40;
  for (const x of [L - 3.4, R + 3.4]) {
    k.metal.push(cylinder(0.2, 0.2, 6, x, 0, bz, 0x2b62ad, 8), cylinder(0.2, 0.2, 6, x, 0, bz - 2.2, 0x2b62ad, 8));
    for (let i = 0; i < 14; i++) k.metal.push(box(1.7, 0.08, 0.42, x, 0.2 + i * 0.42, bz + 1 + (13 - i) * 0.42, 0x8f979c));
  }
  k.stone.push(box(R - L + 9, 0.25, 2.2, 0, 5.8, bz - 1.1, CONCRETE));
  for (const o of [0, -2.2]) {
    k.metal.push(box(R - L + 9, 0.08, 0.08, 0, 7.1, bz + o, 0x2b62ad));
    for (let x = L - 4; x <= R + 4; x += 1.5) k.metal.push(box(0.06, 1.1, 0.06, x, 6.05, bz + o, 0x2b62ad));
  }
  k.sheet(1, 1, 1024, 96, (g) => {
    g.fillStyle = '#0f6b47'; g.fillRect(0, 0, 1024, 96);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left'; fit(g, `WELCOME TO ${t.name.toUpperCase()}`, 24, 51, 600, 60, LATIN, 800);
    g.textAlign = 'right'; fit(g, `${t.urdu} میں خوش آمدید`, 1000, 48, 370, 50, URDU);
  }, [{ i: 0, w: 14, h: 1.25, x: 0, y: 5.75, z: bz + 0.1 }]);
  // Mosque behind the shops, taller blocks further back
  const ml = hash(n, 420) < 0.5;
  mosque(k, side(ml)(42), -0.5, -70, 1.25, [0xf0ede4, 0xe3d9c4, 0xdfe8e4][n % 3], [0x1f7a4a, 0xf4f1e8, 0x2b7f8a][n % 3]);
  for (let i = 0; i < 12; i++) {
    const left = i % 2 === 0;
    if (left === ml && i < 4) continue;
    block(k, side(left)(30 + hash(n * 20 + i, 421) * 34), 170 - i * 30, 10 + hash(n * 20 + i, 422) * 7, 6 + hash(n * 20 + i, 423) * 9, 11, [0xcdbfa6, 0xb98f73, 0xd9d2c2, 0xa8745a][i % 4]);
  }
  // Strings of little flags across the road
  for (const z of [120, -40, -130]) for (let i = 0; i < 26; i++) {
    const at = i / 26;
    const sag = (t: number) => 7.35 - 1.5 * (1 - (2 * t - 1) ** 2);
    const y = sag(at) - 0.35;
    k.metal.push(bar([L - 9 + at * (R - L + 18), sag(at), z], [L - 9 + (at + 1 / 26) * (R - L + 18), sag(at + 1 / 26), z], 0.015, 0.015, 0x33373b, 3));
    k.stone.push(box(0.42, 0.34, 0.02, L - 9 + at * (R - L + 18), y, z, i % 2 ? 0x0f6b47 : 0xf4f4ee, 0.1));
  }
}

function petrolPump(k: Kit, n: number, left: boolean): void {
  const X = side(left);
  const [name, color, trim] = ([['PAK PETROLEUM', 0x0d7a46, 0xf2c21a], ['SITARA FUEL', 0x17407a, 0xe8eaec], ['TEZ GAAM CNG', 0xb3141d, 0xf2c21a]] as const)[n % 3];
  k.stone.push(box(30, 0.06, 56, X(18), -0.07, 0, 0x6b6a68));
  k.stone.push(box(14, 0.95, 20, X(17), 5.4, 0, 0xf4f3ee), box(14.2, 0.42, 20.2, X(17), 5.65, 0, color), box(14.2, 0.13, 20.2, X(17), 6.1, 0, trim));
  for (const z of [-6, 6]) for (const d of [13, 21]) {
    k.metal.push(cylinder(0.22, 0.22, 5.4, X(d), 0, z, 0xe8eaec, 10));
    k.stone.push(box(1.2, 0.2, 3, X(d), 0, z, PALE), box(0.6, 1.7, 0.9, X(d), 0.2, z + 0.8, color), box(0.62, 0.5, 0.92, X(d), 1.2, z + 0.8, 0x202428));
  }
  k.stone.push(box(8, 4.4, 24, X(33), -0.1, -4, 0xe6dfcf), box(9, 0.5, 25, X(33), 4.3, -4, color));
  k.glass.push(box(0.12, 2.4, 20, X(28.95), 0.6, -4, 0));
  // price tower at the entrance
  k.metal.push(box(0.5, 8, 0.5, X(4.6), 0, 24, 0xd9dcde));
  k.stone.push(box(2.4, 5.4, 0.45, X(4.6), 2.6, 24, color));
  k.sheet(1, 1, 256, 560, (g) => {
    g.fillStyle = `#${color.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 256, 560);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    name.split(' ').forEach((w, i) => fit(g, w, 128, 64 + i * 62, 226, 54, LATIN, 800));
    ['PETROL', 'DIESEL', 'CNG'].forEach((w, i) => { g.fillStyle = '#f7f7f2'; g.fillRect(16, 218 + i * 110, 224, 92); g.fillStyle = '#111'; fit(g, w, 128, 266 + i * 110, 200, 48, LATIN, 800); });
  }, [{ i: 0, w: 2.3, h: 5.2, x: X(4.6), y: 2.7, z: 24.26 }]);
  const s0 = pumpAt(n).s;
  (['truck', 'hatchback', 'carryVan', 'bike', 'sedan'] as VehicleId[]).forEach((type, i) => {
    if (hash(n * 7 + i, 431) < 0.35) return;
    k.parked.push({ type, x: X([26.2, 15.1, 19, 10.8, 23][i]), s: s0 + [-14, 5, -6, 7, 5][i], turn: left ? 0 : Math.PI, color: hash(n * 7 + i, 432) });
  });
  mast(k, X(9), -24);
}

/** Truck stop: charpoys under a reed roof, a tandoor, tea, and painted lorries pulled up outside. */
function dhaba(k: Kit, n: number, left: boolean): void {
  const X = side(left);
  k.stone.push(box(9, 3.7, 26, X(29), -0.1, 0, 0xc98f6a), box(9.6, 0.35, 27, X(29), 3.6, 0, 0xd9ccb2));
  k.glass.push(box(0.12, 2, 5, X(24.45), 0.6, -7, 0), box(0.12, 2.3, 2, X(24.45), 0, 4, 0));
  k.stone.push(box(9.5, 0.2, 27, X(19.8), 3.05, 0, 0xa98a58), box(9.5, 0.16, 0.2, X(19.8), 2.9, 13, 0x5f4a36));
  for (const z of [-13, -4.4, 4.4, 13]) k.stone.push(cylinder(0.09, 0.11, 3.1, X(15.4), -0.07, z, 0x5f4a36, 6));
  for (let i = 0; i < 10; i++) { // charpoys: rope beds you sit on to eat
    const x = X(17.4 + (i % 2) * 4);
    const z = -11 + Math.floor(i / 2) * 5.4;
    k.stone.push(box(1, 0.07, 2, x, 0.44, z, [0xd8c49a, 0xc9b08a][i % 2]));
    for (const a of [-0.48, 0.48]) k.stone.push(box(0.08, 0.08, 2.1, x + a, 0.44, z, 0x6b4426));
    for (const [a, b] of [[-0.46, -0.98], [0.46, -0.98], [-0.46, 0.98], [0.46, 0.98]]) k.stone.push(cylinder(0.05, 0.05, 0.55, x + a, -0.05, z + b, [0xb3202a, 0x1d6b3a][i % 2], 6));
  }
  k.stone.push(drum(0.65, 0.85, 1, X(15.5), -0.05, 16, 0xa5583c, 14), box(1.2, 0.9, 3, X(16), -0.05, 19.4, 0x8d9294));
  for (let i = 0; i < 3; i++) k.metal.push(drum(0.3, 0.24, 0.5, X(16), 0.85, 18.5 + i * 0.9, 0xc8ccd0, 12));
  k.sheet(1, 1, 1024, 160, (g) => {
    g.fillStyle = ['#b3141d', '#0f6b47', '#17407a'][n % 3]; g.fillRect(0, 0, 1024, 160);
    g.fillStyle = '#f2c21a'; g.fillRect(0, 0, 1024, 12); g.fillRect(0, 148, 1024, 12);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left'; fit(g, ['LALA TRUCK HOTEL', 'QUETTA CHAI DHABA', 'MASHALLAH HOTEL'][n % 3], 30, 84, 600, 76, LATIN, 800);
    g.textAlign = 'right'; fit(g, ['لالہ ٹرک ہوٹل', 'کوئٹہ چائے ڈھابہ', 'ماشاءاللہ ہوٹل'][n % 3], 994, 80, 350, 66, URDU);
  }, [{ i: 0, w: 13, h: 2, x: X(15.1), y: 3.2, z: 0, turn: facing(left) }, { i: 0, w: 8, h: 1.25, x: X(6.4), y: 2.6, z: 30 }]);
  for (const d of [3.2, 9.6]) k.metal.push(cylinder(0.08, 0.08, 3.9, X(d), 0, 29.9, STEEL, 6));
  const s0 = dhabaAt(n).s;
  for (let i = 0; i < 5; i++) {
    if (hash(n * 9 + i, 441) < 0.25) continue;
    k.parked.push({ type: i === 3 ? 'bus' : i === 4 ? 'wagon' : 'truck', x: X(7.4 + (i % 2) * 3.4), s: s0 - 24 + i * 12, turn: left ? 0 : Math.PI, color: hash(n * 9 + i, 442) });
  }
}

/** Something different after each town. */
function sight(k: Kit, n: number): void {
  const t = townAt(n).name;
  const s0 = sightAt(n);
  const on = (x: number, z: number) => height(x, s0 - z) - 0.8;
  if (t === 'Dina') { // Rohtas Fort's great gate and walls
    const stone = 0xb39a74;
    const x = L - 62;
    for (let i = 0; i < 9; i++) {
      const z = 78 - i * 20;
      const y = on(x, z);
      if (i !== 4) k.stone.push(box(5, 12, 20.5, x, y - 2, z, stone));
      k.stone.push(drum(4.6, 5.6, 16, x + 2, y - 2, z - 10, stone, 12));
      for (let j = 0; j < 6; j++) k.stone.push(box(1.5, 1.7, 1.7, x + 1.6, y + 10, z - 8 + j * 3.3, stone, 0.6, 0.6));
    }
    const y = on(x, -2);
    k.stone.push(box(9, 19, 7, x + 1, y - 1, 6, 0xbfa67e), box(9, 19, 7, x + 1, y - 1, -10, 0xbfa67e), box(9, 6, 12, x + 1, y + 12, -2, 0xbfa67e), box(0.4, 11, 8, x + 2, y - 1, -2, 0x4a3a28));
    for (const z of [6, -10]) k.stone.push(drum(1.8, 1.8, 2.6, x + 3, y + 18, z, 0xbfa67e, 8), ball(1.9, x + 3, y + 20.6, z, 0xcdb48c));
    nameBoard(k, { name: 'Rohtas Fort', urdu: 'قلعہ روہتاس' }, 90, '#6b3f1d');
  } else if (t === 'Rawat') { // Rawat Fort: square walls, a domed tomb, three-domed mosque
    const x = R + 70;
    const y = on(x, 0);
    for (const [w, l, dx, dz] of [[70, 3, 0, 35], [70, 3, 0, -35], [3, 70, -35, 0], [3, 70, 35, 0]]) k.stone.push(box(w, 9, l, x + dx, y - 2, dz, 0xa8906c));
    for (let i = 0; i < 20; i++) k.stone.push(box(1.2, 1.4, 2, x - 35, y + 7, -33 + i * 3.5, 0xa8906c));
    k.stone.push(box(6, 12, 13, x - 36, y - 2, 0, 0xb59c76), box(0.4, 6, 4.6, x - 39, y - 1, 0, 0x3f3022));
    k.stone.push(drum(9, 9, 8, x + 8, y, 12, 0xb09874, 8), lathe([[8.6, 0], [8.2, 3], [6.2, 6.2], [3, 8.4], [0.001, 9.2]], x + 8, y + 8, 12, 0xb9a27e, 22));
    for (const z of [-26, -18, -10]) k.stone.push(ball(4, x + 14, y + 7, z, 0xc2b08e), box(9, 7, 8, x + 14, y, z, 0xb09874));
    nameBoard(k, { name: 'Rawat Fort', urdu: 'قلعہ روات' }, 70, '#6b3f1d');
  } else if (t === 'Rawalpindi') { // Nicholson's obelisk on the ridge at Margalla Pass
    const x = L - 74;
    const y = on(x, -20);
    k.stone.push(lathe([[34, -14], [25, 0], [13, 8], [6, 11.5], [0.001, 12]], x, y, -20, 0x8a8068, 14));
    k.stone.push(box(7, 3, 7, x, y + 10.5, -20, 0x9d978a), box(4.4, 16, 4.4, x, y + 13.5, -20, 0xaaa496, 0.62, 0.62), cylinder(0.01, 1.9, 2.6, x, y + 29.5, -20, 0xaaa496, 4));
    nameBoard(k, { name: 'Margalla Pass', urdu: 'درہ مارگلہ' }, 70, '#6b3f1d');
  } else if (t === 'Taxila') { // Buddhist stupa ruins
    const x = R + 48;
    const y = on(x, 0);
    k.stone.push(drum(17, 18, 3, x, y, 0, 0x9a8f78, 26), lathe([[14, 0], [14, 3], [12.6, 6.4], [8.8, 9.6], [4, 11], [0.001, 11.2]], x, y + 3, 0, 0xa89c84, 26), box(6, 5, 3, x - 15, y, 0, 0x9a8f78));
    for (let i = 0; i < 14; i++) k.stone.push(box(3 + hash(i, 451) * 4, 1 + hash(i, 452) * 1.6, 3 + hash(i, 453) * 4, x - 20 + hash(i, 454) * 50, y, 28 + hash(i, 455) * 34, 0x9a8f78));
    nameBoard(k, { name: 'Taxila Ruins', urdu: 'ٹیکسلا کے کھنڈرات' }, 74, '#6b3f1d');
  } else { // a marriage hall, as grand as anything on the road
    const left = hash(n, 460) < 0.5;
    const X = side(left);
    const y = -0.4;
    const wall = [0xf3ead8, 0xf4f1e8, 0xecd9d0][n % 3];
    const x = X(34);
    k.stone.push(box(22, 9, 44, x, y, 0, wall), box(23, 1.1, 45, x, y + 9, 0, 0xcaa24a));
    for (let i = 0; i < 9; i++) k.stone.push(drum(0.55, 0.62, 8.4, X(21.4), y, -20 + i * 5, 0xfaf6ea, 12));
    k.stone.push(box(4, 1, 44, X(22), y + 8.4, 0, 0xfaf6ea));
    k.glass.push(box(0.12, 6, 38, X(22.95), y + 1, 0, 0));
    for (const z of [-18, 18]) k.stone.push(drum(4, 4, 2, X(27), y + 10, z, wall, 14), lathe([[4, 0], [4.1, 1.4], [3, 3.6], [1, 4.8], [0.001, 6.4]], X(27), y + 12, z, 0xcaa24a, 16));
    for (let i = 0; i < 6; i++) k.stone.push(...palm(X(11), height(X(11), s0 + 25 - i * 10) - 0.1, -25 + i * 10, 5.5 + hash(i, 461) * 2, i * 1.9));
    k.sheet(1, 1, 1024, 128, (g) => {
      g.fillStyle = '#6d1420'; g.fillRect(0, 0, 1024, 128);
      g.fillStyle = '#f2d58a'; g.textBaseline = 'middle';
      g.textAlign = 'left'; fit(g, ['SHAHI MARRIAGE HALL', 'GRAND PEARL MARQUEE', 'MEHRAN BANQUET'][n % 3], 30, 68, 620, 72, LATIN, 800);
      g.textAlign = 'right'; fit(g, 'شادی ہال', 994, 64, 300, 70, URDU);
    }, [{ i: 0, w: 22, h: 2.75, x: X(19.9), y: y + 7.6, z: 0, turn: facing(left) }], 0.35);
  }
}
/** Tall advertising board on one leg */
function billboard(k: Kit, i: number, left: boolean): void {
  const x = side(left)(8.5);
  k.metal.push(cylinder(0.28, 0.36, 7, x, -0.4, -0.3, STEEL, 12), box(8, 4, 0.18, x, 6.4, -0.16, 0x6b7074));
  k.sheet(1, 1, 640, 320, (g) => {
    const [a, b, latin, urdu] = [['#c8161d', '#7a0a10', 'THANDA COLA', 'ٹھنڈا ٹھار'], ['#0d5c8c', '#08324e', 'GRAND CITY HOUSING', 'گرینڈ سٹی'], ['#1d6b3a', '#0c3a1e', 'DESI GHEE', 'خالص دیسی گھی'], ['#e0a21a', '#a85a0a', 'KARAK CHAI', 'کڑک چائے']][i % 4];
    const f = g.createLinearGradient(0, 0, 640, 320); f.addColorStop(0, a); f.addColorStop(1, b);
    g.fillStyle = f; g.fillRect(0, 0, 640, 320);
    g.fillStyle = '#ffffff1f'; g.beginPath(); g.arc(530, 270, 210, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, urdu, 320, 108, 560, 100, URDU); fit(g, latin, 320, 238, 580, 72, LATIN, 800);
  }, [{ i: 0, w: 7.8, h: 3.9, x, y: 6.45, z: 0 }]);
}

/** Seen once: the Jhelum behind you and its toll plaza in front. */
export function startMarks(): Landmark[] {
  const { from, to } = GT_RIVER;
  return [
    { s: (from + to) / 2, ahead: 860, behind: (to - from) / 2 + 170, build: (k) => riverCrossing(k, from, to, true, L, R, null) },
    { s: GT_TOLL, ahead: 860, behind: 220, build: (k) => {
      block(k, L - 40, -20, 18, 9, 24, 0xe3d9c4); // hotel over the river
      block(k, R + 38, 30, 15, 6, 18, 0xc79a7c);
      mosque(k, R + 46, -0.6, -40, 0.9, 0xf0ede4, 0x1f7a4a);
      nameBoard(k, { name: 'National Highway N-5', urdu: 'قومی شاہراہ این ۵' }, -75, '#17348c', L - 14);
      return tollPlaza(k, { plaza: PLAZA, lanes: [-5.4, -1.8, 1.8, 5.4], left: L, right: R, title: 'JHELUM TOLL PLAZA N-5', urdu: 'جہلم ٹول پلازہ', roof: 'flat', color: '#17348c', lamps: LAMPS.gtRoad });
    } },
  ];
}

/** Everything belonging to the nth town and the country after it. */
export function townMarks(n: number): Landmark[] {
  const list: Landmark[] = [];
  const add = (s: number, build: Landmark['build'], ahead = 860, behind = 60) => list.push({ s, ahead, behind, build });
  const s0 = townS(n);
  const t = townAt(n);
  const later = [1, 2, 4].map((i) => townAt(n + i));
  const apart = (a: Town, b: Town) => (b.km > a.km ? b.km - a.km : b.km + 290 - a.km);
  add(s0 - 285, (k) => nameBoard(k, t, 0, '#17348c', L - 4));
  add(s0, (k) => townCentre(k, n, t), 860, 290);
  add(s0 + 300, (k) => sign(k, later.map((q) => [q.name, q.urdu, apart(t, q)])));
  const pump = pumpAt(n);
  add(pump.s, (k) => petrolPump(k, n, pump.left), 860, 90);
  const eat = dhabaAt(n);
  add(eat.s, (k) => dhaba(k, n, eat.left), 860, 90);
  add(sightAt(n), (k) => sight(k, n), 860, 150);
  [395, 640, 1000].forEach((d, i) => add(s0 + d, (k) => billboard(k, n * 3 + i, hash(n * 3 + i, 470) < 0.55)));
  return list.sort((a, b) => a.s - b.s);
}
