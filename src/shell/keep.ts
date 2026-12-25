/**
 * Rivers kept on this device, so that somebody who fell asleep finds theirs where they left it. Each land keeps
 * its own, so that a friend's link never writes over yours.
 */
import type { Snapshot } from '../core/river.ts';
import type { Game } from '../core/replay.ts';

/** The moves are the small true record; the snapshot saves playing them all again. */
export interface Kept { version: 1; game: Game; river: Snapshot; when?: number }

/** How many rivers are kept; the one longest untouched goes first. */
export const KEPT = 4;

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
    localStorage.setItem(`meander.moves.${game.seed}`, JSON.stringify(game));
  } catch {
    // No room: the snapshot from a few seconds ago will do.
  }
}

/** The jotted moves, if they are this river's and go further than the snapshot. */
export function later(than: Game): Game | undefined {
  try {
    const g = JSON.parse(localStorage.getItem(`meander.moves.${than.seed}`) ?? localStorage.getItem('meander.moves') ?? 'null') as Game | null;
    return g && g.seed === than.seed && g.ticks > than.ticks && than.moves.every((m, i) => g.moves[i]?.join() === m.join()) ? g : undefined;
  } catch {
    return undefined;
  }
}

/** Which of these to keep and which to let go, given by their places in the store: newest first. */
export function sorted(all: [key: IDBValidKey, kept: Kept][]) {
  const rivers = all.filter(([, k]) => k?.version === 1).sort((a, b) => (b[1].when ?? 0) - (a[1].when ?? 0));
  const seen = new Set<number>(), keep: Kept[] = [], drop: IDBValidKey[] = [];
  for (const [key, k] of rivers) {
    if (seen.has(k.game.seed) || keep.length >= KEPT) drop.push(key);
    else {
      seen.add(k.game.seed);
      keep.push(k);
    }
  }
  return { keep, drop };
}

async function entries(): Promise<[IDBValidKey, Kept][]> {
  const keys = await run('readonly', (s) => s.getAllKeys()), values = await run<Kept[]>('readonly', (s) => s.getAll() as IDBRequest<Kept[]>);
  return keys.map((k, i) => [k, values[i]!]);
}

// A browser that will not keep anything still has a river for as long as the page is open.
export async function save(k: Kept): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put({ ...k, when: k.when ?? Date.now() }, String(k.game.seed)));
    const { drop } = sorted(await entries());
    for (const key of drop) await run('readwrite', (s) => s.delete(key));
    return true;
  } catch {
    return false;
  }
}

/** Every river kept, the one last played first. */
export const load = (): Promise<Kept[]> => entries().then((all) => sorted(all).keep, () => []);
