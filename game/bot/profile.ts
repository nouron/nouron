export type Opening = 'auto' | 'labor' | 'hangar' | 'cantina';
export type Engine = 'legacy' | 'utility';

/**
 * What a player builds first with compounds: the buildings against crises, the trading post, the trust
 * buildings, nothing at all, or the buildings against crises only once all focus buildings stand.
 */
const COMPOUNDS = ['crisis', 'none', 'trade', 'trust', 'late'] as const;
export type Compounds = (typeof COMPOUNDS)[number];

export interface Profile {
  name: string;
  savingsAggressiveness: number;
  objectiveFocus: number;
  exploreOnlyWhenNeeded: boolean;
  /** Sols looked ahead; above 1 the profile prepares for its objective cards. */
  horizon: number;
  /** Works on one card at a time, in the order drawn. */
  oneCard: boolean;
  compounds: Compounds;
  opening: Opening;
  engine: Engine;
}

const profile = (name: string, over: Partial<Profile>): Profile => ({
  name,
  savingsAggressiveness: 0,
  objectiveFocus: 0,
  exploreOnlyWhenNeeded: false,
  horizon: 1,
  oneCard: false,
  compounds: 'crisis',
  opening: 'auto',
  engine: 'legacy',
  ...over,
});

const beginner = { objectiveFocus: 0.3, horizon: 3, oneCard: true };

const PROFILES: Partial<Record<string, Partial<Profile>>> = {
  default: beginner,
  aimless: {},
  thrifty: { savingsAggressiveness: 1 },
  focus: { savingsAggressiveness: 1, objectiveFocus: 1, horizon: 6 },
  eager: { objectiveFocus: 1, horizon: 6 },
  'lean-explore': { ...beginner, exploreOnlyWhenNeeded: true },
};

/** A name like "focus+trade" is the profile focus that spends its compounds on trade first. */
export function namedProfile(name: string, opening: Opening = 'auto', engine: Engine = 'legacy'): Profile {
  const [base = '', style = 'crisis'] = name.split('+');
  const over = PROFILES[base];
  const compounds = COMPOUNDS.find((c) => c === style);
  if (!over || !compounds) throw new Error(`unknown bot profile: ${name}`);
  return { ...profile(name, over), compounds, opening, engine };
}
