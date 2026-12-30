import { type BufferGeometry, Vector2 } from 'three';
import { graphics } from '../../config';
import { at, EXITS, kk, place, plateau, saltRange, VIADUCT } from '../../sim/m2';
import { AHEAD, type Country, type Land, type Scatter } from '../country';
import { boulder, greenery, house, kiln, kinnow, pylon } from '../props';
import { bar, box, cylinder, join } from '../shapes';
import { arid, beside, canal, cover, grove, hash, height, hillSide, lakeside, LEFT as L, noise, onBridge, openView, pad, PLAZAS, ramp, ridge, RIGHT as R, river, runway, slipAt, SPANS, taken } from './land';
import { landmarks } from './landmarks';
import { flare, type Pictures, plantMaterial } from './materials';

const MARKS = landmarks();

/** The M-2: three lanes each way, planted middle, crash barriers, and the Salt Range. */
export const motorwayLand: Land = {
  left: L, right: R, height, cover,
  kerb: [5.72, 5.78, 6.4, 7.2, 8, 8.62, 8.68],
  bare: (s) => Math.max(saltRange(s), river(s), pad(0, s), canal(s), runway(s) ? 1 : 0),
  limestone: new Vector2(kk(6480), kk(8060)),
  landmarks: MARKS,
  road: {
    key: 'm2', left: L, right: R, laneFrom: -5.4, bridges: SPANS, plazas: PLAZAS, worn: 0,
    lanes: 'step( -5.4, q.x ) * step( q.x, 5.4 ) + step( 9.0, q.x ) * step( q.x, 19.8 )',
    marks: `
      white = dash * ( stripe( q.x, -1.8, 0.075, px.x ) + stripe( q.x, 1.8, 0.075, px.x ) + stripe( q.x, 12.6, 0.075, px.x ) + stripe( q.x, 16.2, 0.075, px.x ) );
      white += stripe( q.x, 5.4, 0.09, px.x ) + stripe( q.x, 9.0, 0.09, px.x );
      yellow = stripe( q.x, -5.55, 0.1, px.x ) + stripe( q.x, 19.95, 0.1, px.x );`,
    rumble: 'stripe( q.x, -6.2, 0.2, px.x ) + stripe( q.x, 20.6, 0.2, px.x )',
  },
  /** None near Lahore, the Salt Range ahead, then the Margallas behind Islamabad */
  horizon(s, out) {
    const near = ramp(at(8200), kk(6100), s);
    const past = ramp(kk(8000), at(16200), s);
    const margalla = ramp(at(16600), at(19800), s);
    out.set(3 + 26 * near * (1 - past) + 9 * past, 62 * near * (1 - ramp(kk(6300), kk(7900), s)) + 118 * margalla, 0.25 * near + 0.5 * margalla, 0);
  },
  dress,
};

const onSlipHere = (d: number, s: number) => EXITS.some((e) => { const a = Math.abs(s - e.s); return a < 176 && Math.abs(d - slipAt(a)) < 7; });

