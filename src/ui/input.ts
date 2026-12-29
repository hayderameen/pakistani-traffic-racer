import type { Controls } from '../sim/player';

type Key = 'left' | 'right' | 'gas' | 'brake' | 'horn';
const KEYS: Record<string, Key> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake', Space: 'brake', KeyH: 'horn',
};

export class Input {
  readonly controls: Controls = { steer: 0, gas: false, brake: false, horn: false };
  private held = { left: false, right: false, gas: false, brake: false, horn: false };

  constructor(touch: HTMLElement, private onCommand: (code: string) => void) {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).closest?.('input, .lil-gui')) return;
      const k = KEYS[e.code];
      if (k) {
        // Keep Space working on a focused menu button
        if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        this.set(k, true);
      } else if (!e.repeat && !e.metaKey && !e.ctrlKey) this.onCommand(e.code);
    });
    addEventListener('keyup', (e) => KEYS[e.code] && this.set(KEYS[e.code], false));
    addEventListener('blur', () => this.release());
    addEventListener('contextmenu', (e) => e.preventDefault());
    for (const b of touch.querySelectorAll('button')) {
      const k = b.dataset.key as Key;
      const up = () => { this.set(k, false); b.classList.remove('on'); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.set(k, true); b.classList.add('on'); });
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }
  }
  release(): void {
    for (const k of Object.keys(this.held) as Key[]) this.set(k, false);
  }
  private set(k: Key, on: boolean): void {
    this.held[k] = on;
    const c = this.controls;
    c.steer = Number(this.held.right) - Number(this.held.left);
    c.gas = this.held.gas;
    c.brake = this.held.brake;
    c.horn = this.held.horn;
  }
}
