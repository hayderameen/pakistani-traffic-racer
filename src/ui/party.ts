import { online } from '../config';
import type { Game } from '../sim/game';
import type { RoadMap } from '../sim/maps';
import { type Mate, type Problem, Session } from '../online/session';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};
const PROBLEMS: Record<Problem, string> = {
  gone: 'That session has ended. Start a new one, or ask for a new link.',
  full: `That session is full (${online.colors.length} players).`,
  busy: 'The server is full right now. Try again later.',
  elsewhere: 'You opened this session in another tab, so it stopped here.',
  offline: 'The co-op server cannot be reached. Check your connection and try again.',
};
export const initial = (m: Mate) => ([...m.name][0] ?? '?').toUpperCase();
export const gapText = (metres: number) => {
  const d = Math.abs(metres);
  const step = d < 95 ? 5 : 10;
  return d < 5 ? 'beside you' : `${metres > 0 ? '+' : '−'}${d < 950 ? `${Math.round(d / step) * step} m` : `${(d / 1000).toFixed(1)} km`}`;
};

export const myName = () => localStorage.getItem('name') ?? '';

/** The co-op button and window on the menu, plus the list of players and their dots on the route line while driving. */
export class PartyView {
  readonly button = make('button', 'party-open');
  /** For everybody in a session where a drive is under way */
  readonly drive = make('button', 'party-drive');
  private note = make('p', 'note');
  private body = make('div');
  private list = make('div', 'party-list');
  private rows = new Map<string, { row: HTMLElement; gap: HTMLElement; dot: HTMLElement }>();
  private problem = '';
  private gameName: HTMLInputElement;

