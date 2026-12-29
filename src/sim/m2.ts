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
  p('ravi', 'River Ravi', 'دریائے راوی', 5, 490, 'river'),
  p('raviToll', 'Ravi Toll Plaza', 'راوی ٹول پلازہ', 12, 790, 'toll'),
  p('ksk', 'Kala Shah Kaku', 'کالا شاہ کاکو', 23, 1080, 'exit'),
  p('sheikhupura', 'Sheikhupura', 'شیخوپورہ', 42, 1430, 'exit'),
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
  p('kallarKahar', 'Kallar Kahar Lake', 'کلر کہار جھیل', 262, 7840, 'sight'),
  p('balkasar', 'Balkasar', 'بلکسر', 285, 8260, 'exit'),
  p('neela', 'Neela Dullah', 'نیلہ دلہہ', 312, 8640, 'exit'),
  p('chakri', 'Chakri Service Area', 'چکری قیام و طعام', 335, 9040, 'service'),
  p('airport', 'Islamabad Airport (Thalian)', 'اسلام آباد ایئرپورٹ', 360, 9460, 'exit'),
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

/** Stretches of road that are bridges over a river. */
export const RIVERS = [
  { id: 'ravi', from: at(490) - 110, to: at(490) + 110 },
  { id: 'chenab', from: at(3520) - 175, to: at(3520) + 175 },
  { id: 'jhelum', from: at(5590) - 150, to: at(5590) + 150 },
];
export const TOLLS = [place('raviToll').s, place('islamabad').s];

const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 = flat Punjab, 1 = right in the Salt Range */
export const saltRange = (s: number) => ramp(at(6080), at(6330), s) * (1 - ramp(at(7560), at(7760), s));
/** 0..1: the broken, bushy Pothohar plateau between Kallar Kahar and Islamabad */
export const plateau = (s: number) => ramp(at(7600), at(7900), s) * (1 - ramp(at(9650), at(9850), s) * 0.6);
/** How much there is of each toll plaza at s: the road is wide and paved with concrete there */
export const tollArea = (s: number) => Math.max(...TOLLS.map((t) => 1 - ramp(46, 90, Math.abs(s - t))));
const bridge = (s: number) => Math.max(...RIVERS.map((r) => ramp(r.from - 260, r.from - 60, s) * (1 - ramp(r.to + 60, r.to + 260, s))));

/** The plains are nearly straight. The Salt Range winds and climbs. Bridges and toll plazas are straight. */
export function m2Bend(s: number): number {
  const calm = ramp(200, 500, s) * (1 - bridge(s)) * (1 - tollArea(s));
  const plains = 0.42 * Math.sin(s / 430) * Math.sin(s / 1210 + 0.9);
  const hills = Math.sin((s - at(6100)) / 118) * 0.75 + Math.sin((s - at(6100)) / 61) * 0.25;
  const w = saltRange(s);
  const rolling = plateau(s) * 0.4 * Math.sin(s / 190);
  return ((plains * (1 - w) + rolling * (1 - w)) / m2.plainsBendRadius + (hills * w) / m2.saltRangeBendRadius) * calm;
}
export function m2Hill(s: number): number {
  const calm = ramp(200, 500, s) * (1 - bridge(s)) * (1 - tollArea(s));
  const w = saltRange(s);
  const h = Math.sin(s / 170 + 0.4) * (0.55 * w + 0.4 * plateau(s) * (1 - w)) + Math.sin(s / 530 + 1) * 0.18;
  return ((h > 0 ? h : h * 0.6) / m2.hillRadius) * calm;
}
