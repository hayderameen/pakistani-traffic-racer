import { GT_RIVER, GT_TOLL, town, TOWN_GAP } from '../../sim/gt';
import { graphics } from '../../config';
import { AHEAD, type Country, type Land } from '../country';
import { flare, type Pictures, plantMaterial } from '../m2/materials';
import { hash, noise, ramp } from '../m2/land';
import { boulder, greenery, house, kiln } from '../props';
import { bar, box, cylinder, join } from '../shapes';
import { Vector2 } from 'three';
import { beside, cover, height, LEFT as L, pad, PLAZA, RIGHT as R, river, rough, sightAt } from './land';
import { startMarks, townMarks } from './landmarks';

/** GT Road: an old two-way road under big trees, with a town every few kilometres. */
export const gtRoadLand: Land = {
  left: L, right: R, height, cover,
  kerb: [], bare: () => 1,
  landmarks: startMarks(),
  stretch: { length: TOWN_GAP, landmarks: townMarks },
  road: {
    key: 'gt', left: L, right: R, laneFrom: -7.2, bridges: [GT_RIVER], plazas: [PLAZA], worn: 1,
    lanes: 'step( -7.2, q.x ) * step( q.x, 7.2 )',
    marks: `
      white = dash * ( stripe( q.x, -3.6, 0.07, px.x ) + stripe( q.x, 3.6, 0.07, px.x ) );
      white += stripe( q.x, -7.35, 0.08, px.x ) + stripe( q.x, 7.35, 0.08, px.x );
      yellow = stripe( q.x, -0.16, 0.07, px.x ) + stripe( q.x, 0.16, 0.07, px.x );
      float rubbed = 1.0 - 0.75 * smoothstep( 0.45, 0.75, vnoise( q / vec2( 3.0, 41.0 ) ) );
      white *= rubbed; yellow *= rubbed;`,
  },
  /** The Salt Range low on the left at first, then the Margalla hills ahead near Taxila */
  horizon(s, out) {
    const p = rough(s);
    out.set(7 + 12 * p, 14 + 22 * p + 34 * ramp(6500, 10500, s % 18000), 0.2 * p, 0);
  },
  dress,
};