function dress(c: Country, p: Pictures): void {
const { stone, metal } = c.use;
  const { quad, trees, withShadow } = greenery(p);
  const level = (s: number) => 1 - Math.max(river(s), 0);
  const clear = (x: number, s: number) => pad(beside(x), s) < 0.05 && level(s) > 0.98 && !taken(beside(x), s, x < 7);
  // An open view to Hiran Minar: no trees between it and you as you come up to it
  const hiran = place('hiran').s;
  const inView = (x: number, s: number) => x < L && x > L - 230 && s > hiran - 330 && s < hiran + 75;
  const nearOverpass = (s: number, d: number) => crossings.some((at) => Math.abs(at - s) < 13 && d < 100);
  const crossings = MARKS.filter((m) => m.behind === 90).map((m) => m.s);

  // Shisham and kikar lining the plains; olive and scrub on the hills
  const many = Math.max(0, graphics.trees);
  withShadow(c.scatter(quad(), trees, 13, Math.round(9 * many), AHEAD - 60, (n, i, o) => {
    const k = n * 31 + i;
    const left = i % 2 === 0;
    const s = (n + hash(k, 1)) * 13;
    const hill = Math.abs(hillSide(s, left));
    const open = plateau(s);
    const near = hash(k, 2);
    const d = hill > 0.3 ? 14 + near ** 1.5 * 90 : open > 0.4 ? 9 + near * 60 : 6.8 + near ** 1.7 * 34;
    if (hash(k, 3) < hill * 0.35 + open * 0.45 + (1 - noise(s / 90, left ? 1 : 5)) * 0.35) return false;
    const x = left ? L - d : R + d;
    if (!clear(x, s) || nearOverpass(s, d) || inView(x, s)) return false;
    if (left && lakeside(s) > 0.3 && hash(k, 10) < 0.86) return false; // keep the lake in view
    if (hash(k, 11) < arid(s) * 0.75 || (openView(s, left) && hash(k, 12) < 0.84)) return false;
    const scrub = Math.max(hill, open, arid(s) * 0.8);
    const kind = hash(k, 4) < scrub * 0.85 ? 4 + Math.floor(hash(k, 5) * 3) : Math.floor(hash(k, 5) * (hash(k, 6) < 0.2 ? 6 : 4));
    const tall = kind < 4 ? 8.5 + hash(k, 7) * 5.5 : kind < 6 ? 6.5 + hash(k, 7) * 3.5 : 3 + hash(k, 7) * 1.8;
    o.x = x; o.s = s; o.y = height(x, s) - 0.15; o.cell = kind; o.h = tall * (kind < 4 ? 1.08 : 1); o.w = tall * (hash(k, 8) < 0.3 && kind < 4 ? 0.72 : 0.95);
    const g = hash(k, 9);
    o.tint = [0xffffff, 0xe9f2d2, 0xf4ecd0, 0xdfe8d8][Math.floor(g * 4)];
    return true;
  }, { plant: true, shadow: c.shadows, back: 220 }));
  // Field trees and orchards further out
  c.scatter(quad(), trees, 26, Math.round(9 * many), AHEAD - 40, (n, i, o) => {
    const k = n * 57 + i;
    const left = hash(k, 21) < 0.5;
    const s = (n + hash(k, 22)) * 26;
    const d = (left && ridge(s) > 0.3 ? 22 : 55) + hash(k, 23) ** 1.3 * (left && ridge(s) > 0.3 ? 170 : 330);
    const x = left ? L - d : R + d;
    if (!clear(x, s) || river(s) > 0.02 || (hash(k, 27) < arid(s) * 0.7) || inView(x, s) || (left && Math.abs(s - place('kallarKahar').s) < 300 && d < 420)) return false;
    const scrub = Math.max(saltRange(s), plateau(s));
    const kind = hash(k, 24) < scrub * 0.9 ? 4 + Math.floor(hash(k, 25) * 3) : Math.floor(hash(k, 25) * 5);
    const tall = kind < 4 ? 9 + hash(k, 26) * 6 : kind < 6 ? 7 + hash(k, 26) * 4 : 4 + hash(k, 26) * 2;
    o.x = x; o.s = s; o.y = height(x, s) - 0.3; o.cell = kind; o.h = tall; o.w = tall * 1.05; o.tint = 0xeef2dc;
    return true;
  }, { plant: true, mirror: false, back: 300 });
  // Bushes: verge, hillsides, and flowering oleander down the middle
  withShadow(c.scatter(quad(), trees, 9, Math.round(8 * many), 420, (n, i, o) => {
    const k = n * 83 + i;
    const s = (n + hash(k, 31)) * 9;
    o.s = s;
    o.tint = 0xf0f4dc;
    if (i < 2) {
      if (saltRange(s) > 0.1 || !clear(0, s) || pad(0, s) > 0 || nearOverpass(s, 0) || runway(s)) return false;
      o.x = 7.2 + (hash(k, 32) - 0.5) * 0.3; o.y = 0.12; o.cell = 6; o.h = 1.5 + hash(k, 33) * 0.7; o.w = 1.7 + hash(k, 34) * 0.7; o.tint = 0xcfe0b0;
      return true;
    }
    const left = i % 2 === 0;
    const d = 5.5 + hash(k, 35) ** 1.4 * 60;
    const x = left ? L - d : R + d;
    if (!clear(x, s) || hash(k, 36) > 0.45 + 0.5 * Math.max(saltRange(s), plateau(s))) return false;
    o.x = x; o.y = height(x, s) - 0.12; o.cell = 6 + Math.floor(hash(k, 37) * 2); o.h = 1.3 + hash(k, 38) * 1.7; o.w = o.h * 1.2;
    return true;
  }, { plant: true, shadow: c.shadows, optional: true }));

  // Grass you can see blade by blade
  if (graphics.grass > 0) {
    const each = Math.round(84 * graphics.grass);
    const grass = plantMaterial(p.grass, p['grass-shape'], new Vector2(2, 2), 0.09);
    c.scatter(quad(), grass, 4, each, 92, (n, i, o) => {
      const k = n * 211 + i;
      const s = (n + hash(k, 41)) * 4;
      o.s = s;
      o.tint = [0xffffff, 0xf2f0cc, 0xe4efc8][i % 3];
      if (i % 6 === 0) {
        if (saltRange(s) > 0.2 || river(s) > 0 || pad(0, s) > 0 || canal(s) > 0 || runway(s)) return false;
        o.x = 5.95 + hash(k, 42) * 2.5; o.y = 0.13; o.h = 0.4 + hash(k, 43) * 0.4; o.w = 0.8 + hash(k, 44) * 0.5; o.cell = [2, 0, 2, 3][Math.floor(hash(k, 45) * 4)];
        return true;
      }
      const left = i % 2 === 0;
      const d = 1.3 + hash(k, 44) ** 1.5 * 16;
      const x = left ? L - d : R + d;
      if (!clear(x, s)) return false;
      const wild = Math.max(Math.abs(hillSide(s, left)), plateau(s));
      if (hash(k, 45) < wild * 0.55 || (hillSide(s, left) > 0.4 && d > 5)) return false;
      const lush = noise(x / 14, s / 14);
      o.x = x; o.y = height(x, s) - 0.04;
      o.cell = lush < 0.42 || hash(k, 46) < wild * 0.7 ? (hash(k, 47) < 0.5 ? 3 : 1) : hash(k, 47) < 0.5 ? 0 : 2;
      o.h = (0.42 + hash(k, 48) * 0.5) * ramp(0.6, 4, d) + 0.16; o.w = 0.9 + hash(k, 49) * 0.7;
      return true;
    }, { plant: true, back: 6, mirror: false, optional: true });
  }

  // Steel crash barriers in the plains, yellow and black walls in the hills
  const railPart = (x: number, face: number) => [
    box(0.06, 0.12, 8, x + face * 0.05, 0.66, 0, 0xb9bfc3), box(0.06, 0.12, 8, x + face * 0.05, 0.46, 0, 0xb9bfc3), box(0.03, 0.1, 8, x, 0.57, 0, 0x8d9499),
    ...[-3, -1, 1, 3].map((z) => box(0.12, 0.78, 0.14, x - face * 0.08, 0, z, 0x8f9599)),
  ];
  const rail = (geo: BufferGeometry, want: (s: number) => boolean) => c.scatter(geo, metal, 8, 1, 700, (n, _, o) => { o.x = 0; o.s = n * 8; return want(o.s); }, { shadow: c.shadows, back: 220 });
  const atToll = (s: number) => PLAZAS.some((t) => flare(t, s) > 0.3);
  const plain = (s: number) => !onBridge(s) && !atToll(s) && saltRange(s) < 0.3;
  rail(join([...railPart(6.62, -1), ...railPart(7.78, 1)]), (s) => plain(s) && !runway(s));
  rail(join(railPart(L - 0.45, 1)), (s) => plain(s) && pad(20, s, true) < 0.05 && !taken(3, s, true) && !runway(s) && Math.sin(s / 160) > -0.25);
  rail(join(railPart(R + 0.45, -1)), (s) => plain(s) && pad(20, s) < 0.05 && !taken(3, s, false) && !runway(s) && Math.sin(s / 140 + 2) > -0.1);
  const wall = (x: number) => join([box(0.5, 0.3, 4, x, 0, 0, 0xd9a019, 0.7), box(0.34, 0.6, 4, x, 0.3, 0, 0xe2a91c, 0.62), box(0.36, 0.34, 0.7, x, 0.42, -1.5, 0x1d1c1a, 0.8), box(0.36, 0.34, 0.7, x, 0.42, 0.5, 0x1d1c1a, 0.8)]);
  const parapet = (x: number) => c.scatter(wall(x), stone, 4, 1, 520, (n, _, o) => { o.x = 0; o.s = n * 4; return saltRange(o.s) >= 0.3 && !(o.s > VIADUCT.from - 4 && o.s < VIADUCT.to + 4 && x !== 7.2); }, { shadow: c.shadows });
  parapet(L + 0.05); parapet(7.2); parapet(R - 0.05);

  // Reflector posts, the motorway fence, and boulders under the cuttings
  c.scatter(join([box(0.11, 0.95, 0.09, 0, 0, 0, 0xf0f0ea), box(0.12, 0.16, 0.1, 0, 0.7, 0, 0xc6181f)]), stone, 40, 2, 500, (n, i, o) => {
    o.s = n * 40 + 20; o.x = i ? R + 1 : L - 1; o.y = height(o.x, o.s); return plain(o.s) && pad(20, o.s) < 0.05;
  });
  const wire = [0.4, 0.85, 1.3].map((y) => box(0.025, 0.025, 6, 0, y, 0, 0x7f8588));
  c.scatter(join([box(0.13, 1.7, 0.13, 0, 0, 3, 0xbab5a9), ...wire]), stone, 6, 2, 420, (n, i, o) => {
    o.s = n * 6; o.x = i ? R + 24 : L - 24; o.y = height(o.x, o.s) - 0.1;
    return plain(o.s) && pad(24, o.s, !i) < 0.02 && river(o.s) === 0 && plateau(o.s) < 0.2 && !nearOverpass(o.s, 24) && (grove(o.s) > 0 || !taken(24, o.s, !i));
  }, { mirror: false, optional: true });
  c.scatter(boulder(), stone, 7, 5, 330, (n, i, o) => {
    const k = n * 17 + i;
    o.s = (n + hash(k, 61)) * 7;
    const left = i % 2 === 0;
    const v = hillSide(o.s, left);
    const d = v > 0 ? 3 + hash(k, 62) * 2.6 : 4 + hash(k, 62) * 40;
    if (Math.abs(v) < 0.4 && plateau(o.s) * 0.5 < hash(k, 63)) return false;
    if (pad(d, o.s, left) > 0.02 || onSlipHere(d, o.s)) return false; // none on tarmac
    o.x = left ? L - d : R + d; o.y = height(o.x, o.s) - 0.05; o.turn = hash(k, 64) * 6; o.w = 0.2 + hash(k, 65) ** 3 * 1.5; o.h = o.w;
    o.tint = [0xa98a68, 0x9a7a5a, 0xb99c7c][i % 3];
    return true;
  }, { shadow: c.shadows, optional: true });

  // Kinnow groves: dark round trees in rows, heavy with fruit
  c.scatter(kinnow(), stone, 6, 12, 230, (n, i, o) => {
    const k = n * 41 + i;
    const row = Math.floor(i / 2);
    const left = i % 2 === 0;
    const d = 14 + row * 6.4 + (hash(k, 91) - 0.5) * 0.7;
    o.s = n * 6 + (hash(k, 92) - 0.5) * 0.7; o.x = left ? L - d : R + d;
    if (grove(o.s) < 0.5 || canal(o.s) > 0 || nearOverpass(o.s, d) || onSlipHere(d, o.s)) return false;
    o.y = height(o.x, o.s) - 0.1; o.turn = hash(k, 93) * 6; o.w = 0.85 + hash(k, 94) * 0.3; o.h = o.w * (0.95 + hash(k, 95) * 0.15);
    return true;
  }, { mirror: false });
  // Loose concrete blocks down the middle of the emergency runway, instead of the planted strip
  c.scatter(join([box(0.55, 0.3, 3.7, 7.2, 0, 0, 0xc9c4b8), box(0.26, 0.55, 3.7, 7.2, 0.3, 0, 0xd8d3c7), box(0.28, 0.2, 0.7, 7.2, 0.5, 0, 0xb3202a)]), stone, 4, 1, 460, (n, _, o) => { o.x = 0; o.s = n * 4; return runway(o.s); }, { shadow: c.shadows });

  // Brick houses, kilns and power lines out in the fields
  c.scatter(house(), stone, 55, 4, AHEAD - 60, (n, i, o) => {
    const k = n * 13 + i;
    const left = hash(k, 71) < 0.5;
    const d = 85 + hash(k, 72) * 190;
    o.s = (n + hash(k, 73)) * 55; o.x = left ? L - d : R + d;
    if (hash(n, 74) < 0.45 || saltRange(o.s) > 0.05 || river(o.s) > 0 || pad(d - 20, o.s) > 0 || Math.abs(o.s - place('kallarKahar').s) < 340 || taken(d, o.s, left) || taken(d - 9, o.s, left) || (left && ridge(o.s) > 0)) return false;
    o.y = height(o.x, o.s) - 0.4; o.turn = Math.floor(hash(k, 75) * 4) * 1.57 + 0.2; o.w = 0.9 + hash(k, 76) * 0.6; o.h = o.w * (hash(k, 77) < 0.3 ? 1.5 : 1);
    o.tint = [0xffffff, 0xf2dcc6, 0xe6e2da][i % 3];
    return true;
  }, { mirror: false });
  c.scatter(kiln(), stone, 620, 1, AHEAD - 60, (n, _, o) => {
    o.s = n * 620 + 340; o.x = hash(n, 81) < 0.5 ? L - 150 : R + 140; o.y = height(o.x, o.s) - 1;
    return saltRange(o.s) === 0 && river(o.s) === 0 && plateau(o.s) < 0.1 && o.s > 700 && !taken(140, o.s, false);
  }, { mirror: false });
  c.scatter(pylon(), metal, 160, 1, AHEAD - 40, (n, _, o) => { o.s = n * 160; o.x = R + 112; o.y = -1.5; return o.s < at(12100) && o.s > 420; }, { mirror: false });
}
