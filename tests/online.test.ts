import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { online, trafficLevels } from '../src/config';
import { Motion, type Pose } from '../src/online/motion';
import { MAPS } from '../src/sim/maps';
// @ts-expect-error the server is plain JavaScript
import { cleanName, Sessions } from '../server/sessions.mjs';
// @ts-expect-error the server is plain JavaScript
import { ROADS as maps } from '../server/online.mjs';
// @ts-expect-error the server is plain JavaScript
import { startServer } from '../server/index.mjs';

type Any = any;
const pose = (s: number) => [1000, 20, s, 1.8, 30, 0, 0, 0, 0, 0, 0, 0, 0];
const levels = Object.keys(trafficLevels);

describe('sessions', () => {
  let clock = 1000;
  const setup = () => {
    const sent: { to: Any; m: Any }[] = [];
    const s: Any = new Sessions(online, maps, levels, (to: Any, m: Any) => sent.push({ to, m }), () => clock);
    const about = (link: Any) => sent.filter((q) => q.to === link && q.m.t === 'session').at(-1)?.m;
    const enter = (m: Any) => { const link: Any = {}; s.receive(link, m); return link; };
    return { s, sent, about, enter };
  };

  it('uses the same road names as the game', () => expect(maps).toEqual(MAPS.map((m) => m.id)));

  it('gives everybody their own colour and name, and turns the next one away when full', () => {
    const { s, sent, about, enter } = setup();
    const host = enter({ t: 'create', name: 'Ali', map: 'motorway', level: 'normal' });
    const { code } = about(host);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    for (let i = 1; i < online.colors.length; i++) enter({ t: 'join', code: code.toLowerCase(), name: 'Ali' });
    const { players } = about(host);
    expect(new Set(players.map((p: Any) => p.slot)).size).toBe(online.colors.length);
    expect(new Set(players.map((p: Any) => p.name)).size).toBe(online.colors.length);
    expect(Math.max(...players.map((p: Any) => p.slot))).toBeLessThan(online.colors.length);
    const late = enter({ t: 'join', code });
    expect(sent.at(-1)).toEqual({ to: late, m: { t: 'error', why: 'full' } });
    expect(s.all.get(code).players).toHaveLength(online.colors.length);
  });

  it('lets only the host start, for everybody, with the same road and seed', () => {
    const { s, sent, about, enter } = setup();
    const host = enter({ t: 'create', name: 'A', map: 'motorway', level: 'calm' });
    const guest = enter({ t: 'join', code: about(host).code, name: 'B' });
    s.receive(guest, { t: 'start', map: 'motorway', level: 'chaos' });
    expect(about(host).run).toBe(0);
    s.receive(host, { t: 'start', map: 'gt-road', level: 'chaos' });
    expect(about(guest)).toMatchObject({ run: 1, map: 'gt-road', level: 'chaos', seed: about(host).seed });
    expect(sent.filter((q) => q.m.t === 'start').map((q) => q.to)).toEqual([host, guest]);
  });

  it('keeps your place while the signal is gone, hands over the wheel, and tidies up afterwards', () => {
    const { s, about, enter } = setup();
    const host = enter({ t: 'create', name: 'A' });
    const guest = enter({ t: 'join', code: about(host).code, name: 'B' });
    const { code, key, you } = about(host);
    s.drop(host);
    expect(about(guest).host).toBe(about(guest).you);
    expect(about(guest).players[0].away).toBe(true);
    clock += (online.keepSeconds - 5) * 1000;
    s.tick();
    const again = enter({ t: 'join', code, key });
    expect(about(again).you).toBe(you);
    s.drop(again);
    clock += (online.keepSeconds + 5) * 1000;
    s.tick();
    expect(about(guest).players).toHaveLength(1);
    s.receive(guest, { t: 'leave' });
    expect(s.all.size).toBe(0);
  });

  it('starts everybody at the same moment once they have all loaded, but does not wait for ever', () => {
    const { s, sent, about, enter } = setup();
    const host = enter({ t: 'create', name: 'A' });
    const guest = enter({ t: 'join', code: about(host).code, name: 'B' });
    const gone = () => sent.filter((q) => q.m.t === 'go');
    s.receive(host, { t: 'start' });
    s.receive(host, { t: 'ready', run: 1 });
    s.tick();
    expect(gone()).toHaveLength(0);
    s.receive(guest, { t: 'ready', run: 1 });
    expect(gone().map((q) => q.to)).toEqual([host, guest]);
    expect(gone()[0].m.in).toBeGreaterThanOrEqual(online.countdown * 1000);
    clock += 60000;
    const late = enter({ t: 'join', code: about(host).code });
    s.receive(late, { t: 'ready', run: 1 });
    expect(gone().at(-1)).toEqual({ to: late, m: { t: 'go', run: 1, in: 0 } });
    s.receive(host, { t: 'start' });
    clock += (online.waitForPlayers + 1) * 1000;
    s.tick();
    expect(gone().at(-1)!.m.run).toBe(2);
  });

  it('shares traffic only with players close enough to see it', () => {
    const { s, sent, about, enter } = setup();
    const [a, b, c] = [enter({ t: 'create', name: 'A' }), 0, 0].map((l, i) => l || enter({ t: 'join', code: about(sent[0].to).code, name: `P${i}` }));
    s.receive(a, { t: 'start' });
    [a, b, c].forEach((l, i) => s.receive(l, { t: 'at', run: 1, state: 'driving', p: pose([100, 400, 9000][i]) }));
    const row = [5, 1, 0.5, 1, 120, 0, 0, 25, 28, 0];
    s.receive(a, { t: 'cars', run: 1, at: [1000, 20], all: [row] });
    s.receive(a, { t: 'cars', run: 1, at: [1000, 20], all: [[1, 2]] });
    expect(sent.filter((q) => q.m.t === 'cars')).toEqual([{ to: b, m: { t: 'cars', id: about(a).you, run: 1, at: [1000, 20], all: [row] } }]);
  });

  it('survives nonsense', () => {
    const { s, sent, about, enter } = setup();
    const link = enter({ t: 'create', name: '\u0000 \n‮ <b>Ali</b>   and a very long name', map: 'moon', level: 7 });
    expect(about(link)).toMatchObject({ map: maps[0], level: levels[0] });
    expect([...about(link).players[0].name].length).toBeLessThanOrEqual(online.nameLetters);
    for (const m of [null, 5, 'x', [], {}, { t: 'at' }, { t: 'at', state: 'driving', run: 0, p: ['far'] }, { t: 'at', state: {}, run: 0, p: pose(1) }, { t: 'at', state: 'driving', run: 9, p: pose(1) }, { t: 'cars', run: 0, at: [1, 1], all: 'x' }, { t: 'look', car: {}, paint: 5, plate: null }, { t: 'ready', run: 1 }, { t: 'ping', c: 'x' }, { t: '__proto__' }]) s.receive(link, m);
    s.tick();
    expect(sent.at(-1)!.m).toEqual({ t: 'at', all: [] });
    expect(about(link).players[0].look).toEqual({ car: '', paint: '#f2f2ee', style: '', plate: '' });
    expect(cleanName(' حیدر \t خان ', 14)).toBe('حیدر خان');
  });
});

