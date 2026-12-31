import { online, type TrafficLevelId } from '../config';
import { Motion, pack, type Pose, unpack } from './motion';

export type MateState = 'menu' | 'driving' | 'paused' | 'crashed' | 'arrived';
/** What a player's car looks like */
export interface Look { car: string; paint: string; style: string; plate: string }
export interface Mate {
  id: string;
  name: string;
  color: string;
  /** Decides the colour, and who goes first when two games disagree */
  slot: number;
  away: boolean;
  look: Look;
  /** What they are doing on this drive. Missing until they are on the road. */
  state?: Exclude<MateState, 'menu'>;
  motion: Motion;
  /** Waiting for the leader to start */
  ready: boolean;
  /** 1 = first to reach the end of this race, 0 = not there yet */
  place: number;
}
export interface SessionInfo { code: string; host: string; you: string; map: string; level: TrafficLevelId; seed: number; run: number;
  /** 'race' while anybody is on the road. `map`, `level` and `seed` belong to that race */
  phase: 'lobby' | 'race';
  /** What the leader has picked for the next one */
  next: { map: string; level: TrafficLevelId };
  /** When this race set off, on our clock (ms); Infinity while games are still loading */
  began: number;
}
export type Problem = 'gone' | 'closed' | 'open' | 'full' | 'busy' | 'elsewhere' | 'offline';

export interface SessionEvents {
  change(): void;
  start(info: SessionInfo): void;
  /** Everybody has loaded: drive off in so many ms */
  go(wait: number): void;
  /** Traffic run by this player's game. `age`: seconds since they sent it */
  cars(mate: Mate, age: number, rows: number[][]): void;
  joined(mate: Mate): void;
  left(mate: Mate): void;
  arrived(mate: Mate): void;
  problem(why: Problem): void;
}

type FromServer =
  | (Omit<SessionInfo, 'began'> & { t: 'session'; key: string; since: number | null; players: Omit<Mate, 'color' | 'state' | 'motion'>[] })
  | { t: 'at'; all: [id: string, run: number, state: MateState, pose: number[]][] }
  | { t: 'cars'; id: string; run: number; at: [t: number, lag: number]; all: number[][] }
  | { t: 'pong'; c: number }
  | { t: 'go'; run: number; in: number }
  | { t: 'start'; run: number }
  | { t: 'error'; why: Problem }
  | { t: 'wifi'; address: string | null };

/** Your place in a session, so that you come back to it: after a reload (this tab) or when you open the game again. */
const KEPT = 'online';
const kept = (store: Storage): { code: string; key: string } | undefined => {
  try { const k = JSON.parse(store.getItem(KEPT) ?? '') as { code: string; key: string }; return k.code && k.key ? k : undefined; } catch { return undefined; }
};

/** Your side of a co-op session: connects, reconnects when the signal drops, and knows where everybody is. */
export class Session {
  info?: SessionInfo;
  players: Mate[] = [];
  connected = false;
  /** This computer's address on the Wi-Fi, when the page itself is open at "localhost" */
  wifi: string | null = null;
  private socket?: WebSocket;
  private key = '';
  private hello?: () => object;
  private tries = 0;
  private retry = 0;
  /** Usual time a message takes between us and the server, one way (ms) */
  lag = 0;
  private trips: number[] = [];
  private look?: Look;
  private last = '';
  private lastSent = 0;

  constructor(private events: SessionEvents, private url: string) {
    setInterval(() => { if (this.info) this.ping(); }, 2000);
  }

  get you(): Mate | undefined { return this.players.find((p) => p.id === this.info?.you); }
  get mates(): Mate[] { return this.players.filter((p) => p.id !== this.info?.you); }
  get host(): boolean { return !!this.info && this.info.host === this.info.you; }
  get busy(): boolean { return !!this.hello && !this.info; }

  create(name: string, map: string, level: TrafficLevelId): void {
    this.leave();
    this.open(() => ({ t: 'create', name, map, level }));
  }
  join(code: string, name: string): void {
    this.leave();
    this.open(() => ({ t: 'join', code, name }));
  }
  /** Takes your old place again. False if there is none, or you were invited to another session. */
  resume(name: string, invited?: string): boolean {
    const here = kept(sessionStorage);
    const old = here ?? kept(localStorage);
    if (!old || (invited && invited !== old.code)) return false;
    this.open(() => ({ t: 'join', ...old, name, soft: !here }));
    return true;
  }
  leave(): void {
    this.send({ t: 'leave' });
    this.forget();
  }
  rename(name: string): void { this.send({ t: 'name', name }); }
  /** Leader: shows the others what you have picked so far. */
  plan(map: string, level: TrafficLevelId): void { this.send({ t: 'plan', map, level }); }
  /** Ready to set off as soon as the leader starts. */
  want(on: boolean): void { this.send({ t: 'want', on }); }
  /** Leader: ends the session for everybody. */
  close(): void {
    this.send({ t: 'close' });
    this.forget();
  }
  start(map: string, level: TrafficLevelId): void { this.send({ t: 'start', map, level }); }

  ready(): void { if (this.info) this.send({ t: 'ready', run: this.info.run }); }
  /** Your car, paint and plate, for the others to see. */
  show(look: Look): void {
    this.look = look;
    this.send({ t: 'look', ...look });
  }

