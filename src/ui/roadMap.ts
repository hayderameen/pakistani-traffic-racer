import { tune } from '../config';
import { FIRST_TOWN, GT_RIVER, TOWN_GAP, townAt, townS } from '../sim/gt';
import type { Game } from '../sim/game';
import { PLACES, RIVERS, saltRange } from '../sim/m2';
import type { Mate } from '../online/session';
import { bendAt, type RoadMap } from '../sim/maps';
import { VEHICLE_TYPES } from '../sim/vehicleTypes';
import { gapText } from './party';
import { initial } from './room';

const FONT = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
const GAP = 12; // metres between two points of the drawn road

interface Label { s: number; name: string; urdu: string }
export interface Next { name: string; metres: number }

/** The place you will reach next. */
export function nextPlace(map: RoadMap, s: number): Next | null {
  if (map.length) {
    const p = PLACES.find((q) => q.s > s + 5 && q.s > 0);
    return p ? { name: p.name, metres: p.s - s } : null;
  }
  const n = Math.max(0, Math.ceil((s - FIRST_TOWN) / TOWN_GAP));
  return { name: townAt(n).name, metres: townS(n) - s };
}

/** Sat-nav style map: you are the arrow, the way you are heading is always up. */
export class RoadMapView {
  private g: CanvasRenderingContext2D;
  private xs: number[] = [];
  private ys: number[] = [];
  private turns: number[] = [];
  private from = 0;
  private wait = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
  }

  /** Works the road's shape out from the car, both ways. Up on the map is minus y. */
  private lay(map: RoadMap, s: number, back: number, ahead: number): void {
    const before = Math.ceil(back / GAP);
    const n = before + Math.ceil(ahead / GAP) + 1;
    this.xs.length = this.ys.length = this.turns.length = n;
    this.from = s - before * GAP;
    this.xs[before] = this.ys[before] = this.turns[before] = 0;
    for (const dir of [1, -1]) {
      let [x, y, t] = [0, 0, 0];
      for (let i = before + dir; i >= 0 && i < n; i += dir) {
        const k = bendAt(map, s + (i - before - dir / 2) * GAP) * GAP * dir;
        x += Math.sin(t + k / 2) * GAP * dir; y -= Math.cos(t + k / 2) * GAP * dir;
        t += k;
        this.xs[i] = x; this.ys[i] = y; this.turns[i] = t;
      }
    }
  }
  private at(s: number, x: number): [number, number] {
    const f = Math.min(this.xs.length - 1.001, Math.max(0, (s - this.from) / GAP));
    const i = Math.floor(f);
    const t = f - i;
    const a = this.turns[i] + (this.turns[i + 1] - this.turns[i]) * t;
    return [this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t + Math.cos(a) * x, this.ys[i] + (this.ys[i + 1] - this.ys[i]) * t + Math.sin(a) * x];
  }

  /** `mates`: the other players of a co-op session. `color`: yours in it. */
  draw(game: Game, dt: number, room: number, mates: readonly Mate[] = [], color = '#e2222e'): void {
    const on = tune.hud.map > 0;
    this.canvas.hidden = !on;
    if (!on) return;
    if ((this.wait -= dt) > 0) return;
    this.wait = 1 / 30;
    const { g, canvas } = this;
    const size = Math.min(tune.hud.mapSize, room);
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(size * dpr)) {
      canvas.width = canvas.height = Math.round(size * dpr);
      canvas.style.width = canvas.style.height = `${size}px`;
    }
    const { map, player: p } = game;
    const foot = 32;
    const W = 210; // drawn as if this size, then scaled
    const k = (canvas.width / W);
    const ahead = tune.hud.mapAhead;
    const zoom = (W - foot - 52) / ahead; // map pixels per metre
    this.lay(map, p.s, 160, ahead * 1.5);

    g.setTransform(k, 0, 0, k, 0, 0);
    const hills = map.length ? saltRange(p.s + 150) : 0;
    g.fillStyle = `rgb(${38 + hills * 34} ${56 + hills * 4} ${46 - hills * 2})`;
    g.fillRect(0, 0, W, W);
    g.save();
    g.translate(W / 2, W - foot - 40);
    const P = (s: number, x: number) => { const [a, b] = this.at(s, x); return [(a - this.at(p.s, p.x)[0]) * zoom, b * zoom] as const; };
    const band = (a: number, b: number, x: number, width: number, color: string) => {
      g.beginPath();
      for (let s = a; s < b + GAP; s += GAP) g.lineTo(...P(Math.min(s, b), x));
      g.lineWidth = width; g.strokeStyle = color; g.stroke();
    };
    const near = p.s - 150;
    const far = p.s + ahead * 1.4;
    g.lineJoin = 'round';

    // Water, towns and hills under the road
    const rivers = map.length ? RIVERS : [{ name: 'River Jhelum', ...GT_RIVER }];
    for (const r of rivers) if (r.to > near && r.from < far) {
      const m = (r.from + r.to) / 2;
      g.beginPath(); g.moveTo(...P(m, -900)); g.lineTo(...P(m, 900));
      g.lineWidth = (r.to - r.from) * zoom; g.strokeStyle = '#3f86b8'; g.stroke();
    }
    const labels: Label[] = [];
    if (map.length) {
      for (const q of PLACES) if (q.s > near && q.s < far) labels.push(q);
      const lake = PLACES.find((q) => q.id === 'kallarKahar')!;
      if (lake.s - 200 < far && lake.s + 200 > near) {
        g.beginPath();
        for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.lineTo(...P(lake.s + Math.sin(a) * 195, -8.8 - 146 + Math.cos(a) * 116)); }
        g.closePath(); g.fillStyle = '#3f86b8'; g.fill();
      }
    } else {
      for (let n = Math.max(0, Math.floor((near - FIRST_TOWN) / TOWN_GAP)); townS(n) - 230 < far; n++) {
        if (townS(n) + 230 < near) continue;
        for (const x of [-26, 26]) band(townS(n) - 210, townS(n) + 210, x, 24 * zoom, '#8b7f6c');
        labels.push({ s: townS(n), ...townAt(n) });
      }
    }

    // Road: a dark edge, then the tarmac
    const lanes = map.medianX === null ? [(map.roadLeft + map.roadRight) / 2] : [(map.roadLeft + map.medianX) / 2, (map.roadRight + map.medianX) / 2];
    const wide = Math.max(map.medianX === null ? 9 : 6, ((map.roadRight - map.roadLeft) / lanes.length) * zoom);
    const apart = map.medianX === null ? 1 : Math.max(1, (wide + 1.6) / ((map.roadRight - map.roadLeft) / 2) / zoom); // keeps two carriageways visibly apart
    const place = (x: number) => (map.medianX === null ? x : map.medianX + (x - map.medianX) * apart);
    for (const x of lanes) band(near, far, place(x), wide + 2.5, '#0c1512');
    for (const x of lanes) band(near, far, place(x), wide, '#c9cfd2');
    if (map.medianX === null) band(near, far, 0, 1, '#c79a1c');
    band(Math.max(p.s, near), far, place(map.medianX === null ? -3.6 : 0), 2.4, '#1f7bff'); // the way to go

    for (const t of map.gates) if (t.s > near && t.s < far) {
      g.beginPath(); g.moveTo(...P(t.s, place(map.roadLeft) - 14)); g.lineTo(...P(t.s, place(map.roadRight) + 14));
      g.lineWidth = 3; g.strokeStyle = '#ffd23c'; g.stroke();
    }
    for (const q of map.stops ?? []) if (q.s > near && q.s < far) { // P for parking, yellow once you have stopped there
      const [x, y] = P(q.s, place(map.roadLeft) - 26);
      g.beginPath(); g.roundRect(x - 6.5, y - 6.5, 13, 13, 3); g.fillStyle = game.visited.has(q.id) ? '#ffc917' : '#2f7bd8'; g.fill();
      g.fillStyle = game.visited.has(q.id) ? '#1a1500' : '#fff'; g.font = `800 10.5px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', x, y + 0.5);
    }
    for (const v of game.traffic.pool) {
      if (!v.active || v.s < near || v.s > far) continue;
      const [x, y] = P(v.s, place(v.x));
      const big = VEHICLE_TYPES[v.type].length > 7;
      g.beginPath(); g.arc(x, y, big ? 2.7 : 2, 0, 7);
      g.fillStyle = v.wrecked ? '#ff3a2a' : v.dir === 1 ? '#10251d' : '#b3202a'; g.fill();
    }
    g.textBaseline = 'middle';
    for (const l of labels) {
      const [x, y] = P(l.s, place(map.roadRight) + 14);
      const stop = map.stops?.some((q) => q.s === l.s); // its P stands on the left
      const right = stop || x < 14;
      g.font = `600 11.5px ${FONT}`;
      g.textAlign = right ? 'left' : 'right';
      const name = l.name.replace(' Service Area', '');
      const tx = right ? x + 3 : P(l.s, place(map.roadLeft) - 14)[0] - 3;
      g.lineWidth = 3; g.strokeStyle = '#0c1512'; g.strokeText(name, tx, y);
      g.fillStyle = '#fff'; g.fillText(name, tx, y);
    }

    // Friends: in place while on the map, otherwise at its edge with how far away they are
    const now = performance.now();
    const top = -(W - foot - 40) + 12;
    let [above, below] = [0, 0];
    for (const m of mates) {
      if (!m.state || !m.motion.pose) continue;
      const { s, x: across } = m.motion.at(now);
      let [x, y] = P(Math.min(far, Math.max(near, s)), place(across));
      const out = y < top || s > far ? 1 : y > 26 || s < near ? -1 : 0;
      if (out) {
        const n = out > 0 ? above++ : below++; // several in a row, starting in the corner
        x = -W / 2 + 13; y = out > 0 ? top + n * 19 : 26 - n * 19;
        g.font = `700 11.5px ${FONT}`; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = '#0c1512';
        g.strokeText(gapText(s - p.s), x + 12, y + 0.5);
        g.fillStyle = m.color; g.fillText(gapText(s - p.s), x + 12, y + 0.5);
      }
      x = Math.min(W / 2 - 11, Math.max(-W / 2 + 11, x));
      g.globalAlpha = m.away ? 0.5 : 1;
      g.beginPath(); g.arc(x, y, 7.5, 0, 7); g.lineWidth = 2.5; g.strokeStyle = '#0c1512'; g.stroke(); g.fillStyle = m.color; g.fill();
      g.fillStyle = '#10130f'; g.font = `800 10.5px ${FONT}`; g.textAlign = 'center'; g.fillText(initial(m), x, y + 0.5);
      g.globalAlpha = 1;
    }

    // You
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath();
    g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = game.ghost > 0 && game.time % 0.4 < 0.2 ? '#fff' : color; g.fill();
    g.restore();

    g.fillStyle = '#0a1713f2'; g.fillRect(0, W - foot, W, foot);
    const next = nextPlace(map, p.s);
    g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `600 14px ${FONT}`;
    g.fillText(next ? next.name : 'Islamabad', 10, W - foot / 2 + 1, W - 76);
    if (next) {
      g.textAlign = 'right'; g.fillStyle = '#ffd23c';
      g.fillText(next.metres < 950 ? `${Math.max(0, Math.round(next.metres / 50) * 50)} m` : `${(next.metres / 1000).toFixed(1)} km`, W - 10, W - foot / 2 + 1);
    }
  }
}
