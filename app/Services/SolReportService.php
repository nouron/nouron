<?php

namespace App\Services;

use App\Models\Run;
use Illuminate\Support\Facades\DB;

/**
 * SolReportService — assembles the end-of-Sol report shown on the transition
 * screen after the player ends a Sol.
 *
 * Flow:
 *   1. Controller calls snapshot() BEFORE advancing the tick (captures the
 *      "before" state of the colony: resources, credits, supply, trust,
 *      building levels/status, advisor ranks).
 *   2. The tick runs (game:tick), mutating the DB.
 *   3. Controller calls buildReport() with the run and the "before" snapshot.
 *      The report diffs the live "after" state against the snapshot and reads
 *      the colony_log events written at the processed tick to produce a list
 *      of player-facing groups.
 *
 * Player-facing groups (design: game-designer, 2026-06-16):
 *   1. decay       — "Die Kolonie altert"   (level-downs + general wear)
 *   2. events      — "Ereignisse"            (merchant, encounters, deliveries)
 *   3. production  — "Produktion & Vorräte"  (resource yield + supply cap)
 *   4. colony      — "Kolonie & Personal"    (trust, credits, advisor promotions)
 *   5. run         — "Der Run"               (sol counter, phase, objectives)
 *
 * Empty *vorkommnis* groups (decay/events) are omitted entirely; *zustand*
 * groups (production/colony/run) are always shown so the report stays honest.
 *
 * Line tones: neutral | good | warning | danger. A line flagged `beat => true`
 * is an emotional beat (level-down, promotion, phase change) — the front-end
 * uses this to give the line extra visual emphasis. The Sol-Report itself is
 * always shown to the player; there is no skip/suppress mechanism.
 */
class SolReportService
{
    /** Colony resource IDs (see docs/game-reference.md). */
    private const RES_REGOLITH = 3;

    private const RES_COMPOUNDS = 4;

    private const RES_ORGANICS = 5;

    private const RES_TRUST = 12;

    /** Tradeable colony resources shown in the production group, id => lang key. */
    private const PRODUCTION_RESOURCES = [
        self::RES_REGOLITH => 'res_regolith',
        self::RES_COMPOUNDS => 'res_werkstoffe',
        self::RES_ORGANICS => 'res_organika',
    ];

    public function __construct(
        private readonly ColonyService $colonyService,
        private readonly ResourcesService $resourcesService,
        private readonly ResourceFlowService $resourceFlowService,
        private readonly TrustService $trustService,
    ) {}

    /**
     * Capture the "before" state of a colony for later diffing.
     *
     * @return array{resources:array<array-key,int>,credits:int,supply:int,trust:int,buildings:array<string,array{level:int,status:float}>,advisors:array<array-key,int>,phase:int}
     */
    public function snapshot(int $colonyId, int $userId, int $phase): array
    {
        $resources = DB::table('colony_resources')
            ->where('colony_id', $colonyId)
            ->pluck('amount', 'resource_id')
            ->map(fn ($a) => (int) $a)
            ->all();

        $ur = DB::table('user_resources')->where('user_id', $userId)->first();

        // Key by building_id:instance_id so multi-instance buildings (e.g. two
        // hangars share building_id) do not collide in the wear comparison.
        $buildings = DB::table('colony_buildings')
            ->where('colony_id', $colonyId)
            ->get(['building_id', 'instance_id', 'level', 'status_points'])
            ->mapWithKeys(fn ($b) => [$b->building_id.':'.$b->instance_id => [
                'level' => (int) $b->level,
                'status' => (float) $b->status_points,
            ]])
            ->all();

        $advisors = DB::table('advisors')
            ->where('colony_id', $colonyId)
            ->pluck('rank', 'id')
            ->map(fn ($r) => (int) $r)
            ->all();

        return [
            'resources' => $resources,
            'credits' => (int) ($ur->credits ?? 0),
            'supply' => (int) ($ur->supply ?? 0),
            'trust' => (int) ($resources[self::RES_TRUST] ?? 0),
            'buildings' => $buildings,
            'advisors' => $advisors,
            'phase' => $phase,
        ];
    }