function dress(c: Country, p: Pictures): void {
  const { stone, metal } = c.use;
  const { quad, trees, withShadow } = greenery(p);
  const many = Math.max(0, graphics.trees);
  const clear = (x: number, s: number) => pad(x, s) < 0.05 && river(s) < 0.02;
  const nearSight = (s: number, d: number) => { const n = Math.floor((s - 620) / TOWN_GAP); return n >= 0 && d > 14 && Math.abs(s - sightAt(n) + 40) < 110; };

  // Old shisham and kikar close along both sides: the road runs through a tunnel of them in places
  withShadow(c.scatter(quad(), trees, 11, Math.round(8 * many), AHEAD - 60, (n, i, o) => {
    const k = n * 37 + i;
    const left = i % 2 === 0;
    const s = (n + hash(k, 101)) * 11;
    const row = i < 4; // the avenue itself
    const d = row ? 4.4 + hash(k, 102) * 3.4 : 9 + hash(k, 102) ** 1.5 * 46;
    const x = left ? L - d : R + d;
    const thick = noise(s / 120, left ? 11 : 15);
    if (!clear(x, s) || nearSight(s, d) || hash(k, 103) > (row ? 0.25 + thick * 0.95 : 0.55)) return false;
    const dry = hash(k, 104) < 0.25 + rough(s) * 0.4;
    const kind = dry ? 4 + Math.floor(hash(k, 105) * 2) : Math.floor(hash(k, 105) * 4);
    const tall = dry ? 6.5 + hash(k, 107) * 3.5 : 9 + hash(k, 107) * 6;
    o.x = x; o.s = s; o.y = height(x, s) - 0.15; o.cell = kind; o.h = tall; o.w = tall * (hash(k, 108) < 0.3 ? 0.76 : 0.98);
    o.tint = [0xf4ecd0, 0xe6e6c4, 0xefe2c0, 0xdfe0c8][Math.floor(hash(k, 109) * 4)]; // a little dusty
    return true;
  }, { plant: true, shadow: c.shadows, back: 220 }));
  c.scatter(quad(), trees, 26, Math.round(9 * many), AHEAD - 40, (n, i, o) => {
    const k = n * 61 + i;
    const left = hash(k, 121) < 0.5;
    const s = (n + hash(k, 122)) * 26;
    const d = 48 + hash(k, 123) ** 1.3 * 320;
    const x = left ? L - d : R + d;
    if (river(s) > 0.02 || nearSight(s, 20) && d < 130) return false;
    const kind = hash(k, 124) < rough(s) * 0.8 ? 4 + Math.floor(hash(k, 125) * 3) : Math.floor(hash(k, 125) * 5);
    const tall = kind < 4 ? 9 + hash(k, 126) * 6 : kind < 6 ? 7 + hash(k, 126) * 4 : 4 + hash(k, 126) * 2;
    o.x = x; o.s = s; o.y = height(x, s) - 0.3; o.cell = kind; o.h = tall; o.w = tall * 1.05; o.tint = 0xece8cc;
    return true;
  }, { plant: true, mirror: false, back: 300 });
  withShadow(c.scatter(quad(), trees, 9, Math.round(6 * many), 380, (n, i, o) => {
    const k = n * 83 + i;
    const s = (n + hash(k, 131)) * 9;
    const d = 4.5 + hash(k, 135) ** 1.4 * 50;
    const x = i % 2 ? R + d : L - d;
    if (!clear(x, s) || nearSight(s, d) || hash(k, 136) > 0.4 + 0.45 * rough(s)) return false;
    o.x = x; o.s = s; o.y = height(x, s) - 0.12; o.cell = 6 + Math.floor(hash(k, 137) * 2); o.h = 1.1 + hash(k, 138) * 1.6; o.w = o.h * 1.25; o.tint = 0xeeeccb;
    return true;
  }, { plant: true, shadow: c.shadows, optional: true }));
  if (graphics.grass > 0) {
    const each = Math.round(56 * graphics.grass);
    c.scatter(quad(), plantMaterial(p.grass, p['grass-shape'], new Vector2(2, 2), 0.09), 4, each, 92, (n, i, o) => {
      const k = n * 211 + i;
      const s = (n + hash(k, 141)) * 4;
      const d = 3 + hash(k, 144) ** 1.5 * 16;
      const x = i % 2 ? R + d : L - d;
      if (!clear(x, s) || hash(k, 145) > ramp(2.6, 7, d) + 0.12) return false;
      o.x = x; o.s = s; o.y = height(x, s) - 0.04;
      o.cell = hash(k, 146) < 0.55 ? (hash(k, 147) < 0.5 ? 3 : 1) : hash(k, 147) < 0.5 ? 0 : 2;
      o.h = 0.35 + hash(k, 148) * 0.5; o.w = 0.9 + hash(k, 149) * 0.7; o.tint = [0xffffff, 0xf0e8c0, 0xe8e6c4][i % 3];
      return true;
    }, { plant: true, back: 6, mirror: false, optional: true });
  }

  // Electricity poles with their wires, on the left all the way
  const wires = [-0.95, 0, 0.95].flatMap((dx) => Array.from({ length: 6 }, (_, i) => {
    const at = (t: number): [number, number, number] => [dx, 8.5 - 1.1 * (1 - (2 * t - 1) ** 2), -45 * t];
    return bar(at(i / 6), at((i + 1) / 6), 0.022, 0.022, 0x23262a, 3);
  }));
  c.scatter(join([cylinder(0.12, 0.2, 9.2, 0, -0.4, 0, 0xb3aea2, 8), box(2.2, 0.12, 0.12, 0, 8.3, 0, 0x6b665c), ...[-0.95, 0, 0.95].map((x) => cylinder(0.05, 0.07, 0.18, x, 8.38, 0, 0x7a3a22, 6)), ...wires]),
    stone, 45, 1, AHEAD - 60, (n, _, o) => { o.s = n * 45; o.x = L - 5.9; o.y = pad(o.x, o.s) > 0.5 ? -0.07 : -0.4; return o.s > 170; }, { shadow: c.shadows, back: 220 });
  // Reflector posts, and low black and yellow walls where the ground falls away
  c.scatter(join([box(0.14, 0.75, 0.14, 0, 0, 0, 0xf0f0ea), box(0.15, 0.2, 0.15, 0, 0.45, 0, 0x1a1a1a)]), stone, 25, 2, 420, (n, i, o) => {
    o.s = n * 25; o.x = i ? R + 0.7 : L - 0.7; o.y = -0.1; return town(o.s) < 0.1 && river(o.s) === 0 && flare(PLAZA, o.s) < 0.1;
  });
  c.scatter(join([box(0.36, 0.72, 4, 0, -0.1, 0, 0xe2a91c), box(0.38, 0.72, 0.8, 0, -0.095, -1.2, 0x1d1c1a), box(0.38, 0.72, 0.8, 0, -0.095, 0.8, 0x1d1c1a)]), stone, 4, 2, 480, (n, i, o) => {
    o.s = n * 4; o.x = i ? R + 0.35 : L - 0.35;
    return clear(o.x, o.s) && town(o.s) === 0 && Math.sin(o.s / 95 + i * 2.6) > 0.55;
  }, { shadow: c.shadows });
  c.scatter(house(), stone, 48, 4, AHEAD - 60, (n, i, o) => {
    const k = n * 13 + i;
    const left = hash(k, 171) < 0.5;
    const d = 40 + hash(k, 172) * 170;
    o.s = (n + hash(k, 173)) * 48; o.x = left ? L - d : R + d;
    if (hash(n, 174) < 0.3 || river(o.s) > 0 || nearSight(o.s, 20)) return false;
    o.y = height(o.x, o.s) - 0.4; o.turn = Math.floor(hash(k, 175) * 4) * 1.57 + 0.2; o.w = 0.9 + hash(k, 176) * 0.5; o.h = o.w * (hash(k, 177) < 0.3 ? 1.5 : 1);
    o.tint = [0xffffff, 0xf2dcc6, 0xe6e2da][i % 3];
    return true;
  }, { mirror: false });
  c.scatter(kiln(), stone, 700, 1, AHEAD - 60, (n, _, o) => {
    o.s = n * 700 + 390; o.x = hash(n, 181) < 0.5 ? L - 105 : R + 95; o.y = height(o.x, o.s) - 1;
    return o.s > GT_TOLL + 200;
  }, { mirror: false });
  c.scatter(boulder(), stone, 9, 3, 300, (n, i, o) => {
    const k = n * 17 + i;
    o.s = (n + hash(k, 161)) * 9;
    const d = 5 + hash(k, 162) * 40;
    o.x = i % 2 ? R + d : L - d;
    if (!clear(o.x, o.s) || hash(k, 163) > rough(o.s) * 0.55) return false;
    o.y = height(o.x, o.s) - 0.05; o.turn = hash(k, 164) * 6; o.w = o.h = 0.2 + hash(k, 165) ** 3 * 1.1; o.tint = [0xb09a7c, 0xa08a6a, 0xc0a888][i % 3];
    return beside(o.x) > 4;
  }, { shadow: c.shadows, optional: true });
}
