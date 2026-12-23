/**
 * Advisor (personell) definitions — canonical source of truth for all per-advisor mechanics.
 *
 * Fields:
 *   id             — DB primary key in `personell` table
 *   credits        — hire cost in credits
 *
 * Advisors do NOT consume Supply — their cost runs through Credits only (see GDD §12).
 * Advisors do not decay. Rank promotion is governed by config('game.advisor').
 *
 * Slot binding (2026-08-08, GDD §13 "Slot-System"):
 *   Slot 1 (fix): engineer — gate: CC Lv1.
 *   Slots 2–4 (generic): scientist/pilot/trader — gate: build order of the
 *     matching path building (sciencelab→scientist, hangar→pilot, bar→trader).
 *     See AdvisorController::PATH_BUILDINGS.
 *   Slot 5 (strategist) postponed — GDD §13.6, Entscheidung 2026-08-02.
 *
 * Localization: data/lang/{de,en}.json
 */
export default {
  // credits = one-time hire cost (Rang 1 = Junior). Type-specific - see GDD SS13.

  engineer: {
    id: 35,
    credits: 300, // critical for early building - first hire
  },

  scientist: {
    id: 36,
    credits: 400,
  },

  pilot: {
    id: 89,
    credits: 500, // fleet-focused, later priority
  },

  trader: {
    id: 92,
    credits: 350,
  },
};
