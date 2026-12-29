/**
 * Ship definitions — canonical source of truth for all per-ship mechanics.
 *
 * Fields:
 *   id                    — DB primary key in `ships` table
 *   nexus_cost            — Credits to request this ship from Nexus (standard purchase)
 *   nexus_delivery_ticks  — Sols until ship arrives after Nexus request
 *   wear_per_sol          — status_points lost per tick while dispatched on a mission (GDD §7)
 *   find_salvage          — what a salvage flight brings: 'load' (one load, back at once), 'all' (the whole deposit,
 *                           back on the next Sol) or null (cannot salvage)
 *
 * Ships do NOT decay over time. Wear happens only through active use (missions);
 * a docked ship never loses status_points.
 *
 * Localization: data/lang/{de,en}.json
 */
export default {
  // ── Unmanned ──────────────────────────────────────────────────────────────

  drone: {
    id: 85,
    nexus_cost: 300, // cheapest — unmanned, no crew
    nexus_delivery_ticks: 1, // fast delivery
    wear_per_sol: 1.5,
    find_salvage: 'load',
  },

  // ── Military ──────────────────────────────────────────────────────────────

  corvette: {
    id: 37, // ex fighter1
    nexus_cost: 800, // expensive — military hardware
    nexus_delivery_ticks: 3,
    wear_per_sol: 0.75,
    find_salvage: null,
  },

  // ── Transport ─────────────────────────────────────────────────────────────

  freighter: {
    id: 47, // ex smallTransporter
    nexus_cost: 500,
    nexus_delivery_ticks: 2,
    wear_per_sol: 1.0,
    find_salvage: 'all',
  },
};