  constructor(
    private session: Session, private dialog: HTMLDialogElement, private maps: HTMLElement, hud: HTMLElement, private route: HTMLElement,
    private roads: RoadMap[], private act: { create(): void; drive(): void },
  ) {
    this.button.onclick = () => { if (!session.info && !session.busy) act.create(); this.show(); dialog.showModal(); };
    this.drive.onclick = () => act.drive();
    this.gameName = make('input');
    this.gameName.maxLength = online.nameLetters;
    this.gameName.autocomplete = 'off';
    this.gameName.spellcheck = false;
    this.gameName.enterKeyHint = 'done';
    this.gameName.placeholder = 'Your name';
    this.gameName.value = myName();
    const keep = () => {
      const name = this.gameName.value.trim();
      if (!name || name === session.you?.name) return;
      localStorage.setItem('name', name);
      session.rename(name);
    };
    this.gameName.onchange = keep;
    const label = make('label', '', 'Your name');
    label.append(this.gameName);
    const done = make('button', 'done', 'Done');
    done.type = 'button';
    done.onclick = () => { keep(); dialog.close(); };
    dialog.append(make('h2', '', 'Play with friends'), this.note, this.body, label, done);
    dialog.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing must not steer or restart
      if (e.key === 'Enter' && e.target === this.gameName) done.click();
    });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    hud.append(this.list);
    this.show();
  }

  fail(why: Problem, open: boolean): void {
    this.problem = PROBLEMS[why];
    this.show();
    if (open && !this.dialog.open && !document.querySelector('dialog[open]')) this.dialog.showModal();
  }
  clearProblem(): void { this.problem = ''; }
  close(): void { this.dialog.close(); }

  private link(): string {
    const { session } = this;
    const here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && session.wifi ? session.wifi : location.origin;
    return `${here}${location.pathname}?join=${session.info!.code}`;
  }

  /** Rebuilds the menu parts. Called when something about the session changes, not while driving along. */
  show(): void {
    const { session, body } = this;
    const { info } = session;
    const count = session.players.length;
    this.button.innerHTML = '';
    this.button.append(make('strong', '', info ? `Co-op: ${count} ${count === 1 ? 'player' : 'players'}` : session.busy ? 'Connecting' : 'Play with friends'),
      make('small', '', info ? 'Invite more, or see who is here.' : 'Start a co-op session and share the link.'));
    this.maps.classList.toggle('guest', !!info && !session.host);
    this.maps.classList.toggle('online', !!info);
    const road = this.roads.find((m) => m.id === info?.map);
    this.drive.hidden = !info || (!info.run && session.host);
    this.drive.disabled = !info?.run;
    const host = session.players.find((p) => p.id === info?.host);
    this.drive.innerHTML = '';
    this.drive.append(make('strong', '', info?.run ? `Join the drive: ${road?.name}` : 'Waiting for the start'),
      make('small', '', info?.run ? 'Your friends are on this road.' : `${host?.name} picks the road, then you all start together.`));

    this.note.hidden = !(this.note.textContent = this.problem || (session.busy ? 'Connecting to the co-op server.' : info && !session.connected ? 'Connection lost. Trying to get back in.' : ''));
    body.innerHTML = '';
    this.gameName.parentElement!.hidden = !info;
    if (document.activeElement !== this.gameName) this.gameName.value = session.you?.name ?? myName();
    if (!info) {
      if (!session.busy) {
        const again = make('button', 'main', 'Start a new session');
        again.onclick = () => this.act.create();
        body.append(again);
      }
    } else {
      const url = this.link();
      const box = make('div', 'share');
      const text = make('input');
      text.readOnly = true;
      text.value = url;
      text.ariaLabel = 'Link to your session';
      text.onfocus = () => text.select();
      const copy = make('button', 'main', 'Copy link');
      copy.type = 'button';
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(url); } catch { text.focus(); document.execCommand('copy'); } // plain http on Wi-Fi has no clipboard
        copy.textContent = 'Copied';
        setTimeout(() => { copy.textContent = 'Copy link'; }, 1500);
      };
      box.append(text, copy);
      if (typeof navigator.share === 'function') {
        const share = make('button', 'main', 'Share');
        share.type = 'button';
        share.onclick = () => void navigator.share({ title: 'Pakistan Traffic Racer', text: 'Drive with me', url }).catch(() => undefined);
        box.append(share);
      }
      body.append(box);
      const reach = new URL(url).hostname;
      if (/^(localhost|127\.|\[::1\])/.test(reach)) body.append(make('p', 'hint', 'This link only opens on this computer. See "Playing with friends" in the README for one that works anywhere.'));
      else if (/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(reach)) body.append(make('p', 'hint', 'This link works for people on the same Wi-Fi as you.'));
      const ul = make('ul', 'players');
      for (const p of session.players) {
        const li = make('li');
        const dot = make('i', '', initial(p));
        dot.style.background = p.color;
        const tags = [p.id === info.you && 'you', p.id === info.host && 'picks the road', p.away && 'connection lost'].filter(Boolean).join(', ');
        li.append(dot, make('b', '', p.name), make('span', '', tags));
        ul.append(li);
      }
      body.append(ul);
      const leave = make('button', 'leave', 'Leave session');
      leave.type = 'button';
      leave.onclick = () => { session.leave(); this.dialog.close(); history.replaceState(null, '', location.pathname); this.show(); };
      body.append(leave);
    }
    this.sync();
  }

  /** One row on the screen and one dot on the route line for each player. */
  private sync(): void {
    const { session } = this;
    for (const [id, r] of this.rows) if (!session.players.some((p) => p.id === id)) { r.row.remove(); r.dot.remove(); this.rows.delete(id); }
    for (const p of session.players) {
      let r = this.rows.get(p.id);
      if (!r) {
        const row = make('div');
        const name = make('b');
        const gap = make('span');
        row.append(make('i'), name, gap);
        const dot = make('em', 'mate');
        this.rows.set(p.id, (r = { row, gap, dot }));
        this.list.append(row);
        this.route.append(dot);
      }
      const chip = r.row.firstElementChild as HTMLElement;
      chip.style.background = r.dot.style.background = p.color;
      chip.textContent = r.dot.textContent = initial(p);
      r.row.children[1].textContent = p.name;
      r.dot.title = p.name;
      r.dot.classList.toggle('you', p.id === session.info?.you);
    }
    this.list.hidden = !session.info;
    this.route.classList.toggle('party', !!session.info);
  }

  /** Every frame while driving. `length`: how many metres the route line stands for. */
  draw(game: Game, length: number, now: number): void {
    const { session } = this;
    if (!session.info) return;
    const mine = game.player.s;
    const far = (p: Mate) => (p.id === session.info!.you ? mine : p.state ? Session.where(p, now) : -1);
    const order = [...session.players].sort((a, b) => far(b) - far(a) || a.slot - b.slot);
    order.forEach((p, place) => {
      const r = this.rows.get(p.id);
      if (!r) return;
      const you = p.id === session.info!.you;
      const s = Math.max(0, far(p));
      const seen = you || !!p.state;
      r.dot.hidden = !seen;
      if (seen) r.dot.style.left = `${Math.min(100, (s / length) * 100).toFixed(2)}%`;
      const text = you ? 'you' : p.away ? 'offline' : !p.state ? 'not driving' : p.state === 'paused' || p.state === 'arrived' ? p.state : gapText(s - mine);
      if (r.gap.textContent !== text) r.gap.textContent = text;
      if (r.row.style.order !== String(place)) r.row.style.order = String(place); // whoever leads is on top
      r.row.classList.toggle('away', !you && (p.away || !p.state));
    });
  }
}
