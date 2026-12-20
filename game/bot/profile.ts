export const OPENINGS = ['auto', 'labor', 'hangar', 'cantina'] as const;
export type Opening = (typeof OPENINGS)[number];
export type Engine = 'legacy' | 'utility';

export interface Profile {
  name: string;
  savingsAggressiveness: number;
  objectiveFocus: number;
  exploreOnlyWhenNeeded: boolean;
  /** Sols looked ahead; above 1 the profile prepares for its objective cards. */
  horizon: number;
  oneCard: boolean;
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

export function namedProfile(name: string, opening: Opening = 'auto', engine: Engine = 'legacy'): Profile {
  const over = PROFILES[name];
  if (!over) throw new Error(`unknown bot profile: ${name}`);
  return { ...profile(name, over), opening, engine };
}