describe('where a friend is right now', () => {
  /** A car whose messages arrive late and unevenly. Returns how far off the drawn position is, and the biggest jump. */
  const follow = (delay: (i: number) => number, speed: (t: number) => number) => {
    const motion = new Motion();
    const post: { at: number; pose: Pose }[] = [];
    let [s, worst, jump, shown, i] = [0, 0, 0, 0, 0];
    for (let ms = 0; ms < 20000; ms += 1000 / 60) {
      const v = speed(ms / 1000);
      s += v / 60;
      if (i++ % 4 === 0) post.push({ at: ms + delay(i), pose: { t: ms + 777000, lag: 40, s, x: 0, v, a: (speed(ms / 1000 + 0.05) - v) / 0.05, vx: 0, turn: 0, tilt: 0, lean: 0, pitch: 0, steer: 0, bits: 0 } });
      post.sort((a, b) => a.at - b.at);
      while (post.length && post[0].at <= ms) motion.set(post.shift()!.pose, 40, ms);
      if (ms < 1500) continue;
      const now = motion.at(ms).s;
      worst = Math.max(worst, Math.abs(now - s));
      if (shown) jump = Math.max(jump, Math.abs(now - shown - v / 60));
      shown = now;
    }
    return { worst, jump };
  };
  it('is where they really are, not where they were when they sent it', () => {
    const r = follow(() => 80, () => 50);
    expect(r.worst).toBeLessThan(0.3); // one picture late at 180 km/h is 0.8 m
  });
  it('stays smooth when messages arrive unevenly and they speed up and brake', () => {
    const r = follow((i) => 80 + ((i * 37) % 60), (t) => 40 + 15 * Math.sin(t));
    expect(r.worst).toBeLessThan(1);
    expect(r.jump).toBeLessThan(0.12);
  });
  it('gives up after a while without news', () => {
    const motion = new Motion();
    motion.set({ t: 0, lag: 0, s: 100, x: 0, v: 40, a: 0, vx: 0, turn: 0, tilt: 0, lean: 0, pitch: 0, steer: 0, bits: 0 }, 0, 500);
    expect(motion.fresh(900)).toBe(true);
    expect(motion.fresh(3000)).toBe(false);
    expect(motion.at(60000).s).toBeLessThan(160);
  });
});

