import { cars, KMH } from '../config';

export type CarId = keyof typeof cars;
export type CarTune = (typeof cars)[CarId];

export interface CarType {
  id: CarId;
  /** Real outside size in metres. It must match the 3D model, so it is not in config.ts. */
  length: number;
  width: number;
  height: number;
  /** Which model file it uses, when two cars share one. */
  model: string;
  tune: CarTune;
}

const car = (id: CarId, length: number, width: number, height: number, model: string = id): CarType => ({ id, length, width, height, model, tune: cars[id] });

export const CARS: readonly CarType[] = [
  car('alto', 3.4, 1.48, 1.5),
  car('swift', 3.85, 1.74, 1.5),
  car('corolla', 4.62, 1.78, 1.48),
  car('civicX', 4.63, 1.8, 1.42),
  car('civic11', 4.68, 1.8, 1.42),
  car('markX', 4.73, 1.78, 1.44),
  car('sonata', 4.9, 1.86, 1.45),
  car('sonataNLine', 4.9, 1.86, 1.44),
  car('tucson', 4.48, 1.85, 1.66),
  car('sportageOld', 4.44, 1.86, 1.64),
  car('sportage', 4.66, 1.87, 1.67),
  car('sportageHev', 4.66, 1.87, 1.67, 'sportage'),
  car('havalH6', 4.65, 1.89, 1.73),
  car('havalGT', 4.73, 1.94, 1.73),
  car('city', 4.44, 1.7, 1.48),
  car('audiA6', 4.93, 1.87, 1.47),
  car('c63', 4.72, 1.8, 1.44),
  car('fortuner', 4.8, 1.86, 1.84),
  car('prado', 4.93, 1.98, 1.94),
  car('landCruiser200', 4.95, 1.97, 1.95),
  car('landCruiser300', 4.98, 1.98, 1.95),
];

const fade = (v: number, top: number) => 1 - Math.pow(v / top, 1.7);

/** Speed at which it would run out of power if nothing limited it. */
const runsOut = (t: CarTune) => t.topSpeedKmh * KMH * Math.max(1, t.reserve);

let lastKey = '';
let lastPull = 0;
/** Pull from standstill (m/s²) that gives the requested 0 to 100 km/h time. */
export function launchPull(t: CarTune): number {
  const key = `${t.topSpeedKmh}/${t.zeroTo100}/${t.reserve}`;
  if (key === lastKey) return lastPull;
  const top = runsOut(t);
  const goal = Math.min(100 * KMH, t.topSpeedKmh * KMH * 0.95);
  let time = 0;
  for (let i = 0; i < 100; i++) time += goal / 100 / fade((goal * (i + 0.5)) / 100, top);
  lastKey = key;
  return (lastPull = time / Math.max(0.5, t.zeroTo100));
}

export function pullAt(t: CarTune, v: number): number {
  const left = t.topSpeedKmh * KMH - v;
  return Math.min(launchPull(t) * fade(v, runsOut(t)), Math.max(0, left * 2)); // eases off onto the limiter
}
