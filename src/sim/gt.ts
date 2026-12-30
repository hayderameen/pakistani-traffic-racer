/**
 * GT Road (N-5) northwards from the Jhelum toll plaza. It has no end: after Peshawar the towns start again.
 * Every town sits TOWN_GAP metres after the last one.
 */
export const GT_TOLL = 75;
export const GT_RIVER = { from: -300, to: -80 }; // you have just crossed the Jhelum
export const TOWN_GAP = 1500;
export const FIRST_TOWN = 620;

export interface Town { name: string; urdu: string; km: number } // km = really from the Jhelum plaza, roughly
export const TOWNS: Town[] = [
  { name: 'Jhelum', urdu: 'جہلم', km: 3 },
  { name: 'Dina', urdu: 'دینہ', km: 18 },
  { name: 'Sohawa', urdu: 'سوہاوہ', km: 36 },
  { name: 'Gujar Khan', urdu: 'گوجر خان', km: 58 },
  { name: 'Mandra', urdu: 'مندرہ', km: 74 },
  { name: 'Rawat', urdu: 'روات', km: 92 },
  { name: 'Rawalpindi', urdu: 'راولپنڈی', km: 108 },
  { name: 'Taxila', urdu: 'ٹیکسلا', km: 140 },
  { name: 'Hassan Abdal', urdu: 'حسن ابدال', km: 156 },
  { name: 'Attock', urdu: 'اٹک', km: 196 },
  { name: 'Nowshera', urdu: 'نوشہرہ', km: 232 },
  { name: 'Peshawar', urdu: 'پشاور', km: 275 },
];
export const townAt = (n: number): Town => TOWNS[((n % TOWNS.length) + TOWNS.length) % TOWNS.length];
export const townS = (n: number): number => FIRST_TOWN + n * TOWN_GAP;

/** 0 in open country, 1 in the middle of a town */
export function town(s: number): number {
  const n = Math.round((s - FIRST_TOWN) / TOWN_GAP);
  if (n < 0) return 0;
  const t = Math.min(1, Math.max(0, (260 - Math.abs(s - townS(n))) / 90));
  return t * t * (3 - 2 * t);
}

/** Gentle ups and downs, -1..1. Crests stay shallow so you can always see ahead. */
export function gtHill(s: number): number {
  const fadeIn = Math.min(1, Math.max(0, (s - 200) / 600));
  const h = Math.sin(s / 530 + 1) * Math.cos(s / 900);
  return fadeIn * (h > 0 ? h : h * 0.45);
}
