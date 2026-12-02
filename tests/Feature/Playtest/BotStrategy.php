<?php

namespace Tests\Feature\Playtest;

use App\Console\Commands\GameTick;
use App\Enums\BuildingId;
use App\Models\Run;
use App\Services\AdvisorService;
use App\Services\BarService;
use App\Services\BuildingApCapService;
use App\Services\BuildingCostService;
use App\Services\CantinaPresenceService;
use App\Services\ColonyService;
use App\Services\ColonyTileService;
use App\Services\HangarService;
use App\Services\NexusDeliveryService;
use App\Services\NexusImportService;
use App\Services\NexusRepaymentService;
use App\Services\PathBuildingGateService;
use App\Services\PathDepthService;
use App\Services\ProjectBonusService;
use App\Services\ResourceFlowService;
use App\Services\ResourcesService;
use App\Services\RunTaskCatalog;
use App\Services\StormFrontService;
use App\Services\Techtree\BuildingService;
use App\Services\Techtree\ResearchService;
use App\Services\TickService;
use App\Support\HangarBays;
use Illuminate\Support\Facades\DB;

/**
 * Ordered rule list — not an AI. Per Sol, rules are tried top to bottom;
 * the first one whose `when` matches fires via `do`, and the loop restarts
 * from rule 1. Rules 1-6 cover the Phase-1 core (checkPhase1Completion:
 * CC Lv2 + Harvester/Housing/Agrardom/Uplink + one path building Lv1 + 2 advisors).
 */
class BotStrategy
{
    private const RES_REGOLITH = 3;

    private const RES_ORGANICS = 5;

    private const RES_COMPOUNDS = 4;

    private const RES_CREDITS = 1;

    private const BIO_FACILITY = 41;

    // Engineer -> Scientist -> Pilot -> Trader: matches the sciencelab/hangar/bar
    // path buildings a fresh colony can reach first. Pilot (id 89, gated on
    // Hangar being placed) sits between Scientist and Trader so the bot picks
    // up whichever path building is placed first without starving either hire.
    public const HIRE_ORDER = [35, 36, 89, 92];

    // Repair tiers as a share of max_status_points: below CRITICAL a building is
    // repaired first thing; below MAINTENANCE it is topped up once the Sol's
    // building work is done (baseline 2026-09-26, B3).
    private const REPAIR_CRITICAL_PCT = 0.3;

    private const REPAIR_MAINTENANCE_PCT = 0.6;

    /**
     * Credit missions without a target tile, most lucrative first (reward credits
     * per config/missions.php). 'normal' so a success also counts for
     * task_expedition_coverage.
     */
    private const CREDIT_MISSIONS = [
        ['mission_escort_convoy', 'normal'],
        ['mission_trade_convoy', 'normal'],
        ['mission_perimeter_patrol', 'normal'],
        ['mission_aid_transport', 'normal'],
        ['mission_courier_run', 'normal'],
    ];

    /** Below this Werkstoffe stock a freighter stays on the compounds mission. */
    private const COMPOUNDS_SCARCE_BELOW = 50;

    /**
     * Whether the profile built by the last default() call prepares for its objective
     * cards (BotProfile::prepares()). Static because the candidate helpers only receive
     * the BotSession; every caller builds its rules via default() right before using them.
     */
    private static bool $prepares = false;

    /** Sols the profile of the last default() call looks ahead (BotProfile::$horizon). */
    private static int $horizon = 1;

    /** BotProfile::$oneCard of the last default() call. */
    private static bool $oneCard = false;

    /** savingsAggressiveness of the profile built by the last default() call (see spendableCredits()). */
    private static float $creditSavings = 0.0;

