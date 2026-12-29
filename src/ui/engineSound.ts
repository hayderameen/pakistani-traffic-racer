import type { CarTune } from '../sim/cars';

type EngineTune = CarTune['engine'];

/** The loop is made at this engine speed; playing it faster or slower gives every other speed. */
export const ENGINE_RPM = 3000;
const CYCLES = 32; // long enough that the repeat is not noticed

/**
 * Which side of the engine fires, in order. A V8 like the C63's fires unevenly on
 * each side (two shots close together, then a long wait), and that is the burble.
 */
export function firingSides(cylinders: number): number[] {
  if (cylinders === 8) return [0, 1, 0, 1, 1, 0, 1, 0];
  return Array.from({ length: cylinders }, (_, i) => (cylinders === 6 ? i % 2 : 0));
}

function randomiser(seed: number): () => number {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

/** Bursts of exhaust gas leaving the cylinders, before any pipes. One channel per side of the engine. */
export function engineLoop(e: EngineTune, sampleRate: number): Float32Array<ArrayBuffer>[] {
  const cycle = (sampleRate * 120) / ENGINE_RPM; // samples in two turns of the engine
  const n = Math.round(e.cylinders);
  const sides = firingSides(n);
  const out = Array.from({ length: Math.max(...sides) + 1 }, () => new Float32Array(Math.round(cycle * CYCLES)));
  const rand = randomiser(7 + n * 13);
  const own = Array.from({ length: n }, (_, i) => 1 + (0.05 + e.rough * 0.16) * Math.sin(i * 2.4 + n)); // no two cylinders are equal
  const degree = cycle / 720;
  const rise = 13 - e.bark * 8; // a sharp start gives the bark
  for (let c = 0; c < CYCLES; c++) {
    for (let i = 0; i < n; i++) {
      const start = Math.round((c + i / n) * cycle + rand() * (0.6 + e.rough * 4) * degree);
      const power = own[i] * (1 + rand() * (0.04 + e.rough * 0.14));
      const side = out[sides[i]];
      for (let k = 0; k < degree * 300; k++) {
        const u = k / degree;
        const blast = (1 - Math.exp(-u / rise)) * Math.exp(-u / 34); // valve opens, pressure rushes out
        const suck = Math.exp(-(((u - 125) / 30) ** 2)) * 0.22;
        const push = Math.exp(-(((u - 205) / 38) ** 2)) * 0.16; // piston pushes the rest out
        const tick = e.knock * 0.5 * Math.exp(-u / 9) * Math.sin(u * 2.3) * (0.7 + rand() * 0.3); // diesel clatter
        const hiss = blast * rand() * (0.05 + e.rough * 0.22);
        side[(start + k + side.length) % side.length] += power * (blast - suck + push + hiss + tick);
      }
    }
  }
  let peak = 0;
  for (const side of out) {
    let mean = 0;
    for (const v of side) mean += v / side.length;
    for (let i = 0; i < side.length; i++) peak = Math.max(peak, Math.abs((side[i] -= mean)));
  }
  for (const side of out) for (let i = 0; i < side.length; i++) side[i] /= peak;
  return out;
}

/**
 * How the pipes and silencer answer one sharp clap. These resonances stay put while the
 * revs change, which is what makes it sound like an exhaust and not a sped-up recording.
 * One side: [left ear, right ear]. Two sides: [1 to left, 1 to right, 2 to left, 2 to right].
 */
export function exhaustPipes(e: EngineTune, sampleRate: number): Float32Array<ArrayBuffer>[] {
  const twoSides = e.cylinders >= 6;
  const length = Math.round(sampleRate * 0.14);
  const rand = randomiser(91);
  const pipe = (extra: number): Float32Array => {
    const d = new Float32Array(length);
    const first = Math.round(extra * sampleRate);
    d[first] = 1;
    // header, middle and tail pipe: sound bounces back and forth in each, upside down each time
    const metres = [0.42 + e.depth * 0.2, 1.05 + e.depth * 0.75, 1.5 + e.depth * 1.9];
    const bounce = [0.3, 0.36, 0.42 + e.depth * 0.12];
    metres.forEach((m, i) => {
      const lag = Math.round(((2 * m) / 480 + extra * 0.3) * sampleRate);
      const echo = new Float32Array(length);
      echo[first] = 1;
      let soft = 0;
      for (let k = lag; k < length; k++) {
        soft += (echo[k - lag] - soft) * (0.3 + e.bark * 0.35); // each bounce loses treble
        echo[k] -= soft * bounce[i];
        if (k !== first) d[k] += echo[k];
      }
    });
    // silencer: a quiet car keeps mostly the low part
    let a = 0, b = 0;
    const cut = 1 - Math.exp((-2 * Math.PI * (420 + e.bark * 2200)) / sampleRate);
    for (let k = 0; k < length; k++) {
      a += (d[k] - a) * cut;
      b += (a - b) * cut;
      d[k] = b * (1 - e.bark * 0.6) + d[k] * (0.22 + e.bark * 0.5);
    }
    // a little echo off the road
    for (let k = Math.round(sampleRate * 0.004); k < length; k++) d[k] += rand() * 0.012 * Math.exp(-k / (sampleRate * 0.03));
    return d;
  };
  const near = pipe(0);
  const far = pipe(0.0006);
  const mix = (d: Float32Array, v: number) => d.map((x) => x * v) as Float32Array<ArrayBuffer>;
  const out = twoSides
    ? [mix(near, 1), mix(near, 0.7), mix(far, 0.55), mix(far, 0.85)] // the sides never blend evenly, so the burble survives
    : [mix(near, 1), mix(far, 1)];
  let energy = 0;
  for (const d of out) for (const v of d) energy += v * v;
  const level = 1 / Math.sqrt(energy / 2);
  for (const d of out) for (let i = 0; i < length; i++) d[i] *= level;
  return out;
}

/** One car's engine: bursts, then the strain of full throttle, then the pipes. */
export class EngineVoice {
  private src: AudioBufferSourceNode;
  private drive: GainNode;
  private tone: BiquadFilterNode;
  private level: GainNode;
  private load = 0;
  private gear = 0;
  private crackle = 0; // seconds of popping left
  private lastTime = 0;
  private nextPop = 0;
  private grunt: GainNode;
  private motor: OscillatorNode;
  private motorLevel: GainNode;
  private out: AudioNode;
  private shifting = 0; // moment the current gear change ends

  constructor(private ctx: BaseAudioContext, private e: EngineTune, private noise: AudioBuffer, out: AudioNode) {
    const buffer = (d: Float32Array<ArrayBuffer>[]) => {
      const b = ctx.createBuffer(d.length, d[0].length, ctx.sampleRate);
      d.forEach((x, i) => b.copyToChannel(x, i));
      return b;
    };
    this.src = ctx.createBufferSource();
    this.src.buffer = buffer(engineLoop(e, ctx.sampleRate));
    this.src.loop = true;
    this.src.playbackRate.value = e.idle / ENGINE_RPM;
    this.drive = ctx.createGain();
    this.drive.gain.value = 0.6;
    const strain = ctx.createWaveShaper();
    strain.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = (i / 512 - 1) * 4;
      return Math.tanh(x > 0 ? x : x * 0.7); // lopsided, like real pressure waves
    });
    strain.oversample = '2x';
    const scale = ctx.createGain(); // the curve covers -4 to 4
    scale.gain.value = 0.25;
    const pipes = ctx.createConvolver();
    pipes.normalize = false;
    pipes.buffer = buffer(exhaustPipes(e, ctx.sampleRate));
    const thump = ctx.createBiquadFilter();
    thump.type = 'highpass'; // removes rumble too low for any speaker
    thump.frequency.value = 45 + e.bark * 15;
    const open = ctx.createBiquadFilter();
    open.type = 'highshelf'; // sound leaves an open pipe end brighter than it was inside
    open.frequency.value = 700;
    open.gain.value = 11 + e.bark * 5;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.6;
    const steady = ctx.createDynamicsCompressor(); // stops any one note jumping out
    steady.threshold.value = -26;
    steady.knee.value = 14;
    steady.ratio.value = 5;
    steady.attack.value = 0.006;
    steady.release.value = 0.14;
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.src.connect(this.drive).connect(scale).connect(strain).connect(pipes).connect(thump).connect(open).connect(this.tone).connect(steady).connect(this.level).connect(out);
    // grunt: the low part of the engine, strained hard, so it is felt even on small speakers
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 150 + (1 - e.depth) * 110;
    low.Q.value = 1.1;
    const growl = ctx.createWaveShaper();
    growl.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = (i / 512 - 1) * 5;
      return Math.tanh(x + 0.35) - Math.tanh(0.35);
    });
    growl.oversample = '2x';
    const chest = ctx.createBiquadFilter();
    chest.type = 'peaking';
    chest.frequency.value = 170 - e.depth * 50;
    chest.Q.value = 0.8;
    chest.gain.value = 5;
    const trim = ctx.createBiquadFilter();
    trim.type = 'lowpass';
    trim.frequency.value = 900;
    this.grunt = ctx.createGain();
    this.grunt.gain.value = 0;
    this.drive.connect(low).connect(growl).connect(chest).connect(trim).connect(this.grunt).connect(this.level);
    // clatter and valve gear come straight from the engine, not through the pipes
    const metal = ctx.createBiquadFilter();
    metal.type = 'highpass';
    metal.frequency.value = 1300;
    const metalLevel = ctx.createGain();
    metalLevel.gain.value = 0.03 + e.rough * 0.05 + e.knock * 0.4;
    this.src.connect(metal).connect(metalLevel).connect(steady);
    // hybrid motor
    this.motor = ctx.createOscillator();
    this.motor.type = 'triangle';
    this.motorLevel = ctx.createGain();
    this.motorLevel.gain.value = 0;
    this.motor.connect(this.motorLevel).connect(out);
    this.motor.start();
    this.out = this.level;
    this.src.start();
  }

  update(rpm: number, gear: number, gas: boolean, volume: number, now = this.ctx.currentTime, kmh = 60): void {
    const e = this.e;
    const dt = Math.min(0.1, Math.max(0, now - this.lastTime));
    this.lastTime = now;
    const share = Math.min(1, rpm / e.redline);
    const before = this.load;
    this.load += ((gas ? 1 : 0) - this.load) * (1 - Math.exp(-dt * 14));
    // idle is never perfectly steady
    const hunt = 1 + (Math.sin(now * 7.1) + Math.sin(now * 11.7)) * 0.006 * (1 - share);
    this.src.playbackRate.setTargetAtTime((rpm / ENGINE_RPM) * hunt, now, 0.025);
    const strain = 0.65 + this.load * (1.1 + e.bark * 1.5) + share * (0.5 + e.bark * 0.9);
    if (now > this.shifting) this.drive.gain.setTargetAtTime(strain, now, 0.04);
    const open = 700 + e.bark * 1500 + share * (1500 + e.bark * 4500) + this.load * (700 + e.bark * 2200);
    this.tone.frequency.setTargetAtTime(open, now, 0.05);
    const loud = 1.7 * (0.42 + share * 0.3 + this.load * 0.28) * e.volume * (0.6 + e.bark * 0.4);
    const quiet = 1 - e.electric * 0.65 * Math.max(0, 1 - kmh / 70) * (1 - this.load * 0.5); // hybrids creep about on the motor
    this.level.gain.setTargetAtTime(volume * loud * quiet, now, 0.05);
    this.grunt.gain.setTargetAtTime(e.grunt * (0.05 + this.load * 0.3 * (1 - share ** 4 * 0.8)), now, 0.05);
    this.motor.frequency.setTargetAtTime(180 + kmh * 11, now, 0.05);
    this.motorLevel.gain.setTargetAtTime(volume * e.electric * (0.012 + this.load * 0.03) * Math.min(1, kmh / 25), now, 0.08);

    const sporty = e.gearbox === 'sport' || e.gearbox === 'dct';
    if (gear > this.gear && gas && volume > 0) {
      // changing up: power is cut, revs drop, then it comes back
      const cut = { manual: 0.26, auto: 0.13, sport: 0.075, dct: 0.045, cvt: 0 }[e.gearbox];
      const left = { manual: 0.12, auto: 0.5, sport: 0.2, dct: 0.2, cvt: 1 }[e.gearbox];
      this.shifting = now + cut + 0.07;
      this.drive.gain.setTargetAtTime(strain * left, now, 0.012);
      this.drive.gain.setTargetAtTime(strain * (sporty ? 1.15 + e.bark * 0.35 : 1), now + cut, sporty ? 0.012 : 0.05);
      if (e.gearbox === 'manual') this.clunk(now + cut * 0.55, volume);
      if (sporty && share > 0.6) this.bang(now + cut * 0.6, (0.35 + e.bangs * 0.65) * e.bark);
    } else if (gear < this.gear && volume > 0 && kmh > 25) {
      // changing down: a blip of throttle to match the revs, and a grumble behind it when slowing
      this.shifting = now + 0.16;
      this.drive.gain.setTargetAtTime(strain + (sporty ? 1.6 : 0.6) * (0.3 + e.bark), now, 0.018);
      this.drive.gain.setTargetAtTime(strain, now + 0.1, 0.05);
      if (e.gearbox === 'manual') this.clunk(now, volume);
      if (!gas && e.bangs > 0.3) { this.bang(now + 0.12, e.bangs * (0.4 + Math.random() * 0.4)); this.crackle = Math.max(this.crackle, 0.5); }
    }
    this.gear = gear;
    // lifting off at high revs: unburnt fuel goes off in the hot pipes. Bangs first, then crackle.
    if (!gas && before > 0.6 && this.load <= 0.6 && share > 0.45 && volume > 0) {
      if (e.pops > 0) this.crackle = 0.5 + share * 1.3;
      if (e.bangs > 0.3 && share > 0.55) {
        let at = now + 0.06;
        for (let i = 0; i < 1 + Math.round(e.bangs * share * 2.4); i++) {
          this.bang(at, e.bangs * (0.65 + Math.random() * 0.5));
          at += 0.07 + Math.random() * 0.17;
        }
      }
    }
    if (gas || volume <= 0) this.crackle = 0;
    if (this.crackle > 0) {
      this.crackle -= dt;
      this.nextPop -= dt;
      if (this.nextPop <= 0) {
        this.pop(now, e.pops * (0.45 + Math.random() * 0.75));
        this.nextPop = 0.03 + Math.random() * 0.12;
      }
    }
  }

  /** One snap of crackle, heard through the pipes. */
  private pop(at: number, strength: number, seconds = 0.03, to: AudioNode = this.drive): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const shape = this.ctx.createGain();
    shape.gain.setValueAtTime(strength * 3.2, at);
    shape.gain.exponentialRampToValueAtTime(0.01, at + seconds);
    src.connect(shape).connect(to);
    src.start(at, Math.random() * 0.8, seconds + 0.005);
    src.onended = () => shape.disconnect();
  }

  /** A proper bang: a sharp crack with a thump under it. */
  private bang(at: number, strength: number): void {
    if (strength <= 0.05) return;
    this.pop(at, strength * 2.6, 0.06);
    const thump = this.ctx.createOscillator();
    thump.frequency.setValueAtTime(210, at);
    thump.frequency.exponentialRampToValueAtTime(58, at + 0.09);
    const shape = this.ctx.createGain();
    shape.gain.setValueAtTime(0, at);
    shape.gain.linearRampToValueAtTime(strength * 0.95, at + 0.004);
    shape.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
    thump.connect(shape).connect(this.out);
    thump.start(at);
    thump.stop(at + 0.14);
    thump.onended = () => shape.disconnect();
  }

  /** Gear lever and clutch. */
  private clunk(at: number, volume: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 420;
    f.Q.value = 2.5;
    f.connect(this.out);
    this.pop(at, volume * 0.35, 0.045, f);
  }

  stop(): void {
    this.src.stop();
    this.src.disconnect();
    this.motor.stop();
    this.motorLevel.disconnect();
    this.level.disconnect();
  }
}
