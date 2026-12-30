import { m2 } from '../config';

/**
 * The M-2 from Lahore to Islamabad, squeezed from about 375 km to m2.lengthKm.
 * Everything along it (scenery, signs, hills, the finish) reads its position from here.
 * Positions below are written for a 10 km drive and stretch with the length you choose.
 */
export const M2_LENGTH = m2.lengthKm * 1000;
const K = M2_LENGTH / 10000;
/** 10 km position -> metres in the game */
export const at = (s: number) => s * K;

export type PlaceKind = 'start' | 'river' | 'toll' | 'exit' | 'junction' | 'service' | 'sight' | 'hills' | 'finish';
export interface Place {
  id: string;
  name: string;
  urdu: string;
  km: number; // roughly how far it really is from Lahore
  s: number; // where it is in the game, metres
  kind: PlaceKind;
}
const p = (id: string, name: string, urdu: string, km: number, s: number, kind: PlaceKind): Place => ({ id, name, urdu, km, s: at(s), kind });

export const PLACES: Place[] = [
  p('lahore', 'Lahore', 'لاہور', 0, 0, 'start'),
  { id: 'raviToll', name: 'Ravi Toll Plaza', urdu: 'راوی ٹول پلازہ', km: 12, s: 75, kind: 'toll' }, // you start in its queue, so it does not stretch
  p('ksk', 'Kala Shah Kaku', 'کالا شاہ کاکو', 23, 940, 'exit'),
  p('sheikhupura', 'Sheikhupura', 'شیخوپورہ', 42, 1370, 'exit'),
  p('hiran', 'Hiran Minar', 'ہرن مینار', 50, 1780, 'sight'),
  p('khanqah', 'Khanqah Dogran', 'خانقاہ ڈوگراں', 78, 2220, 'exit'),
  p('sukheki', 'Sukheki Service Area', 'سکھیکی قیام و طعام', 100, 2640, 'service'),
  p('pindiBhattian', 'Pindi Bhattian (M-4 to Faisalabad)', 'پنڈی بھٹیاں', 115, 3060, 'junction'),
  p('chenab', 'River Chenab', 'دریائے چناب', 128, 3520, 'river'),
  p('sial', 'Sial Service Area', 'سیال قیام و طعام', 148, 3960, 'service'),
  p('kotMomin', 'Kot Momin', 'کوٹ مومن', 165, 4340, 'exit'),
  p('salam', 'Salam', 'سالم', 182, 4690, 'exit'),
  p('bhera', 'Bhera Service Area', 'بھیرہ قیام و طعام', 205, 5080, 'service'),
  p('jhelum', 'River Jhelum', 'دریائے جہلم', 218, 5590, 'river'),
  p('lillah', 'Lillah', 'للہ', 232, 5920, 'exit'),
  p('saltRange', 'Salt Range', 'کوہستان نمک', 242, 6180, 'hills'),
  p('kallarKahar', 'Kallar Kahar Lake', 'کلر کہار جھیل', 262, 7790, 'sight'),
  p('kkServices', 'Kallar Kahar Service Area', 'کلر کہار قیام و طعام', 266, 8170, 'service'),
  p('balkasar', 'Balkasar', 'بلکسر', 285, 8500, 'exit'),
  p('neela', 'Neela Dullah', 'نیلہ دلہہ', 312, 8820, 'exit'),
  p('chakri', 'Chakri Service Area', 'چکری قیام و طعام', 335, 9120, 'service'),
  p('airport', 'Islamabad Airport (Thalian)', 'اسلام آباد ایئرپورٹ', 360, 9500, 'exit'),
  p('islamabad', 'Islamabad Toll Plaza', 'اسلام آباد ٹول پلازہ', 375, 9940, 'finish'),
];
export const place = (id: string): Place => PLACES.find((q) => q.id === id)!;

/** Real kilometres from Lahore at a point in the game, for the signs. */
export function realKm(s: number): number {
  for (let i = 1; i < PLACES.length; i++) {
    const a = PLACES[i - 1];
    const b = PLACES[i];
    if (s <= b.s) return a.km + ((b.km - a.km) * Math.max(0, s - a.s)) / (b.s - a.s);
  }
  return PLACES[PLACES.length - 1].km;
}

