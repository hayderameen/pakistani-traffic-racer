import { CARS, type CarType } from '../sim/cars';

/** How each bar is worked out from config.ts, so the bars always match the real settings. */
const BARS: [string, (c: CarType) => number][] = [
  ['Speed', (c) => (c.tune.topSpeedKmh - 100) / 150],
  ['Acceleration', (c) => (21 - c.tune.zeroTo100) / 17],
  ['Braking', (c) => (c.tune.braking - 9) / 8],
  ['Handling', (c) => (c.tune.sideSpeed * c.tune.grip * c.tune.steerResponse) / 1050],
  ['Stability', (c) => c.tune.stability / 3 / Math.max(0.6, c.tune.bodyRoll) ** 0.3],
];

/** The car selection panel. The car itself is shown live behind it. */
export class Garage {
  private index: number;
  private name = document.createElement('h2');
  private facts = document.createElement('p');
  private fills: HTMLElement[] = [];

  constructor(private root: HTMLElement, car: CarType, colours: string[], private onCar: (c: CarType) => void, onColour: (c: string) => void, private odometer: (id: string) => number) {
    this.index = CARS.indexOf(car);
    const picker = document.createElement('div');
    picker.className = 'picker';
    const arrow = (text: string, label: string, dir: number) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.ariaLabel = label;
      b.onclick = () => this.step(dir);
      return b;
    };
    this.name.ariaLive = 'polite';
    picker.append(arrow('◀', 'Previous car', -1), this.name, arrow('▶', 'Next car', 1));

    const bars = document.createElement('dl');
    for (const [label] of BARS) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      const fill = document.createElement('i');
      dd.append(fill);
      this.fills.push(fill);
      bars.append(dt, dd);
    }

    const swatches = document.createElement('div');
    swatches.className = 'swatches';
    const pick = (i: number) => {
      onColour(colours[i]);
      localStorage.setItem('colour', String(i));
      [...swatches.children].forEach((b, k) => { b.ariaPressed = String(k === i); });
    };
    colours.forEach((c, i) => {
      const b = document.createElement('button');
      b.style.background = c;
      b.ariaLabel = `Colour ${i + 1}`;
      b.onclick = () => pick(i);
      swatches.append(b);
    });
    root.append(picker, this.facts, bars, swatches);
    pick(Math.min(colours.length - 1, Number(localStorage.getItem('colour')) || 0));
    this.draw();
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    this.draw(); // settings may have been changed with the tuning sliders
  }

  step(dir: number): void {
    this.index = (this.index + dir + CARS.length) % CARS.length;
    this.draw();
    this.onCar(CARS[this.index]);
  }

  private draw(): void {
    const c = CARS[this.index];
    this.name.textContent = c.tune.name;
    this.facts.textContent = `${c.tune.topSpeedKmh} km/h, 0 to 100 in ${c.tune.zeroTo100} s, driven ${(this.odometer(c.id) / 1000).toFixed(1)} km`;
    BARS.forEach(([, value], i) => { this.fills[i].style.width = `${Math.round(Math.min(1, Math.max(0.05, value(c))) * 100)}%`; });
  }
}
