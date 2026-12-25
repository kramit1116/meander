/**
 * Rivers kept on this device, so that somebody who fell asleep finds theirs where they left it. Each land keeps
 * its own, so that a friend's link never writes over yours.
 */
import type { Snapshot } from '../core/river.ts';
import type { Game } from '../core/replay.ts';

/** The moves are the small true record; the snapshot saves playing them all again. */
export interface Kept { version: 1; game: Game; river: Snapshot; when?: number }

/**
 * How many rivers are kept. Each is a few megabytes, so not all for ever. Past this many, the one played least goes:
 * a river begun by mistake never pushes out one somebody spent an evening on.
 */
export const KEPT = 8;

/** What the first screen needs to know of a kept river, without holding its whole valley. */
export interface Card { key: IDBValidKey; seed: number; ticks: number; atSea: boolean; when: number }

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

/**
 * Which of these to keep, the last played first, and which to let go, given by their places in the store. The river
 * being played (`now`) is never the one to go.
 */
export function sorted(all: Card[], now?: number) {
  const seen = new Set<number>(), keep: Card[] = [], drop: IDBValidKey[] = [];
  for (const c of [...all].sort((a, b) => b.when - a.when)) {
    if (seen.has(c.seed)) drop.push(c.key);
    else {
      seen.add(c.seed);
      keep.push(c);
    }
  }
  while (keep.length > KEPT) {
    let least = -1;
    keep.forEach((c, i) => {
      // Of two played equally little, the one longer untouched.
      if (c.seed !== now && (least < 0 || c.ticks <= keep[least]!.ticks)) least = i;
    });
    drop.push(keep.splice(least, 1)[0]!.key);
  }
  return { keep, drop };
}

/** One river at a time passes through memory. */
async function cards(): Promise<Card[]> {
  const db = await open();
  try {
    return await new Promise<Card[]>((ok, no) => {
      const out: Card[] = [], t = db.transaction('river', 'readonly'), q = t.objectStore('river').openCursor();
      q.onsuccess = () => {
        const at = q.result;
        if (!at) return;
        const k = at.value as Kept;
        // The jotted moves may go further than the last whole snapshot; the year said is theirs.
        if (k?.version === 1) out.push({ key: at.key, seed: k.game.seed, ticks: (later(k.game) ?? k.game).ticks, atSea: k.river.atSea, when: k.when ?? 0 });
        at.continue();
      };
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally {
    db.close();
  }
}

// A browser that will not keep anything still has a river for as long as the page is open.
export async function save(k: Kept): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put({ ...k, when: k.when ?? Date.now() }, String(k.game.seed)));
    // Looked through only when there is something to let go: this runs every few seconds.
    if ((await run('readonly', (s) => s.count())) > KEPT) {
      for (const key of sorted(await cards(), k.game.seed).drop) await run('readwrite', (s) => s.delete(key));
    }
    return true;
  } catch {
    return false;
  }
}

/** Every river kept, the one last played first. */
export const load = (): Promise<Card[]> => cards().then((all) => sorted(all).keep, () => []);

/** The whole of one of them. */
export const whole = (key: IDBValidKey): Promise<Kept | undefined> => run('readonly', (s) => s.get(key) as IDBRequest<Kept | undefined>).catch(() => undefined);