    /**
     * Net Regolith/Werkstoffe/Organika/Credits/Trust change over the just-
     * completed Sol — the same before/after diff as productionGroup()/
     * colonyGroup(), flattened to scalars. Called by SolController::next()
     * right after the tick to populate the Kommandozentrale dashboard's
     * "Netto-Sol-Bilanz" widget (cached, since this diff is only computable
     * at the moment of the Sol transition — colony state isn't snapshotted
     * anywhere else).
     *
     * @param  array  $before  Snapshot taken before the tick (see snapshot()).
     */
    public function netDeltas(int $colonyId, int $userId, array $before): array
    {
        $afterResources = DB::table('colony_resources')
            ->where('colony_id', $colonyId)
            ->pluck('amount', 'resource_id')
            ->map(fn ($a) => (int) $a)
            ->all();

        $creditsAfter = (int) (DB::table('user_resources')->where('user_id', $userId)->value('credits') ?? 0);

        return [
            'regolith' => ($afterResources[self::RES_REGOLITH] ?? 0) - (int) ($before['resources'][self::RES_REGOLITH] ?? 0),
            'werkstoffe' => ($afterResources[self::RES_COMPOUNDS] ?? 0) - (int) ($before['resources'][self::RES_COMPOUNDS] ?? 0),
            'organika' => ($afterResources[self::RES_ORGANICS] ?? 0) - (int) ($before['resources'][self::RES_ORGANICS] ?? 0),
            'credits' => $creditsAfter - (int) ($before['credits'] ?? 0),
            'trust' => ($afterResources[self::RES_TRUST] ?? 0) - (int) ($before['trust'] ?? 0),
        ];
    }

    /**
     * The volatile trust sources acting now (events, hunger) as "Label +n, Label -n", so the
     * Sol report says why trust moved. Stable sources (buildings, knowledge, ships) are in the popup.
     * Without a science lab the labels come without amounts (T59 F3).
     */
    private function trustReason(int $colonyId, int $tick, bool $withNumbers): string
    {
        $b = $this->trustService->breakdown($colonyId, $tick);
        $parts = [];
        foreach (['events' => 'popup_trust_events', 'hunger' => 'popup_trust_hunger'] as $key => $lang) {
            if ($b[$key] !== 0) {
                $parts[] = __('resources.'.$lang).($withNumbers ? ' '.$this->signed($b[$key]) : '');
            }
        }

        return implode(', ', $parts);
    }

    /**
     * Build the report for a run after its tick has been processed.
     *
     * @param  array  $before  Snapshot taken before the tick (see snapshot()).
     */
    public function buildReport(Run $run, array $before): array
    {
        $colonyId = (int) $run->colony_id;
        $userId = (int) $run->user_id;
        $tick = (int) $run->current_tick; // the tick that was just processed
        $solLimit = (int) config('game.run.tick_limit', 100);

        $completedSol = max(1, $tick);
        $nextSol = min($solLimit, $tick + 1);

        $events = $this->eventsAtTick($userId, $tick);

        $groups = [];

        $decay = $this->decayGroup($colonyId, $before, $events);
        if ($decay !== null) {
            $groups[] = $decay;
        }

        $eventsGroup = $this->eventsGroup($events);
        if ($eventsGroup !== null) {
            $groups[] = $eventsGroup;
        }

        $groups[] = $this->productionGroup($colonyId, $userId, $before);
        $groups[] = $this->colonyGroup($colonyId, $userId, $before, $events, $tick);

        $finale = $this->finale($run);
        if ($finale === null) {
            $groups[] = $this->runGroup($run, $before, $completedSol, $solLimit);
        }

        return [
            'completed_sol' => $completedSol,
            'next_sol' => $nextSol,
            'run_status' => $run->status,
            'result_url' => $finale !== null ? '/run/'.$run->id : null, // SvelteKit route
            'finale' => $finale,
            'groups' => $groups,
            'phase_progress' => $this->phaseProgress($run),
            'phase_transition' => $this->phaseTransition($run, $events),
        ];
    }

