import type { RoadMap } from './maps';

/** A rest area you can pull into. Stopping there is a checkpoint. */
export interface Stop { id: string; name: string; urdu: string; s: number }

/**
 * The yard beside the road, in metres before (-) or after (+) the middle of the rest area:
 * a slip road opens on the left, a planted island keeps you apart from the motorway, then you merge back.
 */
export const YARD = {
  opens: [-170, -95], closes: [70, 170], width: 17, // the drivable ground left of the hard shoulder
  island: [-95, -70, 60, 85], islandX: -11, // where it starts, is full width, narrows, ends
  bayX: -20, bayLength: 45, // the painted checkpoint bay: its middle, and how far it runs each way
} as const;
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1: how far the yard has opened */
export const yardOpen = (a: number) => ramp(YARD.opens[0], YARD.opens[1], a) * (1 - ramp(YARD.closes[0], YARD.closes[1], a));
/** 0..1: how wide the island is */
export const islandAt = (a: number) => ramp(YARD.island[0], YARD.island[1], a) * (1 - ramp(YARD.island[2], YARD.island[3], a));

const limits = { min: 0, max: 0 }; // reused, so driving creates no garbage
/** How far left and right the middle of the car may go here. */
export function room(map: RoadMap, s: number, x: number): { min: number; max: number } {
  limits.min = map.minX;
  limits.max = map.maxX;
  for (const stop of map.stops ?? []) {
    const a = s - stop.s;
    if (a <= YARD.opens[0] || a >= YARD.closes[1]) continue;
    const wide = islandAt(a);
    if (wide > 0 && x > YARD.islandX) limits.min = YARD.islandX + (map.minX - YARD.islandX) * wide;
    else {
      limits.min = map.minX - YARD.width * yardOpen(a);
      if (wide > 0) limits.max = YARD.islandX - 3.1 * wide;
    }
  }
  return limits;
}
/** The rest area whose yard you are in, beyond the island. */
export function yardAt(map: RoadMap, s: number, x: number): Stop | undefined {
  if (x > YARD.islandX) return undefined;
  return map.stops?.find((stop) => s > stop.s + YARD.island[0] && s < stop.s + YARD.island[3]);
}
