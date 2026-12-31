import { online, tune } from '../config';
import type { CarType } from '../sim/cars';
import type { Game } from '../sim/game';
import { EngineVoice } from './engineSound';
import { FriendVoice, type Heard } from './friendSound';

/** All sounds are generated in code for now, so there are no audio files to load. */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private out!: GainNode;
  private engine?: EngineVoice;
  private engineFor = '';
  private whistle!: OscillatorNode;
  private whistleGain!: GainNode;
  private squeal!: GainNode;
  private boost = 0;
  private gasWas = false;
  private wind!: GainNode;
  private horn!: GainNode;
  private noise!: AudioBuffer;
  private friends = new Map<string, FriendVoice>();

  /** Browsers only allow sound after a tap or key press, so this is called from the menu. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    const guard = ctx.createDynamicsCompressor(); // only acts on the loudest bangs, so nothing distorts
    guard.threshold.value = -5;
    guard.knee.value = 4;
    guard.ratio.value = 16;
    guard.attack.value = 0.002;
    guard.release.value = 0.09;
    guard.connect(ctx.destination);
    this.out = this.gain(0, guard);
    this.whistleGain = this.gain(0, this.out);
    this.whistle = this.osc('sine', 3000, this.whistleGain);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.gain(0, this.out);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const soft = ctx.createBiquadFilter();
    soft.type = 'bandpass';
    soft.frequency.value = 480;
    soft.Q.value = 0.5;
    src.connect(soft).connect(this.wind);
    src.start();

    this.squeal = this.gain(0, this.out);
    const rubber = ctx.createBiquadFilter();
    rubber.type = 'bandpass';
    rubber.frequency.value = 1150;
    rubber.Q.value = 9;
    src.connect(rubber).connect(this.squeal);

    this.horn = this.gain(0, this.out);
    this.osc('square', 415, this.horn);
    this.osc('square', 523, this.horn);
  }

  /** Builds this car's own engine and exhaust. */
  setCar(car: CarType): void {
    const key = car.id + JSON.stringify(car.tune.engine);
    if (!this.ctx || this.engineFor === key) return;
    this.engineFor = key;
    this.engine?.stop();
    this.engine = new EngineVoice(this.ctx, { ...car.tune.engine }, this.noise, this.out);
  }

  update(game: Game | null, playing: boolean, gas: boolean, horn: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = tune.sound;
    const live = playing && game && !game.crashed;
    this.out.gain.setTargetAtTime(this.muted || !playing ? 0 : s.master, now, 0.05);
    if (!game) return;
    const kmh = game.player.v * 3.6;
    const e = game.car.tune.engine;
    const { rpm, gear } = game.player.engine;
    const load = gas ? 1 : 0;
    const share = rpm / e.redline;
    this.engine?.update(rpm, gear, gas, live ? s.engine : 0, now, kmh);
    // Turbo: a whistle that builds under power and sighs when you lift off
    this.boost += (load * Math.min(1, share * 1.5) - this.boost) * 0.05;
    this.whistle.frequency.setTargetAtTime(2200 + this.boost * 5200, now, 0.08);
    this.whistleGain.gain.setTargetAtTime(live ? s.engine * e.turbo * this.boost * 0.03 : 0, now, 0.08);
    if (live && !gas && this.gasWas && this.boost > 0.5 && e.turbo > 0.3) this.burst(1900, 0.28, 0.22 * e.turbo);
    this.gasWas = gas;
    // Tyres complain as the car gets unstable
    const slip = live ? Math.min(0.6, Math.max(Math.min(1, game.player.instability) - 0.45, game.player.strain * 0.35)) : 0;
    this.squeal.gain.setTargetAtTime(slip * s.tyres, now, 0.05);
    this.wind.gain.setTargetAtTime((kmh / 200) ** 2 * s.wind, now, 0.1);
    this.horn.gain.setTargetAtTime(live && horn ? s.horn * 0.25 : 0, now, 0.01);
  }

  /** Friends' cars around you. `mine`: your own speed in m/s. */
  hearFriends(list: readonly Heard[], mine: number, dt: number): void {
    if (!this.ctx) return;
    for (const [id, f] of this.friends) if (!list.some((h) => h.id === id && h.car === f.car)) { f.stop(); this.friends.delete(id); }
    const missing = list.find((h) => !this.friends.has(h.id)); // building an engine takes a moment, so one at a time
    if (missing) this.friends.set(missing.id, new FriendVoice(this.ctx, missing.car, this.noise, this.out));
    const near = list.filter((h) => h.live).sort((a, b) => Math.abs(a.ahead) - Math.abs(b.ahead)).slice(0, online.voices);
    for (const h of list) this.friends.get(h.id)?.update(h, mine, dt, near.includes(h));
  }

  /** The M-Tag reader at a toll booth */
  beep(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square'; osc.frequency.value = 1750;
    gain.gain.setValueAtTime(0, now);
    for (const t of [0, 0.13]) { gain.gain.setValueAtTime(0.035, now + t); gain.gain.setValueAtTime(0, now + t + 0.08); }
    osc.connect(gain).connect(this.out);
    osc.start(now); osc.stop(now + 0.3);
  }
  whoosh(): void { this.burst(900, 0.35, 0.7); }
  /** A wheel dropping into a hole: a tap if you glide over, a bang and rattle if you don't. */
  pothole(force: number): void {
    const v = tune.sound.potholes;
    if (force < 0.05) { this.burst(320, 0.05, 0.18 * v); return; }
    this.burst(75, 0.2, (0.8 + force * 2.4) * v);
    this.burst(230, 0.11, (0.4 + force * 1.3) * v);
    if (force > 0.4) this.burst(1700, 0.16, force * 0.3 * v); // trim rattling
  }
  thud(): void { this.burst(260, 0.25, 1.2); }
  crash(): void { this.burst(420, 1.1, 2.2); this.burst(2600, 0.5, 0.7); }

  private burst(freq: number, seconds: number, volume: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.gain(volume, this.out);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    src.connect(f).connect(g);
    src.start(now, Math.random() * 0.2, seconds);
    src.onended = () => g.disconnect();
  }
  private gain(v: number, to: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }
  private osc(type: OscillatorType, f: number, to: AudioNode): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(to);
    o.start();
    return o;
  }
}
