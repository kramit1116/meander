/**
 * What people call you, and the rule in the simulation behind each name. A rule may only use what the run
 * itself knows. A village keeps its name until something larger happens: a higher rank.
 */
export interface Facts {
  /** The first village of this river. */
  first: boolean;
  /** How you were moving when you first came, 'flow' if you were doing nothing. */
  how: 'rest' | 'rush' | 'left' | 'right' | 'flow';
  /** Whole years the village has stood. */
  age: number;
  /** Where down the valley, 0 at the snow and 1 at the sea. */
  u: number;
  /** Paces from the village to your bank now, and when it was built. */
  dist: number;
  dist0: number;
  /** The furthest you have been since. */
  furthest: number;
  /** Your width and the fall of your bed beside it. */
  width: number;
  slope: number;
  /** How much you turn beside it, in radians over some seventy paces. */
  bend: number;
  /** Paces you moved toward or away from it in the last year, and years in a row you hardly moved. */
  moved: number;
  still: number;
  /** You have crossed from one side of it to the other. */
  crossed: boolean;
  floods: number;
  /** Years since the last flood, or since it was built. */
  dry: number;
  homes: number;
  room: number;
  neighbours: number;
  /** An old bend of yours lies beside it as a lake. */
  lake: boolean;
  /** One of the long hills starts just here. */
  hill: boolean;
  bridge: boolean;
  /** You have left its bridge standing over dry ground. */
  bridgeLost: boolean;
  /** 'kept': beside the dam's lake. 'below': downstream of a standing dam. */
  dam: 'none' | 'kept' | 'below' | 'broken' | 'gate';
  /** A second mouth of yours runs close by. */
  arm: boolean;
}

export const RULES = [
  // What they call you when they first come.
  ['first_cup', 1, (f) => f.first],
  ['slow', 1, (f) => f.how === 'rest'],
  ['hurry', 1, (f) => f.how === 'rush'],
  ['lefty', 1, (f) => f.how === 'left'],
  ['righty', 1, (f) => f.how === 'right'],
  ['cold', 1, (f) => f.u < 0.17],
  ['loud', 1, (f) => f.slope > 0.045],
  ['stones', 1, (f) => f.u < 0.36],
  ['salt', 1, (f) => f.u > 0.86],
  ['thread', 1, (f) => f.width < 8],
  ['wide', 1, (f) => f.width > 24],
  ['walk', 1, (f) => f.dist > 34],
  ['door', 1, (f) => f.dist < 16],
  ['newcomer', 1, () => true],
  // What some years beside you teach.
  ['old_friend', 3, (f) => f.age >= 11],
  ['turns_hill', 2, (f) => f.age >= 2 && f.hill && f.bend > 0.25],
  ['turns', 2, (f) => f.age >= 3 && f.bend > 1.1],
  ['two_loaves', 3, (f) => f.age >= 5 && f.homes >= f.room && f.dist < 40],
  ['full_jar', 3, (f) => f.age >= 4 && f.width > 22 && f.dist < 30],
  ['quiet', 2, (f) => f.still >= 11],
  ['wanderer', 2, (f) => f.moved > 11],
  ['shy', 2, (f) => f.dist > f.dist0 + 14],
  ['visitor', 2, (f) => f.dist < f.dist0 - 12],
  ['other_bank', 3, (f) => f.crossed],
  ['lamps', 2, (f) => f.age >= 6 && f.neighbours >= 4],
  ['only', 2, (f) => f.age >= 4 && f.neighbours === 0],
  ['mirror', 3, (f) => f.lake],
  ['boats', 3, (f) => f.bridge && f.width > 16],
  ['dont_wake', 4, (f) => f.age >= 16 && f.floods === 0 && f.width > 12],
  // What is not forgotten.
  ['grandmother', 4, (f) => f.age >= 24],
  ['uninvited', 3, (f) => f.floods >= 1],
  ['mud', 4, (f) => f.floods >= 1 && f.dry >= 4 && f.homes >= 12],
  ['takes_gives', 4, (f) => f.floods >= 3],
  ['gone', 4, (f) => f.dist > 70],
  ['late', 4, (f) => f.furthest > 52 && f.dist < 40],
  ['came_home', 5, (f) => f.furthest > 52 && f.dist < 20],
  ['bridge_taker', 5, (f) => f.bridgeLost],
  ['fingers', 5, (f) => f.arm],
  // The dam.
  ['kept', 6, (f) => f.dam === 'kept'],
  ['thin', 6, (f) => f.dam === 'below'],
  ['gate', 7, (f) => f.dam === 'gate'],
  ['broke', 7, (f) => f.dam === 'broken'],
] as const satisfies readonly (readonly [string, number, (f: Facts) => boolean])[];

export type NameId = (typeof RULES)[number][0];

const rankOf = new Map<NameId, number>(RULES.map(([id, rank]) => [id, rank]));

/**
 * The name a village uses now. Of the names that are equally large, the one fewest others use, so that a
 * valley does not call you one thing.
 */
export function nameFor(f: Facts, has: NameId | null, used: ReadonlyMap<NameId, number>): NameId {
  const floor = has ? rankOf.get(has)! : 0;
  let best: NameId | null = null, rank = floor, uses = Infinity;
  for (const [id, r, rule] of RULES) {
    if (r <= floor || r < rank || !rule(f)) continue;
    const n = used.get(id) ?? 0;
    // Three villages may share a large name; a fourth looks for another.
    if (r > 1 && n >= 3) continue;
    if (r > rank || n < uses) [best, rank, uses] = [id, r, n];
  }
  return best ?? has ?? 'newcomer';
}