    /**
     * Invariant (utility adapter, S0): every rule's do() makes exactly ONE $b->act()
     * under its own rule name. The legacy loop blocks the last logged name after a
     * failure, the utility Collector blocks the chosen rule name — the two only agree
     * while this holds. Breaking it breaks AdapterGoldenTest's Legacy = Adapter proof.
     *
     * @return array<int, array{name:string, when:callable(BotSession):mixed, do:callable(BotSession, mixed):array}>
     */
    public static function default(BotProfile $profile = new BotProfile): array
    {
        self::$creditSavings = $profile->savingsAggressiveness;
        self::$prepares = $profile->prepares();
        self::$horizon = $profile->horizon;
        self::$oneCard = $profile->oneCard;

        $rules = [
            [
                'name' => 'repair_critical',
                // Below REPAIR_CRITICAL_PCT a building is close to losing a level —
                // repaired before anything else. CC and Harvester repairs are
                // AP-only, so they don't wait for Regolith (see repairCandidate()).
                'when' => fn (BotSession $b) => self::availableAp($b) >= 1
                    ? self::repairCandidate($b, self::REPAIR_CRITICAL_PCT, true)
                    : null,
                'do' => fn (BotSession $b, object $row) => $b->act('repair_critical', 'POST', '/colony/building/repair', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                // Sturmfront (spec 2026-11-30 part B): prepared profiles secure as soon as the
                // front is announced, the beginner only on the last Sol before it hits.
                'name' => 'secure_storm_front',
                'when' => fn (BotSession $b) => self::secureCandidate($b),
                'do' => fn (BotSession $b, object $row) => $b->act('secure_storm_front', 'POST', '/colony/building/secure', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                'name' => 'hire_advisor',
                'when' => fn (BotSession $b) => self::nextHireCandidate($b),
                'do' => fn (BotSession $b, int $personellId) => $b->act('hire_advisor', 'POST', '/advisors/hire', [
                    'personell_id' => $personellId,
                ]),
            ],
            [
                'name' => 'promote_advisor',
                // A23 made promotion manual (previously auto-promoted at threshold),
                // but the bot never called it — every advisor stayed Rank 1 forever
                // in every playtest report to date, which structurally can't exercise
                // the A21 upkeep-deficit → nexus_debt inflow path (Rank 1 upkeep is
                // the cheapest tier). Found during A34 (nexus_debt_fail_threshold
                // recalibration, 2026-09-13): a real batch showed nexus_debt frozen
                // at its 3000 starting value across 6 seeds — an artifact of this gap,
                // not evidence the threshold is safe. Prioritized ABOVE place_building/
                // invest_production (a promotion is a one-time Credits cost with a
                // lasting AP-pool contribution, cheaper than most projects) but BELOW
                // hire_advisor (a new slot matters more than upgrading an existing one).
                'when' => fn (BotSession $b) => self::promoteCandidate($b),
                'do' => fn (BotSession $b, int $advisorId) => $b->act('promote_advisor', 'POST', "/advisors/{$advisorId}/promote"),
            ],
            [
                // Spec 2026-11-29-vorschuss-tilgen: after hiring and promoting, so the
                // rates don't eat the start capital first; before the Merchant (the
                // beginner's copy moves behind him, see below).
                'name' => 'repay_nexus_loan',
                'when' => fn (BotSession $b) => self::repaymentCandidate($b),
                'do' => fn (BotSession $b) => $b->act('repay_nexus_loan', 'POST', '/colony/nexus/repay'),
            ],
            [
                'name' => 'buy_merchant_item',
                // A37-Rest (2026-09-14): `task_trade_volume` (5 merchant_items.sold)
                // was never reachable — the bot had ZERO rule ever calling
                // /merchant/buy/{itemId}, the exact same zero-rule-gap pattern as
                // promote_advisor (A34) and researchCandidate's CC-gate stall
                // (A37). Unlike bar_offers (regenerate every Sol) or buildings
                // (persist indefinitely), a merchant visit is TIME-LIMITED
                // (game.merchant.duration_ticks, default 2) — missing the window
                // forfeits that purchase permanently, so this is prioritized high,
                // right after promote_advisor and before any building work.
                'when' => fn (BotSession $b) => self::merchantItemCandidate($b),
                'do' => fn (BotSession $b, int $itemId) => $b->act('buy_merchant_item', 'POST', "/colony/merchant/buy/{$itemId}"),
            ],
            [
                // Spec 2026-11-28-lieferauftrag: costs no AP; above every spender so a
                // complete packet leaves before building work eats into it.
                'name' => 'deliver_nexus_order',
                'when' => fn (BotSession $b) => self::deliveryCandidate($b),
                'do' => fn (BotSession $b) => $b->act('deliver_nexus_order', 'POST', '/colony/nexus/deliver'),
            ],
            [
                'name' => 'import_compounds_for_delivery',
                'when' => fn (BotSession $b) => self::deliveryImportCandidate($b),
                'do' => fn (BotSession $b, int $amount) => $b->act('import_compounds_for_delivery', 'POST', '/colony/nexus/import-compounds', [
                    'amount' => $amount,
                ]),
            ],
            [
                'name' => 'place_agrardom',
                // C16 gate (ColonyController::investBuilding(), PR #349): CC Lv1 -> Lv2
                // is rejected with agrardom_required until a bioFacility is placed,
                // and path buildings are hidden from /colony/buildings/available until
                // then as well. The Agrardom used to come only from place_building,
                // which sits below explore_tile — so invest_cc ate a rejection every
                // Sol while exploration drained the AP, and the Agrardom landed on the
                // Sol's last AP point 2-3 Sols late (all 8 seeds, 2026-09-24). Placed
                // right before invest_cc so the gate is cleared first.
                'when' => fn (BotSession $b) => self::agrardomCandidate($b),
                'do' => fn (BotSession $b, object $tile) => $b->act('place_agrardom', 'POST', '/colony/building/place', [
                    'building_id' => self::BIO_FACILITY,
                    'q' => $tile->q,
                    'r' => $tile->r,
                ]),
            ],
            [
                'name' => 'feed_colony',
                // T9 (2026-09-25): the Agrardom used to stay on Lv0 for the whole of
                // Phase 1 — placed only because C16 demands it, then outranked by
                // every other level-up. Organika sat at 0 and the hunger streak grew
                // every Sol. A human builds it to Lv1 right away (0 -> 1 costs AP
                // only, the Regolith was paid on placement) and levels it again as
                // soon as stock + next production no longer cover the colony's
                // need. Sits before invest_cc: feeding the colony beats CC tempo.
                'when' => fn (BotSession $b) => self::availableAp($b) >= 1 ? self::feedColonyCandidate($b) : null,
                'do' => fn (BotSession $b, object $row) => $b->act('feed_colony', 'POST', '/colony/building/invest', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                // M5a 2026-11-26: health and defense hang on the infirmary and the security hub.
                // Both sit above every Regolith spender (CC, building work): in the utility engine
                // each rule is its own band, so whatever stands above them spends first.
                'name' => 'place_knowledge_building',
                'when' => fn (BotSession $b) => self::knowledgePlacementCandidate($b),
                'do' => fn (BotSession $b, array $candidate) => $b->act('place_knowledge_building', 'POST', '/colony/building/place', [
                    'building_id' => $candidate['building_id'],
                    'q' => $candidate['tile']->q,
                    'r' => $candidate['tile']->r,
                ]),
            ],
            [
                // M4 2026-11-24 / owner 2026-11-26: both need Werkstoffe the bot rarely has; buy the
                // gap from Nexus. Same gates as the placement above, which takes the next decision.
                'name' => 'import_compounds_for_building',
                'when' => fn (BotSession $b) => self::compoundsImportCandidate($b),
                'do' => fn (BotSession $b, int $amount) => $b->act('import_compounds_for_building', 'POST', '/colony/nexus/import-compounds', [
                    'amount' => $amount,
                ]),
            ],
            [
                'name' => 'invest_cc',
                // Phase 1: cap at Lv3 (the completion requirement) — investing further
                // here competed with path-building Regolith and broke Phase-1 pacing
                // (found empirically: seed 4242 regressed to a phase1_deadline fail).
                // Phase 2: no cap up to CC max_level (5) — colony-zone size
                // (task_expedition_coverage) grows with CC level
                // (ColonyTileService::assignColonyZone()); the bot plateaued at exactly
                // 13/16 coverage every run because it never invested past Lv3 (12 of
                // the max 15 zone tiles), regardless of the exploreCandidate()
                // zone-priority fix above.
                // The Lv1 -> Lv2 step waits for place_agrardom (C16 gate) instead of
                // collecting an agrardom_required rejection.
                'when' => fn (BotSession $b) => self::ccLevel($b) < (self::runPhase($b) >= 2 ? 5 : 3)
                    && self::availableAp($b) >= 1
                    && ! self::apCapped($b, BuildingId::CommandCenter->value, 1)
                    && (self::ccLevel($b) !== 1 || self::agrardomPlaced($b)),
                'do' => fn (BotSession $b) => $b->act('invest_cc', 'POST', '/colony/building/invest', [
                    'building_id' => BuildingId::CommandCenter->value,
                ]),
            ],
            [
                'name' => 'repair_ship_for_flight',
                // Ships wear in flight; without repair a worn ship stays docked for the
                // rest of the run. Repairs once a full click fits, so no AP is wasted and
                // every mission distance stays flyable.
                'when' => fn (BotSession $b) => self::availableAp($b) >= (int) config('game.ship_repair.ap_per_click', 1)
                    ? self::wornShip($b)
                    : null,
                'do' => fn (BotSession $b, object $ship) => $b->act('repair_ship_for_flight', 'POST', "/colony/hangar/{$ship->bay}/repair"),
            ],
            [
                'name' => 'dispatch_find_flight',
                // T30 §13.3: with a hangar, finds are salvaged by flight only. Ship, lock and
                // wait reasons come from ColonyTileService::findAction() — the same source the
                // guards and the find card read, so bot and player see one rule.
                'when' => fn (BotSession $b) => self::findFlightCandidate($b),
                'do' => fn (BotSession $b, array $c) => $b->act('dispatch_find_flight', 'POST', "/colony/hangar/{$c['bay']}/dispatch", [
                    'mission_key' => 'mission_find_salvage',
                    'difficulty' => 'normal',
                    'target' => ['q' => $c['q'], 'r' => $c['r']],
                ]),
            ],
            [
                'name' => 'dispatch_credit_mission',
                // Baseline 2026-09-30: credit missions almost never flew — dispatch_mission
                // only sends recon. Owner: every profile plays missions and events.
                // Phase 2 only (Phase 1 ships belong to the bootstrap); freighters
                // keep flying the compounds mission while Werkstoffe are scarce.
                'when' => fn (BotSession $b) => self::creditMissionCandidate($b),
                'do' => fn (BotSession $b, array $candidate) => $b->act('dispatch_credit_mission', 'POST', "/colony/hangar/{$candidate['ship']->bay}/dispatch", [
                    'mission_key' => $candidate['mission_key'],
                    'difficulty' => $candidate['difficulty'],
                ]),
            ],
            [
                'name' => 'dispatch_compounds_mission',
                // Round 2 of A37-Rest (2026-09-14, task_colony_prosperity):
                // Werkstoffe/compounds is the scarcest resource by design (GDD §3
                // Knappheitsordnung), but the bot had NO rule ever dispatching
                // either dedicated compounds-reward mission
                // (mission_salvage_sweep, requires construction Lv1;
                // mission_long_range_expedition, requires cartography Lv3) — the
                // same zero-rule-gap pattern as promote_advisor (A34) and
                // buy_merchant_item. Result: the 4 trust buildings (A37-Rest)
                // always failed their build_cost check for lack of compounds,
                // masquerading as an economy-wall when it was a bot gap. Freighters/
                // corvettes otherwise sit idle unless a ruin tile happens to be
                // deep-scanned — this gives them
                // a routine job. mission_salvage_sweep chosen over the pricier
                // long_range_expedition (needs cartography Lv3, a knowledge the
                // bot may never reach) as the more reliably dispatchable option.
                'when' => fn (BotSession $b) => self::compoundsMissionCandidate($b),
                'do' => fn (BotSession $b, object $ship) => $b->act('dispatch_compounds_mission', 'POST', "/colony/hangar/{$ship->bay}/dispatch", [
                    'mission_key' => 'mission_salvage_sweep',
                    'difficulty' => 'normal',
                ]),
            ],
            [
                'name' => 'relocate_harvester',
                'when' => fn (BotSession $b) => self::harvesterRelocateCandidate($b),
                'do' => fn (BotSession $b, object $tile) => $b->act('relocate_harvester', 'POST', '/colony/building/place', [
                    'building_id' => BuildingId::Harvester->value,
                    'instance_id' => 1,
                    'q' => $tile->q,
                    'r' => $tile->r,
                ]),
            ],
            [
                'name' => 'explore_tile',
                'when' => fn (BotSession $b) => self::exploreCandidate($b, $profile->exploreOnlyWhenNeeded),
                'do' => fn (BotSession $b, object $tile) => $b->act('explore_tile', 'POST', '/colony/tile/explore', [
                    'q' => $tile->q,
                    'r' => $tile->r,
                ]),
            ],
            [
                'name' => 'place_building',
                'when' => fn (BotSession $b) => self::placeCandidate($b, $profile->opening),
                'do' => function (BotSession $b, array $candidate) {
                    [$building, $tile] = $candidate;

                    return $b->act('place_building', 'POST', '/colony/building/place', [
                        'building_id' => $building['building_id'],
                        'q' => $tile->q,
                        'r' => $tile->r,
                    ]);
                },
            ],
            [
                'name' => 'invest_production',
                'when' => fn (BotSession $b) => self::availableAp($b) >= 1 ? self::productionInvestCandidate($b) : null,
                'do' => fn (BotSession $b, object $row) => $b->act('invest_production', 'POST', '/colony/building/invest', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                'name' => 'repair_maintenance',
                // Baseline 2026-09-26 (B3): with repair only below 30 %, every
                // building idled at ~6/20 SP and one critical storm took several
                // levels at once (seed 9: 8). A player keeps some headroom when AP
                // and Regolith allow — after the Sol's building work, but before
                // research, which would otherwise soak up every remaining AP.
                'when' => fn (BotSession $b) => self::availableAp($b) >= 1
                    ? self::repairCandidate($b, self::REPAIR_MAINTENANCE_PCT, self::maintenanceMaySpendRegolith($b))
                    : null,
                'do' => fn (BotSession $b, object $row) => $b->act('repair_maintenance', 'POST', '/colony/building/repair', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                'name' => 'research_knowledge',
                'when' => fn (BotSession $b) => self::availableAp($b) >= 1 ? self::researchCandidate($b) : null,
                // Perf finding 2026-09-28: order:'levelup' used to be tried unconditionally
                // first — a real HTTP/routing/controller round trip that is guaranteed to
                // fail with 'insufficient_ap_invested' until ap_spend reaches the level's AP
                // cost. ap_spend and the effective ap_for_levelup are both cheaply readable
                // from the DB beforehand (researchLevelupReady()), so 'levelup' is only
                // attempted once it can actually succeed — otherwise 'add' is used directly.
                'do' => fn (BotSession $b, int $researchId) => self::researchLevelupReady($b, $researchId)
                    ? $b->act('research_knowledge', 'POST', "/techtree/research/{$researchId}/order", [
                        'order' => 'levelup',
                    ])
                    : $b->act('research_knowledge', 'POST', "/techtree/research/{$researchId}/order", [
                        'order' => 'add',
                        'ap' => 1,
                    ]),
            ],
            [
                'name' => 'dispatch_mission',
                'when' => fn (BotSession $b) => self::dispatchCandidate($b),
                'do' => fn (BotSession $b, object $ship) => $b->act('dispatch_mission', 'POST', "/colony/hangar/{$ship->bay}/dispatch", [
                    'mission_key' => 'mission_recon_flight',
                    'difficulty' => 'easy',
                ]),
            ],
            [
                'name' => 'accept_bar_encounter',
                // Baseline 2026-09-30: no bot ever took a Cantina event (wager,
                // auction, contract). Owner: every profile plays events.
                'when' => fn (BotSession $b) => self::barEncounterCandidate($b),
                'do' => fn (BotSession $b, object $encounter) => $b->act('accept_bar_encounter', 'POST', "/colony/bar/accept-encounter/{$encounter->id}"),
            ],
            [
                'name' => 'resolve_bar_concern',
                'when' => fn (BotSession $b) => self::barConcernCandidate($b),
                'do' => fn (BotSession $b, array $candidate) => $b->act('resolve_bar_concern', 'POST', "/colony/bar/concern/{$candidate['concern']->id}", [
                    'knowledge_id' => $candidate['knowledge_id'],
                ]),
            ],
            [
                'name' => 'resolve_information_encounter',
                'when' => fn (BotSession $b) => self::informationEncounterCandidate($b),
                'do' => fn (BotSession $b, array $candidate) => $b->act('resolve_information_encounter', 'POST', "/colony/bar/information-encounter/{$candidate['encounter']->id}", [
                    'knowledge_id' => $candidate['knowledge_id'],
                ]),
            ],
            [
                'name' => 'accept_bar_offer',
                'when' => fn (BotSession $b) => self::availableAp($b) >= (int) config('game.bar.ap_cost_accept', 1)
                    ? self::barOfferCandidate($b, self::creditReserveGuardBlocks($b, $profile))
                    : null,
                'do' => fn (BotSession $b, object $offer) => $b->act('accept_bar_offer', 'POST', "/colony/bar/accept/{$offer->id}"),
            ],
            [
                'name' => 'request_ship',
                // Bootstrap ship (drone, cheapest, matches mission_recon_flight — the
                // only ship type mission_recon_flight accepts, config('missions')) is
                // capped at one and requires a free hangar bay, so it always docks
                // and can actually fly recon. request_ship has no mission-driven
                // demand signal, and unbounded drone-buying (300cr each) would
                // starve hire_advisor's remaining hires of credits permanently, so
                // this stays gated until all 3 Phase-1 advisors are active.
                //
                // Once all 3 are active, shipToRequest() also allows buying further
                // ships (preferring the freighter), but only into a free bay — a
                // 'pending' purchase decays (A37-Rest, see its docblock). T30 B1: one
                // hall whose level opens the bays; the gift drone sits on the apron.
                //
                // NOTE (2026-08-03 measurement run, seed=4242): even with this rule
                // reachable, no ship gets bought in that run — the Hangar isn't
                // placed until Sol 44, by which point Credits have already been at
                // 0 since Sol ~35 (advisor upkeep is net-negative against income,
                // config('game.advisor') "3 advisors at rank 2 cost 150 Cr/Tick
                // against ~30-70 Cr/Tick income"). That's a real Path-B finding
                // about the credit economy, not a bug in this rule — see report.
                'when' => fn (BotSession $b) => self::hangarLevel($b) >= 1 && ! self::creditReserveGuardBlocks($b, $profile)
                    ? self::shipToRequest($b)
                    : null,
                'do' => fn (BotSession $b, int $shipId) => $b->act('request_ship', 'POST', '/colony/hangar/request', [
                    'ship_id' => $shipId,
                ]),
            ],
            [
                'name' => 'ask_bartender_advice',
                // T58a: Tomas' advice costs no AP (earmarked bonus into a knowledge), so it never
                // displaces anything; due every few Sols depending on his relationship level.
                'when' => fn (BotSession $b) => self::bartenderAdviceCandidate($b),
                'do' => fn (BotSession $b, int $knowledgeId) => $b->act('ask_bartender_advice', 'POST', '/colony/bar/talk-to-bartender', [
                    'knowledge_id' => $knowledgeId,
                ]),
            ],
            [
                'name' => 'deep_scan_signal_tile',
                // T30: LOW priority (directly before invest_find) — scans only use leftover AP,
                // the find pool must absorb idle AP, not displace buildings/research (Spec 11.3).
                // Explored tiles with an event_type (signal) must be deep-scanned before
                // they resolve into anything usable — including find tiles. The bot never did this
                // before, so find content was structurally unreachable.
                'when' => fn (BotSession $b) => self::deepScanCandidate($b),
                'do' => fn (BotSession $b, object $tile) => $b->act('deep_scan_signal_tile', 'POST', '/colony/tile/deep-scan', [
                    'q' => $tile->q,
                    'r' => $tile->r,
                ]),
            ],
            [
                'name' => 'invest_find',
                // Self-salvage (no hangar): one instant action per deep-scanned find, flat AP.
                // Deliberately LAST (after build/research/explore/hire/ship rules; sol_next
                // lives outside this list, in the Sol loop) so it only absorbs AP nothing
                // else wanted — the pool should bind idle AP, not displace buildings.
                // A rejected salvage blocks the rule for the Sol (PlaysSolLoop).
                'when' => fn (BotSession $b) => self::investFindCandidate($b),
                'do' => fn (BotSession $b, object $c) => $b->act('invest_find', 'POST', '/colony/tile/salvage', [
                    'q' => $c->q,
                    'r' => $c->r,
                ]),
            ],
            [
                'name' => 'train_mission_family',
                // T58a: Hangar training (mission yield per family) — after everything else, so it
                // only takes AP nothing else wanted. One AP per click, within the family's Sol cap.
                'when' => fn (BotSession $b) => self::trainingCandidate($b),
                'do' => fn (BotSession $b, string $family) => $b->act('train_mission_family', 'POST', "/colony/path-depth/mission_family/{$family}/invest", [
                    'ap' => 1,
                ]),
            ],
            [
                'name' => 'converse_character',
                // T58a: Cantina conversations (relationship levels) — leftover AP only. Tomas first:
                // his level sets how often he gives advice. Short option, one per figure and Sol.
                'when' => fn (BotSession $b) => self::conversationCandidate($b),
                'do' => fn (BotSession $b, array $c) => $b->act('converse_character', 'POST', "/colony/path-depth/character/{$c['slug']}/invest", [
                    'ap' => $c['ap'],
                ]),
            ],
        ];

        // Spec 2026-11-30: the beginner shops first and pays the rate with what is left.
        if (! self::$prepares) {
            $at = array_search('repay_nexus_loan', array_column($rules, 'name'), true);
            [$repay] = array_splice($rules, (int) $at, 1);
            array_splice($rules, (int) array_search('buy_merchant_item', array_column($rules, 'name'), true) + 1, 0, [$repay]);
        }

        // The obvious action of each objective card, for every profile (spec 2026-11-30):
        // right before the generic Phase-2 work, after the survival and economy rules.
        // Each rule only fires while its objective is revealed and open. Levelling up for
        // "Ingenieursleistung" is nothing a beginner does beyond building anyway.
        $focusRules = array_values(array_filter(
            self::focusRules(),
            fn (array $rule): bool => self::$prepares || $rule['name'] !== 'focus_engineering_levelup'
        ));
        // The expedition rule goes in front of the credit missions: they would take
        // every docked ship first.
        foreach ($focusRules as $focusRule) {
            $before = in_array($focusRule['name'], ['focus_expedition_mission', 'focus_mission_variety'], true)
                ? 'dispatch_credit_mission'
                : 'relocate_harvester';
            $at = array_search($before, array_column($rules, 'name'), true);
            array_splice($rules, $at === false ? count($rules) : (int) $at, 0, [$focusRule]);
        }

        return $rules;
    }

    /**
     * @return array<int, array{name:string, when:callable(BotSession):mixed, do:callable(BotSession, mixed):array}>
     */
    private static function focusRules(): array
    {
        return [
            [
                'name' => 'focus_expedition_mission',
                'when' => fn (BotSession $b) => self::hasActiveObjective($b, 'task_expedition_coverage')
                    ? self::expeditionMissionCandidate($b)
                    : null,
                'do' => fn (BotSession $b, array $candidate) => $b->act('focus_expedition_mission', 'POST', "/colony/hangar/{$candidate['ship']->bay}/dispatch", [
                    'mission_key' => $candidate['mission_key'],
                    'difficulty' => $candidate['difficulty'],
                    'target' => $candidate['target'],
                ]),
            ],
            [
                'name' => 'focus_mission_variety',
                'when' => fn (BotSession $b) => self::hasActiveObjective($b, 'task_mission_variety')
                    ? self::newMissionKindCandidate($b)
                    : null,
                'do' => fn (BotSession $b, array $candidate) => $b->act('focus_mission_variety', 'POST', "/colony/hangar/{$candidate['ship']->bay}/dispatch", [
                    'mission_key' => $candidate['mission_key'],
                    'difficulty' => $candidate['difficulty'],
                    'target' => $candidate['target'],
                ]),
            ],
            [
                'name' => 'focus_cantina_circle',
                'when' => fn (BotSession $b) => self::hasActiveObjective($b, 'task_cantina_circle')
                    ? self::cantinaCircleCandidate($b)
                    : null,
                'do' => fn (BotSession $b, array $c) => $b->act('focus_cantina_circle', 'POST', "/colony/path-depth/character/{$c['slug']}/invest", [
                    'ap' => $c['ap'],
                ]),
            ],
            [
                'name' => 'focus_engineering_levelup',
                'when' => fn (BotSession $b) => self::preparesFor($b, 'task_engineering_output')
                    && self::hasActiveObjective($b, 'task_engineering_output') && self::availableAp($b) >= 1
                    ? self::engineeringLevelupCandidate($b)
                    : null,
                'do' => fn (BotSession $b, object $row) => $b->act('focus_engineering_levelup', 'POST', '/colony/building/invest', [
                    'building_id' => $row->building_id,
                    'instance_id' => $row->instance_id,
                ]),
            ],
            [
                'name' => 'focus_trust_building',
                'when' => fn (BotSession $b) => self::hasActiveObjective($b, 'task_colony_prosperity') && self::availableAp($b) >= 1
                    ? self::trustBuildingCandidate($b)
                    : null,
                'do' => function (BotSession $b, array $candidate) {
                    [$building, $tile] = $candidate;

                    return $b->act('focus_trust_building', 'POST', '/colony/building/place', [
                        'building_id' => $building['building_id'],
                        'q' => $tile->q,
                        'r' => $tile->r,
                    ]);
                },
            ],
        ];
    }

    /**
     * task_expedition_coverage counts successful missions at a counted difficulty
     * (run.tasks min_difficulty and harder). Picks the shortest repeatable,
     * target-free catalog mission a docked, active, intact ship can fly at the
     * EASIEST counted difficulty (highest success chance), with the knowledge
     * gate, Nav-AP and Organika provisions covered — the gates
     * HangarService::dispatchShip() enforces.
     *
     * @return array{ship: object, mission_key: string, difficulty: string}|null
     */
    private static function expeditionMissionCandidate(BotSession $b): ?array
    {
        $hangar = app(HangarService::class);
        $ships = DB::table('colony_ships')
            ->where('colony_id', $b->colonyId)
            ->where('ship_state', 'docked')
            ->whereNotIn('id', $hangar->inactiveShipRowIds($b->colonyId))
            ->orderBy('id')
            ->get();
        if ($ships->isEmpty()) {
            return null;
        }

        $counted = app(RunTaskCatalog::class)->countedDifficulties();
        $missions = collect(config('missions.catalog'))
            // Without a flight distance (salvage) the find-flight rule is in charge.
            ->filter(fn (array $m): bool => ($m['repeatable'] ?? false) && isset($m['sol_distance']))
            ->sortBy(fn (array $m): int => (int) $m['sol_distance']);

        foreach ($missions as $missionKey => $mission) {
            $difficulty = collect($counted)->first(fn (string $d): bool => in_array($d, $mission['difficulties'] ?? [], true));
            if ($difficulty === null) {
                continue;
            }

            foreach ($mission['requires']['knowledge'] ?? [] as $knowledgeKey => $requiredLevel) {
                $level = (int) (DB::table('colony_researches')
                    ->where('colony_id', $b->colonyId)
                    ->where('research_id', (int) config("knowledge.{$knowledgeKey}.id", 0))
                    ->value('level') ?? 0);
                if ($level < (int) $requiredLevel) {
                    continue 2;
                }
            }

            $target = self::missionTarget($b, (string) $missionKey, $mission);
            if ($target === false) {
                continue;
            }

            $navAp = app(ProjectBonusService::class)->effectiveMissionApCost($b->colonyId, (int) $mission['sol_distance']);
            if (self::availableAp($b) < $navAp || self::organics($b) < $hangar->organikaCostFor($b->colonyId, $mission)) {
                continue;
            }

            $shipIds = array_map(fn (string $key): int => (int) config("ships.{$key}.id"), $mission['ships']);
            $ship = $ships->first(fn (object $ship): bool => in_array((int) $ship->ship_id, $shipIds, true) && self::readyFor($ship, (int) $mission['sol_distance']));
            if ($ship !== null) {
                return ['ship' => $ship, 'mission_key' => (string) $missionKey, 'difficulty' => $difficulty, 'target' => $target];
            }
        }

        return null;
    }

    /**
     * task_mission_variety: a mission kind that never succeeded yet and is not in
     * flight, at its easiest difficulty (highest success chance).
     *
     * @return array{ship: object, mission_key: string, difficulty: string}|null
     */
    private static function newMissionKindCandidate(BotSession $b): ?array
    {
        $done = DB::table('colony_hangar_missions')
            ->where('colony_id', $b->colonyId)
            ->where(fn ($q) => $q->where('state', 'active')->orWhere(fn ($q) => $q->where('state', 'completed')->where('succeeded', 1)))
            ->pluck('destination')
            ->all();
        $missions = collect(config('missions.catalog'))
            ->reject(fn (array $m, string $key): bool => in_array($key, $done, true) || ! isset($m['sol_distance']))
            ->sortBy(fn (array $m): int => (int) $m['sol_distance'])
            ->map(fn (array $m, string $key): array => [$key, $m['difficulties'][0]])
            ->values()
            ->all();

        return self::firstFlyableMission($b, $missions);
    }

    /**
     * task_cantina_circle sums the closest figures, each capped: talk to a present figure
     * still below the cap — the closest first when preparing, else whoever sits there first — with the longest option that wastes nothing
     * (presence limits more than AP).
     *
     * @return array{slug: string, ap: int}|null
     */
    private static function cantinaCircleCandidate(BotSession $b): ?array
    {
        if (self::barLevel($b) < 1 || self::availableAp($b) < 1) {
            return null;
        }
        $cap = (int) app(RunTaskCatalog::class)->param('task_cantina_circle', 'level', 4);
        $service = app(PathDepthService::class);
        $present = array_filter(
            app(CantinaPresenceService::class)->presentCharacters($b->colonyId, app(TickService::class)->getTickCount()),
            fn (string $slug): bool => self::relationshipLevel($b, $slug) < $cap
        );
        if (self::preparesFor($b, 'task_cantina_circle')) {
            usort($present, fn (string $x, string $y): int => [-self::relationshipLevel($b, $x), $x] <=> [-self::relationshipLevel($b, $y), $y]);
        }
        foreach ($present as $slug) {
            $ap = collect($service->conversation($b->colonyId, $slug)['options'])
                ->filter(fn (array $o): bool => $o['available'] && ! $o['capped'] && $o['wasted'] === 0 && $o['ap'] <= self::availableAp($b))
                ->max('ap');
            if ($ap !== null) {
                return ['slug' => $slug, 'ap' => (int) $ap];
            }
        }

        return null;
    }

    /**
     * task_engineering_output sums building levels. invest_production stops at
     * Lv2 (the Phase-1 condition); this levels any placed building further up to
     * its max_level — a running cycle first (Regolith already paid), then the
     * lowest level, then the cheapest Regolith. Skips steps the A14 supply gate
     * would reject and Regolith the CC research reserve still needs.
     */
    private static function engineeringLevelupCandidate(BotSession $b): ?object
    {
        $freeSupply = app(ResourcesService::class)->getFreeSupply($b->colonyId);
        $ccReserve = self::regolithReserve($b);
        $regolith = self::regolith($b);

        return DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)
            ->where('cb.building_id', '!=', BuildingId::CommandCenter->value)
            ->where('cb.building_id', '!=', BuildingId::Harvester->value)
            ->whereNotNull('cb.tile_x')
            ->where('cb.level', '>=', 1)
            ->where(fn ($q) => $q->whereNull('bld.max_level')->orWhereColumn('cb.level', '<', 'bld.max_level'))
            ->select('cb.building_id', 'cb.instance_id', 'cb.level', 'cb.ap_spend', 'cb.tile_x', 'bld.supply_cost', 'bld.ap_for_levelup')
            ->get()
            ->reject(fn (object $row): bool => self::supplyGated($row) && $freeSupply < (int) $row->supply_cost)
            ->reject(fn (object $row): bool => self::outgrowsOwnHarvest($b, (int) $row->building_id, self::levelupWorkplaces($row)))
            ->reject(fn (object $row): bool => self::ccGated($b, $row))
            ->reject(fn (object $row): bool => self::apCapped($b, (int) $row->building_id, (int) $row->instance_id))
            ->filter(function (object $row) use ($b, $ccReserve, $regolith): bool {
                $cost = self::levelupRegolith($row);

                return $cost <= $regolith && self::fitsAboveCcReserve($b, $ccReserve, $cost);
            })
            ->sortBy([
                fn (object $x, object $y): int => ((int) $y->ap_spend > 0) <=> ((int) $x->ap_spend > 0),
                fn (object $x, object $y): int => (int) $x->level <=> (int) $y->level,
                fn (object $x, object $y): int => self::levelupRegolith($x) <=> self::levelupRegolith($y),
                fn (object $x, object $y): int => (int) $x->building_id <=> (int) $y->building_id,
            ])
            ->first();
    }

    /**
     * task_colony_prosperity: place a trust building that isn't placed yet —
     * placeCandidate() only ranks them above generic buildings, this spends the
     * stock on them first. Same gates as placeCandidate() (build menu, costs,
     * supply, CC reserve, free zone tile).
     *
     * @return array{0: array, 1: object}|null [building row from availableBuildings(), tile row]
     */
    private static function trustBuildingCandidate(BotSession $b): ?array
    {
        $trustBuildingIds = [...self::KNOWLEDGE_BUILDINGS, ...self::PURE_TRUST_BUILDINGS];

        $placed = DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->whereIn('building_id', $trustBuildingIds)
            ->whereNotNull('tile_x')
            ->pluck('building_id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $available = collect($b->peek('/colony/buildings/available')['body']['buildings'] ?? [])
            ->sortBy(fn (array $building): int => in_array((int) $building['building_id'], self::KNOWLEDGE_BUILDINGS, true) ? 0 : 1)
            ->all();
        $resourcesService = app(ResourcesService::class);
        $freeSupply = $resourcesService->getFreeSupply($b->colonyId);
        $ccReserve = self::regolithReserve($b);

        foreach ($available as $building) {
            $id = (int) $building['building_id'];
            if (! in_array($id, $trustBuildingIds, true) || in_array($id, $placed, true)) {
                continue;
            }
            if (self::spendsKnowledgeCompounds($b, $id)) {
                continue;
            }

            $placementCost = self::buildingCosts()->placementCost($id);
            if (! self::fitsAboveCcReserve($b, $ccReserve, (int) ($placementCost[self::RES_REGOLITH] ?? 0))) {
                continue;
            }
            $costs = self::costList($placementCost);
            if ($costs !== [] && ! $resourcesService->check($costs, $b->colonyId)) {
                continue;
            }
            if ((int) $building['supply_cost'] > $freeSupply) {
                continue;
            }
            if (self::outgrowsOwnHarvest($b, $id, (int) $building['supply_cost'])) {
                continue;
            }

            $tile = self::freeZoneTile($b);

            return $tile !== null ? [$building, $tile] : null;
        }

        return null;
    }

    /**
     * The Merchant offer to buy now (spec 2026-11-30): every affordable offer goes, in offer
     * order — cheapest first when preparing a "Handelspartner" card. Looking ahead, without
     * that card a purchase leaves the advisor upkeep of the further Sols; while loan rates are open, those who prepare
     * buy nothing but a trust boost for a visible prosperity card, above the due rate
     * (measurement M11: shopping drained the money for the rates).
     */
    private static function merchantItemCandidate(BotSession $b): ?int
    {
        $tick = app(TickService::class)->getTickCount();
        $items = DB::table('merchant_items as mi')
            ->join('merchant_visits as mv', 'mv.id', '=', 'mi.visit_id')
            ->where('mv.colony_id', $b->colonyId)
            ->where('mv.tick_start', '<=', $tick)
            ->where('mv.tick_end', '>=', $tick)
            ->orderBy('mi.id')
            ->get(['mi.id', 'mi.item_type', 'mi.cost_credits', 'mi.sold']);
        $credits = self::spendableCredits($b) - self::promotionReserve($b);
        $trade = self::hasActiveObjective($b, 'task_trade_volume');
        $due = self::repaymentReserve($b, always: true);

        if ($due > 0) {
            $items = self::hasActiveObjective($b, 'task_colony_prosperity') ? $items->where('item_type', 'trust_boost') : $items->take(0);
            $credits -= $due;
        } elseif (! $trade) {
            $net = app(ResourceFlowService::class)->creditsFlow($b->colonyId)['net'];
            $credits -= max(0, -$net) * (self::$horizon - 1);
        }

        $affordable = $items->where('sold', 0)->where('cost_credits', '<=', $credits);
        if ($trade && self::preparesFor($b, 'task_trade_volume')) {
            $affordable = $affordable->sortBy([['cost_credits', 'asc'], ['id', 'asc']]);
        }
        $item = $affordable->first();

        return $item !== null ? (int) $item->id : null;
    }

    private static function advisorService(): AdvisorService
    {
        return app(AdvisorService::class);
    }

    /** Shared with RunReport — the single source for this lookup. */
    public static function regolith(BotSession $b): int
    {
        return (int) (DB::table('colony_resources')
            ->where('colony_id', $b->colonyId)
            ->where('resource_id', self::RES_REGOLITH)
            ->value('amount') ?? 0);
    }

    /** Shared with RunReport — the single source for this lookup. */
    public static function organics(BotSession $b): int
    {
        return (int) (DB::table('colony_resources')
            ->where('colony_id', $b->colonyId)
            ->where('resource_id', self::RES_ORGANICS)
            ->value('amount') ?? 0);
    }

    /** Shared with RunReport — the single source for this lookup. */
    public static function compounds(BotSession $b): int
    {
        return (int) (DB::table('colony_resources')
            ->where('colony_id', $b->colonyId)
            ->where('resource_id', self::RES_COMPOUNDS)
            ->value('amount') ?? 0);
    }

    /** Shared with RunReport — the single source for this lookup. */
    public static function ccLevel(BotSession $b): int
    {
        return (int) (DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::CommandCenter->value)
            ->value('level') ?? 0);
    }

    public static function runPhase(BotSession $b): int
    {
        return (int) (DB::table('runs')->where('id', $b->runId)->value('phase') ?? 1);
    }

    /**
     * Phase 1 and a building requirement of RunProgressService::checkPhase1Completion() is still
     * missing: CC Lv2, Harvester / Wohnhabitat / Agrardom / Uplink-Station Lv1, one path building Lv1.
     * The advisor requirement is not a Regolith matter and is left out.
     */
    public static function phase1BuildingsOpen(BotSession $b): bool
    {
        if (self::runPhase($b) !== 1) {
            return false;
        }
        $levels = DB::table('colony_buildings')->where('colony_id', $b->colonyId)->where('level', '>=', 1)->pluck('level', 'building_id');
        $basics = [BuildingId::Harvester->value, BuildingId::Housing->value, self::BIO_FACILITY, BuildingId::UplinkStation->value];

        return (int) $levels->get(BuildingId::CommandCenter->value, 0) < 2
            || ! collect($basics)->every(fn (int $id): bool => $levels->has($id))
            || ! collect(PathBuildingGateService::PATH_BUILDING_IDS)->contains(fn (int $id): bool => $levels->has($id));
    }

    /**
     * Whether a Regolith step ($targetLevel of $buildingId) may be taken while Phase 1 still lacks a
     * building requirement (bot assumption: Regolith is the bottleneck, so nothing beyond the
     * requirements is bought before they stand). Always true outside Phase 1 or once all stand.
     * Exception: Wohnhabitat levels while the supply cap blocks a missing Uplink-Station / first path building.
     */
    public static function phase1Allows(BotSession $b, int $buildingId, int $targetLevel): bool
    {
        if (! self::phase1BuildingsOpen($b)) {
            return true;
        }
        if ($buildingId === BuildingId::CommandCenter->value) {
            return $targetLevel <= 2;
        }
        $required = [BuildingId::Harvester->value, BuildingId::Housing->value, self::BIO_FACILITY, BuildingId::UplinkStation->value, ...PathBuildingGateService::PATH_BUILDING_IDS];
        if (in_array($buildingId, $required, true) && $targetLevel <= 1) {
            return true;
        }

        return $buildingId === BuildingId::Housing->value && self::phase1SupplyBlocked($b);
    }

    /** Phase 1: placing a not yet placed building is a requirement (one path building only). */
    public static function phase1AllowsPlacement(BotSession $b, int $buildingId): bool
    {
        if (! self::phase1BuildingsOpen($b)) {
            return true;
        }
        if (in_array($buildingId, PathBuildingGateService::PATH_BUILDING_IDS, true)) {
            return ! DB::table('colony_buildings')->where('colony_id', $b->colonyId)
                ->whereIn('building_id', PathBuildingGateService::PATH_BUILDING_IDS)->whereNotNull('tile_x')->exists();
        }

        return in_array($buildingId, [BuildingId::Housing->value, self::BIO_FACILITY, BuildingId::UplinkStation->value], true);
    }

    /** A missing Phase-1 placement (Uplink-Station, or the first path building) needs more supply than is free. */
    private static function phase1SupplyBlocked(BotSession $b): bool
    {
        $free = app(ResourcesService::class)->getFreeSupply($b->colonyId);
        $placed = fn (array $ids): bool => DB::table('colony_buildings')->where('colony_id', $b->colonyId)
            ->whereIn('building_id', $ids)->whereNotNull('tile_x')->exists();
        $missing = [];
        if (! $placed([BuildingId::UplinkStation->value])) {
            $missing[] = BuildingId::UplinkStation->value;
        }
        if (! $placed(PathBuildingGateService::PATH_BUILDING_IDS)) {
            $missing = [...$missing, ...PathBuildingGateService::PATH_BUILDING_IDS];
        }

        return $missing !== [] && (int) DB::table('buildings')->whereIn('id', $missing)->min('supply_cost') > $free;
    }

    /**
     * Available AP in the shared colony pool (GDD §13.1 — single pool, no
     * per-domain split anymore).
     */
    /** Unsecured building closest to losing a level (lowest SP share) while a front is pending and Sol cap and AP allow it. */
    private static function secureCandidate(BotSession $b): ?object
    {
        $front = app(StormFrontService::class)->outlook($b->colonyId, app(TickService::class)->getTickCount());
        if ($front === null || $front['cap_left'] < 1 || self::availableAp($b) < $front['secure_cost']) {
            return null;
        }
        if (! self::$prepares && $front['sols_left'] > 1) {
            return null;
        }

        $open = collect($front['buildings'])->reject(fn (array $row) => $row['secured']);
        if ($open->isEmpty()) {
            return null;
        }
        $share = DB::table('colony_buildings as cb')->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)->where('cb.level', '>', 0)
            ->get(['cb.building_id', 'cb.instance_id', DB::raw('cb.status_points * 1.0 / bld.max_status_points as share')])
            ->mapWithKeys(fn ($r) => [$r->building_id.':'.$r->instance_id => (float) $r->share]);
        $first = $open->sortBy(fn (array $row) => [$share[$row['building_id'].':'.$row['instance_id']] ?? 1.0, $row['building_id'], $row['instance_id']])->first();

        return (object) ['building_id' => $first['building_id'], 'instance_id' => $first['instance_id']];
    }

    private static function availableAp(BotSession $b): int
    {
        return self::advisorService()->getAvailableActionPoints($b->colonyId);
    }

    /**
     * Most at-risk placed building below $belowPct of its max SP, or null.
     *
     * - The CC counts as placed without a tile (tile_x NULL, BuildingService::isPlaced()) —
     *   it used to be filtered out and was never repaired (baseline B2).
     * - A harvester on an exhausted (or non-Regolith) tile yields nothing; repairing it
     *   only burns AP (B4). Moving it is relocate_harvester's job.
     * - Regolith-charging repairs (everything but CC and Harvester,
     *   ColonyController::repairBuilding()) need $mayPayRegolith and the click price
     *   in stock; the AP-only ones don't.
     * - Order: lowest SP share first, CC and housing first among equals — losing a CC
     *   or housing level costs the most (research gate, supply cap).
     */
    private static function repairCandidate(BotSession $b, float $belowPct, bool $mayPayRegolith): ?object
    {
        $apOnlyIds = [BuildingId::CommandCenter->value, BuildingId::Harvester->value];
        $canPayRegolith = $mayPayRegolith && self::regolith($b) >= self::repairClickRegolith();

        return DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->leftJoin('colony_tiles as ct', function ($join) {
                $join->on('ct.colony_id', '=', 'cb.colony_id')
                    ->on('ct.q', '=', 'cb.tile_x')
                    ->on('ct.r', '=', 'cb.tile_y');
            })
            ->where('cb.colony_id', $b->colonyId)
            ->where(fn ($q) => $q->whereNotNull('cb.tile_x')->orWhere('cb.building_id', BuildingId::CommandCenter->value))
            ->where('cb.level', '>=', 1)
            ->whereColumn('cb.status_points', '<', DB::raw('bld.max_status_points * '.$belowPct))
            ->where(fn ($q) => $q->where('cb.building_id', '!=', BuildingId::Harvester->value)
                ->orWhere(fn ($q) => $q->where('ct.tile_type', 'like', 'regolith_%')->where('ct.resource_amount', '>', 0)))
            ->when(! $canPayRegolith, fn ($q) => $q->whereIn('cb.building_id', $apOnlyIds))
            ->orderByRaw('cb.status_points * 1.0 / bld.max_status_points')
            ->orderByRaw('CASE WHEN cb.building_id IN (?, ?) THEN 0 ELSE 1 END', [BuildingId::CommandCenter->value, BuildingId::Housing->value])
            ->orderBy('cb.building_id')
            ->orderBy('cb.instance_id')
            ->select('cb.building_id', 'cb.instance_id')
            ->first();
    }

    /**
     * Maintenance (not critical) repairs may spend Regolith only when it isn't earmarked:
     * not while a still-missing path building is being saved for (same buffer as
     * placeCandidate()) and never below the T17 CC reserve.
     */
    private static function maintenanceMaySpendRegolith(BotSession $b): bool
    {
        $activeAdvisors = DB::table('advisors')->where('colony_id', $b->colonyId)->count();
        if ($activeAdvisors < 3) {
            $pendingPathCost = self::cheapestPendingPathBuildingCost($b);
            if ($pendingPathCost !== null && self::regolith($b) < $pendingPathCost) {
                return false;
            }
        }

        return self::fitsAboveCcReserve($b, self::ccResearchReserve($b), self::repairClickRegolith());
    }

    /** Regolith of a full repair click (game.repair.sp_per_click × regolith_per_sp, ColonyController::repairStep()). */
    private static function repairClickRegolith(): int
    {
        return (int) config('game.repair.sp_per_click', 3) * (int) config('game.repair.regolith_per_sp', 1);
    }

    private static function nextHireCandidate(BotSession $b): ?int
    {
        // Was hardcoded at 3 — the bot never touched the 4th advisor slot
        // (config('game.advisor.max_slots')), understating mid/lategame AP in
        // every PlaytestBot report to date (found 2026-08-17, Owner playtest
        // dashboard review). HIRE_ORDER already has a 4th personell_id (35).
        $activeCount = DB::table('advisors')->where('colony_id', $b->colonyId)->count();
        if ($activeCount >= (int) config('game.advisor.max_slots', 4)) {
            return null;
        }

        $hired = DB::table('advisors')->where('colony_id', $b->colonyId)->pluck('personell_id')->all();
        $credits = self::spendableCredits($b);

        foreach (self::HIRE_ORDER as $personellId) {
            if (in_array($personellId, $hired, true)) {
                continue;
            }

            $cfg = collect(config('advisors'))->firstWhere('id', $personellId);
            $pathBuildingId = match ($personellId) {
                36 => BuildingId::Sciencelab->value, // scientist -> sciencelab
                89 => BuildingId::Hangar->value, // pilot -> hangar
                92 => BuildingId::Bar->value, // trader -> bar
                default => null,
            };

            if ($pathBuildingId !== null) {
                $placed = DB::table('colony_buildings')
                    ->where('colony_id', $b->colonyId)
                    ->where('building_id', $pathBuildingId)
                    ->where('level', '>', 0)
                    ->whereNotNull('tile_x')
                    ->exists();
                if (! $placed) {
                    continue;
                }
            }

            if ($credits < (int) ($cfg['credits'] ?? PHP_INT_MAX)) {
                continue;
            }

            return $personellId;
        }

        return null;
    }

    /**
     * Cheapest-first: an advisor is a candidate once its active_ticks meets
     * the current rank's threshold AND the promotion cost is affordable. Picks
     * the lowest-cost eligible promotion (Rank 1→2 before 2→3) so the bot
     * spreads limited Credits across advisors rather than always maxing out
     * whichever one reached eligibility first.
     */
    private static function promoteCandidate(BotSession $b): ?int
    {
        $thresholds = config('game.advisor.rank_thresholds', [1 => 15, 2 => 45]);
        $costs = config('game.advisor.promotion_costs', [2 => 150, 3 => 250]);
        $credits = self::spendableCredits($b);

        $eligible = DB::table('advisors')
            ->where('colony_id', $b->colonyId)
            ->where('rank', '<', 3)
            ->get(['id', 'rank', 'active_ticks'])
            ->filter(function ($advisor) use ($thresholds) {
                $threshold = $thresholds[$advisor->rank] ?? null;

                return $threshold !== null && $advisor->active_ticks >= $threshold;
            })
            ->filter(fn ($advisor) => $credits >= (int) ($costs[$advisor->rank + 1] ?? PHP_INT_MAX))
            ->sortBy(fn ($advisor) => (int) ($costs[$advisor->rank + 1] ?? PHP_INT_MAX))
            ->first();

        return $eligible?->id;
    }

    /** Mirrors ColonyController::agrardomPlaced() — the C16 gate condition. */
    public static function agrardomPlaced(BotSession $b): bool
    {
        return DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', self::BIO_FACILITY)
            ->whereNotNull('tile_x')
            ->exists();
    }

    /**
     * Free colony-zone tile for the first Agrardom, or null when it is already
     * placed, unaffordable (AP, build_cost, supply — the same gates
     * ColonyController::placeBuilding() applies) or no zone tile is free. With no
     * free zone tile the bot does nothing here and invest_cc stays blocked too —
     * there is no way around the gate, so a rejection loop would only hide that.
     */
    private static function agrardomCandidate(BotSession $b): ?object
    {
        if (self::agrardomPlaced($b) || self::availableAp($b) < 1) {
            return null;
        }

        $resourcesService = app(ResourcesService::class);
        $costs = self::costList(self::buildingCosts()->placementCost(self::BIO_FACILITY));
        if ($costs !== [] && ! $resourcesService->check($costs, $b->colonyId)) {
            return null;
        }

        $supplyCost = (int) (DB::table('buildings')->where('id', self::BIO_FACILITY)->value('supply_cost') ?? 0);
        if ($supplyCost > 0 && $resourcesService->getFreeSupply($b->colonyId) < $supplyCost) {
            return null;
        }

        return self::freeZoneTile($b);
    }

    /**
     * First colony-zone tile ColonyController::placeBuilding() would accept for a
     * regular building (fogged tiles allowed — placing reveals them): buildable
     * terrain, no building on it, and not the CC centre (0,0) — the CC has no tile
     * row (tile_x NULL), so the not-exists check alone offered (0,0) once every
     * other zone tile was built on, and place_building ate tile_occupied every Sol
     * (baseline 2026-09-26, B7/T23).
     */
    public static function freeZoneTile(BotSession $b): ?object
    {
        return DB::table('colony_tiles as ct')
            ->where('ct.colony_id', $b->colonyId)
            ->where('ct.is_colony_zone', 1)
            ->where(fn ($q) => $q->where('ct.q', '!=', 0)->orWhere('ct.r', '!=', 0))
            ->where('ct.tile_type', 'like', 'terrain_%')
            ->where('ct.tile_type', '!=', 'terrain_impassable')
            // Same predicate as ColonyController::placeBuilding(): finds block building,
            // except a scanned false alarm (tile_has_find).
            ->where(fn ($q) => $q->whereNull('ct.event_type')
                ->orWhere('ct.event_type', 'not like', 'find\\_%')
                ->orWhere(fn ($q) => $q->where('ct.is_deep_scanned', 1)->where('ct.event_type', 'find_false')))
            ->whereNotExists(function ($query) use ($b) {
                $query->select(DB::raw(1))
                    ->from('colony_buildings as cb')
                    ->where('cb.colony_id', $b->colonyId)
                    ->whereColumn('cb.tile_x', 'ct.q')
                    ->whereColumn('cb.tile_y', 'ct.r');
            })
            ->orderBy('ct.ring')
            ->orderBy('ct.q')
            ->orderBy('ct.r')
            ->first();
    }

    private static function exploreCandidate(BotSession $b, bool $onlyWhenNeeded = false): ?object
    {
        // Profile `lean-explore` (Q19): the only exploration the server demands in Phase 1 is
        // an explored regolith target for a harvester relocation (ColonyController::placeBuilding(),
        // 'not_explored'); regular buildings may sit on fogged zone tiles. So explore only while a
        // relocation is wanted and no explored free regolith tile exists, cheapest ring first and
        // without peeking at fogged tile types or preferring zone tiles.
        if ($onlyWhenNeeded) {
            if (self::harvesterSitsOnGoodTile($b) || self::freeExploredRegolithTile($b) !== null) {
                return null;
            }

            $tile = DB::table('colony_tiles')
                ->where('colony_id', $b->colonyId)
                ->where('is_explored', 0)
                ->orderBy('ring')
                ->orderBy('q')
                ->orderBy('r')
                ->first();
            if ($tile === null) {
                return null;
            }
            $cost = app(ColonyTileService::class)->exploreCost($b->colonyId, (int) $tile->ring);

            return self::availableAp($b) < $cost ? null : $tile;
        }

        // No ring cap: harvesterRelocateCandidate() only ever offers already-explored
        // regolith tiles, so once ring<=2 regolith is exhausted the bot must be able
        // to explore further out (config('game.colony.explore_cost_per_ring') prices
        // ring 3 higher — a real, affordable game mechanic) or it deadlocks forever
        // with idle AP (root cause of seed=4242 runs stalling flat at Sol 20-95, see
        // storage/logs/playtest/{profile}-{opening}-{seed}-{Ymd_His}.json).
        //
        // is_colony_zone DESC first: a ring only has a handful of actual colony-zone
        // tiles (ColonyTileService::computeColonyZoneCoords(), e.g. 3 of 12 ring-2
        // tiles) — plain ring-ascending order explores whichever non-zone tile
        // happens to sit at that ring first, wasting AP against task_expedition_coverage
        // (which only counts is_colony_zone=1 explored tiles) while zone tiles at the
        // same ring stay fogged. Found empirically: all 3 PlaytestBot seeds stalled at
        // 13/16 coverage regardless of remaining game length.
        $tile = DB::table('colony_tiles')
            ->where('colony_id', $b->colonyId)
            ->where('is_explored', 0)
            ->orderByDesc('is_colony_zone')
            ->orderBy('ring')
            // Coordinates break ties: without them MySQL returns an arbitrary tile
            // among equals, depending on the shared table's layout (R5b).
            ->orderBy('q')
            ->orderBy('r')
            ->first();

        if ($tile === null) {
            return null;
        }

        $cost = app(ColonyTileService::class)->exploreCost($b->colonyId, (int) $tile->ring);
        if (self::availableAp($b) < $cost) {
            return null;
        }

        return $tile;
    }

    /**
     * Path-building placement order of an opening (T30 step 0): the opening's own
     * building first, the others in a fixed follow-up order. `auto` keeps the
     * historic order.
     *
     * @return list<int> building ids (sciencelab 31, hangar 44, bar 52)
     */
    public static function pathBuildingOrder(string $opening): array
    {
        return match ($opening) {
            'hangar' => [44, 31, 52],
            'cantina' => [52, 31, 44],
            default => [31, 44, 52], // auto, labor
        };
    }

    /**
     * Instance caps, the opening's path-building exclusion and the sort priority
     * of the place_building candidates (pure — no DB access).
     *
     * @param  list<array>  $buildings  rows from /colony/buildings/available
     * @param  array<int, int|string>  $placedCounts  building_id => placed instances
     * @param  bool  $colonistsExhausted  every colonist is employed (Phase 2): housing is no longer capped
     * @return list<array>
     */
    public static function orderPlacementCandidates(array $buildings, array $placedCounts, string $opening, bool $colonistsExhausted = false): array
    {
        // Path-building gate (PathBuildingGateService, server rule 2026-10-14): the
        // build menu lists a gated path building as locked — placing it would only
        // collect a path_building_gate rejection.
        $buildings = array_values(array_filter($buildings, fn (array $building): bool => ! ($building['locked'] ?? false)));

        // A37-Rest (2026-09-15): a lower sort priority alone doesn't reserve
        // zone-tile headroom — Housing is one of the few AFFORDABLE candidates
        // early game (trust buildings need compounds, which don't arrive until
        // Sol 70-90), so it would fill the colony-zone tiles long before trust
        // buildings ever compete. Capped Housing is hard-EXCLUDED from the
        // candidate list, reserving tiles for other building types.
        // M3 2026-11-24: once every colonist is employed, housing is what lets buildings level
        // further ("Ingenieursleistung" stuck at 21–24 of 35 with two complexes).
        $instanceCap = $colonistsExhausted ? [] : [28 => 2]; // housingComplex — the hangar is a single hall since B1 (T30 §13.2)
        $buildings = array_values(array_filter($buildings, function (array $building) use ($instanceCap, $placedCounts) {
            $id = (int) $building['building_id'];
            $cap = $instanceCap[$id] ?? null;

            return $cap === null || ($placedCounts[$id] ?? 0) < $cap;
        }));

        // T30: a non-auto opening commits to its own path building — until one
        // stands, the other path buildings are not candidates at all (the bot
        // waits instead of opening with a different path).
        $pathIds = self::pathBuildingOrder($opening);       // sciencelab, hangar, bar
        $pathPlaced = array_filter($pathIds, fn (int $id): bool => ($placedCounts[$id] ?? 0) > 0) !== [];
        if ($opening !== 'auto' && ! $pathPlaced) {
            $buildings = array_values(array_filter(
                $buildings,
                fn (array $building): bool => ! in_array((int) $building['building_id'], $pathIds, true)
                    || (int) $building['building_id'] === $pathIds[0],
            ));
        }

        // Sort priority (ascending key = higher priority):
        //   key[0] = 0 for bioFacility (must be first — ramp gate),
        //             1 for the next unplaced path building of the opening's order,
        //             2 for the remaining unplaced path buildings (unlock advisor slots),
        //             3 for the knowledge buildings (securityHub/infirmary),
        //             4 for the pure trust buildings (temple/monument),
        //             5 for everything else
        //   key[1] = existing instance count (prefer new building types)
        $nextPathId = null;
        foreach ($pathIds as $pathId) {
            if (($placedCounts[$pathId] ?? 0) === 0) {
                $nextPathId = $pathId;
                break;
            }
        }
        $bioFacilityId = 41;
        // A37-Folge (2026-09-14, task_colony_prosperity): the bot never placed
        // ANY of these across every playtest report to date — "everything
        // else, sorted by placed count" never singled them out among the
        // whole non-path building catalog, so Trust plateaued at 17-20 (max
        // theoretical with these built: ~45-55, see ROADMAP A37 write-up).
        // Prioritized above generic buildings, below path/bioFacility —
        // Trust is a real Phase-2 objective, not a nice-to-have.
        // 2026-11-26: the infirmary and the security hub each carry a knowledge, so they go
        // before the temple and the monument.
        usort($buildings, function ($a, $c) use ($placedCounts, $pathIds, $nextPathId, $bioFacilityId) {
            $priority = function (array $building) use ($pathIds, $nextPathId, $bioFacilityId, $placedCounts): int {
                $id = (int) $building['building_id'];
                // bioFacility is priority 0 only for its first (mandatory Ramp-Gate)
                // instance — uncapped max_instances means it would otherwise always
                // outrank the 95-Rg path buildings (70 < 95) and get re-built
                // indefinitely, starving path-building progress forever regardless of
                // starting Regolith (found empirically: got WORSE after the Sol-15-20
                // pacing fix raised the starting stock 200→300, giving the bot even
                // more headroom to keep affording bioFacility repeats).
                if ($id === $bioFacilityId && ($placedCounts[$bioFacilityId] ?? 0) === 0) {
                    return 0;
                }
                // A37-Rest continuation (2026-09-15): path priority used to
                // apply unconditionally, not just to a path building's FIRST
                // instance — the Hangar then had uncapped max_instances (it is a
                // single hall since T30 B1), so it kept winning every free
                // colony-zone tile forever (found: 6 hangars built, back when more than one was allowed,
                // zero trust buildings ever placed despite priority 2 and
                // plenty of compounds — the zone tiles were gone before trust
                // buildings got a turn). Same fix shape as bioFacility above:
                // only the first instance of a path building (which is what
                // actually unlocks its advisor slot) gets priority 1; repeats
                // fall through to the normal tiers.
                if (in_array($id, $pathIds, true) && ($placedCounts[$id] ?? 0) === 0) {
                    return $id === $nextPathId ? 1 : 2;
                }
                // Phase 1 Grundaufbau needs the Uplink-Station at Lv1 (2026-10-15) — it
                // is placed alongside the remaining path buildings, before generic ones.
                if ($id === BuildingId::UplinkStation->value && ($placedCounts[$id] ?? 0) === 0) {
                    return 2;
                }
                if (in_array($id, self::KNOWLEDGE_BUILDINGS, true)) {
                    return 3;
                }
                if (in_array($id, self::PURE_TRUST_BUILDINGS, true)) {
                    return 4;
                }

                return 5;
            };

            $pa = $priority($a);
            $pc = $priority($c);
            if ($pa !== $pc) {
                return $pa <=> $pc;
            }

            return ($placedCounts[$a['building_id']] ?? 0) <=> ($placedCounts[$c['building_id']] ?? 0);
        });

        return array_values($buildings);
    }

    /**
     * @return array{0: array, 1: object}|null [building row from availableBuildings(), tile row]
     */
    /** Free colonists at or below which Phase-2 placement lifts the housing cap (M3 2026-11-24). */
    private const COLONISTS_EXHAUSTED_BELOW = 2;

    private static function placeCandidate(BotSession $b, string $opening = 'auto'): ?array
    {
        // Heaviest rule in the set (one HTTP round-trip + one ResourcesService::check()
        // per candidate building) — memoized per BotSession until the next real action,
        // since nothing here can change while earlier rules keep failing their `when`.
        return $b->remember('place_candidate', function () use ($b, $opening) {
            $available = $b->peek('/colony/buildings/available');
            $buildings = $available['body']['buildings'] ?? [];

            $placedCounts = DB::table('colony_buildings')
                ->where('colony_id', $b->colonyId)
                ->whereNotNull('tile_x')
                ->selectRaw('building_id, COUNT(*) as cnt')
                ->groupBy('building_id')
                ->pluck('cnt', 'building_id');

            // Real cap/possession logic lives in ResourcesService — supply is CC level +
            // Housing count + knowledge bonus, not the flat user_resources.supply seed
            // value, and build_cost can list more than just Regolith (e.g. compounds).
            $resourcesService = app(ResourcesService::class);
            $freeSupply = $resourcesService->getFreeSupply($b->colonyId);

            $pathIds = self::pathBuildingOrder($opening);
            $colonistsExhausted = self::runPhase($b) >= 2 && $freeSupply <= self::COLONISTS_EXHAUSTED_BELOW;
            $buildings = self::orderPlacementCandidates($buildings, $placedCounts->all(), $opening, $colonistsExhausted);

            // Rg-buffer: while a path building is still needed and unaffordable, don't
            // let a cheaper tier-2 (or already-placed bioFacility) candidate leak the
            // accumulating Regolith away — same discipline productionInvestCandidate()/
            // researchCandidate() already apply, but placeCandidate() itself previously
            // had none. Without this, the sorted-by-priority-then-first-affordable loop
            // below happily buys whatever's cheap and available right now, so Rg never
            // reaches the 95 needed for Sciencelab/Hangar/Bar — found empirically as a
            // Sol-25 stall (identical across seeds) even after the Sol-15-20 pacing fix.
            $activeAdvisors = DB::table('advisors')->where('colony_id', $b->colonyId)->count();
            $pendingPathCost = $activeAdvisors < 3 ? self::cheapestPendingPathBuildingCost($b) : null;
            $bufferedRegolith = $pendingPathCost !== null && self::regolith($b) < $pendingPathCost;

            // T17: while the next CC level is what locks research, only the Regolith
            // above that level-up's price may go into new buildings.
            $ccReserve = self::regolithReserve($b);

            // Review S3 I4 (diagnostic only): why the highest-priority building was skipped.
            $reason = $buildings === [] ? 'none_available' : null;
            foreach ($buildings as $building) {
                if (! self::phase1AllowsPlacement($b, (int) $building['building_id'])) {
                    $reason ??= 'phase1_extra';

                    continue;
                }
                if ($bufferedRegolith && ! in_array((int) $building['building_id'], $pathIds, true)) {
                    $reason ??= 'path_buffer';

                    continue;
                }

                // Placing pays the erection and the 0 -> 1 Regolith in one go (T9).
                // The utility goal's own placement only keeps the legacy reserves, not its own hold.
                $placementCost = self::buildingCosts()->placementCost((int) $building['building_id']);
                $placementRegolith = (int) ($placementCost[self::RES_REGOLITH] ?? 0);
                $reserve = (int) $building['building_id'] === $b->holdExemptBuildingId ? self::regolithReserve($b, withHold: false) : $ccReserve;
                if (! self::fitsAboveCcReserve($b, $reserve, $placementRegolith)) {
                    $reason ??= $b->regolithHold > 0 && self::fitsAboveCcReserve($b, self::regolithReserve($b, withHold: false), $placementRegolith)
                        ? 'hold' : 'reserve';

                    continue;
                }
                if (self::spendsKnowledgeCompounds($b, (int) $building['building_id'])) {
                    $reason ??= 'knowledge_compounds';

                    continue;
                }
                $costs = self::costList($placementCost);
                if ($costs !== [] && ! $resourcesService->check($costs, $b->colonyId)) {
                    $reason ??= 'resources';

                    continue;
                }
                if ((int) $building['supply_cost'] > $freeSupply) {
                    $reason ??= 'supply';

                    continue;
                }
                if (self::outgrowsOwnHarvest($b, (int) $building['building_id'], (int) $building['supply_cost'])) {
                    $reason ??= 'harvest';

                    continue;
                }

                $tile = self::freeZoneTile($b);

                if ($tile === null) {
                    $b->notePlaceNull('no_tile');

                    return null;
                }

                return [$building, $tile];
            }

            $b->notePlaceNull($reason ?? 'none_available');

            return null;
        });
    }

    private static function productionInvestCandidate(BotSession $b): ?object
    {
        // Hold back Regolith if a path building is still needed — but only
        // enough for the cheapest unplaced one, not a flat 100. Only steps that
        // actually charge Regolith are held back: continuing a running cycle or
        // building a placed level-0 building costs AP only (T9, 2026-09-25 — the
        // buffer used to idle the AP of every such step as well).
        $activeAdvisors = DB::table('advisors')->where('colony_id', $b->colonyId)->count();
        $buffered = false;
        if ($activeAdvisors < 3) {
            $needed = self::cheapestPendingPathBuildingCost($b);
            $buffered = $needed !== null && self::regolith($b) < $needed;
        }

        // Path buildings at level 0 jump the queue — that 0→1 step is what actually
        // unlocks the next advisor slot (GDD §13.7 Nachtrag 2026-08-13), so once one
        // is affordable it shouldn't lose the ordering race to an unrelated
        // building's level-up just because that one happens to have a lower id.
        $pathIds = [31, 44, 52];

        $rows = DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)
            ->where('cb.building_id', '!=', BuildingId::CommandCenter->value)
            ->where('cb.building_id', '!=', BuildingId::Harvester->value)
            ->whereNotNull('cb.tile_x')
            ->where('cb.level', '<', 2)
            ->where(fn ($q) => $q->whereNull('bld.max_level')->orWhereColumn('cb.level', '<', 'bld.max_level'))
            ->orderByDesc('cb.level')
            ->orderBy('cb.building_id')
            ->select('cb.building_id', 'cb.instance_id', 'cb.level', 'cb.ap_spend', 'cb.tile_x', 'bld.supply_cost', 'bld.ap_for_levelup')
            ->get();

        if ($buffered) {
            $rows = $rows->filter(fn (object $row): bool => self::levelupRegolith($row) === 0)->values();
        }

        // T17: a Regolith-charging level-up may only use the surplus above the
        // CC level-up that currently locks research; AP-only steps stay open.
        $ccReserve = self::regolithReserve($b);
        $rows = $rows->filter(fn (object $row): bool => self::fitsAboveCcReserve($b, $ccReserve, self::levelupRegolith($row)))->values();

        // Building level needs CC level (ColonyController::investBuilding() 'building_cc_gate').
        $rows = $rows->reject(fn (object $row): bool => self::ccGated($b, $row))->values();

        // task_self_sufficiency (focused profiles): no workplaces beyond the own harvest.
        $rows = $rows->reject(fn (object $row): bool => self::outgrowsOwnHarvest($b, (int) $row->building_id, self::levelupWorkplaces($row)))->values();

        // Per-Sol construction AP cap (game.build.ap_cap_per_sol): a building whose cap
        // is used up for this Sol is not offered — the AP spreads to the next one.
        $rows = $rows->reject(fn (object $row): bool => self::apCapped($b, (int) $row->building_id, (int) $row->instance_id))->values();

        // A14 supply build gate (ColonyController::levelUpBlockedBySupply()): the
        // server rejects a level-up with supply_limit while free supply is below the
        // building's supply_cost; CC and housing are exempt, and so is the 0 -> 1
        // step of a placed building (its workplaces were reserved on placement,
        // ResourcesService::reservesFirstLevel()). The bot used to pick
        // such a candidate anyway and eat the rejection every Sol. When the
        // top-priority candidate is supply-blocked, supply is the bottleneck —
        // expand housing (which raises the cap) before falling back to any
        // lower-priority candidate that still fits.
        $freeSupply = app(ResourcesService::class)->getFreeSupply($b->colonyId);
        $blocked = fn (object $row): bool => ! ResourcesService::reservesFirstLevel($row)
            && self::supplyGated($row)
            && $freeSupply < (int) $row->supply_cost;

        // T9 (2026-09-25): which building reaches Lv2 next (Phase-1 condition "2
        // non-CC buildings >= Lv2") used to follow "level DESC, building_id" —
        // blind to Regolith already paid for a running cycle, AP still missing and
        // the supply gate, so the Agrardom never competed and a supply-blocked
        // Sciencelab pulled housing levels in first. Now: path buildings on Lv0
        // first (advisor slots), then the cheapest way to Lv2 in Regolith, then AP
        // — a supply deficit is priced as the housing levels needed to clear it.
        $housing = self::housingUpgradeCandidate($b);
        $housingAp = self::effectiveApForLevelup($b, (int) (DB::table('buildings')->where('id', BuildingId::Housing->value)->value('ap_for_levelup') ?? 10));
        $rows = $rows->sortBy([
            fn (object $x, object $y): int => self::pathFirst($x, $pathIds) <=> self::pathFirst($y, $pathIds),
            fn (object $x, object $y): int => self::costToLevel2($b, $x, $freeSupply, $housing !== null, $housingAp)
                <=> self::costToLevel2($b, $y, $freeSupply, $housing !== null, $housingAp),
        ])->values();

        $first = $rows->first();
        if ($housing !== null && self::apCapped($b, (int) $housing->building_id, (int) $housing->instance_id)) {
            $housing = null;
        }

        if ($first !== null && $blocked($first)
            && $housing !== null
            && (! $buffered || self::levelupRegolith($housing) === 0)
            && self::fitsAboveCcReserve($b, $ccReserve, self::levelupRegolith($housing))) {
            return (object) ['building_id' => $housing->building_id, 'instance_id' => $housing->instance_id];
        }

        $row = $rows->first(fn (object $row) => ! $blocked($row));

        return $row !== null ? (object) ['building_id' => $row->building_id, 'instance_id' => $row->instance_id] : null;
    }

    private static function pathFirst(object $row, array $pathIds): int
    {
        return in_array((int) $row->building_id, $pathIds, true) && (int) $row->level === 0 ? 0 : 1;
    }

    /** Server gate 'building_cc_gate': the next building level needs a CC of at least that level. */
    public static function ccGated(BotSession $b, object $row): bool
    {
        return app(BuildingService::class)->ccLevelTooLow($b->colonyId, (int) $row->building_id, (int) $row->instance_id);
    }

    /**
     * Server rule 'building_ap_cap' (BuildingApCapService): this building row has used
     * up its per-Sol construction AP cap, so another invest click would be rejected.
     * Always false while the cap is off.
     */
    public static function apCapped(BotSession $b, int $buildingId, int $instanceId = 1): bool
    {
        return app(BuildingApCapService::class)->wouldExceed($b->colonyId, $buildingId, $instanceId);
    }

    /** CC and housing are exempt from the A14 supply build gate (ColonyController::levelUpBlockedBySupply()). */
    public static function supplyGated(object $row): bool
    {
        return ! in_array((int) $row->building_id, [BuildingId::CommandCenter->value, BuildingId::Housing->value], true)
            && (int) ($row->supply_cost ?? 0) > 0;
    }

    /**
     * [Regolith, AP] still needed to bring a placed building from its level
     * (0 or 1) to Lv2, in the order the bot compares them. A supply deficit on
     * the gated 1 -> 2 step adds the housing levels that would clear it; with
     * no housing level left the target is unreachable (sorted last).
     *
     * @return array{0:int, 1:int, 2:int} [unreachable 0|1, Regolith, AP]
     */
    private static function costToLevel2(BotSession $b, object $row, int $freeSupply, bool $housingAvailable, int $housingAp): array
    {
        $apPerLevel = self::effectiveApForLevelup($b, (int) ($row->ap_for_levelup ?? 10));
        $regolith = self::levelupRegolith($row);
        $ap = max(0, $apPerLevel - (int) $row->ap_spend);

        if ((int) $row->level === 0) {
            // The 1 -> 2 cycle after the free-of-Regolith 0 -> 1 step.
            $regolith += self::buildingCosts()->levelupRegolith((int) $row->building_id, 2);
            $ap += $apPerLevel;
        }

        $deficit = self::supplyGated($row) ? (int) $row->supply_cost - $freeSupply : 0;
        if ($deficit > 0) {
            if (! $housingAvailable) {
                return [1, $regolith, $ap];
            }
            $housingLevels = (int) ceil($deficit / max(1, (int) config('buildings.housingComplex.supply_cap', 8)));
            $regolith += $housingLevels * self::buildingCosts()->levelupRegolith(BuildingId::Housing->value, 2);
            $ap += $housingLevels * $housingAp;
        }

        return [0, $regolith, $ap];
    }

    /**
     * Regolith the next invest click on this row charges (ColonyController::
     * investBuilding(): paid on the click that starts a cycle). A running cycle
     * has already paid; the 0 -> 1 step of a placed site was paid together with
     * the erection (BuildingCostService::levelupRegolithDue()).
     */
    public static function levelupRegolith(object $row): int
    {
        if ((int) ($row->ap_spend ?? 0) > 0) {
            return 0;
        }

        return self::buildingCosts()->levelupRegolithDue($row);
    }

    public static function effectiveApForLevelup(BotSession $b, int $baseAp): int
    {
        return app(ProjectBonusService::class)->effectiveApForLevelup($b->colonyId, $baseAp);
    }

    private static function buildingCosts(): BuildingCostService
    {
        return app(BuildingCostService::class);
    }

    /**
     * @param  array<int, int>  $cost  [resource_id => amount]
     * @return array<int, array{resource_id:int, amount:int}>
     */
    private static function costList(array $cost): array
    {
        $costs = [];
        foreach ($cost as $resourceId => $amount) {
            $costs[] = ['resource_id' => (int) $resourceId, 'amount' => (int) $amount];
        }

        return $costs;
    }

    /**
     * The Agrardom to invest into for food: its 0 -> 1 step right after placing,
     * later the next level once stock + the coming Sol's production no longer
     * cover the colony's need (GameTick::generateResources() runs before
     * processFoodConsumption()). Skipped when the supply gate or Regolith would
     * reject the click.
     */
    private static function feedColonyCandidate(BotSession $b): ?object
    {
        $row = DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)
            ->where('cb.building_id', self::BIO_FACILITY)
            ->whereNotNull('cb.tile_x')
            ->orderBy('cb.instance_id')
            ->select('cb.building_id', 'cb.instance_id', 'cb.level', 'cb.ap_spend', 'cb.tile_x', 'bld.supply_cost', 'bld.max_level')
            ->first();

        if ($row === null || self::apCapped($b, (int) $row->building_id, (int) $row->instance_id)) {
            return null;
        }
        if ((int) $row->level === 0) {
            return $row;
        }
        if ($row->max_level !== null && (int) $row->level >= (int) $row->max_level) {
            return null;
        }

        $resourcesService = app(ResourcesService::class);
        // Enough for the Sols looked ahead (spec 2026-11-30; 1 = the next Sol).
        if (self::organics($b) + self::$horizon * self::projectedOrganics($b, (int) $row->level) >= self::$horizon * $resourcesService->foodNeed($b->colonyId)) {
            return null;
        }
        if ($resourcesService->getFreeSupply($b->colonyId) < (int) $row->supply_cost) {
            return null;
        }
        if (self::regolith($b) < self::levelupRegolith($row)) {
            return null;
        }

        return $row;
    }

    /** Next Sol's Agrardom output at $level (GameTick::generateResources(), without the agronomy bonus). */
    private static function projectedOrganics(BotSession $b, int $level): int
    {
        $curve = config('game.production_curve.'.self::BIO_FACILITY.'.'.self::RES_ORGANICS, []);
        $multiplier = app(ResourcesService::class)->staffingShare($b->colonyId);

        return (int) round(GameTick::cumulativeCurveYield($curve, $level) * $multiplier);
    }

    /** Lowest-level placed housing instance still below its max_level (supply-gate exempt). */
    private static function housingUpgradeCandidate(BotSession $b): ?object
    {
        return DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)
            ->where('cb.building_id', BuildingId::Housing->value)
            ->whereNotNull('cb.tile_x')
            ->where(fn ($q) => $q->whereNull('bld.max_level')->orWhereColumn('cb.level', '<', 'bld.max_level'))
            ->orderBy('cb.level')
            ->orderBy('cb.instance_id')
            ->select('cb.building_id', 'cb.instance_id', 'cb.level', 'cb.ap_spend', 'cb.tile_x')
            ->first();
    }

