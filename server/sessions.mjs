import { randomBytes, randomInt } from 'node:crypto';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // without the ones that look alike
const STATES = ['menu', 'driving', 'paused', 'crashed', 'arrived'];

/** A name anybody typed: no control signs, single spaces, not too long. */
export const cleanName = (text, most) => [...String(text ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, most).join('').trim();
const number = (v, low, high) => (Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : low);
const numbers = (a, length) => Array.isArray(a) && a.length === length && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e13);
const SHARE = 1500; // metres: beyond this, nobody needs to know about your traffic
const POSE = 13, ROW = 10; // how many numbers describe a car, and a vehicle in traffic (see src/online/)

/** What somebody's car looks like. Only the shape of it is checked here; the game checks that the car exists. */
function cleanLook(m) {
  const word = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v) ? v : '');
  return { car: word(m.car), paint: /^#[0-9a-f]{6}$/.test(m.paint) ? m.paint : '#f2f2ee', style: word(m.style), plate: cleanName(m.plate, 16) };
}

/**
 * Who is in which session and how far along they are. Knows nothing about the network: `send(player, message)`
 * is handed in, and the clock too, so it can be tested on its own. Every player's own computer still does the
 * driving and the traffic; only positions pass through here.
 */
export class Sessions {
  all = new Map();

  /** options: see `online` in src/config.ts. maps, levels: the names that exist. */
  constructor(options, maps, levels, send, now = Date.now) {
    Object.assign(this, { options, maps, levels, send, now });
  }