describe('the real server', () => {
  let server: Any;
  let base = '';
  beforeAll(async () => { server = await startServer(0); base = `localhost:${server.port}`; });
  afterAll(() => { server.online.close(); server.http.close(); });

  const connect = async () => {
    const ws = new WebSocket(`ws://${base}/online`);
    const got: Any[] = [];
    ws.onmessage = (e) => got.push(JSON.parse(String(e.data)));
    await new Promise((done) => { ws.onopen = done; });
    const wait = async (test: (m: Any) => boolean) => {
      for (let i = 0; i < 200; i++) { const m = got.filter(test).at(-1); if (m) return m; await new Promise((r) => setTimeout(r, 10)); }
      throw new Error(`no answer; got ${JSON.stringify(got)}`);
    };
    return { ws, wait, say: (m: object | string) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  };

  it('passes positions between two players', async () => {
    const [a, b] = [await connect(), await connect()];
    a.say({ t: 'create', name: 'Ali', map: 'motorway', level: 'normal' });
    const { code } = await a.wait((m) => m.t === 'session');
    b.say({ t: 'join', code, name: 'Sara' });
    const mine = await b.wait((m) => m.t === 'session');
    a.say({ t: 'start', map: 'motorway', level: 'normal' });
    await b.wait((m) => m.t === 'start');
    b.say('not json');
    b.say({ t: 'at', run: 1, state: 'driving', p: pose(1234.5) });
    const { all } = await a.wait((m) => m.t === 'at' && m.all.some((p: Any) => p[0] === mine.you));
    expect(all.find((p: Any) => p[0] === mine.you)).toEqual([mine.you, 1, 'driving', pose(1234.5)]);
    b.ws.close();
    await a.wait((m) => m.t === 'session' && m.players[1]?.away);
    a.ws.close();
  });

  it('never hands out files from outside the game, or the ones that may not be shared', async () => {
    expect(await (await fetch(`http://${base}/health`)).text()).toBe('ok');
    for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e%2fsrc%2fconfig.ts', '/models/cars/audiA6.glb', '/models//cars/bike-far.glb', '/models/x%2f..%2fcars/AUDIA6-far.glb', '/%00', '/assets/']) {
      expect((await fetch(`http://${base}${path}`)).status, path).toBeGreaterThanOrEqual(400);
    }
    expect((await fetch(`http://${base}/`, { method: 'POST' })).status).toBe(405);
  });
});
