import { online, trafficLevels } from '../config';
import { type Mate, type Problem, Session } from '../online/session';
import { carOf } from '../render/friends';
import type { RoadMap } from '../sim/maps';
import { trafficLevel } from './trafficPicker';

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};
const PROBLEMS: Record<Problem, string> = {
  gone: 'That session has ended. Start a new one, or ask for a new link.',
  closed: 'The leader closed the session.',
  open: 'Your session is still open in another tab.',
  full: `That session is full (${online.colors.length} players).`,
  busy: 'The server is full right now. Try again later.',
  elsewhere: 'You opened this session in another tab, so it stopped here.',
  offline: 'The co-op server cannot be reached. Check your connection and try again.',
};
export const initial = (m: Mate) => ([...m.name][0] ?? '?').toUpperCase();
export const myName = () => localStorage.getItem('name') ?? '';
const km = (s: number) => `${(Math.max(0, s) / 1000).toFixed(1)} km`;
const clock = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const nth = (n: number) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
/** On the road in the race that is going on, so you can start beside them */
export const driving = (m: Mate) => !m.away && (m.state === 'driving' || m.state === 'crashed' || m.state === 'paused');

export interface RoomActions {
  /** Joins the race that is on: beside this player, or from the start line */
  go(beside?: string): void;
  /** The leader starts a new race */
  start(map: string): void;
  /** Called whenever the room appears or goes away */
  shown(on: boolean): void;
}

/**
 * The party room: takes the place of the road choice on the menu while you play with friends. First your name, then
 * everybody's status, the car choice next to it, and one button to set off.
 */
export class RoomView {
  /** On the ordinary menu */
  readonly button = make('button', 'party-open');
  private naming?: { code?: string; rename?: boolean };
  private problem = '';
  private quiet = '';
  private beside: string | null | undefined; // null = from the start line, undefined = not chosen yet
  private choice: string | null = null; // the same, or whoever leads as long as you have not chosen
  private planning = false; // the leader is picking a new race while one is still going on
  private closing = false;
  private drawn = '';
  private live: (() => void)[] = [];

  constructor(private session: Session, private root: HTMLElement, private roads: RoadMap[], private levels: HTMLElement, private act: RoomActions) {
    this.button.onclick = () => { this.quiet = ''; this.askName(); };
    root.addEventListener('keydown', (e) => { if (e.target instanceof HTMLInputElement) e.stopPropagation(); }); // typing must not steer
    setInterval(() => { if (!root.hidden && root.offsetParent) this.live.forEach((f) => f()); }, 400);
    this.show();
  }

  askName(code?: string): void { this.naming = { code }; this.problem = ''; this.show(); root(this.root); }

  /** `quiet`: only a line on the ordinary menu, for something the player did not ask for just now. */
  fail(why: Problem, quiet = false): void {
    if (quiet) this.quiet = why === 'gone' ? 'Your last session has ended. Start a new one.' : PROBLEMS[why];
    else this.problem = PROBLEMS[why];
    this.show();
  }

  private road(id: string): RoadMap { return this.roads.find((m) => m.id === id) ?? this.roads[0]; }