    // ── Group 1: decay ────────────────────────────────────────────────────────

    private function decayGroup(int $colonyId, array $before, array $events): ?array
    {
        $lines = [];

        // Level-downs (buildings, ships, research) — emotional beats.
        foreach ($events['techtree.level_down'] ?? [] as $p) {
            $type = $p['entity_type'] ?? 'building';
            $name = $this->entityName($p['entity_name'] ?? null, $type);
            $newLevel = isset($p['new_level']) ? (int) $p['new_level'] : null;

            if ($type === 'ship') {
                $detail = __('colony.sol_report_ship_destroyed');
            } elseif ($newLevel !== null) {
                $detail = __('colony.sol_report_level_to', ['level' => $newLevel]);
            } else {
                $detail = __('colony.sol_report_level_lost');
            }

            $lines[] = [
                'label' => $name,
                'detail' => $detail,
                'tone' => 'danger',
                'beat' => true,
            ];
        }

        // General wear: buildings that lost status this Sol without levelling down.
        if (empty($lines)) {
            $worn = false;
            $after = DB::table('colony_buildings')
                ->where('colony_id', $colonyId)
                ->get(['building_id', 'instance_id', 'status_points']);
            foreach ($after as $b) {
                $prev = $before['buildings'][$b->building_id.':'.$b->instance_id]['status'] ?? null;
                if ($prev !== null && (float) $b->status_points < $prev) {
                    $worn = true;
                    break;
                }
            }
            if (! $worn) {
                return null; // nothing decayed (e.g. all freshly repaired) → skip group
            }
            $lines[] = [
                'label' => __('colony.sol_report_wear_label'),
                'detail' => __('colony.sol_report_wear_detail'),
                'tone' => 'neutral',
                'beat' => false,
            ];
        }

        return [
            'key' => 'decay',
            'title' => __('colony.sol_report_group_decay'),
            'icon' => 'arrow-down-circle',
            'lines' => $lines,
        ];
    }

    // ── Group 2: events ─────────────────────────────────────────────────────────