    /**
     * Lowest-id Knowledge entity (90-96) not yet at max level whose required Sciencelab
     * (building_id=31) level is already met — cheap stand-in for the full
     * requirement graph the real ResearchService checks; a rejection here just
     * blocks the rule for the Sol, same as any other 422.
     */
    private static function researchCandidate(BotSession $b): ?int
    {
        // No Rg-buffer: knowledge research costs AP only (config/knowledge.php), so
        // holding it back for path-building Regolith just idles the Sciencelab (T30).
        return self::researchOptions($b)['candidate'];
    }

    /**
     * Whether $researchId's accumulated ap_spend already meets its (effective,
     * per-level) AP cost — i.e. order:'levelup' can succeed right now instead of
     * failing with 'insufficient_ap_invested'. Mirrors the cost ResearchService
     * itself resolves (config/knowledge.php levelup_costs + project bonuses via
     * knowledgeLevelupCost()), read directly from the DB — no HTTP round trip.
     */
    public static function researchLevelupReady(BotSession $b, int $researchId): bool
    {
        $apSpend = (int) (DB::table('colony_researches')
            ->where('colony_id', $b->colonyId)
            ->where('research_id', $researchId)
            ->value('ap_spend') ?? 0);

        $fallback = (int) (DB::table('researches')->where('id', $researchId)->value('ap_for_levelup') ?? 0);
        $apForLevelup = app(ResearchService::class)->knowledgeLevelupCost($b->colonyId, $researchId, $fallback);

        return $apSpend >= $apForLevelup;
    }