  /** Rebuilds the room, but only when something in it is different, so that buttons stay put under your finger. */
  show(): void {
    const { session } = this;
    const { info } = session;
    const mode = this.naming && (!info || this.naming.rename) ? 'name' : info ? 'room' : session.busy ? 'busy' : this.problem ? 'problem' : '';
    if (info && this.naming && !this.naming.rename) this.naming = undefined;
    if (!info) { this.planning = this.closing = false; this.beside = undefined; }
    else {
      this.problem = this.quiet = '';
      if (info.phase === 'lobby') { this.planning = false; this.beside = undefined; }
      if (session.host && info.phase === 'lobby' && info.next.level !== trafficLevel) session.plan(info.next.map, trafficLevel);
      if (this.beside && !session.mates.some((m) => m.id === this.beside && driving(m))) this.beside = undefined;
    }
    const now = JSON.stringify([mode, this.problem, this.quiet, String(this.beside), this.planning, this.closing, session.connected, session.wifi, info && { ...info, began: isFinite(info.began) },
      session.players.map(({ motion: _, ...p }) => p)]);
    if (now === this.drawn) return;
    this.drawn = now;

    this.button.innerHTML = '';
    this.button.append(make('strong', '', 'Play with friends'), make('small', '', this.quiet || 'Open a party room and share the link.'));
    const { root } = this;
    const focus = (root.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.k) || '';
    const { scrollTop } = root;
    root.innerHTML = '';
    this.live = [];
    root.hidden = !mode;
    this.act.shown(!!mode);
    if (mode === 'name') this.name();
    else if (mode === 'busy') this.message('Connecting', 'Looking for your party room.', ['Back to menu', () => { session.leave(); this.back(); }]);
    else if (mode === 'problem') this.message('Play with friends', this.problem, ['Open a new party room', () => this.askName()], ['Back to menu', () => this.back()]);
    else if (mode === 'room') this.room();
    this.live.forEach((f) => f());
    root.scrollTop = scrollTop;
    if (focus) root.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  private back(): void {
    this.naming = undefined;
    this.problem = '';
    history.replaceState(null, '', location.pathname);
    this.show();
  }

  private press(text: string, act: () => void, className = '', key = text): HTMLButtonElement {
    const b = make('button', className, text);
    b.type = 'button';
    b.dataset.k = key;
    b.onclick = act;
    return b;
  }

  private message(title: string, text: string, ...buttons: [string, () => void][]): void {
    this.root.append(make('h2', '', title), make('p', '', text), ...buttons.map(([t, f], i) => this.press(t, f, i || buttons.length === 1 ? 'plain' : 'go')));
  }

  // ---- step 1: who are you? ----
  private name(): void {
    const { session, naming } = this;
    const form = make('form');
    const input = make('input');
    input.maxLength = online.nameLetters;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.enterKeyHint = 'go';
    input.required = true;
    input.value = (naming!.rename && session.you?.name) || myName();
    const label = make('label', '', 'Your name');
    label.append(input);
    const next = make('button', 'go', naming!.rename ? 'Save name' : naming!.code ? 'Join the party' : 'Open party room');
    form.onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) return void input.focus();
      localStorage.setItem('name', name);
      const { code, rename } = naming!;
      this.naming = undefined;
      if (rename) session.rename(name);
      else if (code) session.join(code, name);
      else session.create(name, this.roads[0].id, trafficLevel);
      this.show();
    };
    form.append(make('h2', '', naming!.rename ? 'Change your name' : naming!.code ? 'You are invited to a party' : 'Play with friends'),
      make('p', '', 'This is what the others see above your car.'), label, next,
      this.press(naming!.rename ? 'Cancel' : 'Back to menu', () => { if (naming!.rename) { this.naming = undefined; this.show(); } else this.back(); }, 'plain'));
    this.root.append(form);
  }

  // ---- step 2: the room ----
  private room(): void {
    const { session, root, live } = this;
    const info = session.info!;
    const race = info.phase === 'race';
    const leader = session.players.find((p) => p.id === info.host);
    const picking = session.host && (!race || this.planning);
    const joining = race && !this.planning;
    const onRoad = session.mates.filter(driving);
    const moment = performance.now();
    this.choice = this.beside !== undefined ? this.beside : onRoad.length ? onRoad.reduce((a, b) => (Session.where(b, moment) > Session.where(a, moment) ? b : a)).id : null;

    const status = make('p', 'status');
    status.role = 'status';
    root.append(make('h2', '', 'Party room'), status);
    const planned = `${this.road(info.next.map).name}, ${trafficLevels[info.next.level]?.name.toLowerCase()} traffic`;
    if (!session.connected) status.textContent = 'Connection lost. Trying to get back in.';
    else if (picking) status.textContent = race ? 'Pick the road for a new race.' : 'Pick the road and traffic, then start.';
    else if (!race) status.textContent = session.you?.ready ? `Waiting for ${leader?.name} to start` : `${leader?.name} is choosing the road`;
    else live.push(() => {
      const now = performance.now();
      const ahead = session.players.filter(driving).sort((a, b) => Session.where(b, now) - Session.where(a, now))[0];
      set(status, now < info.began ? `The race on ${this.road(info.map).name} is about to start` : `Race on: ${this.road(info.map).name}, ${clock(now - info.began)}${ahead ? `. ${ahead.name} leads at ${km(Session.where(ahead, now))}` : ''}`);
    });

    if (picking) {
      const roads = make('div', 'roads');
      for (const m of this.roads) {
        const b = this.press(m.name, () => session.plan(m.id, trafficLevel), '', `road-${m.id}`);
        b.ariaPressed = String(m.id === info.next.map);
        roads.append(b);
      }
      root.append(roads, this.levels);
    } else if (!race) root.append(make('p', 'planned', `So far: ${planned}`));

    if (race) root.append(this.track(info.map));
    root.append(this.players(joining));

    if (picking) {
      const others = session.mates.filter((m) => !m.away);
      const ready = others.filter((m) => m.ready).length;
      root.append(this.press(race ? 'Start new race' : 'Start race', () => { this.planning = false; this.act.start(info.next.map); }, 'go', 'go'));
      if (race) root.append(make('p', 'hint', 'Everybody on the road moves to the new race.'), this.press('Back to the race that is on', () => { this.planning = false; this.show(); }, 'plain'));
      else if (others.length) root.append(make('p', 'hint', `${ready} of ${others.length} ready. Anybody who is not can join once you are driving.`));
    } else if (race) {
      const friend = onRoad.find((m) => m.id === this.choice);
      root.append(this.press(friend ? `Go, beside ${friend.name}` : 'Go, from the start', () => this.act.go(friend?.id), 'go', 'go'));
      if (session.host) root.append(this.press('Start a new race instead', () => { this.planning = true; this.show(); }, 'plain'));
    } else if (session.you?.ready) root.append(this.press('Not ready yet', () => session.want(false), 'go waiting', 'go'));
    else root.append(this.press('Ready to go', () => session.want(true), 'go', 'go'), make('p', 'hint', `Choose your car first. You set off when ${leader?.name} starts.`));

    root.append(this.invite(), this.exits());
  }

  /** Everybody, and what they are doing. While a race is on you pick here who to start beside. */
  private players(joining: boolean): HTMLElement {
    const { session, live } = this;
    const info = session.info!;
    const ul = make('ul', 'players');
    const option = (li: HTMLElement, id: string | null, content: Node[]) => {
      const b = this.press('', () => { this.beside = id; this.show(); }, 'spot', `spot-${id}`);
      b.role = 'radio';
      b.ariaChecked = String(this.choice === id);
      b.append(...content);
      li.append(b);
    };
    if (joining) {
      ul.role = 'radiogroup';
      ul.ariaLabel = 'Where do you want to start?';
      ul.append(make('li', 'ask', 'Where do you want to start?'));
      const li = make('li');
      const words = make('span', 'who');
      words.append(make('b', '', 'From the start'), make('small', '', '0 km'));
      option(li, null, [make('i', 'flag', '0'), words]);
      ul.append(li);
    }
    const order = [...session.players].sort((a, b) => Number(joining && driving(b)) - Number(joining && driving(a)));
    for (const p of order) {
      const li = make('li');
      const dot = make('i', '', initial(p));
      dot.style.background = p.color;
      const words = make('span', 'who');
      const doing = make('small');
      const tags = [p.id === info.you && 'you', p.id === info.host && 'leader'].filter(Boolean).join(', ');
      const name = make('b', '', p.name);
      if (tags) name.append(make('em', '', ` ${tags}`));
      words.append(name, doing);
      const car = p.look.car ? carOf(p.look).tune.name : '';
      live.push(() => set(doing, [this.doing(p), car].filter(Boolean).join(', ')));
      if (joining && p.id !== info.you && driving(p)) option(li, p.id, [dot, words]);
      else li.append(dot, words);
      li.classList.toggle('ready', p.ready);
      li.classList.toggle('away', p.away);
      ul.append(li);
    }
    return ul;
  }

  private doing(p: Mate): string {
    const info = this.session.info!;
    const at = km(Session.where(p));
    if (p.away) return 'Not connected';
    if (p.place) return `Finished ${nth(p.place)}`;
    if (p.id !== info.you) {
      if (p.state === 'driving') return performance.now() < info.began ? 'On the start line' : `${at}, ${Math.round((p.motion.pose?.v ?? 0) * 3.6)} km/h`;
      if (p.state === 'crashed') return `Crashed at ${at}`;
      if (p.state === 'paused') return `Paused at ${at}`;
    }
    if (info.phase === 'lobby' && p.ready) return 'Ready';
    return info.phase === 'lobby' && p.id === info.host ? 'Choosing the road' : 'Choosing a car';
  }

  /** The road as a line, with a dot for everybody on it. */
  private track(id: string): HTMLElement {
    const { session } = this;
    const road = this.road(id);
    const box = make('div', 'track');
    const line = make('div', 'line');
    const end = make('span');
    box.append(make('span', '', road.length ? 'Lahore' : 'Start'), line, end);
    const dots = session.mates.map((p) => {
      const dot = make('em', 'mate', initial(p));
      dot.style.background = p.color;
      dot.title = p.name;
      line.append(dot);
      return dot;
    });
    this.live.push(() => {
      const now = performance.now();
      const far = session.mates.map((m) => Session.where(m, now));
      const length = road.length ?? Math.max(1, Math.ceil(Math.max(0, ...far) / 4750)) * 5000;
      set(end, road.length ? 'Islamabad' : `${length / 1000} km`);
      session.mates.forEach((m, i) => { if (dots[i]) { dots[i].hidden = !driving(m) && m.state !== 'arrived'; dots[i].style.left = `${Math.min(100, Math.max(0, far[i] / length * 100)).toFixed(1)}%`; } });
    });
    return box;
  }

  private invite(): HTMLElement {
    const { session } = this;
    const here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && session.wifi ? session.wifi : location.origin;
    const url = `${here}${location.pathname}?join=${session.info!.code}`;
    const box = make('div', 'share');
    const text = make('input');
    text.readOnly = true;
    text.value = url;
    text.dataset.k = 'link';
    text.onfocus = () => text.select();
    const label = make('label', '', `Invite friends (${session.players.filter((p) => !p.away).length} of ${online.colors.length} here)`);
    label.append(text);
    const copy = this.press('Copy link', async () => {
      try { await navigator.clipboard.writeText(url); } catch { text.focus(); document.execCommand('copy'); } // plain http on Wi-Fi has no clipboard
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy link'; }, 1500);
    });
    box.append(label, copy);
    if (typeof navigator.share === 'function') box.append(this.press('Share', () => void navigator.share({ title: 'Pakistan Traffic Racer', text: 'Drive with me', url }).catch(() => undefined)));
    const reach = new URL(url).hostname;
    if (/^(localhost|127\.|\[::1\])/.test(reach)) box.append(make('p', 'hint', 'This link only opens on this computer. See "Playing with friends" in the README for one that works anywhere.'));
    else if (/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(reach)) box.append(make('p', 'hint', 'This link works for people on the same Wi-Fi as you.'));
    return box;
  }

  private exits(): HTMLElement {
    const { session } = this;
    const box = make('div', 'exits');
    const next = session.mates.find((m) => !m.away);
    if (this.closing) {
      box.append(make('p', 'hint', `Close it for everybody, or let ${next?.name} lead?`),
        this.press('Close for everybody', () => { session.close(); this.back(); }, 'plain'),
        this.press('Only I leave', () => { session.leave(); this.back(); }, 'plain'),
        this.press('Cancel', () => { this.closing = false; this.show(); }, 'plain'));
      return box;
    }
    box.append(this.press('Change name', () => { this.naming = { rename: true }; this.show(); root(this.root); }, 'plain'));
    if (session.host) box.append(this.press('Close session', () => { if (next) { this.closing = true; this.show(); } else { session.close(); this.back(); } }, 'plain'));
    else box.append(this.press('Leave session', () => { session.leave(); this.back(); }, 'plain'));
    return box;
  }
}
const set = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
/** Puts the cursor in the name field. */
const root = (e: HTMLElement) => { const i = e.querySelector('input'); i?.focus(); i?.select(); };
