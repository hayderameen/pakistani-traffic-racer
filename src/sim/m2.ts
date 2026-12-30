import { m2 } from '../config';

/**
 * The M-2 from Lahore to Islamabad, squeezed from about 350 km to m2.lengthKm.
 * Everything along it (scenery, signs, hills, the finish) reads its position from here.
 * Positions below are written for a 20 km drive and stretch with the length you choose.
 * Order, bends and sights follow Google Maps.
 */
export const M2_LENGTH = m2.lengthKm * 1000;
const K = M2_LENGTH / 20000;
/** 20 km position -> metres in the game */
export const at = (s: number) => s * K;
/** The Salt Range and Kallar Kahar have their own numbering, 6050 to 8250, so they can be moved as one piece. */
export const kk = (s: number) => at(s + 6470);

export type PlaceKind = 'start' | 'river' | 'toll' | 'exit' | 'junction' | 'service' | 'sight' | 'hills' | 'finish';
export interface Place {
  id: string;
  name: string;
  urdu: string;
  km: number; // roughly how far it really is from Lahore
  s: number; // where it is in the game, metres
  kind: PlaceKind;
  exit: string; // what the sign says: the exit's real number, or the motorway that starts there
}
const p = (id: string, name: string, urdu: string, km: number, s: number, kind: PlaceKind, exit = ''): Place => ({ id, name, urdu, km, s: at(s), kind, exit });

export const PLACES: Place[] = [
  p('lahore', 'Lahore', 'لاہور', 0, 0, 'start'),
  { id: 'raviToll', name: 'Ravi Toll Plaza', urdu: 'راوی ٹول پلازہ', km: 8, s: 75, kind: 'toll', exit: '' }, // you start in its queue, so it does not stretch
  p('faizpur', 'Faizpur (M-3 to Multan)', 'فیض پور', 11, 800, 'junction', 'M-3'),
  p('kotAbdulMalik', 'Kot Abdul Malik', 'کوٹ عبدالمالک', 17, 1480, 'exit', 'Exit 4'),
  p('ksk', 'Kala Shah Kaku', 'کالا شاہ کاکو', 22, 2150, 'exit', 'Exit 5'),
  p('sheikhupura', 'Sheikhupura', 'شیخوپورہ', 42, 4000, 'exit', 'Exit 6'),
  p('hiran', 'Hiran Minar', 'ہرن مینار', 46, 4480, 'sight'),
  p('khanqah', 'Khanqah Dogran', 'خانقاہ ڈوگراں', 78, 5080, 'exit', 'Exit 8'),
  p('sukheki', 'Sukheki Service Area', 'سکھیکی قیام و طعام', 98, 5760, 'service'),
  p('m4', 'Pindi Bhattian (M-4 to Faisalabad)', 'فیصل آباد', 118, 6420, 'junction', 'M-4'),
  p('pindiBhattian', 'Pindi Bhattian', 'پنڈی بھٹیاں', 122, 6920, 'exit', 'Exit 11'),
  p('chenab', 'River Chenab', 'دریائے چناب', 135, 7500, 'river'),
  p('sial', 'Sial Service Area', 'سیال قیام و طعام', 143, 8300, 'service'),
  p('makhdoom', 'Makhdoom', 'مخدوم', 149, 8760, 'exit', 'Exit 12'),
  p('kotMomin', 'Kot Momin', 'کوٹ مومن', 163, 9350, 'exit', 'Exit 13'),
  p('salam', 'Salam', 'سالم', 176, 9960, 'exit', 'Exit 14'),
  p('bheraServices', 'Bhera Service Area', 'بھیرہ قیام و طعام', 191, 10560, 'service'),
  p('bhera', 'Bhera', 'بھیرہ', 197, 11020, 'exit', 'Exit 15'),
  p('jhelum', 'River Jhelum', 'دریائے جہلم', 202, 11530, 'river'),
  p('lillah', 'Lilla', 'للہ', 212, 12340, 'exit', 'Exit 16'),
  { ...p('saltRange', 'Salt Range', 'کوہستان نمک', 221, 0, 'hills'), s: kk(6180) },
  { ...p('kallarKahar', 'Kallar Kahar Lake', 'کلر کہار جھیل', 243, 0, 'sight'), s: kk(7790) },
  { ...p('kkServices', 'Kallar Kahar Service Area', 'کلر کہار قیام و طعام', 245, 0, 'service'), s: kk(8170) },
  p('kkExit', 'Chakwal, Katas Raj', 'چکوال', 247, 15030, 'exit', 'Exit 17'),
  p('balkasar', 'Balkasar', 'بلکسر', 266, 16080, 'exit', 'Exit 18'),
  p('neela', 'Neela Dullah', 'نیلہ دلہہ', 291, 16740, 'exit', 'Exit 19'),
  p('soan', 'River Soan', 'دریائے سواں', 294, 17080, 'river'),
  p('chakriServices', 'Chakri Service Area', 'چکری قیام و طعام', 308, 17600, 'service'),
  p('chakri', 'Chakri', 'چکری', 315, 18010, 'exit', 'Exit 20'),
  p('smartCity', 'Capital Smart City', 'کیپیٹل سمارٹ سٹی', 327, 18460, 'exit', 'Exit 21'),
  p('airport', 'Islamabad Airport (Thalian)', 'اسلام آباد ایئرپورٹ', 342, 19200, 'exit', 'Exit 22'),
  p('islamabad', 'Islamabad Toll Plaza', 'اسلام آباد ٹول پلازہ', 354, 19940, 'finish'),
];
export const place = (id: string): Place => PLACES.find((q) => q.id === id)!;
export const EXITS = PLACES.filter((q) => q.kind === 'exit' || q.kind === 'junction');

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
  { id: 'chenab', name: 'River Chenab', urdu: 'دریائے چناب', from: at(7500) - 175, to: at(7500) + 175 },
  { id: 'jhelum', name: 'River Jhelum', urdu: 'دریائے جہلم', from: at(11530) - 150, to: at(11530) + 150 },
  { id: 'soan', name: 'River Soan', urdu: 'دریائے سواں', from: at(17080) - 80, to: at(17080) + 80 },
];
/** The long bridge on tall piers over a gorge below Kallar Kahar */
export const VIADUCT = { from: kk(6995), to: kk(7120) };
/** Dead straight, with a middle that can be lifted out: the air force has landed jets on this part. */
export const RUNWAY = { from: at(2720), to: at(3620) };
/** Small waterways passing under the road: Degh Nala, a canal near Salam, the canal siphon before Lilla */
export const CANALS = [at(1830), at(9680), at(11900)];
/** The branch line to Khushab crosses just before Lilla */
export const RAILWAY = at(12100);
export const TOLLS = [place('raviToll').s, place('islamabad').s];