  /** One message from one connection. `link` is any object that stands for that connection; its player is kept on it. */
  receive(link, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'create' || m.t === 'join') {
      this.leave(link);
      return m.t === 'create' ? this.create(link, m) : this.join(link, m);
    }
    const p = link.player;
    if (!p) return;
    const room = p.room;
    if (m.t === 'at') {
      if (!numbers(m.p, POSE) || !STATES.includes(m.state) || m.run !== room.run) return;
      p.at = [p.id, m.run, m.state, m.p];
      this.shout(room, { t: 'at', all: [p.at] }, p); // at once: every moment counts when cars are side by side
    } else if (m.t === 'cars') {
      if (m.run !== room.run || !p.at || !numbers(m.at, 2) || !Array.isArray(m.all) || m.all.length > 160 || !m.all.every((r) => numbers(r, ROW))) return;
      for (const q of room.players) {
        if (q !== p && q.link && q.at && Math.abs(q.at[3][2] - p.at[3][2]) < SHARE) this.send(q.link, { t: 'cars', id: p.id, run: m.run, at: m.at, all: m.all });
      }
    } else if (m.t === 'ping') this.send(link, { t: 'pong', c: number(m.c, 0, 1e13) });
    else if (m.t === 'look') {
      p.look = cleanLook(m);
      this.tell(room);
    } else if (m.t === 'ready' && m.run === room.run && room.run) {
      p.ready = room.run;
      if (room.waitUntil) this.begin(room);
      else this.send(link, { t: 'go', run: room.run, in: Math.max(0, room.goAt - this.now()) }); // came late
    } else if (m.t === 'name') {
      p.name = this.nameFor(room, p, m.name);
      this.tell(room);
    } else if (m.t === 'start' && room.host === p) {
      this.setUp(room, m);
      room.run++;
      room.seed = randomInt(2 ** 31);
      for (const q of room.players) q.at = null;
      room.waitUntil = this.now() + this.options.waitForPlayers * 1000;
      this.tell(room);
      this.shout(room, { t: 'start', run: room.run });
    } else if (m.t === 'leave') this.leave(link);
  }

  create(link, m) {
    if (this.all.size >= this.options.mostSessions) return this.send(link, { t: 'error', why: 'busy' });
    let code;
    do code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.all.has(code));
    const room = { code, players: [], host: null, map: this.maps[0], level: this.levels[0], seed: 0, run: 0, moved: false, waitUntil: 0, goAt: 0 };
    this.setUp(room, m);
    this.all.set(code, room);
    this.enter(link, room, m.name);
  }

  setUp(room, m) {
    if (this.maps.includes(m.map)) room.map = m.map;
    if (this.levels.includes(m.level)) room.level = m.level;
  }

  join(link, m) {
    const room = this.all.get(String(m.code ?? '').toUpperCase());
    if (!room) return this.send(link, { t: 'error', why: 'gone' });
    const back = typeof m.key === 'string' && room.players.find((p) => p.key === m.key);
    if (back) { // the connection dropped, or the page was reloaded
      const old = back.link;
      back.link = link;
      back.awaySince = 0;
      link.player = back;
      if (old && old !== link) { old.player = null; this.send(old, { t: 'error', why: 'elsewhere' }); }
      return this.tell(room);
    }
    if (room.players.length >= this.options.colors.length) return this.send(link, { t: 'error', why: 'full' });
    this.enter(link, room, m.name);
  }

  enter(link, room, name) {
    let slot = 0; // decides the colour: always the first one nobody has
    while (room.players.some((p) => p.slot === slot)) slot++;
    const p = { id: randomBytes(4).toString('hex'), key: randomBytes(12).toString('hex'), slot, room, link, at: null, awaySince: 0, name: '', look: cleanLook({}), ready: 0 };
    p.name = this.nameFor(room, p, name);
    room.players.push(p);
    room.host ??= p;
    link.player = p;
    this.tell(room);
  }

  /** Starts the countdown once everybody's game has loaded, or the wait has been long enough. */
  begin(room) {
    if (this.now() < room.waitUntil && room.players.some((p) => p.link && p.ready !== room.run)) return;
    room.waitUntil = 0;
    const wait = this.options.countdown * 1000 + 400;
    room.goAt = this.now() + wait;
    this.shout(room, { t: 'go', run: room.run, in: wait });
  }

  nameFor(room, p, wanted) {
    const base = cleanName(wanted, this.options.nameLetters) || `Player ${p.slot + 1}`;
    let name = base;
    for (let n = 2; room.players.some((q) => q !== p && q.name === name); n++) name = `${base} ${n}`;
    return name;
  }

  /** The connection is gone. The place is kept for a while, in case it was only a bad signal. */
  drop(link) {
    const p = link.player;
    if (!p) return;
    link.player = null;
    p.link = null;
    p.awaySince = this.now();
    this.pickHost(p.room);
    this.tell(p.room);
  }

  leave(link) {
    if (!link.player) return;
    const p = link.player;
    link.player = null;
    this.remove(p);
  }

  remove(p) {
    const { room } = p;
    room.players.splice(room.players.indexOf(p), 1);
    if (!room.players.length) return void this.all.delete(room.code);
    if (room.host === p) room.host = null;
    this.pickHost(room);
    this.tell(room);
  }

  /** Somebody who is really there must be able to start the drive. */
  pickHost(room) {
    if (room.host?.link) return;
    room.host = room.players.find((p) => p.link) ?? room.host ?? room.players[0];
  }

  /** Call this a few times a second: starts drives, tells new players where everybody is, and lets go of those who never came back. */
  tick() {
    const limit = this.now() - this.options.keepSeconds * 1000;
    for (const room of this.all.values()) {
      for (const p of room.players.filter((q) => q.awaySince && q.awaySince < limit)) this.remove(p);
      if (room.waitUntil) this.begin(room);
      if (!room.moved) continue;
      room.moved = false;
      this.shout(room, { t: 'at', all: room.players.filter((p) => p.at).map((p) => p.at) });
    }
  }

  tell(room) {
    const about = {
      t: 'session', code: room.code, host: room.host.id, map: room.map, level: room.level, seed: room.seed, run: room.run,
      players: room.players.map((p) => ({ id: p.id, slot: p.slot, name: p.name, away: !p.link, look: p.look })),
    };
    for (const p of room.players) if (p.link) this.send(p.link, { ...about, you: p.id, key: p.key });
    room.moved = true;
  }

  shout(room, message, except) {
    for (const p of room.players) if (p.link && p !== except) this.send(p.link, message);
  }
}
