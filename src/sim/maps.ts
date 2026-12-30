import { roadTuning } from '../config';
import { gtHill, GT_TOLL } from './gt';
import { M2_LENGTH, m2Bend, m2Hill, PLACES, TOLLS } from './m2';
import type { Stop } from './stops';
import type { VehicleId } from './vehicleTypes';

export interface Lane {
  x: number; // lane centre, metres from the middle of the map
  dir: 1 | -1; // 1 = same way as you, -1 = oncoming
  speed: number; // multiplier: right-hand lanes are faster in Pakistan
}

/** A map is only data. A new road = a new object in this file. */
export interface RoadMap {
  id: string;
  name: string;
  blurb: string;
  lanes: Lane[];
  /** how far left/right the centre of your car may go */
  minX: number;
  maxX: number;
  /** tarmac edges, used for drawing */
  roadLeft: number;
  roadRight: number;
  /** concrete median position, if the road is divided */
  medianX: number | null;
  traffic: Partial<Record<VehicleId, number>>; // how common each vehicle is
  potholesPerKm: number;
  bend: number; // sharpest curve (1 / radius)
  hill: number;
  /** metres to the end of the road, if it has one */
  length?: number;
  /** the road's own shape, instead of the gentle repeating one */
  shape?: { bend(s: number): number; hill(s: number): number };
  /** toll plazas. The run starts in the queue for the first one. */
  gates: Gate[];
  /** rest areas you can pull into, in order */
  stops?: Stop[];
}
export interface Gate {
  s: number; // where the booths are
  cash: boolean; // some drivers stop to pay; otherwise everybody has an M-Tag
}

export const LANE_WIDTH = 3.6;

export const MAPS: RoadMap[] = [
  {
    id: 'motorway',
    name: 'M-2 Motorway',
    blurb: `Lahore to Islamabad in ${M2_LENGTH / 1000} km, past the rivers and over the Salt Range.`,
    length: M2_LENGTH, shape: { bend: m2Bend, hill: m2Hill },
    lanes: [
      { x: -3.6, dir: 1, speed: 0.88 },
      { x: 0, dir: 1, speed: 1 },
      { x: 3.6, dir: 1, speed: 1.14 },
      { x: 10.8, dir: -1, speed: 1.14 },
      { x: 14.4, dir: -1, speed: 1 },
      { x: 18, dir: -1, speed: 0.88 },
    ],
    minX: -7.4, maxX: 5.4, roadLeft: -8.8, roadRight: 23.2, medianX: 7.2,
    traffic: roadTuning.motorway.mix, potholesPerKm: roadTuning.motorway.potholesPerKm,
    bend: 1 / roadTuning.motorway.bendRadius, hill: 1 / roadTuning.motorway.hillRadius,
    gates: TOLLS.map((s, i) => ({ s, cash: i === 0 })),
    stops: PLACES.filter((p) => p.kind === 'service').map(({ id, name, urdu, s }) => ({ id, name: name.replace(' Service Area', ''), urdu, s })),
  },
  {
    id: 'gt-road',
    name: 'GT Road',
    blurb: 'Two-way traffic, rickshaws, bikes and potholes. Overtake at your own risk.',
    lanes: [
      { x: -5.4, dir: 1, speed: 0.85 },
      { x: -1.8, dir: 1, speed: 1 },
      { x: 1.8, dir: -1, speed: 1 },
      { x: 5.4, dir: -1, speed: 0.85 },
    ],
    minX: -8.2, maxX: 8.2, roadLeft: -9.6, roadRight: 9.6, medianX: null,
    traffic: roadTuning.gtRoad.mix, potholesPerKm: roadTuning.gtRoad.potholesPerKm,
    bend: 1 / roadTuning.gtRoad.bendRadius, hill: 1 / roadTuning.gtRoad.hillRadius,
    gates: [{ s: GT_TOLL, cash: true }],
  },
];

/** Curve of the road at distance s. Positive bends right. Flat for the first stretch. */
export function bendAt(map: RoadMap, s: number): number {
  if (map.shape) return map.shape.bend(s);
  const fadeIn = Math.min(1, Math.max(0, (s - 200) / 600));
  return map.bend * fadeIn * Math.sin(s / 410) * Math.sin(s / 1130 + 0.9);
}
export function hillAt(map: RoadMap, s: number): number {
  return map.shape ? map.shape.hill(s) : map.hill * gtHill(s);
}