    /**
     * Knowledge research could take right now, lowest id first: its own building
     * stands (one building per knowledge, 2026-11-26), below level 5, and not held back by the CC gate
     * (game.knowledge_cc_level_cap). cc_blocked = at least one knowledge is held
     * back only by that gate. Shared with the utility ResearchSource (S3).
     *
     * A37 fix (kept): filtering by the SAME cap the server enforces lets the bot
     * move on to the next eligible knowledge instead of retrying a CC-gated one
     * forever (found 2026-09-13).
     *
     * @return array{eligible: list<object{id:int, level:int, ap_spend:int}>, cc_blocked: bool}
     */
    public static function researchableKnowledge(BotSession $b): array
    {
        $ccLevel = (int) (DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::CommandCenter->value)
            ->value('level') ?? 0);
        $ccCaps = config('game.knowledge_cc_level_cap', []);

        $rows = DB::table('researches as r')
            ->leftJoin('colony_researches as cr', function ($join) use ($b) {
                $join->on('cr.research_id', '=', 'r.id')->where('cr.colony_id', $b->colonyId);
            })
            ->where('r.purpose', 'knowledge')
            ->whereBetween('r.id', [90, 96])
            ->where(fn ($q) => $q->whereNull('cr.level')->orWhere('cr.level', '<', 5))
            ->orderBy('r.id')
            ->get(['r.id', 'cr.level', 'cr.ap_spend']);

