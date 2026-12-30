/**
 * The game's database, kept in this browser (IndexedDB). For now it holds one thing:
 * how far each car has ever been driven. Works without it too, but then forgets on closing.
 */
const NAME = 'pakistan-traffic-racer';
const STORE = 'cars';

export class GarageDb {
  private db?: IDBDatabase;
  private metres = new Map<string, number>();
  private changed = new Set<string>();
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.open().catch(() => undefined);
    setInterval(() => this.save(), 4000);
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => document.hidden && this.save());
  }

  private async open(): Promise<void> {
    const db = await new Promise<IDBDatabase>((done, fail) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => done(r.result);
      r.onerror = () => fail(r.error);
    });
    const rows = await new Promise<{ id: string; metres: number }[]>((done, fail) => {
      const r = db.transaction(STORE).objectStore(STORE).getAll();
      r.onsuccess = () => done(r.result);
      r.onerror = () => fail(r.error);
    });
    // Anything driven before the database had opened is added on top
    for (const { id, metres } of rows) this.metres.set(id, metres + (this.metres.get(id) ?? 0));
    this.db = db;
  }

  /** Metres this car has been driven, ever. */
  odometer(id: string): number {
    return this.metres.get(id) ?? 0;
  }
  drive(id: string, metres: number): void {
    if (!(metres > 0)) return;
    this.metres.set(id, this.odometer(id) + metres);
    this.changed.add(id);
  }
  save(): void {
    if (!this.db || !this.changed.size) return;
    const store = this.db.transaction(STORE, 'readwrite').objectStore(STORE);
    for (const id of this.changed) store.put({ id, metres: this.odometer(id) });
    this.changed.clear();
  }
}
