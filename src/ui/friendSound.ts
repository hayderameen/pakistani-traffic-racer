import { KMH, online, tune } from '../config';
import type { CarType } from '../sim/cars';
import { Engine } from '../sim/engine';
import { EngineVoice } from './engineSound';

/** A friend's car as you hear it. */
export interface Heard {
  id: string;
  car: CarType;
  live: boolean;
  ahead: number; // metres in front of you, negative = behind
  side: number; // metres to your right
  v: number; // their speed, m/s
  gas: boolean;
  horn: boolean;
  crashed: boolean;
}

/** Loudness, left or right, and pitch of something this far away. `v`, `mine`: both speeds in m/s. */
export function placeSound(ahead: number, side: number, v: number, mine: number): { loud: number; pan: number; pitch: number; far: number } {
  const far = Math.hypot(ahead, side);
  const range = Math.max(10, online.earshot);
  const loud = far >= range ? 0 : Math.min(1, 9 / (far + 5)) * Math.min(1, (range - far) / (range * 0.3));
  const leaving = (ahead / Math.max(1, far)) * (v - mine); // the gap grows this fast
  return { loud, far, pan: Math.max(-0.8, Math.min(0.8, side / (far + 2))), pitch: Math.max(0.8, Math.min(1.25, 340 / (340 + leaving))) };
}

/** Engine, horn and crash of one friend's car, coming from where it is. */
export class FriendVoice {
  private engine: EngineVoice;
  private revs = new Engine();
  private air: BiquadFilterNode;
  private pan: StereoPannerNode;
  private level: GainNode;
  private horn: GainNode;
  private hornNotes: OscillatorNode[];
  private wasCrashed = false;
  private on = false;

  constructor(private ctx: BaseAudioContext, readonly car: CarType, private noise: AudioBuffer, private out: AudioNode) {
    this.revs.reset(car.tune);
    this.air = ctx.createBiquadFilter(); // far away, only the low part carries
    this.air.type = 'lowpass';
    this.pan = ctx.createStereoPanner();
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.air.connect(this.pan).connect(this.level);
    this.engine = new EngineVoice(ctx, { ...car.tune.engine }, noise, this.air);
    this.horn = ctx.createGain();
    this.horn.gain.value = 0;
    this.horn.connect(this.air);
    this.hornNotes = [415, 523].map((f) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(this.horn); o.start(); return o; });
  }

  /** `allowed`: only the nearest few are played, which keeps phones quick. */
  update(h: Heard, mine: number, dt: number, allowed: boolean, now = this.ctx.currentTime): void {
    const at = placeSound(h.ahead, h.side, h.v, mine);
    const hear = allowed && h.live && at.loud > 0;
    if (hear !== this.on) {
      this.on = hear;
      if (hear) this.level.connect(this.out); // cut off completely while silent, so it costs nothing
      else { this.level.gain.setValueAtTime(0, now); this.level.disconnect(); }
    }
    this.revs.step(dt, h.v, h.gas, h.car.tune);
    if (h.crashed && !this.wasCrashed && hear) { this.burst(420, 1.1, 1.8, now); this.burst(2600, 0.5, 0.6, now); }
    this.wasCrashed = h.crashed;
    if (!hear) return;
    const s = tune.sound;
    this.engine.update(this.revs.rpm * at.pitch, this.revs.gear, h.gas, h.crashed ? 0 : s.engine, now, h.v / KMH);
    this.level.gain.setTargetAtTime(at.loud * s.friends, now, 0.05);
    this.pan.pan.setTargetAtTime(at.pan, now, 0.05);
    this.air.frequency.setTargetAtTime(Math.max(900, 14000 * Math.exp(-at.far / 45)), now, 0.08);
    this.horn.gain.setTargetAtTime(h.horn && !h.crashed ? s.horn * 0.9 : 0, now, 0.01);
    this.hornNotes.forEach((o, i) => o.frequency.setTargetAtTime([415, 523][i] * at.pitch, now, 0.05));
  }

  private burst(freq: number, seconds: number, volume: number, now: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    src.connect(f).connect(g).connect(this.air);
    src.start(now, Math.random() * 0.2, seconds);
    src.onended = () => g.disconnect();
  }

  stop(): void {
    this.engine.stop();
    for (const o of this.hornNotes) o.stop();
    this.level.disconnect();
  }
}
