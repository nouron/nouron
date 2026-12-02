<?php

/**
 * Nouron game-specific configuration.
 */

return [
    // ── Bypass flags ──────────────────────────────────────────────────────────
    // Granular overrides for testing individual game systems in isolation.
    // Each flag disables exactly one category of check — all default to false.
    // NEVER set any of these to true in production (AppServiceProvider enforces this).
    //
    // .env presets for common test scenarios:
    //   Test AP behaviour:      GAME_BYPASS_AP=false  (all flags false, real checks run)
    //   Test Supply behaviour:  GAME_BYPASS_RESOURCES=true, rest false
    //   Free-click everything:  all three true  (equivalent to old dev_mode=true)
    'bypass' => [
        'ap_checks' => (bool) env('GAME_BYPASS_AP', false),
        'resource_costs' => (bool) env('GAME_BYPASS_RESOURCES', false),
        'supply_checks' => (bool) env('GAME_BYPASS_SUPPLY', false),
        // Bot measurements only: two completed objectives do not end the run.
        'victory' => (bool) env('GAME_BYPASS_VICTORY', false),
    ],

    // @deprecated — use individual game.bypass.* flags instead.
    // Legacy shortcut: when true, sets all bypass flags to true at boot (see AppServiceProvider).
    // Will be removed in a future release.
    'dev_mode' => (bool) env('GAME_DEV_MODE', false),

    // Tiles unlocked by CC expansion per level (index 0 = CC Lv1, ..., index 4 = CC Lv5).
    // Walk order: ring 1 → ring 2 → ring 3; skip regolith_* and terrain_impassable.
    // Ring 1 (6 tiles) fully unlocked at Lv1 = your immediate base area.
    // Ring 2 expands step by step at Lv2–Lv5. Max = 15 terrain tiles + CC = 16 total.
    // Redistributed 2026-08-16 (game-designer review): the last slot used to be
    // CC Lv5-only (1 tile), which made the last colony-zone tile unreachable in
    // practice — CC rarely hits Lv5 before the run's time limit (PlaytestBot,
    // 2026-08-14/16). Sum unchanged (15, +1 CC ring-0 tile = 16); the 15th tile
    // now unlocks at Lv4 instead of Lv5, so task_expedition_coverage (target 16)
    // stays reachable within the typical Lv4 timing window.
    'colony_zone_expansion' => [6, 3, 3, 3, 0],

    // AP cost to explore a fogged tile, keyed by ring distance from the
    // CC (ring 0). AP scale 2026-11-13 (spec §11.3, profile kept): rings 1 and 2 cost
    // the same, ring 3 more — the smaller pool sets the reveal pace.
    'colony' => [
        'explore_cost_per_ring' => [1 => 1, 2 => 1, 3 => 2],
        'explore_cost_default' => 1,
    ],

    // T30 Pool v1 (Spec §11.3): fixed start pool of hidden finds, same size every run.
    'finds' => [
        'start_pool' => ['find_large' => 1, 'find_medium' => 1, 'find_small' => 3, 'find_false' => 2],
        'types' => [
            // Self-salvage AP (AP scale 2026-11-13 §11.3: 1 / 2 / 2).
            'find_small' => ['rg' => 4, 'ap' => 1],
            'find_medium' => ['rg' => 10, 'ap' => 2],
            'find_large' => ['rg' => 18, 'ap' => 2],
            'find_false' => ['rg' => 0, 'ap' => 0],
        ],
        'scan_ap' => 1,
        // From this Uplink-Station level the first deep scan of a Sol costs no AP
        // (AP scale 2026-11-13 §6: frequency instead of a discount on a 1-AP action).
        'free_scan_uplink_level' => 2,
        // T30 §13.3: salvage flight (mission_find_salvage). Yield = the find's Rg (no factor);
        // flat ap_cost per flight, Organika per Sol of distance, ship wear like every flight (Owner 2026-11-27).
        // min_hangar_level = lowest hall level whose ship class carries the find (drone 1,
        // freighter 2) — shown as the lock reason on the find card; must match
        // ships.*.find_carry (tests/Unit/FindFlightConfigTest).
        'flight' => [
            'ap_cost' => 1,
            'organika_per_sol' => 1,
            'min_hangar_level' => ['find_small' => 1, 'find_medium' => 1, 'find_large' => 2],
        ],
    ],

    // IMPORTANT: The tick system assumes the server (and PHP runtime) runs in UTC.
    // AppServiceProvider::boot() enforces date_default_timezone_set('UTC') at startup.
    // Never deploy Nouron with a non-UTC system timezone — tick boundaries will drift.
    'tick' => [
        // How many hours is one tick (currently 1 tick = 1 day)
        'length' => 24,
        // End of the daily calculation window (hour of day, UTC) — anchors the
        // time-based tick fallback (TickService::calculateTickFromTimestamp()).
        'calculation' => [
            'end' => 4,
        ],
        // Fixed tick number used in test cases
        'testcase' => 14479,
    ],

    // Resource production per tick: building_id => [resource_id => [level => yield_at_that_level]]
    // Yield per level is NOT cumulative-per-level-multiplied — it's the marginal amount
    // added AT that level. Total yield = sum of curve[1..currentLevel]. Bell-shaped
    // (rises, peaks, falls) but never reaches 0 — every level is worth taking, none is
    // a pure grind. Capped at building max_level (config/buildings.php) — growth beyond
    // the cap comes only from Kenntnisse/Missionen/Handel (GDD §18 balance ticket,
    // 2026-07-20). Harvester peaks broad/mid-run (Regolith needed in bursts throughout —
    // CC upgrades, path buildings, repairs); bioFacility peaks early (Organika/food
    // security must stand up fast, before the hunger→trust spiral bites).
    'production_curve' => [
        27 => [3 => [1 => 8, 2 => 10, 3 => 12, 4 => 12, 5 => 10, 6 => 8, 7 => 6, 8 => 4]],   // harvester → Regolith (inert since §4c depletion wiring — see game.harvester below)
        41 => [5 => [1 => 16, 2 => 20, 3 => 30, 4 => 9, 5 => 7, 6 => 5, 7 => 3, 8 => 2]],   // bioFacility → Organika (T43-G7: 16/20/30 marginal; Lv4-8 inert, never reached at max_level=3)
    ],

    // Discount rule (AP scale 2026-11-13 §5.1): discounts are absolute AP and additive.
    // Permanent discounts only apply to costs of at least min_discountable_cost_ap (smaller
    // costs get frequency or a cap bonus instead). Nothing is discounted below the floor:
    // projects (levelups) project_min_cost_ap, actions (missions) action_min_cost_ap.
    // One-off vouchers ignore min_discountable_cost_ap but respect the floor.
    'min_discountable_cost_ap' => 6,
    'project_min_cost_ap' => 2,
    'action_min_cost_ap' => 1,

    // Harvester depletion mechanic (GDD §4c "Erschöpfungskurve und Umzugstakt",
    // freigegeben 2026-08-03; konstante Rate seit 2026-09-09, Owner-Entscheidung
    // F4/A24, siehe docs/superpowers/specs/2026-08-10-harvester-constant-yield-design.md).
    // Replaces production_curve[27] as the actual Regolith source — the curve
    // above stays as inert historical data (GDD §13.7).
    //
    //   Ertrag = Frischwert, solange Restvorkommen > 0, sonst 0 (harter Cutoff)
    //
    // Constant rate, no more ramp-down as the tile depletes — at resource_amount
    // <= 0, yield is 0 (relocation is player-triggered, not automatic).
    // ColonyTileService reads the same resource_max map so tile seeding and
    // production can't drift apart.
    'harvester' => [
        // +25-30% (2026-08-17, game-designer review): PlaytestBot data showed
        // Regolith crashing to 0-30 within the first 7-10 Sole in most runs —
        // not enough surplus over build/repair/CC-upgrade consumption to ever
        // consider selling it. Moderate bump, not a doubling — the depletion/
        // relocation decision (GDD §4c) still has to matter.
        //
        // A44/H1 (2026-09-27): the former 3-value regolith_{poor,normal,rich}
        // tile_type coupled yield and total deposit size 1:1 — a tile was
        // either weak or strong in BOTH axes. Decoupled into two independent
        // 3-tier axes (yield tier y1-y3, deposit tier d1-d3), combined into 8
        // tile_type values `regolith_y{yield}_d{deposit}`. `y3_d3` ("perfect"
        // deposit) is deliberately excluded — see ColonyTileService::
        // pickRegolithCombo(). See docs/superpowers/plans/2026-09-27-a44-h1-h2-
        // vorkommen-spec.md for the full derivation.
        //
        // T30 (2026-10-09, docs/superpowers/specs/2026-10-05-t30-gleichwertige-
        // eroeffnungen.md section 11, path parity): 16/23/30 -> 18/26/34 (~+12%).
        // resource_max below stays unchanged (map regolith budget unchanged), so
        // tiles run empty ~12% sooner.
        'fresh_yield' => [
            'regolith_y1_d1' => 18, 'regolith_y1_d2' => 18, 'regolith_y1_d3' => 18,
            'regolith_y2_d1' => 26, 'regolith_y2_d2' => 26, 'regolith_y2_d3' => 26,
            'regolith_y3_d1' => 34, 'regolith_y3_d2' => 34,
        ],
        // T10 (2026-09-28, docs/superpowers/plans/2026-09-27-t10-regolith-credits-
        // rekalibrierung-spec.md §4/Anhang B): 160/300/440 -> 240/450/660 (x1.5).
        // Addresses the "Baustoff" problem (map budget) — orthogonal to the
        // regolith_sell_offer_chance_pct sell channel above, which addresses the
        // "Handelsware" problem (monetizing an already-existing surplus). Yield
        // tiers (fresh_yield above) were unchanged at that time (raised in T30).
        'resource_max' => [
            'regolith_y1_d1' => 240, 'regolith_y1_d2' => 450, 'regolith_y1_d3' => 660,
            'regolith_y2_d1' => 240, 'regolith_y2_d2' => 450, 'regolith_y2_d3' => 660,
            'regolith_y3_d1' => 240, 'regolith_y3_d2' => 450,
        ],
        // AP per hex of a relocation — the relocation-frequency lever, not the depletion
        // curve itself (see GDD §4c "Der eigentliche Regler..."). 2 → 1 with the AP scale
        // 2026-11-13 (§11.3).
        'relocate_ap_per_hex' => 1,
        // Onboarding warning threshold (Owner-Playtest-Fund 2026-09-04, GDD §4c
        // BALANCE CONCERN): resource_amount / resource_max ratio below which
        // OnboardingHintService::checkHintHarvesterLowRegolith() surfaces the
        // "relocate soon" hint. Placeholder calibration like other balance
        // values in this file — revisit after playtest.
        'low_regolith_warning_pct' => 0.30,
    ],

    // Geology (config/knowledge.php id 92) production bonus — originally the first of
    // at most two hardcoded Kenntnis-Effekte before a generic effect framework became
    // mandatory; superseded by the deliberate decision (2026-08-15, design/knowledge-
    // effects-and-encounters spec) to add four more ad-hoc per-effect config keys
    // instead. Additive Regolith bonus per Harvester-Sol, cumulative across levels,
    // capped at level 5 (+3+3+2+2+2 = 12 max).
    'geology_harvester_bonus_per_level' => [1 => 3, 2 => 3, 3 => 2, 4 => 2, 5 => 2],

    // defense Kenntnis-Bonus: reduces Sturm trigger chance (GDD §9, docs/superpowers/
    // specs/2026-08-15-knowledge-effects-and-encounters-design.md §5). Bell-shaped,
    // Σ20% at Lv5, ~17% at Lv4 (spec's "~15-20% bei Lv4" target).
    'defense_storm_risk_reduction_per_lv' => [1 => 3, 2 => 5, 3 => 5, 4 => 4, 5 => 3],

    // geology Kenntnis: SEPARATE from geology_harvester_bonus_per_level (Regolith
    // production) — this curve reduces Geologische-Instabilität trigger chance (GDD
    // §9), geology's second, independent effect. Same bell shape as defense's curve.
    'geology_instability_risk_reduction_per_lv' => [1 => 3, 2 => 5, 3 => 5, 4 => 4, 5 => 3],

    // agronomy Kenntnis bonus on bioFacility Organika output — parity with geology's
    // Harvester bonus (GDD §13.5 parity requirement). Bell-shaped, NOT front-loaded
    // like geology: this effect is new, with no existing calibration history.
    'agronomy_agrardom_bonus_per_level' => [1 => 1, 2 => 2, 3 => 2, 4 => 1, 5 => 1],   // Σ7 Or/Sol

    // health Kenntnis-Bonus: additive Krankheits-/Verletzungs-Risikoreduktion,
    // zusätzlich zur Krankenstation (buildings.infirmary.plague_risk_reduction_pct_per_level)
    // — beide Beiträge summiert gegen denselben plague_risk_reduction_cap (Owner-
    // Entscheidung 2026-08-27, siehe GameTick::rollPlague()). Bell-shaped wie
    // defense_storm_risk_reduction_per_lv/geology_instability_risk_reduction_per_lv,
    // Σ20% bei Lv5. Platzhalter-Größenordnung, Zahlen-Kalibrierung nach Playtest (ADR 0004).
    'health_plague_risk_reduction_per_lv' => [1 => 3, 2 => 5, 3 => 5, 4 => 4, 5 => 3],

    // Economy — resource pricing for player-facing buy/sell mechanics.
    'economy' => [
        // Werkstoffe (compounds, resource 4) are not locally producible (GDD §3).
        // The Nexus direct import (gated behind Uplink-Station Lv1) is the guaranteed
        // safety-net source: a fixed Credits price per unit, always available. Set
        // deliberately above the Cantina spot price so the Cantina/merchant stay
        // the cheaper, opportunistic source and the Nexus stays the expensive fallback.
        // 90 → 165 (GDD §13.7, 2026-08-03): holds the ~1.5:1 ratio to the new Werkstoffe
        // spot price (110) required by the Knappheitsordnung (§3) after the bar.base_prices
        // correction below — Werkstoffe stay the scarcest good, Regolith < Organika < Werkstoffe.
        'compound_import_price' => 165,

        // Delayed Uplink-Direktimport for Regolith/Organika (Owner-Entscheidung
        // F5/A28, 2026-09-08/11) — the only two other tradeable resources besides
        // Werkstoffe. Deliberately a smaller markup than compound_import_price's
        // 1.5x (35/25=1.4x, 65/50=1.3x): the wait itself is already the "cost" of
        // bypassing production, a full instant-delivery premium on top would be a
        // double penalty for the same bypass. Cantina/Corvan (instant, no wait)
        // stay the cheaper choice whenever available — Uplink is the fallback.
        'delayed_import_price' => [3 => 35, 5 => 65],

        // Delivery delay in Sole, keyed by Uplink-Station level — the ONLY lever
        // (no Konsul-rank/knowledge/situational bonus, Owner-Entscheidung F5) so
        // the mechanic stays a pure infrastructure question. One Sol reduction
        // per level: long enough at Lv1 that it doesn't replace active play
        // (a mission/encounter cycle usually fits in between), short enough even
        // at Lv1 to resolve a within-phase progression lock. Lv3 (3 Sole) stays
        // noticeably slower than Cantina/Corvan so Uplink remains the safety net,
        // not the primary source.
        'delayed_import_delivery_ticks' => [1 => 5, 2 => 4, 3 => 3],
    ],

    // Kolonisten-Zulage (GDD §14) — player-triggered Credits→Trust action.
    // Trust deltas live in trust.events.stipend_* below (single source of truth);
    // this block only maps the UI-facing tier key to its Credits cost and event_key.
    'stipend' => [
        'tiers' => [
            'small' => ['cost' => 100, 'event_key' => 'stipend_small'],
            'medium' => ['cost' => 300, 'event_key' => 'stipend_medium'],
            'large' => ['cost' => 600, 'event_key' => 'stipend_large'],
        ],
    ],

    // Manual building repair — Regolith cost per click (1 SP), on top of 1 Construction-AP.
    // CommandCenter + Harvester are exempt (AP-only, bootstrap anchor against decay spiral).
    'build' => [
        // Flat Regolith for a level-up of any non-CC, non-Harvester building (GDD §13.7),
        // independent of build_cost. The 0 -> 1 step is paid together with the erect
        // cost on placement (Owner rule 2026-09-25, T9) — see BuildingCostService.
        // CC scales separately (config/buildings.php cc_upgrade_regolith_per_level).
        'levelup_regolith_flat' => 25,

        // Per-building per-Sol cap on AP invested toward a level-up
        // (Owner decision 2026-10-16): a time brake for Phase 1 that leaves Regolith
        // income alone and stops a building (CC included) from finishing, or gaining
        // several levels, in a single Sol. Cap = base + the engineer's specialist bonus
        // (advisor.cap_bonus_per_rank; an unavailable engineer adds nothing). base = null
        // switches the rule off. Repair and placement are not capped.
        // See App\Services\BuildingApCapService.
        'ap_cap_per_sol' => [
            'base' => 1,
        ],
    ],

    // Lab AP cap per knowledge and Sol (T43-G1, Owner decision 2026-10-25: the
    // "limited AP per Sol" principle also holds in the lab). Cap = base + the scientist's
    // specialist bonus (advisor.cap_bonus_per_rank, AP scale 2026-11-13 §11.2). base = null
    // switches the rule off. Earmarked bonus AP (ResearchService::investBonus, e.g.
    // Barkeeper) is exempt (designer assumption). See App\Services\DailyApCapService.
    'knowledge_ap_cap_per_sol' => [
        'base' => 1,
    ],

    // Rough progress words shown without a sciencelab ("stille Forschung", spec
    // 2026-11-11-tomas-rat-rueckmeldung A8): upper bounds (fraction of the levelup
    // threshold) of word 1 and word 2; above that word 3; no word at 0. PROPOSAL.
    // See ResearchService::roughProgressBand().
    'knowledge_rough_progress_bands' => [0.34, 0.67],

    // Path-building build gate (GDD §16 "Slot-System", Gate-Logik; server rule since
    // 2026-10-14): a NEW path building (sciencelab/hangar/bar) may only be placed while
    // placed path buildings < CC level − cc_level_offset. With 1: CC Lv2 → one, Lv3 →
    // two, Lv4 → all three. Already placed path buildings are never affected.
    // See App\Services\PathBuildingGateService.
    // Building level gate (player rule, 2026-10-15): a non-CC building level needs a
    // Command Center of at least the same level. Offset lowers the requirement
    // (0 = same level, 1 = one level below). Enforced in
    // BuildingService::ccLevelTooLow() via ColonyController::investBuilding() and the
    // techtree levelup path.
    'building_cc_level_offset' => 0,

    'path_building_gate' => [
        'cc_level_offset' => 1,
    ],

    'repair' => [
        // One repair click costs 1 AP and restores sp_per_click status points (AP scale
        // 2026-11-13 §6); with fewer points missing only those are restored and paid.
        'sp_per_click' => 3,
        // Regolith per restored status point (GDD §13.7): Instandhaltung [Rg/Sol] = Σ decay_rate.
        'regolith_per_sp' => 1,

        // Damage display threshold (fraction of max_status_points): tiles show the
        // damage badge/status tint only below this. The 16/20 (80%) starting damage
        // is deliberately invisible — it acts as a staggered pacing timer (decay
        // pushes Harvester below 70% ~Sol 4, Housing ~Sol 6, CC ~Sol 8), so repair
        // is taught when it first matters, not on Sol 1 (playtest review 2026-07-14).
        // Exact SP stay visible in the tile sidebar — nothing is hidden, just not
        // pushed. The teaching repair hint uses the same threshold.
        'display_threshold' => 0.70,
    ],

    // Action Points — base value for the single shared colony pool, regardless
    // of advisors. Advisors add their per-rank contribution on top (see
    // 'advisor.ap_per_rank' below). One pool for the whole colony — GDD §13.1
    // ("Ein gemeinsamer AP-Pool", Entscheidung 2026-08-02).
    'ap' => [
        'base' => 4,
    ],

    // Supply cap model — supply is not generated per tick, it is a capacity ceiling.
    // Formula: CC flat (buildings.commandCenter.supply_cap, once CC level ≥ 1)
    //   + Σ(housing instance levels) × buildings.housingComplex.supply_cap
    // clamped to cap_max. Knowledge is NOT a cap source (GDD §6).
    // Per-entity supply_cost values live in config/buildings.php (ships have none).
    // Advisors do NOT consume supply — their cost runs through Credits (see GDD §12).
    'supply' => [
        'cap_max' => 200,   // absolute hard cap across the whole colony
    ],

    // T30 §13.x/8: ship repair per ship (bay 0-3, apron included), AP only — no Regolith,
    // no Credits (repair_cost_per_point dropped). One click = ap_per_click AP → +sp_per_click SP,
    // capped at max_status_points. Ships wear only in flight (config/ships.php wear_per_sol);
    // the start gate is the return guarantee HangarBays::flightReadiness(), not a percentage.
    'ship_repair' => [
        'max_status_points' => 20,
        'sp_per_click' => 6,
        'ap_per_click' => 1,
    ],

    // Hangar — Nexus ship ordering and pending-ship lifecycle.
    'hangar' => [
        // Min CC level required to use Nexus-Kredit (take ship on debt)
        'nexus_credit_min_cc_level' => 2,

        // Trust penalty when using Nexus-Kredit (one-shot event)
        'nexus_credit_trust_penalty' => -3,

        // Ticks before an unassigned (pending) ship decays and is removed
        'pending_decay_ticks' => 5,

        // Konsul ship negotiation: credits discount per invested AP, indexed by the
        // Konsul advisor's rank. No Konsul (rank 0) => no negotiation.
        'consul_ap_discount' => [1 => 150, 2 => 180, 3 => 210],
    ],

    // Building/ship/research decay: per-entity decay_rate values live in
    // config/buildings.php, config/ships.php, config/techs.php. Over-capacity no
    // longer accelerates decay (decay.overcap_factor removed, GDD §7, A14 Owner
    // decision 2026-09-24).

    // GDD §9 "Begegnungen & Gefahren" — first-pass calibration figures (Richtwerte),
    // to be tuned after PlaytestBot runs, same convention as other "erste Fassung"
    // numbers in this file.
    'encounter' => [
        // Cooldown: no new danger WARNING for a colony within N Sols of its last
        // RESOLVED encounter (any type) — GDD §9's own flagged spiral-risk guard.
        'cooldown_sols' => 3,

        // Phase 1 ramp (2026-08-16, Owner-Entscheidung): a freshly-landed colony
        // has no mitigation infrastructure (securityHub/geology/defense all hang
        // off the Analytik-Labor, a Phase-2 building) and only ~5-10 Sol slack
        // against the Sol-30 deadline. Trigger chance ramps 0 -> full strength
        // linearly over the first N Sols of Phase 1 instead of applying full
        // strength from Sol 1 — "early is weaker", not "early is absent".
        'phase1_ramp_sols' => 15,

        'storm' => [
            // Re-calibrated 2026-09-03 (Owner-Entscheidung, Sturm-Scope-Wechsel zu
            // koloniweit): a triggered storm now hits EVERY eligible colony_zone
            // building at once (GameTick::resolveStormWarning()) instead of just
            // one, so total per-storm severity already scales with building count
            // on its own. Keeping `chance_per_building` on top double-scaled the
            // same colony-size signal into BOTH trigger frequency AND per-trigger
            // damage. `chance_per_building` removed (was 0.01); `base_chance`
            // lowered so expected building-hits/Sol for a typical 5-12-building
            // mid/late colony stays roughly in line with the old capped
            // single-target rate (0.10 chance x 1 building) instead of ballooning
            // with N. Platzhalter-Größenordnung, Nachjustierung nach Playtest
            // (siehe GDD §9 BALANCE CONCERN / §18 Regolith-Reserve-Nachtrag).
            'base_chance' => 0.035,
            'chance_per_building' => 0.0,
            'chance_cap' => 0.05,
            // Sturmfront (Druckkonzept Teil B): Sols between warning and impact; the player
            // may secure buildings in that window. An unsecured building is hit this many
            // tiers harder than its condition alone (0 = old behaviour, condition only).
            'warning_sols' => 2,
            'unsecured_tier_penalty' => 1,
        ],
        // Sichern (Sturmfront): AP per building, and how many buildings per Sol.
        'secure' => [
            'ap_per_building' => 1,
            'cap_per_sol' => 2,
        ],
        'instability' => [
            'chance_per_sol_since_relocation' => 0.0015,
            'chance_cap' => 0.05,
            'outage_sols' => 3,               // Harvester produces nothing for N Sols on trigger
        ],
        'plague' => [
            'chance_per_sol_when_emergent' => 0.05,   // only rolled when hunger_streak≥3 or trust<trust_below
            'trust_below' => 15,               // trust branch: band "riot" (T59)
            'debuff_sols' => 5,
            'ap_reduction' => 1,               // AP taken off the pool while active (absolute, AP scale 2026-11-13 §4)
        ],

        // Outcome tiers (GDD §9 table) — SP% thresholds and consequences.
        'damaged_threshold_pct' => 0.66,   // ≥66% SP → Abgewehrt; below → Beschädigt tier starts
        'critical_threshold_pct' => 0.33,  // <33% SP → Kritisch
        'damaged_sp_loss_pct' => 0.20,     // fraction of max_status_points lost on Beschädigt
    ],

    // Advisor rank-up: cumulative active_ticks required per rank (rank => ticks).
    // Configurable so balancing can be adjusted after first playtest (see GDD §8).
    'advisor' => [
        // Stretched 2026-07-19 (was [1=>10, 2=>20]) — gives the colony time to build
        // income infrastructure (Uplink Station) before upkeep escalates. See GDD
        // §18 task_credit_reserve. (Konsul-Handelsvertrag mentioned here originally
        // was removed 2026-09-09, see game.credits above.)
        'rank_thresholds' => [1 => 15, 2 => 45],
        // AP scale 2026-11-13 §11.1 option B: rank 1 adds +1 pool and +1 field cap, rank 2
        // +1 field cap, rank 3 +1 pool. Pool contribution per rank:
        'ap_per_rank' => [1 => 1, 2 => 1, 3 => 2],
        // Field cap bonus per rank ("Fach-Deckel"): engineer -> building cap
        // (build.ap_cap_per_sol), scientist -> lab cap (knowledge_ap_cap_per_sol), pilot ->
        // training cap (path_depth.training_ap_cap_per_sol). Unavailable advisors add nothing.
        'cap_bonus_per_rank' => [1 => 1, 2 => 2, 3 => 2],
        // One-time Credits cost when advisor is promoted to this rank (keyed by target rank).
        // If user cannot afford it the promotion is deferred until next tick (ROADMAP Phase 3a).
        // Rank-3 cost lowered 400 → 250 (GDD §18.4 Nachtrag 2026-08-14) — up to
        // 3 advisors promoting near-simultaneously around Phase-2-Sol 45-60 could
        // stack to 1200 Cr in one-time cost right when the ongoing upkeep jump
        // (see 'upkeep' below) also hits, compounding the Post-Phase-1 collapse.
        'promotion_costs' => [2 => 150, 3 => 250],
        // Slot system: CC level = number of advisor slots (max 4).
        // Formula: min(cc_level, max_slots)
        'max_slots' => 4,
        // Credits deducted from the owning user each tick per active advisor (GDD §12).
        // Processed in GameTick after passive Credits income to prevent false-negative
        // deficits when income and upkeep fire in the same tick.
        // Flattened 2026-07-19 (was [1=>10, 2=>50, 3=>160]) — the old Rang-2 cliff made
        // 3 advisors at rank 2 cost 150 Cr/Tick against ~30-70 Cr/Tick income, a
        // structural collapse no player action could prevent (GDD §18 task_credit_reserve).
        // Flattened again 2026-08-14 (was [1=>10, 2=>30, 3=>80]) — the 07-19 fix only
        // checked the Rang-2 case; the Rang-2→3 jump stayed at 2.67× and was the actual,
        // *permanent* Post-Phase-1 collapse trigger (advisors never demote). See GDD §18.4
        // Nachtrag 2026-08-14 for the full break-even derivation.
        // Rank-3 50 → 35 (2026-08-18, game-designer review): with the 4th advisor
        // slot now reachable (max_slots above), 4× Rank-3 = 200 Cr/Tick against a
        // realistic ~110-155 Cr/Tick non-Cantina income — structurally negative.
        // 35 brings 4× Rank-3 down to 140 Cr/Tick, a small positive-to-neutral
        // margin instead of -40 to -90 Cr/Tick (see docs re: Post-Phase-1 collapse,
        // ROADMAP.md "Offene Pfad-Paritäts-Fragen").
        'upkeep' => [1 => 10, 2 => 25, 3 => 35],
    ],

    // Passive Credits income per tick (GDD §3).
    // Applied in GameTick step 8b (generatePassiveCredits), after resource generation.
    'credits' => [
        // Flat Cr/Tick subsidy from the Nexus for every colony that has CC > 0.
        // 30 → 50 (GDD §18.4 Nachtrag 2026-08-14) — this is the only income source
        // with no building/advisor prerequisite at all, so it has to carry the
        // absolute floor regardless of path choice (Sciencelab/Hangar/Cantina).
        'nexus_subsidy' => 50,
        // "Relaisvergütung" — Cr/Tick per Uplink Station level, paid by the Nexus for
        // the relay/sensor infrastructure the station hosts on its network (GDD §3).
        // Not housing-based: colonists' living quarters have no thematic connection
        // to Nexus relay capacity, and Uplink Station (CC Lv2+, single instance) is
        // the building that already gates every other Nexus-facing mechanic
        // (deep-scan cost, direct import, merchant frequency).
        // 20 → 35 (GDD §18.4 Nachtrag 2026-08-14) — Uplink Station doesn't conflict
        // with the Sciencelab/Hangar/Cantina path choice (separate CC-Lv2 gate), so
        // it's the deliberate active-effort lever for players who skip the Cantina.
        // 35 → 45 (2026-08-18, game-designer review): non-Cantina paths' income
        // (nexus_subsidy + this + episodic missions) still sat below 4-advisor
        // upkeep even after the upkeep[3] cut above — this is the second, smaller
        // lever, chosen because it's path-neutral (doesn't inflate the already
        // overcompensating Cantina/Corvan channel).
        'relay_bonus_per_uplink_level' => 45,
        // Konsul "Handelsvertrag" (unconditional Cr/Tick contract income once a
        // Konsul was assigned and the Cantina built) removed entirely (Owner-
        // Entscheidung F3/A22, 2026-09-09) — it was stronger than the comparable
        // Analytiker/Raumfahrer levers with no further player action required,
        // a Pfad-Paritätsverletzung (GDD §4b). No replacement mechanic planned.
    ],

    // Bar/Cantina NPC offer generation (GDD §12 Kanal 1).
    // base_prices: Cr per 1 unit of tradeable resource (before variance/discount).
    //   Also read by MerchantService for Corvan's buy offers (game.merchant.commodity).
    // price_variance: ±fraction applied to base price (pseudo-random per offer).
    // trader_discount: Rank 0 = no trader. Rank 1 gives 10% — Junior must have visible value.
    //   The Konsul source of the Cantina channel's Handelsvorteil (A13): read ONLY by
    //   TradeAdvantageService and added there to the other sources — never baked into
    //   offers at generation time (offers store base terms only).
    // trade_terms: Handelsvorteil rules (GDD §12, A13).
    //   fixed_price_offers: Corvan's sell lots (visit_id set, Credits on the get side)
    //     get neither Handelsvorteil nor negotiation — Verkaufs-Credits are fixed.
    //   silent_cap: silent guard rail per channel, never a player-facing rule (current
    //     sources max out at 0.54 / 0.24 / 0.24, well below these).
    // guest_count: [min, max] NPC guests per tick keyed by trader rank. Guests
    //   mostly barter (resource↔resource) — Credits-Handel is otherwise Corvan's
    //   domain (GDD §12 Kanal 1 "Corvan wird die zentrale Handelsfigur der
    //   Cantina", Freigegeben 2026-08-05) — with ONE deliberate, rare exception:
    //   regolith_sell_offer_chance_pct (T10, Owner-Entscheidung 2026-09-28,
    //   "Eher sollte man Regolith verkaufen um Credits zu bekommen, statt
    //   andersrum"). NOT routed through Corvan/game.merchant.commodity (that
    //   stays Organika-only) — a Regolith→Credits sell offer occasionally
    //   appears in the anonymous guest rotation instead, clearly rarer than
    //   the normal barter offers.
    // regolith_sell_offer_chance_pct: per-guest-slot chance (0-99) that
    //   generateOffersForColony() generates a Regolith->Credits sell offer
    //   instead of a normal barter offer. 12 (~1 in 8 guest slots) — well
    //   below the barter baseline (88%), matching the Owner's "seltener als
    //   die normale Ressourcen-Rotation" requirement without being so rare it
    //   never shows up within a run.
    // ap_cost_accept: AP consumed when the player accepts any bar offer (shown as chip on button).
    // level_offer_duration: how many ticks an offer stays valid, keyed by bar building level.
    // level_max_concurrent: max simultaneous active *guest* offers per colony, keyed by
    //   bar level — Corvan's commodity offers (bar_offers.visit_id set) have their own
    //   budget (game.merchant.commodity) and are excluded from this cap.
    'bar' => [
        // Rg 30→25 / Or 50 (unverändert) / Wk 60→110 (GDD §13.7 "Korrektur durch die
        // Knappheitsordnung", 2026-08-03): respektiert §3 Regolith < Organika < Werkstoffe —
        // der Abstand Organika↔Werkstoffe war zu klein, um "deutlich knapper" zu zeigen.
        'base_prices' => [3 => 25, 4 => 110, 5 => 50], // regolith, compounds, organics
        'price_variance' => 0.20,
        'trader_discount' => [0 => 0.00, 1 => 0.10, 2 => 0.20, 3 => 0.30],
        'trade_terms' => [
            'fixed_price_offers' => true,
            'silent_cap' => ['bar' => 0.60, 'merchant' => 0.60, 'nexus' => 0.25],
            // Silent guard rail on the TOTAL Cantina-Verhandlung success chance (rank base +
            // trade knowledge); never explained to the player (GDD §12, A13).
            'negotiate_chance_max' => 0.95,
        ],
        'guest_count' => [0 => [0, 1], 1 => [0, 1], 2 => [0, 2], 3 => [1, 2]],
        // T60 (owner 2026-11-20): besides Tomas, this many figures sit in the cantina per
        // Sol (rolled per Sol); the travelling merchant comes first, the rest is chance.
        // Figures outside the cast have no offers or conversations that Sol.
        'guests_per_sol' => ['min' => 1, 'max' => 3],
        'regolith_sell_offer_chance_pct' => 12,
        'offer_duration' => 2,  // fallback when bar level unknown
        'ap_cost_accept' => 1,  // AP scale 2026-11-13: 2 → 1
        'level_offer_duration' => [1 => 2, 2 => 3, 3 => 3, 4 => 3, 5 => 4],
        'level_max_concurrent' => [1 => 2, 2 => 3, 3 => 4, 4 => 5, 5 => 6],

        // Cantina-Verhandlung (Risiko-Handel, GDD §12 Kanal 1) — Konsul (advisor_trader)
        // muss zugewiesen und verfügbar sein (kein Rang-Minimum über Rang 1 hinaus).
        // Owner-Entscheidung A13 (2026-09-20, game-designer-kalibriert, Kalibrierung offen):
        // Verhandeln kostet gleich viele AP wie Annehmen — der Preis des Risikos ist der
        // komplette Verlust des Angebots bei einem fehlgeschlagenen Wurf, nicht AP-Rechnerei.
        // Der Aufschlag ist konstant und wirkt additiv auf die Get-Seite (base x (1 + Handelsvorteil
        // + Aufschlag)); die Chance steigt mit dem Rang (+ trade-Kenntnis, knowledge.php).
        'ap_cost_negotiate' => 1,  // = ap_cost_accept
        'negotiate_success_chance' => [0 => 0.0, 1 => 0.60, 2 => 0.65, 3 => 0.70],
        'negotiate_bonus' => [0 => 0.0, 1 => 0.20, 2 => 0.20, 3 => 0.20],

        // Cantina-Begegnungspool (GDD §12 Kanal 1, Owner-Entscheidung F3/2026-09-09):
        // replaces the struck Konsul-Handelsvertrag as the Pfad-C Credits lever. One
        // shared event slot, single roll picks at most one of the three outcomes
        // below — never three independent spawn checks (spam/stacking risk with
        // Corvan + guest rotation). Scales with BAR LEVEL, never Konsul rank (that
        // was the exact mistake the removed contract made). Values are a first pass
        // for the mechanical skeleton, not a calibrated balance — see A34-style
        // recalibration after a real playtest batch.
        'encounter' => [
            // ×2 (Owner 2026-09-30: events more frequent) — was 0.10/0.14/0.18/0.22/0.26.
            'spawn_chance_per_level' => [1 => 0.20, 2 => 0.28, 3 => 0.36, 4 => 0.44, 5 => 0.52],
            'offer_duration' => 2, // ticks an unaccepted encounter stays available
            'ap_cost_accept' => 1,

            // Wette — bound to Zara (Professional Gambler). Stake is lost entirely on failure.
            'wager' => [
                'stake_resource_id' => 3, // regolith
                'stake_amount_per_level' => [1 => 15, 2 => 20, 3 => 25, 4 => 30, 5 => 35],
                'win_chance' => 0.45,
                // ×2 (Owner 2026-09-30, task_credit_reserve: Credits come from missions/events)
                'payout_credits_per_level' => [1 => 80, 2 => 110, 3 => 140, 4 => 170, 5 => 200],
            ],

            // Auktion / Ausschuss-Ankauf — bound to Voss (Scrap Dealer). Guaranteed,
            // resolves immediately, no chance involved.
            'auction' => [
                'give_resource_id' => 5, // organics — the colony's structural surplus
                'give_amount_per_level' => [1 => 20, 2 => 30, 3 => 40, 4 => 50, 5 => 60],
                // ×2 (Owner 2026-09-30, task_credit_reserve: Credits come from missions/events)
                'payout_credits_per_level' => [1 => 50, 2 => 76, 3 => 100, 4 => 126, 5 => 150],
            ],

            // Kurzzeit-Kontrakt — deliberately NOT character-bound (generic "the
            // colony found a short-term buyer"). Credits/tick for a fixed window,
            // then ends automatically.
            'contract' => [
                // ×2 (Owner 2026-09-30, task_credit_reserve: Credits come from missions/events)
                'credits_per_tick_per_level' => [1 => 16, 2 => 24, 3 => 32, 4 => 40, 5 => 48],
                'duration_ticks' => 3,
            ],
        ],

        // Deva & Lenn Vier-Ausgänge-Pool (GDD §12 "Deva & Lenn — taktische
        // Information", A42) — a third, independent Cantina special-event
        // channel: it does NOT share the "at most one Cantina special event
        // per tick" slot with bar.encounter (A35) / bar.concern (A41) — it
        // rolls on its own, every tick, in parallel. Flat spawn chance (NOT
        // scaled by bar level, unlike encounter/concern) — deliberately more
        // frequent/repeatable over the whole run (see BarService::
        // generateInformationEncounterForColony()).
        //
        // Each figure (veteran/Deva, ai_researcher/Lenn) has 4 possible
        // outcomes, one drawn per encounter: 2 MECHANICAL (usable once per
        // run each — see colony_information_pool_state.*_used) + 2 NARRATIVE
        // (flavor-only, unlimited). See BarService::rollInformationOutcome().
        'information_pool' => [
            'spawn_chance_per_tick' => 0.12, // ×2 (Owner 2026-09-30: events more frequent), was 0.06
            'character_split' => 0.50, // roll < split -> veteran (Deva), else ai_researcher (Lenn)
            'offer_duration' => 2, // ticks an unresolved encounter stays available

            // Deva (veteran) — Military Veteran.
            'veteran' => [
                // Mechanical A "Drill-Reaktionspuffer": halves the consequence
                // of the next triggered Instabilität (outage) and cancels the AP malus of
                // the next Seuche (AP scale 2026-11-13 §4) — see
                // GameTick::rollInstability()/rollPlague() consuming
                // colony_information_pool_state.active_drill_buffer.
                'drill_buffer_reduction_pct' => 0.50,
                // Mechanical B: player picks geology OR health to receive
                // bonus AP via ResearchService::investBonus().
                'knowledge_boost_ap' => 5,
                'knowledge_choices' => ['geology', 'health'],
            ],

            // Lenn (ai_researcher) — Unlicensed AI Researcher.
            'ai_researcher' => [
                // Mechanical A: next exploreTile() call costs 0 AP
                // (100% discount, not a partial one) — see
                // colony_information_pool_state.active_nav_voucher, consumed
                // by ColonyTileService::exploreTile().
                // Mechanical B: fixed target (cartography), no player choice.
                'knowledge_boost_ap' => 5,
                'knowledge_target' => 'cartography',
            ],
        ],

        // story_hook Cantina-Begegnungen (A36) — pure Flavor, kein Ressourcen-/
        // Credits-Effekt (Leitplanke §12). Deterministisch pro Sol, kein DB-State
        // nötig: derselbe Roll gilt für die ganze Dauer eines Ticks.
        'story_encounter' => [
            'chance' => 0.30,
            'slugs' => ['preacher', 'founder', 'stranger'],
        ],

        // Charakter-Anliegen (A41, GDD §12) — a second, independent Cantina
        // special-event slot. Rolled ONLY when the encounter roll above did NOT
        // fire in the same tick (at most 1 Cantina special event per tick,
        // total). Nine figures, each with a bespoke reward — see
        // BarService::resolveConcern(). Owner decision 2026-09-17: this is the
        // one exception to the story_hook "flavor-only" Leitplanke — founder,
        // preacher and stranger DO get a mechanical concern here (see the
        // corrected comment on config/characters.php).
        'concern' => [
            // ×2 (Owner 2026-09-30: events more frequent) — was 0.05/0.07/0.09/0.11/0.13.
            'spawn_chance_per_level' => [1 => 0.10, 2 => 0.14, 3 => 0.18, 4 => 0.22, 5 => 0.26],
            'offer_duration' => 2, // ticks an unresolved concern stays available
            'character_cooldown_sols' => 5, // same figure not rolled again within N Sol
            'character_weights' => [
                'mechanic' => 3, 'doctor' => 3,
                'smuggler' => 2, 'prospector' => 2, 'mercenary' => 2, 'founder' => 2, 'preacher' => 2,
                'information_broker' => 1, 'stranger' => 1,
            ],
            // AP scale 2026-11-13 §11.3: 2/3 AP -> 1, 4 AP -> 2.
            'ap_cost' => [
                'smuggler' => 2, 'information_broker' => 1, 'mechanic' => 1, 'doctor' => 1,
                'prospector' => 1, 'mercenary' => 1, 'founder' => 1, 'preacher' => 1, 'stranger' => 2,
            ],
            'success_chance' => [
                'smuggler' => 1.0, 'information_broker' => 1.0, 'mechanic' => 1.0, 'doctor' => 1.0,
                'prospector' => 0.50, 'mercenary' => 1.0, 'founder' => 0.70, 'preacher' => 0.65, 'stranger' => 0.35,
            ],

            // Dax — unofficial delivery cover. Reward: a free ship, granted the
            // same way a Nexus purchase would deliver one (HangarService), just
            // without the Credits cost. Drone (id 85) — cheapest, lowest hangar
            // level requirement, matches the "off the books" flavor.
            'smuggler' => ['ship_id' => 85],

            // Vesper — insider knowledge on building flaws. One-time voucher of
            // discount_ap AP (absolute, AP scale 2026-11-13 §4), no expiry, consumed by
            // the next building level-up the colony completes (ProjectBonusService).
            'information_broker' => ['discount_ap' => 2],

            // Sarka — needs a hand at the systems. Injected via
            // ResearchService::investBonus() — same earmarked-AP mechanism as
            // Tomas' bartender bonus (A40), bypasses the shared pool's
            // availability gate for the bonus itself (the concern's own AP cost
            // still comes out of the shared pool like any other concern).
            'mechanic' => ['ap_bonus' => 2],

            // Maret — spare parts for medical equipment. Compounds, scaled by
            // bar level (same scaling shape as encounter.auction above).
            'doctor' => ['compounds_amount_per_level' => [1 => 15, 2 => 16, 3 => 17, 4 => 18, 5 => 20]],

            // Fen — a lead on a deposit, unconfirmed.
            'prospector' => ['regolith_min' => 20, 'regolith_max' => 30],

            // Juno — security consulting fee.
            'mercenary' => ['credits_min' => 60, 'credits_max' => 100], // ×2 (Owner 2026-09-30, task_credit_reserve: Credits come from missions/events)

            // Aldra — old founder blueprints. Smaller, time-limited voucher —
            // expires after voucher_expires_sols Sol if unused.
            'founder' => ['discount_ap' => 1, 'voucher_expires_sols' => 10],

            // Sorel — a community dispute to mediate. Trust-only reward/penalty,
            // fired via TrustService (see game.trust.events below), no
            // resource/Credits amount here.
            'preacher' => [],

            // The Mysterious Figure — a nameless job, no context given. A pure
            // stake wager: Werkstoffe in, Credits out on success, stake fully
            // lost on failure either way (no Trust effect in either direction).
            'stranger' => ['stake_min' => 40, 'stake_max' => 50, 'payout_min' => 150, 'payout_max' => 180],
        ],
    ],

    // Charakter-Kodex (A42, GDD §12) — pure lore/meta progression for the whole
    // Cantina cast, no gameplay effect, user-persistent across runs. See
    // CharacterCodexService::recordProgress().
    'character_codex' => [
        'entries_per_character' => 5,
    ],

    // Cantina-Barkeeper Tomas (A40, GDD §12) — the one permanent Cantina character
    // with no random spawn. "Mit Tomas reden" costs no AP and no pool lock; instead
    // Tomas injects AP directly into a knowledge investment chosen by the player.
    'bartender' => [
        // Earmarked AP of one piece of advice, injected via ResearchService::investBonus().
        'ap_bonus' => 1,
        // How often Tomas gives advice (every N Sols), keyed by his relationship level
        // (colony_path_levels, kind 'character', key 'bartender'). Level 0 ("fremd") is
        // missing on purpose: no advice at all. AP scale 2026-11-13 §6: the relationship
        // raises the frequency, not the amount.
        'advice_every_sols_by_relationship_level' => [1 => 3, 2 => 3, 3 => 2, 4 => 2, 5 => 1],
    ],

    // Trust system (GDD §14, T59 spec 2026-11-14-vertrauen-skala.md).
    // Formula: clamp(base + Σbuildings + Σresearches + clamp(Σships, ±ships_cap) + events + hunger, min, max)
    // Trust is recalculated every Sol from these sources, it is not a stored balance.
    // Per-entity trust_per_lv / trust_per_unit values live in config/buildings.php,
    // config/knowledge.php and config/ships.php — TrustService reads from those files.
    // No factors (Owner 2026-11-14): trust acts only through the absolute AP of its band.
    'trust' => [
        // resource_id in colony_resources where the trust value is stored (res_trust).
        'resource_id' => 12,
        // Scale 0..100, base value 50 is part of every sum (start = base).
        'min' => 0,
        'max' => 100,
        'base' => 50,
        // Bands, ascending; lower bound inclusive, each band runs up to the next one's min.
        // ap = absolute AP added to (or taken from) the colony pool.
        'bands' => [
            ['key' => 'riot', 'min' => 0, 'ap' => -2],
            ['key' => 'restless', 'min' => 15, 'ap' => -1],
            ['key' => 'stable', 'min' => 40, 'ap' => 0],
            ['key' => 'content', 'min' => 60, 'ap' => 1],
            ['key' => 'euphoric', 'min' => 80, 'ap' => 2],
        ],
        // Hard cap for total ship trust contribution (before global clamp).
        'ships_cap' => 15,
        // Aftereffect profiles (T40): share of an event's delta per Sol of age (index 0 = the Sol it
        // takes effect). 'instant' = one Sol only. 'merchant_boost' turns +8 into 8, 6, 5, 3, 2.
        // 'fade5' is prepared for the measurement step and not assigned to any event yet.
        'event_profiles' => [
            'instant' => [100],
            'fade5' => [100, 80, 60, 40, 20],
            'merchant_boost' => [100, 75, 63, 38, 25],
        ],
        // Profile per event type; types not listed use 'instant'.
        'event_profile' => [
            'merchant_trust_boost' => 'merchant_boost',
        ],
        // Cap on the summed event part of trust (± value); null = no cap. Height pending measurement.
        'event_cap' => null,
        // Event trust effects (the profile above decides how many Sols they last).
        // Multiple events of the same key fired in one tick do NOT stack — strongest wins;
        // the same key fired in different Sols adds up while their aftereffects overlap.
        // Values halved for the 0..100 scale (T59 §2.3), ladders kept distinguishable.
        'events' => [
            'building_level_up' => 1,
            'research_level_up' => 1,
            'trade_success' => 1,
            'treaty_signed' => 2,
            'nexus_credit' => -3,  // trust penalty when ship is acquired on Nexus-Kredit
            'well_fed' => 1,       // colony's Organika stock covered the food need this Sol
            'encounter_won' => 1,  // successful protective/aid action (e.g. mission_aid_transport)
            'encounter_lost' => -2,        // damaged outcome (GDD §9, 33-65% SP)
            'colony_threatened' => -3,     // critical outcome (GDD §9, <33% SP)
            'stipend_small' => 1,  // Kolonisten-Zulage (GDD §14) — see stipend.tiers above
            'stipend_medium' => 2,
            'stipend_large' => 3,
            'story_concern_resolved' => 2,  // Sorel/preacher Cantina-Anliegen (A41) resolved successfully
            'story_concern_failed' => -1,   // Sorel/preacher Cantina-Anliegen (A41) failed
            'merchant_trust_boost' => 8,    // merchant item trust_boost (fades via event_profile)
        ],
    ],

    // Organika provisioning — the colony eats Organika (resource 5) each Sol.
    // Consumption = floor(present_colonists / supply_per_eater); present = used supply
    // minus colonists departed through over-capacity (GDD §6). Stock covers it → well_fed
    // (+trust); stock short → trust penalty by the share of unfed colonists
    // (see TrustService::hungerPenalty), making bioFacility a must-have. Missions also
    // burn Organika as crew provisions at dispatch.
    'food' => [
        'supply_per_eater' => 1,     // 1 Organika per colonist per Sol (T43-G7, 2026-10-25) → food_need = employed
        'well_fed_trust' => 1,       // (documented; actual bonus via trust.events.well_fed)
        'hunger_share_malus' => 60,  // trust penalty with everybody unfed; scales with the unfed share
        'hunger_base_malus' => 1,    // smallest penalty of any hungry Sol
        // mission dispatch costs moved to config/missions.php (ap_per_sol, organika_per_sol)
    ],

    // Housing loss (GDD §6 "Wohnraumverlust — Konsequenzen", T43-G9, option A2): no
    // config values. Colonists = housing (stored supply cap), employed = min(colonists,
    // workplaces), unfilled workplaces cut raw-material production by the employed
    // share (ResourcesService::staffingShare()), the build gate stays closed until
    // enough free colonists are back. No grace period, no departure, no dismissal.

    // CC-Level gate for knowledge research levels 4 and 5.
    // A colony must have CommandCenter (ID 25) at this level before a Kenntnis
    // can be levelled to the corresponding level.
    // Enforced in ResearchService::levelupBlocker() (returns 'knowledge_cc_gate').
    //
    // Format: knowledge_level => required_cc_level
    'knowledge_cc_level_cap' => [
        4 => 4,  // CC Lv4 required to reach knowledge Lv4
        5 => 5,  // CC Lv5 required to reach knowledge Lv5
    ],

    // Run structure — one run = one expedition with a defined start, goal and end (GDD §15).
    'run' => [
        'allow_multiple' => (bool) env('GAME_ALLOW_MULTIPLE_RUNS', false),
        'tick_limit' => 100,    // total ticks per run (60–100, default 100)
        'trust_fail_threshold' => 5,    // instant fail when trust drops below this value (0..100 scale, T59)
        // Trust warning (GDD §18.2): a one-time Nexus-Funk warning fires below `nexus_warning`.
        // Must stay above trust_fail_threshold. The header chip colour follows the trust band.
        'trust_warning' => [
            'nexus_warning' => 10,
        ],
        // Loan every run starts with: start Credits and start Nexus debt are the same money.
        'start_loan' => 3000,
        'nexus_debt_fail_threshold' => 12000,  // instant fail when nexus_debt exceeds this value
        'phase1_deadline_sol' => 20,    // hard fail if Phase 1 isn't complete by this Sol (checkFailStates)
        'phase1_warning_sol' => 17,     // escalating Nexus warning if Phase 1 still incomplete by this Sol
        // Invariant: phase1_warning_sol must stay below phase1_deadline_sol, or the warning
        // and the hard fail would land on the same tick.
        // Phase-2 Sol by which the 1st, 2nd and 3rd drawn objective card opens at the
        // latest (Owner 2026-11-30; values from GDD §17.1, untested). Progress opens a
        // card earlier, `announced` tasks are open from the start.
        'objective_reveal_by_sol' => [0, 5, 12],
        'task_pool' => [       // all available Phase-2 task keys (each needs an entry in `tasks`)
            'task_nexus_repayment',
            'task_colony_prosperity',
            'task_research_lead',
            'task_self_sufficiency',
            'task_expedition_coverage',
            'task_engineering_output',
            'task_trade_volume',
            'task_research_breadth',
            'task_mission_variety',
            'task_cantina_circle',
            'task_nexus_delivery',
        ],

        // Phase-2 objective parameters (GDD §15 Aufgabenpool, §18.4 Kalibrierregeln,
        // docs/game-reference.md §18, spec docs/superpowers/specs/2026-11-25-run-ziele-umbau.md).
        // Read by RunTaskCatalog / RunProgressService; the objective labels show exactly
        // these values.
        //   category — combo blacklist: at most one 'economy' task per draw
        //   horizon  — 'medium' (an activity or income, progress from Phase-2 start) or
        //              'long' (maturity of the whole colony, late gates). Every draw holds
        //              at least one of each (Owner 2026-11-24, RunProgressService::selectObjectives())
        //   opening  — optional 'sciencelab' | 'hangar' | 'bar': drawn only after that
        //              opening (first path building); every draw holds exactly one such
        //              task and two general ones (spec 2026-11-27)
        //   type     — 'counter' (current state vs. target) or 'streak' (consecutive
        //              Sols; the best streak so far counts for the Nexus checkpoints)
        //   target   — completion value (count or streak length in Sols)
        // Calibration rule (Owner 2026-09-26): without targeted play at Sol ~90 at
        // the earliest, with targeted play at Sol 70–85 (medium in the front part,
        // long in the back part of that corridor). Values from 2026-11-26 are
        // proposals until measurement M5.
        'tasks' => [
            // Owner 2026-11-24 (spec §3.2): sum of the ranks of all advisors on the colony,
            // temporarily withdrawn ones included, no acceleration mechanic. Rank 1 on
            // hiring, 2 after 15, 3 after 45 active Sols; at most 4 advisors (max 12).
            // 11 = three at rank 3 plus one at rank 2 — still needs the fourth slot.
            'task_senior_advisors' => ['category' => 'personal', 'horizon' => 'long', 'type' => 'counter', 'target' => 11],
            // Owner decision 2026-10-01: 6000 Credits held for 20 Sols (was 4000/10).
            // Batch 2026-09-30 (rewards ×2, bots saving while the objective is open):
            // saving play builds ~110 Cr/Sol and hit 4000 around Sol 35, so 4000/10
            // completed at Sol 44–45, far ahead of the 70–85 corridor. 6000/20 projects
            // to roughly Sol 72–77 — sustained prosperity rather than a peak.
            // Owner 2026-11-29: no longer drawn (replaced by task_nexus_repayment);
            // the definition stays for running games.
            'task_credit_reserve' => ['category' => 'economy', 'horizon' => 'medium', 'type' => 'streak', 'target' => 20, 'threshold' => 6000],
            // Owner 2026-11-29 (spec 2026-11-29-vorschuss-tilgen): `target` rates of `rate`
            // Credits, at most one every `interval` Sols. The first rates clear
            // run.start_loan, the rest is the Nexus' share. Values unmeasured.
            'task_nexus_repayment' => ['category' => 'economy', 'horizon' => 'medium', 'type' => 'counter', 'target' => 8, 'rate' => 1000, 'interval' => 8, 'announced' => true],
            // R1 (Owner 2026-10-01): confirmed by the batch 2026-10-01 — 8/8 completed
            // at Sol 82–95 for incidental and targeted play alike (old threshold 70
            // was unreachable). T59 (Owner 2026-11-14): trust at least in band
            // `min_band` for `target` Sols — the raw number is hidden from the player.
            'task_colony_prosperity' => ['category' => 'diplomacy', 'horizon' => 'long', 'type' => 'streak', 'target' => 12, 'min_band' => 'content'],
            // Owner 2026-11-24 (spec §3.1): sum of the levels of all knowledges, however
            // reached (own research or silent research). Breadth is cheaper per level,
            // depth has the stronger effects. Owner 2026-11-26: one target for every
            // opening — since #498 every knowledge hangs on its own building, the
            // science lab is no gate any more. Re-measure in M5.
            // Owner 2026-11-29: 16 -> 18, unmeasured (spec 2026-11-27 §11).
            'task_research_lead' => ['category' => 'research', 'horizon' => 'medium', 'type' => 'counter', 'target' => 18, 'opening' => 'sciencelab'],
            // Owner 2026-11-24 (spec §3.3): "produce more than you eat". A Sol counts when
            // the own harvest (Agrardom + agronomy, after the staffing share) covers the
            // colonists' Organika need, that need is at least `min_fed` and nobody went
            // hungry. Stock, trade, missions and events don't count. One Agrardom tops out
            // at ~73 Organika per Sol, so 55 leaves a band of ~18 colonists.
            'task_self_sufficiency' => ['category' => 'survival', 'horizon' => 'long', 'type' => 'streak', 'target' => 35, 'min_fed' => 55],
            // Owner 2026-11-27: only hard missions count (before: 'normal', so every
            // courier run counted — M7: reached around Sol 50 without targeted play).
            // Successful missions at difficulty >= min_difficulty
            // (order: game.missions.difficulty.order). Target unmeasured since the change.
            'task_expedition_coverage' => ['category' => 'exploration', 'horizon' => 'medium', 'type' => 'counter', 'target' => 10, 'min_difficulty' => 'hard', 'opening' => 'hangar'],
            // Sum of building levels, every instance with its own level. Spec §3.4
            // (2026-11-25): 35 → 32 — M4 focus Labor Seed 5 reached 32 at Sol 80, incidental
            // play ends at 24–33. Not lower: since #497 the bot builds more housing.
            'task_engineering_output' => ['category' => 'research', 'horizon' => 'long', 'type' => 'counter', 'target' => 32],
            // R1 (Owner 2026-10-01): 7 → 8 — with 7 incidental play completed at Sol
            // 79–86, ahead of the ~90 rule. Purchased merchant items in this run.
            'task_trade_volume' => ['category' => 'economy', 'horizon' => 'medium', 'type' => 'counter', 'target' => 16, 'opening' => 'bar'],
            // Long-horizon opening objectives (spec 2026-11-27). All targets are
            // assumptions until the bot plays them and a batch measures them.
            // Sum of knowledge levels without the two every colony raises anyway.
            // Owner 2026-11-29: 11 -> 13, unmeasured (spec 2026-11-27 §11).
            'task_research_breadth' => ['category' => 'research', 'horizon' => 'long', 'type' => 'counter', 'target' => 13, 'excluded' => ['geology', 'agronomy'], 'opening' => 'sciencelab'],
            // Mission types (catalog keys) flown successfully at least once, any difficulty.
            'task_mission_variety' => ['category' => 'exploration', 'horizon' => 'long', 'type' => 'counter', 'target' => 9, 'opening' => 'hangar'],
            // Relationship levels of the `count` closest figures, each capped at `level`.
            // Not 'economy': that would lock the credit reserve out of cantina draws.
            // Owner 2026-11-29: 16 -> 18 (maximum count × level = 20), unmeasured.
            'task_cantina_circle' => ['category' => 'social', 'horizon' => 'long', 'type' => 'counter', 'target' => 18, 'count' => 5, 'level' => 4, 'opening' => 'bar'],
            // Owner 2026-11-28 (spec 2026-11-28-lieferauftrag): `target` fixed packets to
            // the Nexus, at most one per `interval` Sols — the pace asks for early planning
            // of all three goods. Values unmeasured. `announced`: visible from Phase-2
            // start — it only progresses by deliberate action.
            'task_nexus_delivery' => ['category' => 'logistics', 'horizon' => 'medium', 'type' => 'counter', 'target' => 6, 'interval' => 12, 'packet_regolith' => 60, 'packet_organics' => 40, 'packet_compounds' => 6, 'announced' => true],
        ],

        // Nexus checkpoints in PHASE-2 Sols (GDD §15 "2 von 3", §18.4). Each is
        // evaluated once, on exactly that Phase-2 Sol, and checks progress rather
        // than completion as a rising ladder: `requirements` lists one minimum
        // progress percentage per objective, each met by a different objective
        // (100 = completed). Streak objectives count with their best streak.
        // A miss fires `event`; `advisor_lock_sols` > 0 additionally locks one
        // random active advisor for that many Sols (sanction).
        // Owner-confirmed ladder (A45, 2026-09-26): Sol 65 as set by the Owner,
        // Sol 30/50 proposed and confirmed. Phase-2 Sol 65 ≈ total Sol 80–85.
        'nexus_checkpoints' => [
            30 => ['requirements' => [50], 'event' => 'run.nexus_warning_sol30'],
            50 => ['requirements' => [75, 50], 'event' => 'run.nexus_warning_sol50'],
            65 => ['requirements' => [100, 75], 'event' => 'run.nexus_sanction_sol65', 'advisor_lock_sols' => 1],
        ],
        // Countdown message at tick_limit − this many Sols (total Sol, not Phase-2
        // Sol; GDD §18.2 Fail State 3).
        'countdown_sols_before_limit' => 20,

        // Score formula weights (GDD §15 "Highscore").
        // score = (tasks_done × w_task) + (tick_limit - done_at_tick) × w_tick + (credits_remaining / w_credits) + (trust_at_end × w_trust)
        'score_weights' => [
            'task_completed' => 1000,  // per completed objective
            'ticks_saved' => 10,  // per tick below tick_limit when last objective was met
            'credits_divisor' => 10,  // remaining credits divided by this value
            'trust_multiplier' => 5,  // trust value at run end × this value
        ],
    ],

    // Traveling Merchant (Corvan Ashe) — GDD §12 Kanal 1 "Corvan wird die zentrale
    // Handelsfigur der Cantina" (Freigegeben 2026-08-05, Direction 1). Corvan is now
    // the Cantina's ONLY Credits-Handel identity — the anonymous guest rotation
    // (game.bar) lost its credits offer type entirely and barters only.
    //
    // Each Corvan visit carries two independent offer layers:
    //   1. commodity (below) — Alltagsgeschäft: buy (Credits→Regolith/Compounds/
    //      Organics, reusing game.bar.base_prices; the Konsul's Handelsvorteil is
    //      applied on top at accept time, not baked in) + sell
    //      (Organics→Credits, the §4b Pfad-C-Hebel). Persisted as bar_offers rows
    //      with visit_id set — same accept/negotiate/AP pipeline as guest offers.
    //   2. items (below) — the curated special inventory (AP packages, ships,
    //      information, one-off items, exotics), unchanged in content and rarity.
    //
    // The merchant appears once from Sol first_appearance_min–max, then every
    // interval_min–max Sols (~5–8, raised from 10–15 — Direction 1's "häufigeres
    // Erscheinen" is what makes the commodity layer's sizing work, see §4b/§12).
    // Each visit lasts duration_ticks Sols and offers items_count special items.
    'merchant' => [
        'first_appearance_min' => 15,   // earliest Sol the merchant can first appear
        'first_appearance_max' => 20,   // latest Sol for the first appearance
        'interval_min' => 5,   // minimum Sols between visits (Direction 1: was 10)
        'interval_max' => 8,   // maximum Sols between visits (Direction 1: was 15)
        'duration_ticks' => 2,    // how many Sols the merchant stays (inclusive)
        'items_count' => 3,    // items offered per visit (3 default, up to 4)

        // Marktbericht (Konsul, GDD §12, A13): the Konsul announces Corvan's next
        // visit ahead of time. Pure planning information — never changes the visit
        // rhythm (interval_min/max stay Konsul-independent). Windows must not
        // overlap, which holds because interval_min (5) exceeds the largest lead.
        // Lead in Sols per Konsul rank (index = rank; rank 0 = no Konsul = no notice).
        'forecast_sols' => [0 => 0, 1 => 1, 2 => 2, 3 => 3],
        // From this rank on, the announcement also lists the special-inventory
        // categories of the coming visit (never the Alltagsgeschäft lots).
        'forecast_inventory_min_rank' => 3,
        // Item type → announced category (translation key colony.merchant_category_*).
        // Order defines the display order of the category list.
        'forecast_categories' => [
            'ap_flex' => 'ap_package',
            'ap_targeted' => 'ap_package',
            'information' => 'information',
            'repair_kit' => 'one_time',
            'trust_boost' => 'one_time',
        ],
        'items' => [
            'ap_flex' => ['label' => 'AP-Paket (flexibel)',       'cost' => 800,  'ap_amount' => 7],
            'ap_targeted' => ['label' => 'AP-Paket (Kenntnis)',       'cost' => 500,  'ap_amount' => 5],
            // Label corrected 2026-08-18 — "Systemkarte" was the pre-2026-06-20
            // galaxy map feature (removed); this item actually sets
            // colony_tiles.is_explored=true for every tile (MerchantService::apply(),
            // case 'information'), not a system-wide map.
            'information' => ['label' => 'Vollständige Kartierung (alle Kacheln)',   'cost' => 1200],
            'repair_kit' => ['label' => 'Reparatur-Kit (+30 SP)',    'cost' => 400,  'sp_amount' => 30],
            // Fires trust event merchant_trust_boost (+8, fading over 5 Sols, T59 F5).
            'trust_boost' => ['label' => 'Vertrauensschub',     'cost' => 600],
        ],

        // Corvan's Alltagsgeschäft (GDD §4b "Pfad-C-Hebel: von Regolith zu Credits",
        // §12 Kanal 1). Generated once per visit, alongside the special items above.
        'commodity' => [
            // Sell side: only Organika (resource_id=5) — the deliberately narrow
            // scope from §4b, not a generic sell-everything channel.
            'sell_resource_id' => 5,
            // ≈35 Cr/unit vs. the 50 Cr/unit buy base price (game.bar.base_prices[5])
            // — a 30% spread that makes buy-then-sell arbitrage unattractive.
            'sell_price_per_unit' => 35,
            // 2–3 lots per visit, ~15–25 units each (§12 "Sizing gegen §4b
            // nachgerechnet"): a single lot at this interval falls well short of the
            // ~247 Cr/Sol target; several lots per stop is the chosen lever, not a
            // shorter interval or one oversized lot (that would blow the reserve
            // floor below).
            'sell_lot_count_min' => 2,
            'sell_lot_count_max' => 3,
            'sell_lot_size_min' => 15,
            'sell_lot_size_max' => 25,
            // Reserve floor (§4b): a sell lot may not be generated, or accepted,
            // if it would leave the colony's Organika stock below this multiple of
            // ResourcesService::foodNeed() — protects the hunger→trust buffer.
            'sell_reserve_multiplier' => 2,
            // At Konsul rank 3, Corvan's buy offers bias towards compounds (moved
            // from the old game.bar.compounds_bias_at_rank3 — the effect travels
            // with the mechanic, see GDD §12 Kanal 1 "Folgefrage 1").
            'compounds_bias_at_rank3' => 0.50,
        ],
    ],

    'onboarding' => [
        // Starting regolith stock of a new colony (GDD §13.7 "Phase-1-Pacing").
        // Calibrated so Phase 1 ends around Sol 15-20 (owner target); the binding
        // constraint is regolith against the harvester rate cap.
        'start_regolith' => 300,

        // Status-points threshold (absolute, max is 20) at or below which the urgent
        // repair hint fires — warns of imminent level-down. Self-clears once every
        // building is back above it; never written to dismissed_hints.
        'hint_repair_urgent_sp' => 3,

        // Supply threshold below which Rank-1 hint fires (no housing built yet)
        'hint_supply_cap_threshold' => 10,

        // Ticks elapsed without any knowledge researched before Rank-4 hint fires
        'hint_no_knowledge_after_tick' => 8,

        // Trust value below which Rank-5 hint fires
        'hint_trust_threshold' => 40,   // entry into band "restless" (first AP malus, T59)

        // Minimum ticks elapsed before trust hint can fire (avoids day-1 trigger)
        'hint_trust_min_ticks' => 5,

        // Minimum ticks elapsed before Cantina hint fires (Agrardom placed + Housing>=1 + Bar missing).
        // 1 (Sol 2+) — deliberately equal to hint_no_analytik/hangar_after_tick: from
        // Sol 2 the player faces a genuine, equally-weighted path choice (Cantina /
        // Analytik-Labor / Hangar) — see GDD §16.2/§16.5 "Sol-2-Pfadwahl". The new
        // Sol-1-4 ramp (playtest review 2026-07-14) builds the path building BEFORE
        // CC Lv2, so advisor slot 2 can be filled the moment CC Lv2 completes.
        'hint_no_cantina_after_tick' => 1,

        // Minimum ticks elapsed before Agrardom hint fires (Harvester>=1 + bioFacility missing).
        // 0 (Sol 1) — the Agrardom is the colony's first build project (playtest review
        // 2026-07-14): placed and part-invested on Sol 1, finished Sol 2. It is the hard
        // prerequisite for CC Lv2, so it must come before everything else on the build track.
        'hint_no_agrardome_after_tick' => 0,

        // Minimum ticks elapsed before Analytik-Labor hint fires (Agrardom placed + sciencelab missing).
        // 1 (Sol 2+) — equal to hint_no_cantina_after_tick (see comment there).
        'hint_no_analytik_after_tick' => 1,

        // Minimum ticks elapsed before Hangar hint fires (Agrardom placed + hangar missing).
        // 1 (Sol 2+) — equal to the other two path hints: all three path buildings
        // (Sciencelab, Hangar, Cantina) are equally-weighted choices from Sol 2 onward.
        'hint_no_hangar_after_tick' => 1,

        // Minimum current_tick floor for the CC-upgrade hint (hint_3). The primary
        // gate is state-based now (Agrardom >= Lv1 AND one path building >= Lv1 —
        // only then does CC Lv2 immediately pay off with a hireable advisor slot);
        // this tick value is just a floor so the hint can't fire before Sol 3.
        'hint_cc_upgrade_after_tick' => 2,

        // Latest current_tick at which the explore hint (hint_explore) still fires.
        // 0 = Sol 1 only — a single nudge into exploring the surroundings (find
        // regolith for the Harvester, scout hazards). Kept low on purpose: with
        // ring-staggered explore costs (game.colony.explore_cost_per_ring) repeated
        // nudging would push the player to dump all AP into fog-clearing every
        // Sol, defeating the slower reveal pace. See also the explore-tile-count
        // throttle in OnboardingHintService::checkHintExplore().
        'hint_explore_until_tick' => 0,

        // Once the player has explored at least this many tiles in the run, the
        // explore hint stops firing regardless of current_tick — they have clearly
        // engaged with the mechanic already and do not need further nudging.
        'hint_explore_max_explored_tiles' => 6,
    ],

    // Hangar mission difficulty and success-chance mechanics (GDD §18, ADR 0004).
    // Platzhalter-Großenordnung — Nachjustierung nach Playtest.
    'missions' => [
        'difficulty' => [
            // Base success chance per mission difficulty level.
            // Difficulty levels from easiest to hardest — ordering for
            // run.tasks.task_expedition_coverage.min_difficulty.
            'order' => ['easy', 'normal', 'hard'],
            'base_chance' => ['easy' => 0.85, 'normal' => 0.70, 'hard' => 0.60],
            // Reward multiplier (Credits, AP, Knowledge) per mission difficulty level.
            'reward_multiplier' => ['easy' => 0.7, 'normal' => 1.0, 'hard' => 1.4],
            // Per pilot rank (1-3), additive success chance bonus.
            'pilot_rank_bonus_pct' => 0.05,
            // Per knowledge level above the mission's gate, additive success chance bonus.
            'knowledge_bonus_pct_per_level' => 0.03,
            // Hard cap on final success chance after all bonuses applied.
            'chance_cap' => 0.95,
            // Extra Ship Status Point wear (SP cost) on hard-fail outcome for 'hard' difficulty.
            'hard_fail_extra_wear' => 1.0,
        ],
    ],

    // game:playtest (R5b): all bot runs of one invocation share this MySQL database,
    // each run with its own user + colony. The command resets it with migrate:fresh,
    // so it must never be the dev (nouron) or test (nouron_test) database —
    // App\Console\Support\PlaytestDatabase refuses those.
    'playtest' => [
        'database' => env('PLAYTEST_DATABASE', 'nouron_playtest'),
        // Seconds per bot child process (game:playtest); a child exceeding it is
        // reported as "timed out" for its profile/seed, the others carry on.
        // 120 → 240 (2026-08-17): the 4th advisor slot fix
        // (BotStrategy::nextHireCandidate()) and tougher Phase-2
        // objectives both mean more AP spent and more actions
        // attempted per Sol — a single seed solo (concurrency=1,
        // no contention) exceeded 120s after those changes.
        // 240 → 400 (2026-09-13, A37): researchCandidate() no
        // longer stalls on a CC-gated knowledge (previously
        // dead-ending the rule for the rest of the run), so it
        // now succeeds far more often — a solo run again
        // exceeded the old timeout with no contention involved.
        // 400 → 600 (2026-09-28): solo/4-parallel runs measured
        // 244-380s on this dev machine (WSL2, host CPU capped to
        // 85% power limit) — plenty of margin most of the time,
        // but close enough to 400s that ordinary run-to-run
        // variance occasionally tipped a whole batch into a
        // ProcessTimedOutException. Not a resource bottleneck
        // (measured CPU load ~32% during a 4-parallel batch) —
        // just insufficient safety margin on the old value.
        // 600 → 1620 (2026-10-04, R5b MySQL, tuned server): a run is ~4x slower
        // than on SQLite. Measured: 8 parallel runs (concurrency=8) finished
        // 974–1073s after the command start (incl. migrate:fresh); a solo run took
        // ~900s (running next to one other bot). 1620s = 27 min ≈ 1.5x the slowest
        // parallel run — long enough for variance, short enough to flag a stuck run.
        // Slower machines raise it via PLAYTEST_PROCESS_TIMEOUT, no commit needed.
        'process_timeout' => (int) env('PLAYTEST_PROCESS_TIMEOUT', 1620),
    ],
];