/** Remembers the last few answers: the land asks the same question about the same spot of road many times over. */
export function remember<T>(f: (s: number) => T): (s: number) => T {
  const at = [NaN, NaN, NaN, NaN];
  const was: T[] = [];
  let next = 0;
  return (s) => {
    for (let i = 0; i < 4; i++) if (at[i] === s) return was[i];
    const i = (next = (next + 1) & 3);
    at[i] = s;
    return (was[i] = f(s));
  };
}
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 = flat Punjab, 1 = right in the Salt Range */
export const saltRange = remember((s) => ramp(kk(6080), kk(6330), s) * (1 - ramp(kk(7880), kk(8050), s)));
/** 0..1: the broken, bushy Pothohar plateau between Kallar Kahar and Islamabad */
export const plateau = remember((s) => ramp(kk(7850), kk(8080), s) * (1 - ramp(at(19450), at(19750), s) * 0.6));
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
] as Curve[]).map(([m, l, d]) => [kk(m), at(l), d]);
/** The big bends of the real motorway outside the hills, in order from the map. */
const REAL: Curve[] = ([
  [1080, 420, 30], // north, after the M-3 leaves
  [2440, 480, -52], // west, away from Kala Shah Kaku
  [4730, 400, 20], [5390, 380, -22], [6120, 380, -14],
  [7990, 480, 44], // north, once over the Chenab
  [9080, 380, 16], [9640, 380, -20], [10250, 380, -24], [10800, 340, -18],
  [11830, 300, 24], // over the Jhelum, towards the hills
  [15290, 340, -58], [15640, 340, 58], // left then right round the hill after Kallar Kahar
  [15920, 240, 30], [16270, 300, -48], // Balkasar
  [16540, 260, 38], [17330, 300, 32], // Neela, and after the Soan
  [18230, 280, -30], [18780, 320, 36], // Chakri, then along the Khairi Murat ridge
  [19470, 320, -52], // Thalian to the last toll plaza
] as Curve[]).map(([m, l, d]) => [at(m), at(l), d]);
/** Slopes: middle, length, and the change in steepness (0.05 = 5% steeper uphill). */
const CLIMB: Curve[] = ([[6190, 180, 0.055], [6620, 160, -0.03], [6860, 160, 0.04], [7230, 200, -0.105], [7560, 220, 0.04]] as Curve[]).map(([m, l, d]) => [kk(m), at(l), d]);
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
  const runway = ramp(RUNWAY.from - 200, RUNWAY.from, s) * (1 - ramp(RUNWAY.to, RUNWAY.to + 200, s));
  const calm = ramp(420, 700, s) * (1 - bridge(s)) * (1 - tollArea(s)) * (1 - runway);
  const plains = 0.3 * Math.sin(s / 430) * Math.sin(s / 1210 + 0.9);
  const rolling = plateau(s) * 0.4 * Math.sin(s / 190);
  return ((plains + rolling) * (1 - saltRange(s)) * calm) / m2.plainsBendRadius + (bumps(ENTRY, s) + bumps(HILLS, s) + bumps(REAL, s)) * RADIANS * m2.saltRangeBends;
}
export function m2Hill(s: number): number {
  const calm = ramp(200, 500, s) * (1 - bridge(s)) * (1 - tollArea(s));
  const w = saltRange(s);
  const h = Math.sin(s / 170 + 0.4) * 0.4 * plateau(s) * (1 - w) + Math.sin(s / 530 + 1) * 0.18 * (1 - w);
  return ((h > 0 ? h : h * 0.6) / m2.hillRadius) * calm + bumps(CLIMB, s) * m2.saltRangeClimb;
}
