import { vehicleTuning } from '../config';

export type VehicleId = keyof typeof vehicleTuning;

export interface VehicleType {
  id: VehicleId;
  /** Size must match the 3D model, so it lives here and not in config.ts. */
  length: number;
  width: number;
  height: number;
  /** how well it copes with potholes: lorries shrug, rickshaws suffer */
  toughness: number;
  /** Speeds and behaviour, from config.ts */
  tune: (typeof vehicleTuning)[VehicleId];
}

const t = (id: VehicleId, length: number, width: number, height: number): VehicleType =>
  ({ id, length, width, height, toughness: length > 7 ? 1.6 : width < 1.4 ? 0.6 : height > 1.75 ? 1.35 : 0.95, tune: vehicleTuning[id] });

export const VEHICLE_TYPES: readonly VehicleType[] = [
  t('hatchback', 3.4, 1.48, 1.42),
  t('sedan', 4.5, 1.74, 1.45),
  t('carryVan', 3.3, 1.42, 1.85),
  t('wagon', 4.8, 1.78, 2.05),
  t('pickup', 5.2, 1.82, 1.78),
  t('rickshaw', 2.7, 1.32, 1.82),
  t('bike', 2.0, 0.72, 1.6),
  t('bus', 11, 2.5, 3.2),
  t('truck', 7.9, 2.5, 4.05),
  t('swift', 3.85, 1.74, 1.5),
  t('civic', 4.68, 1.8, 1.42),
  t('suv', 4.48, 1.85, 1.66),
  t('city', 4.44, 1.7, 1.48),
  t('sportage', 4.66, 1.87, 1.67),
  t('havalGT', 4.73, 1.94, 1.73),
  t('c63', 4.72, 1.8, 1.44),
  t('audiA6', 4.93, 1.87, 1.47),
  t('fortuner', 4.8, 1.86, 1.84),
  t('prado', 4.93, 1.98, 1.94),
  t('landCruiser200', 4.95, 1.97, 1.95),
  t('landCruiser300', 4.98, 1.98, 1.95),
];
