import { BoxGeometry, CanvasTexture, Group, Mesh, MeshLambertMaterial, SRGBColorSpace } from 'three';
import { plates, type PlateStyle, type PlateStyleId } from '../config';
import type { CarId } from '../sim/cars';
import { bendable } from './bend';

export interface PlateChoice { style: PlateStyleId; /** empty = the style's own example */ text: string }

/** Keeps letters (any language), numbers, spaces, dots and dashes, up to the longest length allowed. */
export function cleanPlateText(text: string): string {
  const ok = text.toUpperCase().replace(/[^\p{L}\p{M}\p{N} .-]/gu, '').replace(/\s+/g, ' ').trimStart();
  return [...ok].slice(0, plates.maxLetters).join('');
}

const FONT = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", Arial, sans-serif';

/** Writes text as large as fits in the given box, centred. */
function fit(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, weight = 700): void {
  g.font = `${weight} ${h}px ${FONT}`;
  const at = g.measureText(text);
  const tall = at.actualBoundingBoxAscent + at.actualBoundingBoxDescent; // Urdu reaches higher and lower than English
  const size = h * Math.min(1, w / Math.max(1, at.width), (h * 0.8) / Math.max(1, tall));
  g.font = `${weight} ${size}px ${FONT}`;
  const m = g.measureText(text);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(text, x + w / 2, y + h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

/** Repeating diamonds and dots in the spirit of Sindhi ajrak cloth. */
function ajrak(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#7d1420'; g.fillRect(x, y, w, h);
  const s = w / 2;
  for (let j = 0; j * s < h + s; j++) {
    for (let i = 0; i < 2; i++) {
      const [cx, cy] = [x + (i + 0.5) * s, y + (j + 0.5) * s];
      const diamond = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.fill(); };
      diamond(s * 0.5, '#f3ead8'); diamond(s * 0.41, '#16275c'); diamond(s * 0.2, '#f3ead8');
    }
  }
  g.restore();
}

export function drawPlate(canvas: HTMLCanvasElement, choice: PlateChoice): void {
  const style: PlateStyle = plates.styles[choice.style];
  const g = canvas.getContext('2d')!;
  const { width: W, height: H } = canvas;
  g.fillStyle = style.board;
  g.fillRect(0, 0, W, H);
  const edge = H * 0.035;
  let [x, y, w, h] = [edge * 2, edge * 2, W - edge * 4, H - edge * 4];
  if (style.ajrak) { ajrak(g, 0, 0, H * 0.42, H); x += H * 0.38; w -= H * 0.38; }
  if (style.label) {
    const b = H * 0.24;
    const top = style.bandAt === 'top';
    const from = style.ajrak ? H * 0.42 : 0;
    if (style.band) { g.fillStyle = style.band; g.fillRect(from, top ? 0 : H - b, W - from, b); }
    g.fillStyle = style.bandInk ?? style.ink;
    fit(g, style.label, x + w * 0.04, (top ? 0 : H - b) + b * 0.16, w * 0.92, b * 0.72, 600);
    h -= b - edge;
    if (top) y += b - edge;
  }
  g.fillStyle = style.ink;
  fit(g, choice.text.trim() || style.example, x + w * 0.02, y - h * 0.04, w * 0.96, h * 1.08);
  g.strokeStyle = style.ink;
  g.lineWidth = edge * 0.7;
  g.strokeRect(edge * 0.6, edge * 0.6, W - edge * 1.2, H - edge * 1.2);
}

/** The two plates on the car you drive. They share one small picture, redrawn only when you change it. */
export class Plate {
  readonly group = new Group();
  readonly canvas = document.createElement('canvas');
  private texture: CanvasTexture;
  private front: Mesh;
  private rear: Mesh;
  readonly dispose: () => void;

  /** A friend's car only needs a small picture, and has to follow the road. */
  constructor(width = 512, bent = false) {
    this.canvas.width = width;
    this.canvas.height = Math.round((width * plates.height) / plates.width);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    const shape = new BoxGeometry(plates.width, plates.height, 0.006);
    const material = new MeshLambertMaterial({ map: this.texture });
    if (bent) bendable(material);
    this.dispose = () => { shape.dispose(); material.dispose(); this.texture.dispose(); };
    this.rear = new Mesh(shape, material);
    this.front = new Mesh(shape, material);
    this.group.add(this.rear, this.front);
  }

  draw(choice: PlateChoice): void {
    drawPlate(this.canvas, choice);
    this.texture.needsUpdate = true;
  }

  /** Moves both plates to their places on a car. */
  fitTo(car: CarId): void {
    const { rear, front } = plates.places[car];
    const lean = (degrees: number) => (-degrees * Math.PI) / 180;
    this.rear.position.set(0, rear[0], rear[1]);
    this.rear.rotation.set(lean(rear[2]), 0, 0, 'YXZ');
    this.front.position.set(0, front[0], -front[1]);
    this.front.rotation.set(lean(front[2]), Math.PI, 0, 'YXZ');
  }
}