    private function eventsGroup(array $events): ?array
    {
        $lines = [];

        if (! empty($events['merchant.visit'])) {
            $lines[] = $this->staticLine(__('colony.sol_report_event_merchant'), 'good');
        }

        foreach ($events['hangar.mission_completed'] ?? [] as $params) {
            $missionKey = $params['mission_key'] ?? '';
            $lines[] = [
                'label' => __('missions.sol_report_completed'),
                'detail' => __("missions.{$missionKey}_name"),
                'tone' => 'good',
            ];
        }

        foreach ($events['hangar.mission_aborted'] ?? [] as $params) {
            $missionKey = $params['mission_key'] ?? '';
            $lines[] = [
                'label' => __('missions.sol_report_aborted'),
                'detail' => __("missions.{$missionKey}_name"),
                'tone' => 'warning',
                'beat' => true,
            ];
        }

        foreach ($events['hangar.mission_failed'] ?? [] as $params) {
            $missionKey = $params['mission_key'] ?? '';
            $lines[] = [
                'label' => __('missions.sol_report_failed'),
                'detail' => ! empty($params['find_missing'])
                    ? __('missions.sol_report_find_missing')
                    : __("missions.{$missionKey}_name"),
                'tone' => 'warning',
                'beat' => true,
            ];
        }

        // Kolonisten-Zulage (GDD §14) — logged at its target tick (see
        // ColonyController::purchaseStipend), so it lands in the Sol-Report of
        // the Sol it actually takes effect on.
        foreach ($events['colony.stipend_purchased'] ?? [] as $params) {
            $tier = $params['tier'] ?? 'small';
            $cost = (int) ($params['cost'] ?? 0);
            $trustBonus = (int) config("game.trust.events.stipend_{$tier}", 0);
            $lines[] = [
                'label' => __('colony.sol_report_stipend'),
                'detail' => __('colony.sol_report_stipend_detail', ['cost' => $cost, 'trust' => $trustBonus]),
                'tone' => 'good',
            ];
        }

        // Advisor hires (Playtest-Fund 2026-07-14): the credits cost was invisible
        // in the Sol-Report — a player hiring the Baumeister on Sol 1 saw no trace
        // of the -300 Cr anywhere in the summary.
        foreach ($events['techtree.advisor_hired'] ?? [] as $params) {
            $type = $params['advisor_type'] ?? '';
            $cost = (int) ($params['credits_cost'] ?? 0);
            $lines[] = [
                'label' => __('colony.sol_report_advisor_hired'),
                'detail' => __('colony.sol_report_advisor_hired_detail', [
                    'name' => $type !== '' ? __('advisors.'.$type) : '?',
                    'cost' => $cost,
                ]),
                'tone' => 'neutral',
            ];
        }

        // Sturm (GDD §9, colony-wide scope, Owner-Entscheidung 2026-09-03): ONE
        // aggregated line per storm, summarizing the tier distribution over all
        // affected buildings — not one line per building.
        foreach ($events['encounter.storm_resolved'] ?? [] as $params) {
            $counts = $params['counts'] ?? [];
            $abgewehrt = (int) ($counts['abgewehrt'] ?? 0);
            $beschaedigt = (int) ($counts['beschaedigt'] ?? 0);
            $kritisch = (int) ($counts['kritisch'] ?? 0);

            $tone = 'good';
            if ($kritisch > 0) {
                $tone = 'danger';
            } elseif ($beschaedigt > 0) {
                $tone = 'warning';
            }

            $lines[] = [
                'label' => __('colony.sol_report_event_storm'),
                'detail' => __('colony.sol_report_storm_detail', [
                    'abgewehrt' => $abgewehrt,
                    'beschaedigt' => $beschaedigt,
                    'kritisch' => $kritisch,
                ]),
                'tone' => $tone,
                'beat' => $kritisch > 0,
            ];
        }

        // Geologische Instabilität (GDD §9, ROADMAP T7): the detail line names
        // the reason (sols since the Harvester's last relocation), not just
        // the outage outcome — matching the storm line's state-based reasoning.
        foreach ($events['encounter.instability_triggered'] ?? [] as $params) {
            $sols = (int) ($params['sols_since_relocation'] ?? 0);
            $lines[] = [
                'label' => __('colony.sol_report_event_instability'),
                'detail' => __('colony.sol_report_instability_detail', ['sols' => $sols]),
                'tone' => 'warning',
                'beat' => false,
            ];
        }

        // Seuchenausbruch (GDD §9, ROADMAP T7): reason is either hunger or a
        // critically low Trust — the detail line must name which one, and the
        // corresponding value, rather than only announcing the AP debuff.
        foreach ($events['encounter.plague_triggered'] ?? [] as $params) {
            $reason = $params['reason'] ?? 'hunger';
            $detail = $reason === 'trust'
                ? __('colony.sol_report_plague_detail_trust', ['trust' => __('trust.band_'.($params['trust_band'] ?? $this->trustService->bandKey((int) ($params['trust'] ?? 0))))])
                : __('colony.sol_report_plague_detail_hunger', ['streak' => (int) ($params['hunger_streak'] ?? 0)]);

            $lines[] = [
                'label' => __('colony.sol_report_event_plague'),
                'detail' => $detail,
                'tone' => 'danger',
                'beat' => true,
            ];
        }

        if (empty($lines)) {
            return null;
        }

        return [
            'key' => 'events',
            'title' => __('colony.sol_report_group_events'),
            'icon' => 'broadcast',
            'lines' => $lines,
        ];
    }

    // ── Group 3: production ───────────────────────────────────────────────────

