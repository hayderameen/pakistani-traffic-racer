import type { Game } from '../sim/game';
import { type Mate, Session } from '../online/session';
import { initial, make } from './room';

export const gapText = (metres: number) => {
  const d = Math.abs(metres);
  const step = d < 95 ? 5 : 10;
  return d < 5 ? 'beside you' : `${metres > 0 ? '+' : '−'}${d < 950 ? `${Math.round(d / step) * step} m` : `${(d / 1000).toFixed(1)} km`}`;
};

/** The list of players and their dots on the route line while driving. */
export class PartyView {
  private list = make('div', 'party-list');
  private rows = new Map<string, { row: HTMLElement; gap: HTMLElement; dot: HTMLElement }>();

  constructor(private session: Session, hud: HTMLElement, private route: HTMLElement) { hud.append(this.list); }

  /** One row on the screen and one dot on the route line for each player. */
  show(): void {
    const { session } = this;
    const shown = session.players.filter((p) => !p.away || p.state); // not those who left without driving
    for (const [id, r] of this.rows) if (!shown.some((p) => p.id === id)) { r.row.remove(); r.dot.remove(); this.rows.delete(id); }
    for (const p of shown) {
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
      const text = you ? 'you' : p.away ? 'offline' : !p.state ? 'in the room' : p.state === 'paused' || p.state === 'arrived' ? p.state : gapText(s - mine);
      if (r.gap.textContent !== text) r.gap.textContent = text;
      if (r.row.style.order !== String(place)) r.row.style.order = String(place); // whoever leads is on top
      r.row.classList.toggle('away', !you && (p.away || !p.state));
    });
  }
}