  /** Call this as often as you like: sends no more often than config.ts says. Standing in a menu is sent once. */
  report(state: MateState, p: Omit<Pose, 'lag'>): void {
    if (!this.info || (state === 'menu' || state === 'paused' ? state === this.last : p.t - this.lastSent < 990 / online.updatesPerSecond)) return;
    if (!this.send({ t: 'at', run: this.info.run, state, p: pack({ ...p, lag: this.lag }) })) return;
    this.last = state;
    this.lastSent = p.t;
  }
  sendCars(t: number, rows: number[][]): void {
    if (this.info) this.send({ t: 'cars', run: this.info.run, at: [Math.round(t), Math.round(this.lag)], all: rows });
  }

  /** Best guess of how far along somebody is right now, so markers glide instead of hopping. */
  static where(m: Mate, now = performance.now()): number { return m.motion.pose ? m.motion.at(now).s : 0; }

  private ping(): void { this.send({ t: 'ping', c: Math.round(performance.now()) }); }

  private send(m: object | string): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(typeof m === 'string' ? m : JSON.stringify(m));
    return true;
  }

  /** `keep`: your place is still good, so try it again next time. 'other': another tab has it now. */
  private forget(keep: boolean | 'other' = false): void {
    clearTimeout(this.retry);
    const old = this.socket;
    this.socket = this.info = this.hello = undefined;
    this.players = [];
    this.connected = false;
    this.tries = 0;
    if (keep === 'other') sessionStorage.removeItem(KEPT);
    else if (!keep) {
      const { key } = this;
      const mine = kept(sessionStorage)?.key;
      sessionStorage.removeItem(KEPT);
      const known = kept(localStorage)?.key; // another tab may have a place of its own there
      if (known && (known === key || known === mine || !(key || mine))) localStorage.removeItem(KEPT);
    }
    this.key = this.last = '';
    old?.close();
  }

  private open(hello: () => object): void {
    this.hello = hello;
    const socket = (this.socket = new WebSocket(this.url));
    socket.onopen = () => socket.send(JSON.stringify(hello()));
    socket.onmessage = (e) => { if (socket === this.socket) this.receive(JSON.parse(String(e.data)) as FromServer); };
    socket.onclose = () => {
      if (socket !== this.socket) return; // replaced, or you left
      this.connected = false;
      if (++this.tries > (this.info ? 12 : 2)) {
        this.forget(true);
        this.events.problem('offline');
        return;
      }
      this.events.change();
      const { info, key } = this;
      const again = info ? () => ({ t: 'join', code: info.code, key, name: this.you?.name ?? '' }) : hello;
      this.retry = window.setTimeout(() => this.open(again), Math.min(8000, 400 * 2 ** this.tries));
    };
  }

  private receive(m: FromServer): void {
    if (m.t === 'wifi') { this.wifi = m.address; return; }
    if (m.t === 'error') { this.forget(m.why === 'elsewhere' ? 'other' : m.why === 'open'); this.events.problem(m.why); return; }
    const now = performance.now();
    if (m.t === 'pong') {
      this.trips = [...this.trips.slice(-7), (now - m.c) / 2];
      this.lag = Math.min(500, Math.min(...this.trips));
      return;
    }
    if (m.t === 'at') {
      for (const [id, run, state, row] of m.all) {
        const p = this.players.find((q) => q.id === id);
        if (!p || id === this.info?.you || run !== this.info?.run) continue; // still on the previous drive
        const before = p.state;
        p.state = state === 'menu' ? undefined : state;
        p.motion.set(unpack(row), this.lag, now);
        if (state === 'arrived' && before && before !== 'arrived') this.events.arrived(p);
        if (p.state !== before) this.events.change();
      }
      return;
    }
    if (m.t === 'cars') {
      const p = this.players.find((q) => q.id === m.id);
      if (!p || m.run !== this.info?.run) return;
      this.events.cars(p, p.motion.clock.age(m.at[0], m.at[1] + this.lag, now), m.all);
      return;
    }
    if (m.t === 'go') {
      if (m.run !== this.info?.run) return;
      const wait = Math.max(0, m.in - this.lag);
      if (this.info.began === Infinity) { this.info.began = now + wait; this.events.change(); }
      this.events.go(wait);
      return;
    }
    if (m.t === 'start') { if (this.info) this.events.start(this.info); return; }

    const first = !this.info;
    const before = this.players;
    const sameRun = this.info?.run === m.run;
    this.info = { code: m.code, host: m.host, you: m.you, map: m.map, level: m.level, seed: m.seed, run: m.run, phase: m.phase, next: m.next, began: m.since === null ? Infinity : now - m.since };
    this.players = m.players.map((p) => {
      const old = sameRun ? before.find((q) => q.id === p.id) : undefined;
      return { ...p, color: online.colors[p.slot], state: old?.state, motion: old?.motion ?? new Motion() };
    });
    const back = !this.connected;
    this.connected = true;
    this.tries = 0;
    this.last = ''; // tell a new or returned player where you are
    this.key = m.key;
    for (const store of [sessionStorage, localStorage]) store.setItem(KEPT, JSON.stringify({ code: m.code, key: m.key }));
    if (!first) {
      for (const p of this.players) if (!before.some((q) => q.id === p.id)) this.events.joined(p);
      for (const p of before) if (!this.players.some((q) => q.id === p.id)) this.events.left(p);
    }
    if (back) {
      this.trips = [];
      for (let i = 0; i < 4; i++) setTimeout(() => this.ping(), i * 150);
      if (this.look) this.show(this.look);
    }
    this.events.change();
  }
}