/** Stretches of road that are bridges over a river. You start just after crossing the Ravi. */
export const RIVERS = [
  { id: 'ravi', name: 'River Ravi', urdu: 'دریائے راوی', from: -290, to: -95 },
  { id: 'chenab', name: 'River Chenab', urdu: 'دریائے چناب', from: at(3520) - 175, to: at(3520) + 175 },
  { id: 'jhelum', name: 'River Jhelum', urdu: 'دریائے جہلم', from: at(5590) - 150, to: at(5590) + 150 },
];
/** The long bridge on tall piers over a gorge below Kallar Kahar */
export const VIADUCT = { from: at(6995), to: at(7120) };
export const TOLLS = [place('raviToll').s, place('islamabad').s];

const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 = flat Punjab, 1 = right in the Salt Range */
export const saltRange = (s: number) => ramp(at(6080), at(6330), s) * (1 - ramp(at(7880), at(8050), s));
/** 0..1: the broken, bushy Pothohar plateau between Kallar Kahar and Islamabad */
export const plateau = (s: number) => ramp(at(7850), at(8080), s) * (1 - ramp(at(9650), at(9850), s) * 0.6);
/** How much there is of each toll plaza at s: the road is wide and paved with concrete there */
export const tollArea = (s: number) => Math.max(...TOLLS.map((t) => 1 - ramp(46, 90, Math.abs(s - t))));
const bridge = (s: number) => Math.max(...RIVERS.map((r) => ramp(r.from - 260, r.from - 60, s) * (1 - ramp(r.to + 60, r.to + 260, s))));

/** One curve: its middle, its length, and how many degrees it turns (right is positive). */
type Curve = [middle: number, length: number, degrees: number];
/** Out of the Ravi toll plaza the lanes sweep right, then back left on to the motorway. */
const ENTRY: Curve[] = [[195, 150, 38], [350, 160, -38]];
/**
 * The Salt Range, copied in order from the map: tight right-left loops up the hillside, the viaduct,
 * a straight through the forest, left at Khandoyah, then sharp right to run along the lake's east shore.
 */
const HILLS: Curve[] = ([
  [6300, 200, 35], [6510, 230, -70], [6745, 240, 75], [6950, 190, -52], [7110, 180, 36],
  [7400, 190, -48], [7585, 210, 64], [7975, 150, -30], [8345, 150, 28],
] as Curve[]).map(([m, l, d]) => [at(m), at(l), d]);
/** Slopes: middle, length, and the change in steepness (0.05 = 5% steeper uphill). */
const CLIMB: Curve[] = ([[6190, 180, 0.055], [6620, 160, -0.03], [6860, 160, 0.04], [7230, 200, -0.105], [7560, 220, 0.04]] as Curve[]).map(([m, l, d]) => [at(m), at(l), d]);
/** Adds up smooth bumps that each turn by exactly the angle asked for. */
function bumps(list: Curve[], s: number): number {
  let k = 0;
  for (const [m, l, turn] of list) {
    const t = (s - m) / l + 0.5;
    if (t > 0 && t < 1) k += (turn / l) * (1 - Math.cos(2 * Math.PI * t));
  }
  return k;
}
const RADIANS = Math.PI / 180;

/** The plains are nearly straight. The Salt Range winds and climbs. Bridges and toll plazas are straight. */
export function m2Bend(s: number): number {
  const calm = ramp(420, 700, s) * (1 - bridge(s)) * (1 - tollArea(s));
  const plains = 0.42 * Math.sin(s / 430) * Math.sin(s / 1210 + 0.9);
  const rolling = plateau(s) * 0.4 * Math.sin(s / 190);
  return ((plains + rolling) * (1 - saltRange(s)) * calm) / m2.plainsBendRadius + (bumps(ENTRY, s) + bumps(HILLS, s)) * RADIANS * m2.saltRangeBends;
}
export function m2Hill(s: number): number {
  const calm = ramp(200, 500, s) * (1 - bridge(s)) * (1 - tollArea(s));
  const w = saltRange(s);
  const h = Math.sin(s / 170 + 0.4) * 0.4 * plateau(s) * (1 - w) + Math.sin(s / 530 + 1) * 0.18 * (1 - w);
  return ((h > 0 ? h : h * 0.6) / m2.hillRadius) * calm + bumps(CLIMB, s) * m2.saltRangeClimb;
}