    private function productionGroup(int $colonyId, int $userId, array $before): array
    {
        $afterResources = DB::table('colony_resources')
            ->where('colony_id', $colonyId)
            ->pluck('amount', 'resource_id')
            ->map(fn ($a) => (int) $a)
            ->all();

        $lines = [];
        $anyYield = false;

        foreach (self::PRODUCTION_RESOURCES as $resId => $langKey) {
            $from = (int) ($before['resources'][$resId] ?? 0);
            $to = (int) ($afterResources[$resId] ?? 0);
            if ($to <= $from) {
                continue; // only show resources that grew (trade losses handled elsewhere)
            }
            $anyYield = true;
            $lines[] = [
                'label' => __('resources.'.$langKey),
                'detail' => '+'.($to - $from),
                'tone' => 'good',
                'from' => $from,
                'to' => $to,
            ];
        }

        if (! $anyYield) {
            $lines[] = $this->staticLine(__('colony.sol_report_no_production'), 'warning');
        }

        // Colonists (= housing) and how many of them are employed (T43-G8). Cap is set, not incremented, so no counter animation.
        $supply = $this->resourcesService->getSupplyBreakdown($colonyId);
        $afterSupply = $supply['cap'];
        $lines[] = [
            'label' => __('resources.res_supply'),
            'detail' => __('colony.sol_report_supply_used', [
                'used' => $this->resourcesService->colonistsOverview($colonyId)['employed'],
                'cap' => $afterSupply,
            ]),
            'tone' => $afterSupply < ($before['supply'] ?? 0) ? 'warning' : 'neutral',
        ];

        // Provisioning (Organika): make hunger visible — otherwise the trust hit has no
        // on-screen cause — and warn while the harvest no longer covers the need.
        $foodNeed = $this->resourcesService->foodNeed($colonyId);
        if ($foodNeed >= 1) {
            $food = DB::table('glx_colonies')->where('id', $colonyId)->first(['hunger_streak', 'hunger_unfed', 'hunger_need']);
            $hungry = (int) $food->hunger_streak > 0;
            $harvest = $this->resourceFlowService->organicsBalance($colonyId)['harvest'];
            $lines[] = [
                'label' => __('colony.sol_report_food'),
                'detail' => match (true) {
                    $hungry => __('colony.sol_report_food_shortage', ['unfed' => $food->hunger_unfed, 'need' => $food->hunger_need]),
                    $foodNeed > $harvest => __('colony.sol_report_food_gap', ['amount' => $foodNeed, 'harvest' => $harvest]),
                    default => __('colony.sol_report_food_ok', ['amount' => $foodNeed]),
                },
                'tone' => $hungry || $foodNeed > $harvest ? 'warning' : 'neutral',
            ];
        }

        // Unfilled workplaces (T43-G9, GDD §6): the colonists no longer cover them —
        // state line like the provisioning line above, otherwise the production cut
        // and the closed build gate have no on-screen cause.
        $unfilled = $this->resourcesService->colonistsOverview($colonyId)['unfilled'];
        if ($unfilled > 0) {
            $lines[] = [
                'label' => __('colony.sol_report_staffing'),
                'detail' => __('colony.sol_report_understaffed', [
                    'count' => $unfilled,
                    'pct' => (int) round($this->resourcesService->staffingShare($colonyId) * 100),
                ]),
                'tone' => 'warning',
            ];
        }

        return [
            'key' => 'production',
            'title' => __('colony.sol_report_group_production'),
            'icon' => 'box-seam',
            'lines' => $lines,
        ];
    }

    // ── Group 4: colony & personnel ───────────────────────────────────────────