        $eligible = [];
        $ccBlocked = false;
        $research = app(ResearchService::class);
        foreach ($rows as $row) {
            // M4 2026-11-24: a second required building (health: infirmary, defense: hangar
            // Lv2) blocks every levelup — AP put in before it stands are lost.
            if (! $research->checkRequiredBuildingsByEntityId($b->colonyId, (int) $row->id)) {
                continue;
            }
            $level = (int) ($row->level ?? 0);
            $requiredCc = $ccCaps[$level + 1] ?? null;
            if ($requiredCc === null || $ccLevel >= $requiredCc) {
                // Smoke batch 2026-11-20: skip a knowledge whose per-Sol cap is used up (the server
                // answers knowledge_ap_cap) unless its levelup is ready, which the cap does not block.
                $capState = app(ResearchService::class)->apCapState($b->colonyId, (int) $row->id);
                if ($capState !== null && $capState['remaining'] < 1 && ! self::researchLevelupReady($b, (int) $row->id)) {
                    continue;
                }
                $eligible[] = (object) ['id' => (int) $row->id, 'level' => $level, 'ap_spend' => (int) ($row->ap_spend ?? 0)];
            } else {
                $ccBlocked = true;
            }
        }

        return ['eligible' => $eligible, 'cc_blocked' => $ccBlocked];
    }

    /**
     * The knowledge research could take right now and whether any knowledge is held
     * back only by the CC gate. cc_blocked is only read when candidate is null
     * (ccResearchReserve()), where "any" equals the former "before the first eligible".
     *
     * @return array{candidate: int|null, cc_blocked: bool}
     */
    private static function researchOptions(BotSession $b): array
    {
        $knowledge = self::researchableKnowledge($b);

        return ['candidate' => $knowledge['eligible'][0]->id ?? null, 'cc_blocked' => $knowledge['cc_blocked']];
    }

    /**
     * T17 (2026-09-25): Regolith to keep for the next CC level-up while that
     * level-up is the research bottleneck — Phase 2, CC below its max level, no
     * knowledge researchable right now and at least one held back only by the
     * CC gate, so the AP have nowhere else to go. Before this, placeCandidate()
     * and friends kept spending the Regolith on new buildings (seed 5: CC5 only
     * on Sol 83, ~30 Sols with 26-28 AP idle). 0 when the rule doesn't apply or
     * the CC cycle's Regolith is already paid.
     */
    private static function ccResearchReserve(BotSession $b): int
    {
        if (self::runPhase($b) < 2) {
            return 0;
        }

        $cc = DB::table('colony_buildings as cb')
            ->join('buildings as bld', 'bld.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $b->colonyId)
            ->where('cb.building_id', BuildingId::CommandCenter->value)
            ->select('cb.building_id', 'cb.level', 'cb.ap_spend', 'cb.tile_x', 'bld.max_level')
            ->first();
        if ($cc === null || ($cc->max_level !== null && (int) $cc->level >= (int) $cc->max_level)) {
            return 0;
        }

        $research = self::researchOptions($b);
        if ($research['candidate'] !== null || ! $research['cc_blocked']) {
            return 0;
        }

        return self::levelupRegolith($cc);
    }

    /**
     * Regolith all non-repair spending must leave in stock: the larger of the CC
     * research reserve (T17) and the utility engine's savings goal
     * (BotSession::$regolithHold, 0 for the legacy engine). The former
     * self-sufficiency Regolith reserve is gone with the stock-based objective
     * (spec 2026-11-25 §7) — see ownHarvestRoom().
     */
    private static function regolithReserve(BotSession $b, bool $withHold = true): int
    {
        return max(self::ccResearchReserve($b), self::deliveryReserve($b, self::RES_REGOLITH), $withHold ? $b->regolithHold : 0);
    }

    /** The open delivery order as the player sees it, null without one. */
    private static function deliveryOrder(BotSession $b): ?array
    {
        $run = Run::find($b->runId);

        return $run === null ? null : app(NexusDeliveryService::class)->status($run);
    }

    /**
     * Amount of $resourceId a prepared bot keeps back for the next delivery: the packet
     * amount from the looked-ahead Sols before the due date on, otherwise 0.
     */
    public static function deliveryReserve(BotSession $b, int $resourceId): int
    {
        if (! self::preparesFor($b, 'task_nexus_delivery')) {
            return 0;
        }
        $order = self::deliveryOrder($b);
        if ($order === null || self::$horizon < $order['next_tick'] - (int) DB::table('runs')->where('id', $b->runId)->value('current_tick')) {
            return 0;
        }

        return (int) (collect($order['goods'])->firstWhere('resource_id', $resourceId)['need'] ?? 0);
    }

    /** The open loan rate as the player sees it, null without one. */
    private static function repaymentOrder(BotSession $b): ?array
    {
        $run = Run::find($b->runId);

        return $run === null ? null : app(NexusRepaymentService::class)->status($run);
    }

    /**
     * Credits a prepared bot keeps back for the next loan rate: the due amount from
     * the looked-ahead Sols before the date on ($always: as long as the objective is
     * open, for optional shopping), otherwise 0. Hiring and promoting ignore it.
     */
    public static function repaymentReserve(BotSession $b, bool $always = false): int
    {
        if (! self::preparesFor($b, 'task_nexus_repayment')) {
            return 0;
        }
        $order = self::repaymentOrder($b);
        if ($order === null || (! $always && self::$horizon < $order['next_tick'] - (int) DB::table('runs')->where('id', $b->runId)->value('current_tick'))) {
            return 0;
        }

        return $order['due'];
    }

    /** Advisor upkeep the next Sol's income does not cover: the repayment screen's warning. */
    private static function upkeepGap(BotSession $b): int
    {
        return max(0, -app(ResourceFlowService::class)->creditsFlow($b->colonyId)['net']);
    }

    /**
     * Whether the rate can be paid now. A prepared bot also keeps the uncovered upkeep
     * and the price of the Werkstoffe for the delivery due soon.
     */
    private static function repaymentCandidate(BotSession $b): ?bool
    {
        $order = self::repaymentOrder($b);
        if ($order === null || ! $order['ready'] || ! self::uplinkStanding($b) || $order['credits'] < $order['due']) {
            return null;
        }
        if (self::preparesFor($b, 'task_nexus_repayment')) {
            $keep = self::upkeepGap($b);
            $shortfall = self::deliveryReserve($b, self::RES_COMPOUNDS) - self::compounds($b);
            if ($shortfall > 0) {
                $keep += app(NexusImportService::class)->totalCost($b->colonyId, self::RES_COMPOUNDS, $shortfall);
            }
            if ($keep > $order['credits'] - $order['due']) {
                return null;
            }
        }

        return true;
    }

    /**
     * Whether the packet can be shipped now. A prepared bot also wants food for two Sols
     * to remain (stock after shipping plus two harvests covers two needs).
     */
    private static function deliveryCandidate(BotSession $b): ?bool
    {
        $order = self::deliveryOrder($b);
        if ($order === null || ! $order['ready'] || ! self::uplinkStanding($b)
            || collect($order['goods'])->contains(fn (array $good): bool => $good['have'] < $good['need'])) {
            return null;
        }
        if (self::preparesFor($b, 'task_nexus_delivery')) {
            $organics = collect($order['goods'])->firstWhere('resource_id', NexusImportService::RES_ORGANICS);
            $food = app(ResourceFlowService::class)->organicsBalance($b->colonyId);
            if (2 * $food['need'] > $organics['have'] - $organics['need'] + 2 * $food['harvest']) {
                return null;
            }
        }

        return true;
    }

    /** Werkstoffe a prepared bot buys for the packet due soon, keeping the uncovered upkeep. */
    private static function deliveryImportCandidate(BotSession $b): ?int
    {
        $shortfall = self::deliveryReserve($b, self::RES_COMPOUNDS) - self::compounds($b);
        if ($shortfall <= 0 || ! self::uplinkStanding($b)) {
            return null;
        }
        $cost = app(NexusImportService::class)->totalCost($b->colonyId, self::RES_COMPOUNDS, $shortfall);

        return self::spendableCredits($b) - $cost >= self::upkeepGap($b) ? $shortfall : null;
    }

    /** For the utility sources, which don't go through regolithReserve(). */
    public static function keepsDeliveryRegolith(BotSession $b, int $spend): bool
    {
        return $spend === 0 || self::fitsAboveCcReserve($b, self::deliveryReserve($b, self::RES_REGOLITH), $spend);
    }

    private static function uplinkStanding(BotSession $b): bool
    {
        return DB::table('colony_buildings')->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::UplinkStation->value)->where('level', '>=', 1)->exists();
    }

    /**
     * Workplaces (= Organika need, one per colonist) the colony may still add before
     * it outgrows its own harvest: harvest − need from ResourceFlowService, the numbers
     * task_self_sufficiency measures (spec 2026-11-25 §3.3/§7). Null when the rule
     * doesn't apply — not objective-focused, or the objective is not drawn and open.
     *
     * @param  bool|null  $objectiveFocused  null = the profile of the last default() call
     */
    public static function ownHarvestRoom(BotSession $b, ?bool $objectiveFocused = null): ?int
    {
        if (! ($objectiveFocused ?? self::preparesFor($b, 'task_self_sufficiency')) || ! self::hasActiveObjective($b, 'task_self_sufficiency')) {
            return null;
        }

        $balance = app(ResourceFlowService::class)->organicsBalance($b->colonyId);

        return $balance['harvest'] - $balance['need'];
    }

    /**
     * Whether adding $workplaces workplaces of this building outgrows the own harvest
     * (ownHarvestRoom()). The Agrardom (raises the harvest), housing and the Command
     * Center (raise the colonists, not the workplaces) never do.
     */
    public static function outgrowsOwnHarvest(BotSession $b, int $buildingId, int $workplaces, ?bool $objectiveFocused = null): bool
    {
        if ($workplaces <= 0 || in_array($buildingId, [self::BIO_FACILITY, BuildingId::Housing->value, BuildingId::CommandCenter->value], true)) {
            return false;
        }

        $room = self::ownHarvestRoom($b, $objectiveFocused);

        // Each employed colonist eats 1 / supply_per_eater Organika (ResourcesService::foodNeed()).
        return $room !== null && $workplaces / max(1, (int) config('game.food.supply_per_eater', 1)) > $room;
    }

    /** Workplaces a level-up of $row adds: none for the 0 -> 1 step reserved on placement. */
    public static function levelupWorkplaces(object $row): int
    {
        return ResourcesService::reservesFirstLevel($row) ? 0 : (int) ($row->supply_cost ?? 0);
    }

    /** Whether spending $regolith leaves at least the reserve (regolithReserve()) in stock. */
    private static function fitsAboveCcReserve(BotSession $b, int $ccReserve, int $regolith): bool
    {
        return $ccReserve === 0 || $regolith === 0 || self::regolith($b) - $regolith >= $ccReserve;
    }

    /** Same return guarantee the server's dispatch guard applies (HangarBays::flightReadiness, T30 §13.x/7). */
    private static function readyFor(object $ship, int $solDistance): bool
    {
        return HangarBays::flightReadiness((int) $ship->ship_id, (float) $ship->status_points, $solDistance)['ready'];
    }

    /** First docked, active ship that misses at least one full repair click. */
    private static function wornShip(BotSession $b): ?object
    {
        return DB::table('colony_ships')
            ->where('colony_id', $b->colonyId)
            ->where('ship_state', 'docked')
            ->whereNotNull('bay')
            ->whereNotIn('id', app(HangarService::class)->inactiveShipRowIds($b->colonyId))
            ->where('status_points', '<=', HangarBays::maxStatus() - (int) config('game.ship_repair.sp_per_click'))
            ->orderBy('bay')
            ->first();
    }

    private static function dispatchCandidate(BotSession $b): ?object
    {
        $navApCost = ProjectBonusService::missionApBase(1); // mission_recon_flight: sol_distance = 1

        if (self::availableAp($b) < $navApCost) {
            return null;
        }

        return DB::table('colony_ships')
            ->where('colony_id', $b->colonyId)
            ->where('ship_state', 'docked')
            // mission_recon_flight is drone-only; any other ship would collect a
            // wrong_ship_type rejection.
            ->where('ship_id', (int) config('ships.drone.id'))
            // T14: a ship in a hangar below its class can't start a mission (GDD §7).
            ->whereNotIn('id', app(HangarService::class)->inactiveShipRowIds($b->colonyId))
            ->get()
            ->first(fn (object $s): bool => self::readyFor($s, (int) config('missions.catalog.mission_recon_flight.sol_distance', 1)));
    }

    /** @return array{bay:int, q:int, r:int}|null largest flyable find first; ship as chosen by findAction() */
    private static function findFlightCandidate(BotSession $b): ?array
    {
        $tiles = app(ColonyTileService::class);
        $types = config('game.finds.types');
        // A flight must not eat the colony's food for this Sol (hunger streak / trust malus).
        $foodNeed = app(ResourcesService::class)->foodNeed($b->colonyId);
        $best = DB::table('colony_tiles')
            ->where('colony_id', $b->colonyId)->where('is_deep_scanned', 1)
            ->whereIn('event_type', ColonyTileService::FIND_TYPES)
            ->orderBy('ring')->orderBy('q')->orderBy('r')->get()
            ->map(fn ($t) => ['tile' => $t, 'action' => $tiles->findAction($b->colonyId, $t)])
            ->filter(fn ($c) => $c['action']['action'] === 'flight'
                && self::availableAp($b) >= $c['action']['costs']['ap_cost']
                && self::organics($b) - $c['action']['costs']['organika'] >= $foodNeed)
            ->sortByDesc(fn ($c) => (int) $types[$c['tile']->event_type]['rg'])
            ->first();

        return $best === null ? null
            : ['bay' => (int) $best['action']['bay'], 'q' => (int) $best['tile']->q, 'r' => (int) $best['tile']->r];
    }

    /**
     * Credit mission for any profile (Owner 2026-09-30): Phase 2 only, the first
     * CREDIT_MISSIONS entry a docked, active, intact ship can fly. Freighter
     * missions are skipped while the freighter's compounds job is available and
     * Werkstoffe are scarce.
     *
     * @return array{ship: object, mission_key: string, difficulty: string}|null
     */
    private static function creditMissionCandidate(BotSession $b): ?array
    {
        if (self::runPhase($b) < 2) {
            return null;
        }

        $missions = self::CREDIT_MISSIONS;
        if (self::compounds($b) < self::COMPOUNDS_SCARCE_BELOW && self::compoundsMissionCandidate($b) !== null) {
            $missions = array_values(array_filter(
                $missions,
                fn (array $m): bool => ! in_array('freighter', config("missions.catalog.{$m[0]}.ships", []), true),
            ));
        }

        return self::firstFlyableMission($b, $missions);
    }

    /**
     * The first of $missions a docked, active, intact ship can fly, checking the
     * same gates HangarService::dispatchShip() enforces (knowledge, Nav-AP,
     * Organika provisions, ship type).
     *
     * @param  array<int, array{0: string, 1: string}>  $missions  [mission_key, difficulty]
     * @return array{ship: object, mission_key: string, difficulty: string}|null
     */
    private static function firstFlyableMission(BotSession $b, array $missions): ?array
    {
        $hangar = app(HangarService::class);
        $ships = DB::table('colony_ships')
            ->where('colony_id', $b->colonyId)
            ->where('ship_state', 'docked')
            ->whereNotIn('id', $hangar->inactiveShipRowIds($b->colonyId))
            ->orderBy('id')
            ->get();
        if ($ships->isEmpty()) {
            return null;
        }

        foreach ($missions as [$missionKey, $difficulty]) {
            $mission = config("missions.catalog.{$missionKey}");
            if ($mission === null) {
                continue;
            }

            $gate = $mission['requires']['knowledge'] ?? [];
            foreach ($gate as $knowledgeKey => $requiredLevel) {
                $level = (int) (DB::table('colony_researches')
                    ->where('colony_id', $b->colonyId)
                    ->where('research_id', (int) config("knowledge.{$knowledgeKey}.id", 0))
                    ->value('level') ?? 0);
                if ($level < (int) $requiredLevel) {
                    continue 2;
                }
            }

            $target = self::missionTarget($b, (string) $missionKey, $mission);
            if ($target === false) {
                continue;
            }

            $navAp = app(ProjectBonusService::class)->effectiveMissionApCost($b->colonyId, (int) $mission['sol_distance']);
            if (self::availableAp($b) < $navAp || self::organics($b) < $hangar->organikaCostFor($b->colonyId, $mission)) {
                continue;
            }

            $shipIds = array_map(fn (string $key): int => (int) config("ships.{$key}.id"), $mission['ships']);
            $ship = $ships->first(fn (object $ship): bool => in_array((int) $ship->ship_id, $shipIds, true) && self::readyFor($ship, (int) $mission['sol_distance']));
            if ($ship !== null) {
                return ['ship' => $ship, 'mission_key' => $missionKey, 'difficulty' => $difficulty, 'target' => $target];
            }
        }

        return null;
    }

    /**
     * The target a mission needs, as the dispatch request wants it: null when it needs
     * none, false when none exists. Knowledge: the first one research could take now;
     * ruin: the first scanned ruin this mission has not claimed yet.
     *
     * @param  array<string, mixed>  $mission
     * @return array<string, int>|false|null
     */
    private static function missionTarget(BotSession $b, string $missionKey, array $mission): array|false|null
    {
        $type = $mission['target_type'] ?? $mission['requires']['target'] ?? null;
        if ($type === null) {
            return null;
        }
        if ($type === 'knowledge') {
            $knowledge = self::researchableKnowledge($b)['eligible'][0] ?? null;

            return $knowledge === null ? false : ['research_id' => $knowledge->id];
        }
        if ($type !== 'ruin_tile') {
            return false;
        }
        $claimed = DB::table('colony_hangar_missions')->where('colony_id', $b->colonyId)->where('destination', $missionKey)
            ->whereIn('state', ['active', 'completed'])->pluck('target')->all();
        foreach (DB::table('colony_tiles')->where('colony_id', $b->colonyId)->where('is_deep_scanned', 1)
            ->where('event_type', 'event_ruin')->orderBy('q')->orderBy('r')->get() as $tile) {
            $target = ['q' => (int) $tile->q, 'r' => (int) $tile->r];
            if (! in_array(json_encode($target), $claimed, true)) {
                return $target;
            }
        }

        return false;
    }

    /**
     * When $guardBlocks is true (creditReserveGuardBlocks()), only credit-income
     * offers (get_resource_id = RES_CREDITS, e.g. Corvan's Organika->Credits sell
     * offers) remain candidates — a thrifty bot below the credit buffer should
     * still be able to earn credits, just not spend them (qa-tester finding: the
     * old whole-rule guard also blocked income, exactly when the bot needed
     * credits most).
     *
     * Even when not guard-blocked, a credit-income offer is preferred over any
     * other available offer that Sol (2026-08-17, Owner review: the bot picked
     * whichever offer happened to have the lowest id, never weighing whether
     * selling a resource for Credits was worth prioritizing over spending
     * them) — the bot otherwise has no reason to prefer earning over spending,
     * and chronic Credit shortage was a top playtest finding.
     */
    private static function barOfferCandidate(BotSession $b, bool $guardBlocks = false): ?object
    {
        $barLevel = (int) (DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::Bar->value)
            ->value('level') ?? 0);

        if ($barLevel < 1) {
            return null;
        }

        $tick = app(TickService::class)->getTickCount();
        // T17: Regolith-giving trades may only use the surplus above the CC reserve.
        $ccReserve = self::regolithReserve($b);
        $regolithSurplus = self::regolith($b) - $ccReserve;

        return DB::table('bar_offers')
            ->where('colony_id', $b->colonyId)
            ->where('expires_tick', '>', $tick)
            ->where('is_accepted', false)
            ->when($guardBlocks, fn ($q) => $q->where('get_resource_id', self::RES_CREDITS))
            ->when($ccReserve > 0, fn ($q) => $q->where(fn ($q) => $q->where('give_resource_id', '!=', self::RES_REGOLITH)
                ->orWhere('give_amount', '<=', $regolithSurplus)))
            ->orderByRaw('CASE WHEN get_resource_id = ? THEN 0 ELSE 1 END', [self::RES_CREDITS])
            ->orderBy('id')
            ->get()
            // T24: BarService::acceptOffer() rejects an unpayable give side with
            // bar_offer_insufficient_resources (40x in the 2026-09-26 baseline).
            // The give side is never changed by Handelsvorteil or negotiation.
            ->filter(fn (object $offer): bool => self::inCast($b, $offer->visit_id !== null ? 'merchant' : "offer_{$offer->id}"))
            ->first(fn (object $offer): bool => self::resourceBalance($b, (int) $offer->give_resource_id) >= (int) $offer->give_amount);
    }

    /**
     * Open Cantina event (wager/auction/contract) the colony can take right now:
     * Bar built, AP for the accept cost, the give side affordable (Regolith only
     * from the surplus above regolithReserve()). Highest Credits payout first.
     */
    private static function barEncounterCandidate(BotSession $b): ?object
    {
        if (self::barLevel($b) < 1 || self::availableAp($b) < (int) config('game.bar.encounter.ap_cost_accept', 0)) {
            return null;
        }

        $regolithSurplus = self::regolith($b) - self::regolithReserve($b);

        return DB::table('bar_encounters')
            ->where('colony_id', $b->colonyId)
            ->where('is_accepted', false)
            ->where('expires_tick', '>', app(TickService::class)->getTickCount())
            ->orderByDesc('credits_amount')
            ->orderBy('id')
            ->get()
            ->filter(fn (object $e): bool => self::inCast($b, "encounter_{$e->id}"))
            ->first(function (object $e) use ($b, $regolithSurplus): bool {
                if ($e->give_resource_id === null) {
                    return true;
                }
                $available = (int) $e->give_resource_id === self::RES_REGOLITH
                    ? $regolithSurplus
                    : self::resourceBalance($b, (int) $e->give_resource_id);

                return $available >= (int) $e->give_amount;
            });
    }

    /**
     * Open character concern the colony can resolve: AP for its cost; the
     * stranger's Werkstoffe stake must be coverable at its maximum.
     *
     * @return array{concern: object, knowledge_id: ?int}|null
     */
    private static function barConcernCandidate(BotSession $b): ?array
    {
        $concern = DB::table('bar_concerns')
            ->where('colony_id', $b->colonyId)
            ->where('is_resolved', false)
            ->where('expires_tick', '>', app(TickService::class)->getTickCount())
            ->orderBy('id')
            ->get()
            ->filter(fn (object $c): bool => self::inCast($b, "concern_{$c->id}"))
            ->first(function (object $c) use ($b): bool {
                if (self::availableAp($b) < (int) config("game.bar.concern.ap_cost.{$c->character_slug}", 0)) {
                    return false;
                }

                return $c->character_slug !== 'stranger'
                    || self::compounds($b) >= (int) config('game.bar.concern.stranger.stake_max', 0);
            });

        return $concern === null ? null : ['concern' => $concern, 'knowledge_id' => self::bonusKnowledgeId($b)];
    }

    /**
     * Open Deva/Lenn information encounter (free to resolve).
     *
     * @return array{encounter: object, knowledge_id: ?int}|null
     */
    private static function informationEncounterCandidate(BotSession $b): ?array
    {
        $encounter = DB::table('bar_information_encounters')
            ->where('colony_id', $b->colonyId)
            ->where('is_resolved', false)
            ->where('expires_tick', '>', app(TickService::class)->getTickCount())
            ->orderBy('id')
            ->get()
            ->first(fn (object $e): bool => self::inCast($b, "information_{$e->id}"));

        return $encounter === null ? null : ['encounter' => $encounter, 'knowledge_id' => self::bonusKnowledgeId($b)];
    }

    /** T58a: knowledge for Tomas' advice when it is due today; null otherwise. */
    private static function bartenderAdviceCandidate(BotSession $b): ?int
    {
        $bar = app(BarService::class);
        if (self::barLevel($b) < 1 || $bar->bartenderApBonus($b->colonyId) <= 0
            || $bar->bartenderAdviceInSols($b->colonyId, app(TickService::class)->getTickCount()) > 0) {
            return null;
        }

        return self::bonusKnowledgeId($b);
    }

    /** T58a: cheapest unlocked training family with today's cap and AP left, lowest level first. */
    private static function trainingCandidate(BotSession $b): ?string
    {
        if (self::availableAp($b) < 1) {
            return null;
        }
        $service = app(PathDepthService::class);
        $best = null;
        foreach (array_keys((array) config('path_depth.families')) as $family) {
            $state = $service->state($b->colonyId, PathDepthService::KIND_FAMILY, (string) $family);
            if ($state['locked_until'] !== null || $state['level'] >= $state['level_cap'] || $state['ap_for_levelup'] <= 0
                || ($state['ap_cap'] !== null && $state['ap_cap']['remaining'] < 1)) {
                continue;
            }
            if ($best === null || $state['level'] < $best[1]) {
                $best = [(string) $family, $state['level']];
            }
        }

        return $best[0] ?? null;
    }

    /**
     * T58a: one conversation with a figure sitting in the cantina today: Tomas first, then the
     * lowest relationship level; the cheapest option that is open, not capped and wastes nothing.
     *
     * @return array{slug: string, ap: int}|null
     */
    private static function conversationCandidate(BotSession $b): ?array
    {
        if (self::barLevel($b) < 1 || self::availableAp($b) < 1) {
            return null;
        }
        $tick = app(TickService::class)->getTickCount();
        $service = app(PathDepthService::class);
        $present = app(CantinaPresenceService::class)->presentCharacters($b->colonyId, $tick);
        usort($present, fn (string $x, string $y): int => [$x !== 'bartender', self::relationshipLevel($b, $x), $x]
            <=> [$y !== 'bartender', self::relationshipLevel($b, $y), $y]);
        foreach ($present as $slug) {
            $options = $service->conversation($b->colonyId, $slug)['options'];
            usort($options, fn (array $x, array $y): int => $x['ap'] <=> $y['ap']);
            foreach ($options as $option) {
                if ($option['available'] && ! $option['capped'] && $option['wasted'] === 0 && $option['ap'] <= self::availableAp($b)) {
                    return ['slug' => $slug, 'ap' => (int) $option['ap']];
                }
            }
        }

        return null;
    }

    private static function relationshipLevel(BotSession $b, string $slug): int
    {
        return app(PathDepthService::class)->state($b->colonyId, PathDepthService::KIND_CHARACTER, $slug)['level'];
    }

    /** T60: whether the cantina figure sits there today, as the API checks it (no not_present rejections). */
    private static function inCast(BotSession $b, string $key): bool
    {
        return app(CantinaPresenceService::class)->inCast($b->colonyId, app(TickService::class)->getTickCount(), $key);
    }

    /**
     * Knowledge to receive an AP bonus from a concern/encounter outcome or Tomas' advice:
     * the lowest-level knowledge the server accepts as a bonus target, lowest id on ties.
     */
    private static function bonusKnowledgeId(BotSession $b): ?int
    {
        $ids = collect(config('knowledge'))->pluck('id')->map(fn ($id) => (int) $id)->all();
        $levels = DB::table('colony_researches')
            ->where('colony_id', $b->colonyId)
            ->whereIn('research_id', $ids)
            ->pluck('level', 'research_id')
            ->all();

        // T58a: only knowledge the server accepts as a bonus target (max level, CC gate, requirements).
        $research = app(ResearchService::class);
        $candidates = array_values(array_filter($ids, fn (int $id): bool => $research->bonusTargetBlocker($b->colonyId, $id) === null));
        if ($candidates === []) {
            return null;
        }
        usort($candidates, fn (int $x, int $y): int => [(int) ($levels[$x] ?? 0), $x] <=> [(int) ($levels[$y] ?? 0), $y]);

        return $candidates[0];
    }

    private static function barLevel(BotSession $b): int
    {
        return (int) (DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::Bar->value)
            ->value('level') ?? 0);
    }

    /** Balance as BarService::getResourceBalance() reads it: Credits user-level, the rest colony-level. */
    private static function resourceBalance(BotSession $b, int $resourceId): int
    {
        if ($resourceId === self::RES_CREDITS) {
            return self::credits($b);
        }

        return (int) (DB::table('colony_resources')
            ->where('colony_id', $b->colonyId)
            ->where('resource_id', $resourceId)
            ->value('amount') ?? 0);
    }

    public static function hangarLevel(BotSession $b): int
    {
        return (int) (DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::Hangar->value)
            ->value('level') ?? 0);
    }

    /**
     * Which ship (if any) request_ship should buy next, or null if none is
     * affordable/allowed right now. First ship is always the cheapest drone,
     * bought only into a free hangar bay so it actually docks and can fly
     * mission_recon_flight. Further purchases only open up once all 3
     * Phase-1 advisors are hired, preferring the freighter (needed to ever
     * exercise the trade/Path-B code path, and now dispatch_compounds_mission)
     * over another drone.
     *
     * A37-Rest continuation (2026-09-15): the freighter branch used to buy
     * regardless of a free hangar bay, reasoning that HangarService's
     * 'pending' ship_state was a safe real-game fallback. In practice it
     * wasn't — found via the new ship_states RunReport snapshot
     * (RunReportShipSnapshotTest): a colony bought 3 pending freighters
     * (Sol 13-18), all of which decayed away entirely before a free slot
     * opened (Sol 35), wasting 1500 Credits into nothing and
     * leaving `dispatch_compounds_mission` permanently without an eligible
     * ship for the rest of the run. Now gated on hasFreeBayFor() like
     * the bootstrap drone purchase — a freighter bought without a slot to
     * receive it is a wasted purchase, not a deferred one.
     */
    private static function shipToRequest(BotSession $b): ?int
    {
        // An open loan rate does not hold ships back (M14): they earn the money for it.
        $credits = self::credits($b);
        $droneCost = (int) config('ships.drone.nexus_cost', 0);

        if (! self::hasAnyShip($b)) {
            return self::hasFreeBayFor($b, 1) && $credits >= $droneCost
                ? (int) config('ships.drone.id')
                : null;
        }

        $activeAdvisors = DB::table('advisors')->where('colony_id', $b->colonyId)->count();
        if ($activeAdvisors < 3) {
            return null;
        }

        // Measurement 20261127_m8: freighters took every bay, so the corvette never came. While
        // one is wanted, the first freighter is the only other purchase.
        if (self::wantsCorvette($b)) {
            $corvette = config('ships.corvette');
            if ($credits >= (int) $corvette['nexus_cost'] && self::hasFreeBayFor($b, 3)) {
                return (int) $corvette['id'];
            }
            if (DB::table('colony_ships')->where('colony_id', $b->colonyId)
                ->where('ship_id', (int) config('ships.freighter.id'))->exists()) {
                return null;
            }
        }

        $freighterCost = (int) config('ships.freighter.nexus_cost', 0);
        if ($credits >= $freighterCost && self::hasFreeBayFor($b, 2)) {
            return (int) config('ships.freighter.id');
        }

        // A37-Rest (2026-09-14): the drone fallback below used to fire EVERY
        // time the freighter was unaffordable, with no cap — the bot ended up
        // hoarding 5-7 drones (300cr each) across a run instead of saving
        // toward the one 500cr freighter that actually unlocks
        // dispatch_compounds_mission (requires
        // freighter/corvette, the drone doesn't qualify for either). Found via
        // RunReportShipSnapshotTest: 3 seeds ended with 5-7 drones and ZERO
        // freighters/corvettes despite reaching the 3-advisor threshold by
        // Sol 20. Capped at 2 drones total (bootstrap + one spare for
        // mission_recon_flight redundancy) — once advisors>=3, further
        // Credits save toward the freighter instead of buying drone #3+.
        $droneCount = DB::table('colony_ships')->where('colony_id', $b->colonyId)
            ->where('ship_id', (int) config('ships.drone.id'))->count();
        if ($droneCount >= 2) {
            return null;
        }

        // Measurement 20261127_m8: with a full hall the spare drone stayed pending, decayed and
        // was bought again about every six Sols (up to ~2000 Credits per run).
        return $credits >= $droneCost && self::hasFreeBayFor($b, 1) ? (int) config('ships.drone.id') : null;
    }

    /**
     * Any explored tile carrying an unresolved signal (event_type set, not yet
     * deep-scanned) — the prerequisite step for find content. Uplink-Station Lv2+ halves the AP cost (mirrors
     * ColonyTileService::deepScanTile); bot conservatively assumes the un-halved
     * cost when unsure to avoid overspending its Nav-AP.
     */
    private static function deepScanCandidate(BotSession $b): ?object
    {
        $apCost = app(ColonyTileService::class)->deepScanCost($b->colonyId);

        if (self::availableAp($b) < $apCost) {
            return null;
        }

        return DB::table('colony_tiles')
            ->where('colony_id', $b->colonyId)
            ->where('is_explored', 1)
            ->whereNotNull('event_type')
            ->where('is_deep_scanned', 0)
            ->orderBy('ring')
            ->orderBy('q')
            ->orderBy('r')
            ->first();
    }

    /**
     * Next self-salvage: a deep-scanned find the colony may dig itself (no hangar; find_false
     * never pays), best Regolith per AP first, payable with the available AP.
     *
     * @return object{q:int, r:int}|null
     */
    private static function investFindCandidate(BotSession $b): ?object
    {
        $available = self::availableAp($b);
        $types = config('game.finds.types');
        $service = app(ColonyTileService::class);

        $best = DB::table('colony_tiles')
            ->where('colony_id', $b->colonyId)
            ->where('is_deep_scanned', 1)
            ->whereIn('event_type', ColonyTileService::FIND_TYPES)
            ->orderBy('ring')->orderBy('q')->orderBy('r')
            ->get()
            ->filter(fn ($t) => $service->findAction($b->colonyId, $t)['action'] === 'self_salvage'
                && (int) $types[$t->event_type]['ap'] <= $available)
            ->sortByDesc(fn ($t) => $types[$t->event_type]['rg'] / $types[$t->event_type]['ap'])
            ->first();

        return $best === null ? null : (object) ['q' => (int) $best->q, 'r' => (int) $best->r];
    }

    /**
     * mission_salvage_sweep (config/missions.php: compounds 6-10 reward,
     * requires construction Lv1, sol_distance=4, freighter/corvette) — the
     * more reliably dispatchable of the two dedicated Werkstoffe-reward
     * missions (mission_long_range_expedition needs cartography Lv3, a
     * knowledge the bot may never research). No tile/target requirement,
     * any eligible docked ship qualifies.
     */
    private static function compoundsMissionCandidate(BotSession $b): ?object
    {
        $navApCost = ProjectBonusService::missionApBase(4); // sol_distance=4
        if (self::availableAp($b) < $navApCost) {
            return null;
        }

        $constructionLevel = (int) (DB::table('colony_researches')
            ->where('colony_id', $b->colonyId)
            ->where('research_id', 90) // knowledge_construction
            ->value('level') ?? 0);
        if ($constructionLevel < 1) {
            return null;
        }

        // Review S3 (2026-10-14, owner-approved legacy fix): same provisions gate as
        // firstFlyableMission() — without it the dispatch ate no_organika every Sol.
        $hangar = app(HangarService::class);
        if (self::organics($b) < $hangar->organikaCostFor($b->colonyId, config('missions.catalog.mission_salvage_sweep'))) {
            return null;
        }

        $eligibleShipIds = [(int) config('ships.freighter.id'), (int) config('ships.corvette.id')];

        return DB::table('colony_ships')
            ->where('colony_id', $b->colonyId)
            ->where('ship_state', 'docked')
            ->whereIn('ship_id', $eligibleShipIds)
            // T14: a ship in a hangar below its class can't start a mission (GDD §7).
            ->whereNotIn('id', app(HangarService::class)->inactiveShipRowIds($b->colonyId))
            ->get()
            ->first(fn (object $s): bool => self::readyFor($s, (int) config('missions.catalog.mission_salvage_sweep.sol_distance', 4)));
    }

    private static function harvesterRelocateCandidate(BotSession $b): ?object
    {
        $harvester = DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::Harvester->value)
            ->where('instance_id', 1)
            ->first();

        if (! $harvester) {
            return null;
        }

        if (self::harvesterSitsOnGoodTile($b)) {
            return null;
        }

        $targetTile = self::freeExploredRegolithTile($b);

        if (! $targetTile) {
            return null;
        }

        $qx = $harvester->tile_x ?? 0;
        $qy = $harvester->tile_y ?? 0;
        $dx = $targetTile->q - $qx;
        $dy = $targetTile->r - $qy;
        $distance = (int) ((abs($dx) + abs($dy) + abs($dx + $dy)) / 2);
        $apCost = max(1, (int) ceil($distance * (int) config('game.harvester.relocate_ap_per_hex', 1)));

        if (self::availableAp($b) < $apCost) {
            return null;
        }

        return $targetTile;
    }

    /** True when harvester instance 1 stands on a regolith tile with substantial (>50) resources left. */
    private static function harvesterSitsOnGoodTile(BotSession $b): bool
    {
        $harvester = DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::Harvester->value)
            ->where('instance_id', 1)
            ->first();

        if (! $harvester || $harvester->tile_x === null || $harvester->tile_y === null) {
            return false;
        }

        $currentTile = DB::table('colony_tiles')
            ->where('colony_id', $b->colonyId)
            ->where('q', $harvester->tile_x)
            ->where('r', $harvester->tile_y)
            ->first();

        return $currentTile && str_starts_with($currentTile->tile_type, 'regolith_') && ($currentTile->resource_amount ?? 0) > 50;
    }

    /**
     * Explored, unbuilt regolith tile with resources left (qa-tester review PR #244: the
     * occupied check is needed, else the harvester's own tile gets picked).
     */
    private static function freeExploredRegolithTile(BotSession $b): ?object
    {
        return DB::table('colony_tiles as ct')
            ->where('ct.colony_id', $b->colonyId)
            ->where('ct.is_explored', 1)
            ->where('ct.tile_type', 'like', 'regolith_%')
            ->where('ct.resource_amount', '>', 0)
            ->whereNotExists(function ($query) use ($b) {
                $query->select(DB::raw(1))
                    ->from('colony_buildings as cb')
                    ->where('cb.colony_id', $b->colonyId)
                    ->whereColumn('cb.tile_x', 'ct.q')
                    ->whereColumn('cb.tile_y', 'ct.r');
            })
            ->orderByDesc('ct.resource_amount')
            ->orderBy('ct.q')
            ->orderBy('ct.r')
            ->first();
    }

    /**
     * A focused profile with an open hangar objective, a hall that carries the corvette and
     * none owned yet. Not tied to the focus dial's active Sols: a freighter bought on an idle
     * Sol would take the bay for good.
     */
    private static function wantsCorvette(BotSession $b): bool
    {
        return self::$prepares
            && self::hangarLevel($b) >= HangarBays::requiredLevel((int) config('ships.corvette.id'))
            && collect(['task_expedition_coverage', 'task_mission_variety'])
                ->contains(fn (string $key): bool => self::preparesFor($b, $key) && self::hasActiveObjective($b, $key))
            && ! DB::table('colony_ships')->where('colony_id', $b->colonyId)
                ->where('ship_id', (int) config('ships.corvette.id'))->exists();
    }

    private static function hasAnyShip(BotSession $b): bool
    {
        return DB::table('colony_ships')->where('colony_id', $b->colonyId)->exists();
    }

    /** B1: a ship of class $classLevel docks only if the hall carries the class and a bay 1..level is free. */
    public static function hasFreeBayFor(BotSession $b, int $classLevel): bool
    {
        $level = self::hangarLevel($b);
        if ($level < $classLevel) {
            return false;
        }

        return DB::table('colony_ships')->where('colony_id', $b->colonyId)
            ->whereBetween('bay', [1, $level])->count() < $level;
    }

    /** Buildings that each carry a knowledge the bot can only reach with imported Werkstoffe (2026-11-26). */
    private const KNOWLEDGE_BUILDINGS = [53, 46]; // security hub (defense), infirmary (health)

    private const PURE_TRUST_BUILDINGS = [32, 50]; // temple, monument

    /**
     * Credits the bot keeps after a Werkstoffe import. 3000 until 2026-11-26, which left almost
     * no Sol to buy in (M5a). 1000 covers about seven Sols of the highest upkeep (four rank-3
     * advisors) and every promotion; an open task_credit_reserve keeps its own buffer on top.
     */
    private const COMPOUNDS_IMPORT_CREDIT_FLOOR = 1000;

    /**
     * Unbuilt infirmary or security hub that can be placed from the current stock.
     *
     * @return array{building_id: int, tile: object, shortfall: int}|null
     */
    private static function knowledgePlacementCandidate(BotSession $b): ?array
    {
        $resourcesService = app(ResourcesService::class);
        foreach (self::openKnowledgeSites($b) as $site) {
            $costs = self::costList(self::buildingCosts()->placementCost($site['building_id']));
            if ($site['shortfall'] === 0 && $resourcesService->check($costs, $b->colonyId)) {
                return $site;
            }
        }

        return null;
    }

    /**
     * Werkstoffe to buy from Nexus so that an unbuilt infirmary or security hub becomes
     * placeable: Uplink-Station standing, every placement gate already met (openKnowledgeSites())
     * and the Credits stay above the floor afterwards. Null when nothing should be bought.
     */
    public static function compoundsImportCandidate(BotSession $b): ?int
    {
        $sites = array_filter(self::openKnowledgeSites($b), fn (array $site): bool => $site['shortfall'] > 0);
        if ($sites === [] || ! DB::table('colony_buildings')->where('colony_id', $b->colonyId)
            ->where('building_id', BuildingId::UplinkStation->value)->where('level', '>=', 1)->exists()) {
            return null;
        }
        $imports = app(NexusImportService::class);

        foreach ($sites as $site) {
            $creditCost = (int) (self::buildingCosts()->placementCost($site['building_id'])[self::RES_CREDITS] ?? 0);
            $spend = $imports->totalCost($b->colonyId, self::RES_COMPOUNDS, $site['shortfall']) + $creditCost;
            if (self::spendableCredits($b) - self::repaymentReserve($b) - $spend >= self::COMPOUNDS_IMPORT_CREDIT_FLOOR) {
                return $site['shortfall'];
            }
        }

        return null;
    }

    /**
     * Infirmary / security hub passing every Phase-2 placement gate except Werkstoffe and
     * Credits: Sciencelab, Hangar and Cantina standing (owner 2026-11-26: they always go first),
     * build menu, Regolith (above the CC research reserve, but not held back by the utility
     * savings goal), supply, own harvest and a free tile.
     * One source for placing and importing, so the bot never buys for a blocked placement.
     *
     * @return list<array{building_id: int, tile: object, shortfall: int}>
     */
    private static function openKnowledgeSites(BotSession $b): array
    {
        return $b->remember('knowledge_sites', function () use ($b): array {
            if (self::runPhase($b) < 2 || self::unplacedKnowledgeBuildings($b) === []
                || self::cheapestPendingPathBuildingCost($b) !== null) {
                return [];
            }
            $tile = self::freeZoneTile($b);
            if ($tile === null) {
                return [];
            }
            $menu = collect($b->peek('/colony/buildings/available')['body']['buildings'] ?? [])
                ->reject(fn (array $building): bool => $building['locked'] ?? false)
                ->keyBy('building_id');
            $freeSupply = app(ResourcesService::class)->getFreeSupply($b->colonyId);
            $regolith = self::regolith($b);
            $ccReserve = self::regolithReserve($b, withHold: false);

            $sites = [];
            foreach (self::unplacedKnowledgeBuildings($b) as $id) {
                $building = $menu->get($id);
                $cost = self::buildingCosts()->placementCost($id);
                $rg = (int) ($cost[self::RES_REGOLITH] ?? 0);
                if ($building === null || $rg > $regolith || ! self::fitsAboveCcReserve($b, $ccReserve, $rg)
                    || (int) $building['supply_cost'] > $freeSupply
                    || self::outgrowsOwnHarvest($b, $id, (int) $building['supply_cost'])) {
                    continue;
                }
                $free = max(0, self::compounds($b) - self::deliveryReserve($b, self::RES_COMPOUNDS));
                $shortfall = max(0, (int) ($cost[self::RES_COMPOUNDS] ?? 0) - $free);
                $sites[] = ['building_id' => $id, 'tile' => $tile, 'shortfall' => $shortfall];
            }

            return $sites;
        });
    }

    /** @return list<int> knowledge buildings without a tile */
    private static function unplacedKnowledgeBuildings(BotSession $b): array
    {
        $placed = DB::table('colony_buildings')->where('colony_id', $b->colonyId)
            ->whereIn('building_id', self::KNOWLEDGE_BUILDINGS)->whereNotNull('tile_x')
            ->pluck('building_id')->map(fn ($id): int => (int) $id)->all();

        return array_values(array_diff(self::KNOWLEDGE_BUILDINGS, $placed));
    }

    /**
     * Phase 2: temple and monument only get the Werkstoffe above what one still unbuilt
     * knowledge building needs.
     */
    private static function spendsKnowledgeCompounds(BotSession $b, int $buildingId): bool
    {
        // The packet due soon is not spent on any building.
        $kept = self::deliveryReserve($b, self::RES_COMPOUNDS);
        $needs = (int) (self::buildingCosts()->placementCost($buildingId)[self::RES_COMPOUNDS] ?? 0);
        if ($kept > 0 && $needs > 0 && self::compounds($b) - $needs < $kept) {
            return true;
        }
        if (! in_array($buildingId, self::PURE_TRUST_BUILDINGS, true) || self::runPhase($b) < 2) {
            return false;
        }
        $reserved = 0;
        foreach (self::unplacedKnowledgeBuildings($b) as $id) {
            $reserved = max($reserved, (int) (self::buildingCosts()->placementCost($id)[self::RES_COMPOUNDS] ?? 0));
        }
        $needed = (int) (self::buildingCosts()->placementCost($buildingId)[self::RES_COMPOUNDS] ?? 0);

        return $reserved > 0 && self::compounds($b) - $needed < $reserved;
    }

    /** Shared with RunReport — the single source for this lookup. */
    public static function credits(BotSession $b): int
    {
        return (int) (DB::table('user_resources')->where('user_id', $b->userId)->value('credits') ?? 0);
    }

    /**
     * True when a drawn, still-incomplete Phase-2 objective of this task_key
     * exists for the run. Objectives only exist once Phase 2 has started
     * (RunProgressService::transitionToPhase2() → drawObjectives()) — during
     * Phase 1 this query simply finds no rows yet, no separate phase check needed.
     */
    /** Open objective cards the player can read (the game's own rule). @return list<string> */
    public static function visibleObjectives(BotSession $b): array
    {
        return app(ColonyService::class)->revealedTaskKeys($b->runId);
    }

    /** The card a one-card player prepares: the first drawn one, also once it is done. */
    public static function firstCard(BotSession $b): ?string
    {
        return DB::table('run_objectives')->where('run_id', $b->runId)->orderBy('id')->value('task_key');
    }

    /** Whether the player holds things back and acquires them for this objective card. */
    private static function preparesFor(BotSession $b, string $taskKey): bool
    {
        return self::$prepares && (! self::$oneCard || self::firstCard($b) === $taskKey);
    }

    public static function hasActiveObjective(BotSession $b, string $taskKey): bool
    {
        return in_array($taskKey, self::visibleObjectives($b), true) && DB::table('run_objectives')
            ->where('run_id', $b->runId)
            ->where('task_key', $taskKey)
            ->whereNull('completed_at')
            ->exists();
    }

    /**
     * True when accept_bar_offer/request_ship should hold back this Sol because
     * task_credit_reserve is an active goal and spending now would jeopardize
     * reaching/holding the threshold. Applies to every profile (Owner
     * 2026-09-30); the buffer comes from creditReserveBuffer() (1.1×–1.5×
     * threshold).
     */
    /**
     * Credits the bot may spend on promotions, hires and merchant buys. While
     * task_credit_reserve is open, every profile keeps creditReserveBuffer()
     * (1.1×–1.5× threshold) and only spends the surplus above it (Owner
     * 2026-09-30 — before, Credits sank to ~100 by Sol 50 in every profile).
     */
    private static function spendableCredits(BotSession $b): int
    {
        $credits = self::credits($b);
        if (! self::hasActiveObjective($b, 'task_credit_reserve')) {
            return $credits;
        }

        $threshold = (int) config('game.run.tasks.task_credit_reserve.threshold', 4000);

        return $credits - self::creditReserveBuffer($threshold, self::$creditSavings);
    }

    /**
     * Credits an objective-focused profile keeps back from merchant buys while
     * task_senior_advisors (sum of ranks) is open: the most expensive next promotion
     * of an advisor below rank 3 (spec 2026-11-25 §7) — promotions are paid from it,
     * so shopping never delays one. 0 when the rule doesn't apply.
     */
    private static function promotionReserve(BotSession $b): int
    {
        if (! self::$prepares || ! self::hasActiveObjective($b, 'task_senior_advisors')) {
            return 0;
        }

        $costs = config('game.advisor.promotion_costs', [2 => 150, 3 => 250]);

        return (int) DB::table('advisors')->where('colony_id', $b->colonyId)->where('rank', '<', 3)->pluck('rank')
            ->map(fn ($rank): int => (int) ($costs[(int) $rank + 1] ?? 0))
            ->max();
    }

    /**
     * Credits to keep while task_credit_reserve is open: 1.1× the threshold for a
     * profile without savings bias, up to 1.5× at savingsAggressiveness 1.0. The
     * 10 % margin (Owner 2026-10-01) stops default/eager from spending everything
     * above the threshold and hovering just below it, which broke the streak.
     */
    private static function creditReserveBuffer(int $threshold, float $savingsAggressiveness): int
    {
        return (int) round($threshold * (1.1 + 0.4 * $savingsAggressiveness));
    }

    private static function creditReserveGuardBlocks(BotSession $b, BotProfile $profile): bool
    {
        if (! self::hasActiveObjective($b, 'task_credit_reserve')) {
            return false;
        }

        $threshold = (int) config('game.run.tasks.task_credit_reserve.threshold', 4000);
        $buffer = self::creditReserveBuffer($threshold, $profile->savingsAggressiveness);

        return self::credits($b) < $buffer;
    }

    /**
     * Regolith still needed to bring the cheapest not-yet-active path building
     * to level >= 1 (the state that actually unlocks its advisor slot), or null
     * when none still needs any. A path building placed on level 0 needs no more
     * Regolith: the erection and its 0 -> 1 step are paid together on placement
     * (ColonyController::placeBuilding(), T9 fix 2026-09-25), the remaining
     * build is AP only — so the buffer protects the next unplaced one instead.
     * (Before, a placed level-0 building kept a 25-Rg buffer for a 0 -> 1 charge
     * the server never made.)
     */
    private static function cheapestPendingPathBuildingCost(BotSession $b): ?int
    {
        // IDs mirror AdvisorController::PATH_BUILDINGS
        $pathBuildingIds = [31, 44, 52];

        $placedIds = DB::table('colony_buildings')
            ->where('colony_id', $b->colonyId)
            ->whereIn('building_id', $pathBuildingIds)
            ->whereNotNull('tile_x')
            ->pluck('building_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        $unplacedIds = array_diff($pathBuildingIds, $placedIds);
        if ($unplacedIds === []) {
            return null;
        }

        $costs = array_map(
            fn (int $id): int => (int) (self::buildingCosts()->placementCost($id)[self::RES_REGOLITH] ?? 0),
            $unplacedIds,
        );

        return min($costs);
    }
}
