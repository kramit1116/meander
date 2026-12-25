/** One river kept on this device, so that somebody who fell asleep finds it where they left it. */
import type { Snapshot } from '../core/river.ts';
import type { Game } from '../core/replay.ts';

/** The moves are the small true record; the snapshot saves playing them all again. */
export interface Kept { version: 1; game: Game; river: Snapshot }

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const q = indexedDB.open('meander', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('river');
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
});

async function run<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction('river', mode), q = what(t.objectStore('river'));
      t.oncomplete = () => ok(q.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally {
    db.close();
  }
}

/** The last moves, written at once: a page that is closing may not finish writing anything larger. */
export function jot(game: Game) {
  try {
    localStorage.setItem('meander.moves', JSON.stringify(game));
  } catch {
    // No room: the snapshot from a few seconds ago will do.
  }
}

/** The jotted moves, if they are this river's and go further than the snapshot. */
export function later(than: Game): Game | undefined {
  try {
    const g = JSON.parse(localStorage.getItem('meander.moves') ?? 'null') as Game | null;
    return g && g.seed === than.seed && g.ticks > than.ticks && than.moves.every((m, i) => g.moves[i]?.join() === m.join()) ? g : undefined;
  } catch {
    return undefined;
  }
}

// A browser that will not keep anything still has a river for as long as the page is open.
export const save = (k: Kept) => run('readwrite', (s) => s.put(k, 'one')).then(() => true, () => false);
export const load = () => run<Kept | undefined>('readonly', (s) => s.get('one') as IDBRequest<Kept | undefined>).then((k) => (k?.version === 1 ? k : undefined), () => undefined);