    private function colonyGroup(int $colonyId, int $userId, array $before, array $events, int $tick): array
    {
        $lines = [];

        // Trust. Numbers (delta, from, to, source amounts) only with a science lab (T59 F3);
        // without one the line shows the band reached and the tone follows the band change.
        $trustAfter = $this->trustService->getTrust($colonyId);
        $trustFrom = (int) ($before['trust'] ?? $trustAfter);
        $trustDelta = $trustAfter - $trustFrom;
        $bandFrom = $this->trustService->band($trustFrom);
        $bandTo = $this->trustService->band($trustAfter);
        $withNumbers = $this->trustService->numbersVisible($colonyId);
        $shift = $withNumbers ? $trustDelta : $bandTo['min'] - $bandFrom['min'];
        $trustLine = [
            'key' => 'trust',
            'label' => __('resources.res_trust'),
            'detail' => $withNumbers ? $this->signed($trustDelta) : __('trust.band_'.$bandTo['key']),
            'reason' => $this->trustReason($colonyId, $tick, $withNumbers),
            'tone' => $shift > 0 ? 'good' : ($shift < 0 ? 'danger' : 'neutral'),
            'band_from' => $bandFrom['key'],
            'band_to' => $bandTo['key'],
        ];
        if ($withNumbers) {
            $trustLine['from'] = $trustFrom;
            $trustLine['to'] = $trustAfter;
        }
        $lines[] = $trustLine;

        // Credits (net change over the Sol).
        $creditsAfter = (int) (DB::table('user_resources')->where('user_id', $userId)->value('credits') ?? 0);
        $creditsFrom = (int) ($before['credits'] ?? 0);
        $creditsDelta = $creditsAfter - $creditsFrom;
        $lines[] = [
            'label' => __('resources.res_credits'),
            'detail' => $this->signed($creditsDelta).' Cr',
            'tone' => $creditsDelta > 0 ? 'good' : ($creditsDelta < 0 ? 'danger' : 'neutral'),
            'from' => $creditsFrom,
            'to' => $creditsAfter,
        ];

        // Credits sources and sink behind the net line above: Nexus subsidy and
        // Uplink relay fee (GDD §3), advisor upkeep.
        foreach ($events['colony.passive_credits'] ?? [] as $params) {
            foreach (['subsidy' => 'sol_report_subsidy', 'relay_bonus' => 'sol_report_relay'] as $key => $langKey) {
                if ((int) ($params[$key] ?? 0) > 0) {
                    $lines[] = [
                        'label' => __('colony.'.$langKey),
                        'detail' => '+'.(int) $params[$key].' Cr',
                        'tone' => 'good',
                    ];
                }
            }
        }
        $upkeep = $this->resourceFlowService->creditsFlow($colonyId)['upkeep'];
        if ($upkeep > 0) {
            $lines[] = [
                'label' => __('colony.sol_report_upkeep'),
                'detail' => '−'.$upkeep.' Cr',
                'tone' => 'danger',
            ];
        }

        // Advisor promotions (rank increased over the Sol) — emotional beat.
        $afterRanks = DB::table('advisors')
            ->where('colony_id', $colonyId)
            ->pluck('rank', 'id')
            ->map(fn ($r) => (int) $r)
            ->all();
        foreach ($afterRanks as $advisorId => $rank) {
            $prevRank = $before['advisors'][$advisorId] ?? null;
            if ($prevRank !== null && $rank > $prevRank) {
                $name = (string) (DB::table('advisors')->where('id', $advisorId)->value('name') ?? __('colony.sol_report_advisor'));
                $lines[] = [
                    'label' => $name,
                    'detail' => __('colony.sol_report_advisor_promoted', ['rank' => $rank]),
                    'tone' => 'good',
                    'beat' => true,
                ];
            }
        }

        return [
            'key' => 'colony',
            'title' => __('colony.sol_report_group_colony'),
            'icon' => 'people',
            'lines' => $lines,
        ];
    }

    // ── Group 5: run progress ───────────────────────────────────────────────────

