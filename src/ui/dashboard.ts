import { type Dashboard as Style, dashboards, tune } from '../config';
import type { CarType } from '../sim/cars';

const FONT = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
const TURN = Math.PI * 2;
const FROM = TURN * 0.375; // dials start bottom left...
const SWEEP = TURN * 0.75; // ...and go three quarters of the way round
const H = 200;
const WIDTH = { twin: 440, triple: 440, single: 214, arc: 330, screen: 440, brackets: 440, crescent: 400 };

export interface Reading { kmh: number; rpm: number; gear: string; odometer: number; trip: number }

/** The car's own instruments. Everything that never moves is drawn once and kept; only needles and numbers are redrawn. */
export class DashboardView {
  private g: CanvasRenderingContext2D;
  private still = document.createElement('canvas');
  private style: Style = dashboards.alto;
  private w = 440;
  private size = 0;
  private last = '';
  private rpm = 0;
  private kmh = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
  }

  setCar(car: CarType): void {
    this.style = dashboards[car.id];
    this.w = WIDTH[this.style.layout];
    this.size = 0; // draw everything again
  }

  /** room = widest it may be, in pixels */
  draw(r: Reading, dt: number, room: number): void {
    const on = tune.hud.dashboard > 0;
    this.canvas.hidden = !on;
    if (!on) return;
    const scale = Math.min(tune.hud.dashboardSize, room) / 440;
    if (scale !== this.size) this.layOut(scale);
    // Real needles take a moment to get there
    this.rpm += (r.rpm - this.rpm) * (1 - Math.exp(-18 * dt));
    this.kmh += (r.kmh - this.kmh) * (1 - Math.exp(-22 * dt));
    const key = `${this.kmh.toFixed(1)}|${(this.rpm / 25) | 0}|${r.gear}|${(r.odometer / 100) | 0}|${(r.trip / 100) | 0}`;
    if (key === this.last) return;
    this.last = key;
    const { g, canvas } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.still, 0, 0);
    g.scale(canvas.width / this.w, canvas.height / H);
    this.moving(r);
  }

  private layOut(scale: number): void {
    this.size = scale;
    this.last = '';
    const dpr = Math.min(devicePixelRatio, 2);
    for (const c of [this.canvas, this.still]) { c.width = Math.round(this.w * scale * dpr); c.height = Math.round(H * scale * dpr); }
    this.canvas.style.width = `${this.w * scale}px`;
    this.canvas.style.height = `${H * scale}px`;
    const own = this.g;
    this.g = this.still.getContext('2d')!;
    this.g.setTransform(this.still.width / this.w, 0, 0, this.still.height / H, 0, 0);
    this.fixed();
    this.g = own;
  }

  // ---- drawing tools -----------------------------------------------------------

  private text(t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 600): void {
    const { g } = this;
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(t, x, y);
  }
  private panel(x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient, edge?: string): void {
    const { g } = this;
    g.beginPath(); g.roundRect(x, y, w, h, r);
    g.fillStyle = color; g.fill();
    if (edge) { g.strokeStyle = edge; g.lineWidth = 1.5; g.stroke(); }
  }
  private arc(x: number, y: number, r: number, a: number, b: number, width: number, color: string): void {
    const { g } = this;
    g.beginPath(); g.arc(x, y, r, a, b); g.lineWidth = width; g.strokeStyle = color; g.stroke();
  }
  /** Face, ticks and numbers of a round dial */
  private dial(x: number, y: number, r: number, max: number, step: number, small: number, red = Infinity, solid = true): void {
    const { g, style: s } = this;
    if (solid) {
      const f = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
      f.addColorStop(0, '#2a2d32'); f.addColorStop(0.55, s.face); f.addColorStop(1, '#000');
      g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = f; g.fill();
      const rim = g.createLinearGradient(x, y - r, x, y + r);
      rim.addColorStop(0, '#f4f7f9'); rim.addColorStop(0.5, '#6a7076'); rim.addColorStop(1, '#c8ced2');
      g.beginPath(); g.arc(x, y, r - 1.5, 0, TURN); g.lineWidth = 3; g.strokeStyle = rim; g.stroke();
      this.arc(x, y, r - 5, 0, TURN, 2, s.ring);
    }
    const at = (v: number) => FROM + (v / max) * SWEEP;
    if (red < max) this.arc(x, y, r - 11, at(red), at(max), 5, '#e01b22');
    const n = Math.round((max / step) * small);
    for (let i = 0; i <= n; i++) {
      const a = at((i * step) / small);
      const big = i % small === 0;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
      g.lineTo(x + Math.cos(a) * (r - (big ? 18 : 13)), y + Math.sin(a) * (r - (big ? 18 : 13)));
      g.lineWidth = big ? 2.4 : 1; g.strokeStyle = (i * step) / small >= red ? '#ff4a42' : s.ink; g.stroke();
      if (!big) continue;
      const crowded = max / step > 11 && (i / small) % 2 === 1;
      if (!crowded) this.text(String((i * step) / small), x + Math.cos(a) * (r - 29), y + Math.sin(a) * (r - 28), r * 0.155, s.ink);
    }
  }
  private needle(x: number, y: number, r: number, part: number): void {
    const { g, style: s } = this;
    const a = FROM + Math.min(1.02, Math.max(0, part)) * SWEEP;
    g.save();
    g.translate(x, y); g.rotate(a);
    g.shadowColor = '#000'; g.shadowBlur = 4;
    g.beginPath(); g.moveTo(-r * 0.16, -2.6); g.lineTo(r * 0.86, -0.8); g.lineTo(r * 0.86, 0.8); g.lineTo(-r * 0.16, 2.6); g.closePath();
    g.fillStyle = s.needle; g.fill();
    g.restore();
    const hub = g.createRadialGradient(x - 3, y - 4, 1, x, y, r * 0.15);
    hub.addColorStop(0, '#6b7177'); hub.addColorStop(1, '#121417');
    g.beginPath(); g.arc(x, y, r * 0.15, 0, TURN); g.fillStyle = hub; g.fill();
  }
  /** Fuel (E to F) and engine heat (C to H) as two short arcs; both only for show */
  private fuelAndHeat(x: number, y: number, r: number): void {
    const { style: s } = this;
    this.dial(x, y, r, 1, 2, 1);
    this.arc(x, y, r - 13, TURN * 0.56, TURN * 0.94, 2, s.ink);
    this.arc(x, y, r - 13, TURN * 0.06, TURN * 0.44, 2, s.ink);
    this.text('E', x - r * 0.52, y - r * 0.2, 11, '#ff5a50'); this.text('F', x + r * 0.52, y - r * 0.2, 11, s.ink);
    this.text('H', x - r * 0.52, y + r * 0.22, 11, '#ff5a50'); this.text('C', x + r * 0.52, y + r * 0.22, 11, s.ink);
    const { g } = this;
    for (const a of [TURN * 0.83, TURN * 0.23]) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14));
      g.lineWidth = 2.6; g.strokeStyle = s.needle; g.stroke();
    }
    g.beginPath(); g.arc(x, y, 6, 0, TURN); g.fillStyle = '#25282c'; g.fill();
  }
  private get places() {
    const left = { x: 101, y: 100, r: 97 };
    const right = { x: 339, y: 100, r: 97 };
    return this.style.speedLeft ? { speed: left, revs: right } : { speed: right, revs: left };
  }

  // ---- what never changes ----------------------------------------------------------

  private fixed(): void {
    const { g, style: s, w } = this;
    const back = g.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, '#23272bee'); back.addColorStop(1, '#0a0c0eee');
    switch (s.layout) {
      case 'twin': {
        const { speed, revs } = this.places;
        this.panel(60, 22, 320, 170, 26, back);
        this.dial(speed.x, speed.y, speed.r, s.speedMax, s.speedStep, 2);
        this.text('km/h', speed.x, speed.y + 42, 12, s.ink);
        if (s.digitalRevs) {
          this.panel(revs.x - 98, 4, 196, 192, 30, s.face, s.ring);
          this.dial(revs.x, revs.y, revs.r, s.rpmMax, 1, 2, s.redFrom, false);
        } else this.dial(revs.x, revs.y, revs.r, s.rpmMax, 1, 4, s.redFrom);
        this.text('x1000 r/min', revs.x, revs.y + 42, 10.5, s.ink);
        this.panel(182, 36, 76, 132, 8, '#04070a', '#3a4046');
        break;
      }
      case 'triple': {
        this.panel(34, 40, 372, 140, 40, back);
        const [a, b] = s.speedLeft ? [364, 76] : [76, 364]; // the C63 has its rev counter on the right
        this.dial(a, 112, 72, s.rpmMax, 1, 2, s.redFrom);
        this.text('x1000', a, 150, 9.5, s.ink);
        this.fuelAndHeat(b, 112, 72);
        this.dial(220, 100, 99, s.speedMax, s.speedStep, 2);
        this.text('km/h', 220, 73, 11, s.ink);
        this.panel(182, 128, 76, 44, 5, '#050607', '#3a3f45');
        break;
      }
      case 'single': {
        this.dial(107, 100, 99, s.speedMax, s.speedStep, 4);
        this.arc(107, 100, 92, FROM, FROM + SWEEP, 4, s.ring);
        this.text('km/h', 107, 73, 11, s.ink);
        this.panel(66, 120, 82, 56, 6, '#241405', '#5a4020');
        break;
      }
      case 'arc': {
        this.panel(2, 2, w - 4, H - 4, 26, s.face, '#33465c');
        const at = (v: number) => TURN * 0.44 + (v / s.rpmMax) * TURN * 0.62;
        this.arc(w / 2, 112, 92, at(0), at(s.redFrom), 13, '#16263c');
        this.arc(w / 2, 112, 92, at(s.redFrom), at(s.rpmMax), 13, '#5c1218');
        for (let i = 0; i <= s.rpmMax; i++) this.text(String(i), w / 2 + Math.cos(at(i)) * 74, 112 + Math.sin(at(i)) * 74, 13, i >= s.redFrom ? '#ff5a50' : s.ink);
        this.text('km/h', w / 2, 140, 12, s.glow);
        for (const [x, l, share] of [[26, 'H C', 0.45], [w - 26, 'F E', 0.74]] as const) {
          this.panel(x - 5, 56, 10, 100, 4, '#16263c');
          this.panel(x - 5, 156 - 100 * share, 10, 100 * share, 4, s.ring);
          this.text(l[0], x, 44, 11, s.ink); this.text(l[2], x, 168, 11, s.ink);
        }
        break;
      }
      case 'screen': {
        this.panel(2, 6, w - 4, H - 12, 22, s.face, '#41464d');
        const { speed, revs } = this.places;
        const haze = g.createRadialGradient(220, 220, 10, 220, 160, 200);
        haze.addColorStop(0, `${s.ring}55`); haze.addColorStop(1, `${s.ring}00`);
        this.panel(4, 8, w - 8, H - 16, 20, haze);
        this.dial(speed.x, speed.y, 88, s.speedMax, s.speedStep, 2, Infinity, false);
        this.dial(revs.x, revs.y, 88, s.rpmMax, 1, 2, s.redFrom, false);
        for (const p of [speed, revs]) this.arc(p.x, p.y, 88, FROM, FROM + SWEEP, 2, s.ring);
        this.text('km/h', speed.x, 126, 12, s.glow);
        this.text('x1000 rpm', revs.x, 126, 12, s.glow);
        break;
      }
      case 'brackets':
        this.panel(2, 14, w - 4, H - 28, 24, s.face, '#3a4550');
        for (const [x, o] of [[112, -1], [328, 1]] as const) this.arc(x, 100, 74, (o < 0 ? 0.5 : 0) * TURN - TURN * 0.17, (o < 0 ? 0.5 : 0) * TURN + TURN * 0.17, 9, '#1a2c38');
        this.text('km/h', 118, 142, 13, s.glow);
        this.text('x1000 r/min', 322, 142, 13, s.glow);
        break;
      case 'crescent': {
        this.panel(2, 10, w - 4, H - 20, 22, s.face, '#39424d');
        const glow = g.createRadialGradient(w / 2, 300, 120, w / 2, 300, 215);
        glow.addColorStop(0, `${s.ring}00`); glow.addColorStop(0.75, `${s.ring}77`); glow.addColorStop(1, `${s.ring}00`);
        this.panel(4, 12, w - 8, H - 24, 20, glow);
        this.arc(w / 2, 300, 176, TURN * 0.63, TURN * 0.87, 5, '#ffffff22');
        this.text('km/h', w / 2 + 62, 104, 14, s.glow, 'left');
        break;
      }
    }
  }

  // ---- what does -----------------------------------------------------------------------

  private moving(r: Reading): void {
    const { g, style: s, w, kmh } = this;
    const rpm = this.rpm / 1000;
    const speed = String(Math.round(r.kmh));
    const odo = `${String(Math.floor(r.odometer / 1000)).padStart(6, '0')} km`;
    const trip = `TRIP ${(r.trip / 1000).toFixed(1)}`;
    const revColor = rpm >= s.redFrom ? '#ff2a2a' : s.ring;
    switch (s.layout) {
      case 'twin': {
        const p = this.places;
        this.needle(p.speed.x, p.speed.y, p.speed.r, kmh / s.speedMax);
        if (s.digitalRevs) {
          this.arc(p.revs.x, p.revs.y, 62, FROM, FROM + Math.min(1, rpm / s.rpmMax) * SWEEP, 9, rpm >= s.redFrom ? '#ff2a2a' : s.glow);
          this.text(r.gear, p.revs.x, p.revs.y + 4, 42, s.ink, 'center', 700);
        } else this.needle(p.revs.x, p.revs.y, p.revs.r, rpm / s.rpmMax);
        this.text(speed, 220, 64, 36, s.glow, 'center', 700);
        this.text('km/h', 220, 86, 11, s.glow);
        this.text(r.gear, 220, 110, 20, s.ink);
        this.text(odo, 220, 135, 13, s.ink);
        this.text(trip, 220, 153, 12, s.glow);
        break;
      }
      case 'triple':
        this.needle(s.speedLeft ? 364 : 76, 112, 72, rpm / s.rpmMax);
        this.needle(220, 100, 99, kmh / s.speedMax);
        this.text(`${speed}  ${r.gear}`, 220, 140, 17, s.glow);
        this.text(odo, 220, 153, 11.5, s.ink);
        this.text(trip, 220, 165, 10.5, s.glow);
        break;
      case 'single': {
        this.needle(107, 100, 99, kmh / s.speedMax);
        this.text(`${speed}  ${r.gear}`, 107, 133, 19, s.glow);
        for (let i = 0; i < 14; i++) { // the real car has no rev counter; this small bar stands in for one
          g.fillStyle = (i / 14) * s.rpmMax < rpm ? (i >= 12 ? '#ff4a2a' : s.glow) : '#5a3a1466';
          g.fillRect(72 + i * 5.1, 144, 3.8, 6);
        }
        this.text(odo, 107, 159, 11.5, s.glow);
        this.text(trip, 107, 170, 10, s.glow);
        break;
      }
      case 'arc': {
        const from = TURN * 0.44;
        this.arc(w / 2, 112, 92, from, from + Math.min(1, rpm / s.rpmMax) * TURN * 0.62, 13, revColor);
        this.text(speed, w / 2, 104, 64, s.ink, 'center', 700);
        this.text(r.gear, w / 2, 163, 20, s.glow);
        this.text(odo, w / 2 - 38, 184, 12, s.ink);
        this.text(trip, w / 2 + 42, 184, 12, s.glow);
        break;
      }
      case 'screen': {
        const p = this.places;
        this.arc(p.speed.x, p.speed.y, 84, FROM, FROM + Math.min(1, kmh / s.speedMax) * SWEEP, 6, s.ring);
        this.arc(p.revs.x, p.revs.y, 84, FROM, FROM + Math.min(1, rpm / s.rpmMax) * SWEEP, 6, revColor);
        for (const [q, v] of [[p.speed, kmh / s.speedMax], [p.revs, rpm / s.rpmMax]] as const) {
          const a = FROM + Math.min(1, v) * SWEEP;
          g.beginPath(); g.moveTo(q.x + Math.cos(a) * 46, q.y + Math.sin(a) * 46); g.lineTo(q.x + Math.cos(a) * 82, q.y + Math.sin(a) * 82);
          g.lineWidth = 3.5; g.strokeStyle = s.needle; g.stroke();
        }
        this.text(speed, p.speed.x, 99, 42, s.ink, 'center', 700);
        this.text(rpm.toFixed(1), p.revs.x, 99, 36, s.ink, 'center', 700);
        this.text(r.gear, 220, 92, 40, s.glow, 'center', 700);
        this.text(odo, 220, 150, 14, s.ink);
        this.text(trip, 220, 170, 13, s.glow);
        break;
      }
      case 'brackets': {
        const full = TURN * 0.34;
        const v = Math.min(1, kmh / s.speedMax) * full;
        const q = Math.min(1, rpm / s.rpmMax) * full;
        this.arc(112, 100, 74, TURN * 0.33, TURN * 0.33 + v, 9, s.ring); // both bars fill upwards
        this.arc(328, 100, 74, TURN * 0.17 - q, TURN * 0.17, 9, rpm >= s.redFrom ? '#ff3a2a' : s.ink);
        this.text(speed, 118, 98, 66, s.ink, 'center', 700);
        this.text(rpm.toFixed(1), 322, 98, 58, s.ink, 'center', 700);
        this.text(r.gear, 220, 82, 38, s.glow, 'center', 700);
        this.text(odo, 220, 124, 14, s.ink);
        this.text(trip, 220, 144, 13, s.glow);
        break;
      }
      case 'crescent': {
        const a = TURN * 0.63;
        this.arc(w / 2, 300, 176, a, a + Math.min(1, rpm / s.rpmMax) * TURN * 0.24, 7, rpm >= s.redFrom ? '#ff3a2a' : s.needle);
        this.text(speed, w / 2, 84, 76, s.ink, 'center', 700);
        this.text(r.gear, 58, 70, 34, s.glow, 'center', 700);
        this.text(`${rpm.toFixed(1)}`, w - 58, 64, 26, s.ink);
        this.text('x1000 rpm', w - 58, 84, 11, s.glow);
        this.text(odo, w / 2, 150, 15, s.ink);
        this.text(trip, w / 2, 170, 13, s.glow);
        break;
      }
    }
  }
}