    private function runGroup(Run $run, array $before, int $completedSol, int $solLimit): array
    {
        $lines = [];

        // Phase change — emotional beat (full-width banner on the front-end).
        $phaseBefore = (int) ($before['phase'] ?? $run->phase);
        if ($run->phase > $phaseBefore) {
            $lines[] = [
                'label' => __('colony.sol_report_phase_reached', ['phase' => $run->phase]),
                'detail' => '',
                'tone' => 'good',
                'beat' => true,
            ];
        }

        // Objective progress (Phase 2 only).
        if ($run->phase >= 2) {
            $total = $run->objectives()->count();
            if ($total > 0) {
                $done = $run->objectives()->whereNotNull('completed_at')->count();
                $lines[] = $this->staticLine(
                    __('colony.sol_report_objectives', ['done' => $done, 'total' => $total]),
                    $done > 0 ? 'good' : 'neutral',
                );
            }
        }

        // Sol counter — orientation anchor, always last.
        $lines[] = $this->staticLine(
            __('colony.sol_report_sol_counter', ['sol' => $completedSol, 'limit' => $solLimit]),
            'neutral',
        );

        return [
            'key' => 'run',
            'title' => __('colony.sol_report_group_run'),
            'icon' => 'flag',
            'lines' => $lines,
        ];
    }

    // ── Run finale (win / fail) ─────────────────────────────────────────────────

    private function finale(Run $run): ?array
    {
        if ($run->status === 'completed') {
            return [
                'outcome' => 'win',
                'title' => __('colony.sol_report_finale_win_title'),
                'body' => __('colony.sol_report_finale_win_body'),
            ];
        }

        if ($run->status === 'failed') {
            $bodyKey = match ($run->fail_reason) {
                'trust_collapse' => 'run.run_failed_trust',
                'time_limit' => 'run.run_failed_time',
                'nexus_debt' => 'run.run_failed_nexus_debt',
                'phase1_deadline' => 'run.run_failed_phase1_deadline',
                default => 'colony.sol_report_finale_lose_body',
            };

            return [
                'outcome' => 'lose',
                'title' => __('colony.sol_report_finale_lose_title'),
                'body' => __($bodyKey),
            ];
        }

        return null;
    }

    // ── Phase progress (Screen 2) ───────────────────────────────────────────────

    /**
     * Delegates to ColonyService::getPhaseProgress() — the shared source of
     * truth for phase criteria/objectives (also used by the Kommandozentrale
     * dashboard). Was a local reimplementation before both screens needed it.
     */
    /**
     * Success screen data when Phase 1 was completed in the processed Sol, else null.
     * Lists the listed Phase-1 criteria so the screen can show what was achieved.
     *
     * @param  array<string, array<int, array<string, mixed>>>  $events
     */
    private function phaseTransition(Run $run, array $events): ?array
    {
        if (empty($events['run.phase1_complete'])) {
            return null;
        }

        $criteria = $this->colonyService->getPhase1CriteriaLabeled((int) $run->colony_id, (int) $run->current_tick);

        return [
            'criteria' => array_column($criteria, 'label'),
        ];
    }

    private function phaseProgress(Run $run): array
    {
        return $this->colonyService->getPhaseProgress($run->colony);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────────

    /**
     * @return array<string,array<int,array<string,mixed>>> event => list of decoded parameter arrays
     */
    private function eventsAtTick(int $userId, int $tick): array
    {
        $rows = DB::table('colony_log')
            ->where('user', $userId)
            ->where('tick', $tick)
            ->get(['event', 'parameters']);

        $grouped = [];
        foreach ($rows as $row) {
            $params = json_decode($row->parameters ?? '[]', true);
            $grouped[$row->event][] = is_array($params) ? $params : [];
        }

        return $grouped;
    }

    private function entityName(?string $key, string $type): string
    {
        if ($key === null || $key === '') {
            return '?';
        }

        foreach (['techtree.', 'buildings.', 'ships.', 'knowledge.'] as $ns) {
            $translated = __($ns.$key);
            if ($translated !== $ns.$key) {
                return $translated;
            }
        }

        return $key;
    }

    private function staticLine(string $label, string $tone): array
    {
        return ['label' => $label, 'detail' => '', 'tone' => $tone];
    }

    private function signed(int $n): string
    {
        return ($n > 0 ? '+' : '').$n;
    }
}
