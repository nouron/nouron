<?php

namespace App\Services;

use App\Enums\BuildingId;
use App\Events\RunStarted;
use App\Models\Colony;
use App\Models\Run;
use App\Support\DeadlockRetry;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * OnboardingService — sets up a new player's initial game state.
 *
 * Called once after registration. Creates the player's colony on a free
 * planet, seeds starting resources, and places the CommandCenter at level 1.
 */
class OnboardingService
{
    /**
     * Concurrent registrations/new runs can deadlock on MySQL (SQLSTATE 40001/1213,
     * found with 8 parallel playtest bots, R5b); Laravel re-runs a top-level
     * transaction on a deadlock up to this many times in total.
     */
    public const DEADLOCK_ATTEMPTS = 3;

    public function __construct(
        private readonly ColonyService $colonyService,
        private readonly EventService $eventService,
        private readonly ColonyTileService $tileService,
        private readonly FindPoolService $findPoolService,
    ) {}

    /**
     * Full setup for a newly registered player.
     *
     * Creates a brand-new colony (no existing colony for this user) and seeds
     * it to the canonical Sol-1 starting state.
     *
     * @throws \RuntimeException when no free planet is available
     */
    public function setupNewPlayer(int $userId, string $colonyName = ''): Colony
    {
        return DeadlockRetry::transaction(function () use ($userId, $colonyName) {
            $name = $colonyName ?: 'Kolonie';

            $colony = $this->colonyService->createColony($userId, $name);

            $this->seedSol1State($userId, $colony->id);

            return $colony;
        }, self::DEADLOCK_ATTEMPTS);
    }

    /**
     * Resets an existing colony to the canonical Sol-1 starting state.
     *
     * Used when a player abandons their current run and starts a new one
     * from the lobby (the colony record itself is kept — only its game state
     * is wiped and re-seeded). This is the same Sol-1 state produced by
     * setupNewPlayer() for a brand-new colony, so both paths stay in sync.
     *
     * Advisors are detached from the colony (colony_id = null) rather than
     * deleted — the player keeps earned advisors across runs. Use
     * ResetPlayer (dev tool) instead if advisors must be wiped entirely.
     */
    public function resetColonyToSol1(int $userId, int $colonyId, ?int $rngSeed = null): void
    {
        DeadlockRetry::transaction(function () use ($userId, $colonyId, $rngSeed) {
            // Delete by full primary/unique key only (R5b deadlocks): a range DELETE
            // takes InnoDB next-key/gap locks — on colony_log (no index on `user`) and
            // locked_actionpoints (PK starts with tick) even on every scanned row — and
            // the gap at the end of an index is exactly where every concurrent
            // onboarding inserts. The plain SELECT below takes no locks at all.
            $colonyScoped = [
                'colony_resources' => ['resource_id', 'colony_id'],
                'colony_buildings' => ['colony_id', 'building_id', 'instance_id'],
                'colony_tiles' => ['id'],
                'colony_ships' => ['id'],
                'colony_researches' => ['colony_id', 'research_id'],
                'trust_events' => ['id'],
                'merchant_visits' => ['id'],
                'colony_hangar_missions' => ['id'],
                'colony_path_levels' => ['colony_id', 'kind', 'entity_key'],
                'colony_daily_ap' => ['colony_id', 'cap_key'],
            ];
            foreach ($colonyScoped as $table => $key) {
                self::deleteByKey($table, $key, DB::table($table)->where('colony_id', $colonyId));
            }
            self::deleteByKey('locked_actionpoints', ['tick', 'scope_type', 'scope_id', 'personell_id'],
                DB::table('locked_actionpoints')->where('scope_type', 'colony')->where('scope_id', $colonyId));
            self::deleteByKey('colony_log', ['id'], DB::table('colony_log')->where('user', $userId));
            self::deleteByKey('user_preferences', ['id'], DB::table('user_preferences')->where('user_id', $userId));

            // Advisors stay with the player across runs — detach, don't delete.
            $advisorIds = DB::table('advisors')->where('colony_id', $colonyId)->pluck('id');
            if ($advisorIds->isNotEmpty()) {
                DB::table('advisors')->whereIn('id', $advisorIds)->update(['colony_id' => null]);
            }

            // Close any pre-existing active run before seeding a new one — the
            // singleplayer invariant is exactly one active run per user. The
            // caller (LobbyController::newRun()) already guards against this in
            // the normal player flow, but other callers (dev tools, test
            // harnesses) invoke this method directly without that guard — found
            // 2026-08-17 via a PlaytestBot tick/sol offset caused by a stale
            // active run left dangling here.
            //
            // status='superseded' (not RunProgressService::endRun()'s 'failed'/
            // 'completed') deliberately — this isn't a real playthrough attempt,
            // it's an internal replacement. Using 'failed' would surface it in
            // LobbyController's highscore/history queries
            // (whereIn('status', ['completed', 'failed'])) with a NULL score and
            // no RunEnded event/INNN trail, since none of those are computed here.
            // By primary key: a range UPDATE on runs.user_id would gap-lock the end of
            // that index, where concurrent onboardings insert their runs.
            $activeRunIds = DB::table('runs')->where('user_id', $userId)->where('status', 'active')->pluck('id');
            if ($activeRunIds->isNotEmpty()) {
                DB::table('runs')->whereIn('id', $activeRunIds)
                    ->update(['status' => 'superseded', 'ended_at' => now()]);
            }

            $this->seedSol1State($userId, $colonyId, $rngSeed);
        }, self::DEADLOCK_ATTEMPTS);
    }

    /**
     * Deletes the rows matched by $query one key at a time: a non-locking read of
     * their keys, then equality deletes on the full unique key (record locks only).
     *
     * @param  list<string>  $key  primary/unique key columns of $table
     */
    private static function deleteByKey(string $table, array $key, Builder $query): void
    {
        $rows = $query->get($key);

        if ($key === ['id']) {
            if ($rows->isNotEmpty()) {
                DB::table($table)->whereIn('id', $rows->pluck('id'))->delete();
            }

            return;
        }

        foreach ($rows as $row) {
            $delete = DB::table($table);
            foreach ($key as $column) {
                $delete->where($column, $row->{$column});
            }
            $delete->delete();
        }
    }

    /**
     * Shared Sol-1 seed routine: resources, starting buildings, starting
     * tiles (incl. zone assignment), Nexus briefing, and the active Run
     * record. Assumes all prior colony state has already been cleared by
     * the caller.
     *
     * A38: one $rngSeed now drives BOTH the starting map (ColonyTileService)
     * and runs.rng_seed (objective draw etc.) — previously these were two
     * independent unseeded random_int() calls with no relationship to each
     * other, so a caller-supplied "seed" (the playtest tool's --seeds) never
     * actually reproduced the map, only accidentally influenced nothing at
     * all (map generation ran before rng_seed was even assigned). Real
     * players never pass $rngSeed, so their runs stay genuinely random.
     */
    private function seedSol1State(int $userId, int $colonyId, ?int $rngSeed = null): void
    {
        $rngSeed ??= random_int(1, PHP_INT_MAX);

        $this->seedResources($userId, $colonyId);
        $this->seedStartingBuilding($colonyId);
        // Start colonists = housing of the placed start buildings (CC + Wohnhabitat), not a fixed number.
        app(ResourcesService::class)->syncSupplyCap($colonyId);
        $this->seedStartingTiles($colonyId, $rngSeed);
        $this->eventService->createNexusBriefing($userId, 0, $colonyId);

        $run = Run::create([
            'user_id' => $userId,
            'colony_id' => $colonyId,
            'current_tick' => 0,
            'status' => 'active',
            'started_at' => null, // set when player clicks "Mission starten" in lobby
            'phase' => 1,
            'nexus_debt' => (int) config('game.run.start_loan', 3000), // GDD §15 startup loan
            'settings' => [
                'tick_limit' => config('game.run.tick_limit'),
                'bypass' => config('game.bypass'),
                'supply_cap_max' => config('game.supply.cap_max'),
            ],
            'rng_seed' => $rngSeed,
        ]);

        event(new RunStarted($run));
    }

    private function seedResources(int $userId, int $colonyId): void
    {
        // User-level resources (credits + supply)
        DB::table('user_resources')->updateOrInsert(
            ['user_id' => $userId],
            ['credits' => (int) config('game.run.start_loan', 3000), 'supply' => 0]  // supply is set from the start buildings in seedSol1State()
        );

        // Colony-level resources.
        // Werkstoffe (4) and Organika (5) start at 0 — produced by Harvester/bioFacility.
        $colonyResources = [
            // Start stock: config('game.onboarding.start_regolith') (GDD §13.7 Phase-1-Pacing).
            ['resource_id' => 3,  'colony_id' => $colonyId, 'amount' => (int) config('game.onboarding.start_regolith')],  // regolith
            ['resource_id' => 4,  'colony_id' => $colonyId, 'amount' => 0],    // werkstoffe — produced by harvester
            ['resource_id' => 5,  'colony_id' => $colonyId, 'amount' => 10],   // organika  — T43-G7: start > 0 (~2 Sol Bedarf) prevents Sol-1 hunger
            ['resource_id' => 12, 'colony_id' => $colonyId, 'amount' => (int) config('game.trust.base', 50)],    // trust (base value, T59)
        ];

        DB::table('colony_resources')->insert($colonyResources);
    }

    private function seedStartingTiles(int $colonyId, int $rngSeed): void
    {
        // Ring 0+1: fixed every run — building placement safety (CC/Harvester/Housing
        // land here) and the "settled core has no hazards" design rule. is_colony_zone
        // assigned by assignColonyZone() below.
        // Ring 2+3: randomized every call (roguelike) — see
        // ColonyTileService::randomizeOuterRingRows(). Exactly one ring-3 tile is
        // guaranteed pre-explored regolith (Nexus-Scout Harvester relocation target).
        //
        // (1,0) — the bootstrap Harvester's starting tile — stays terrain_empty, NOT
        // regolith: colony-zone tiles are never regolith by design (computeColonyZoneCoords
        // explicitly skips regolith_* — a zone tile hosts buildings, not extraction), and
        // onboarding's hint_2 ("Harvester in colony zone → move it out", checkHint2())
        // already exists specifically to teach the player to relocate it. Under the §4c
        // depletion mechanic (2026-08-03) this means the Sol-1 Harvester produces 0
        // Regolith until that relocation happens — a real pacing change from the old
        // level-curve mechanic (which produced regardless of tile), not a bug: it makes
        // hint_2 a hard economic step instead of a soft nudge. Flagged for game-designer/
        // owner confirmation — see HarvesterSol1BootstrapTest and the session report.
        $tiles = [
            // ── Ring 0 ────────────────────────────────────────────────────────
            ['q' => 0, 'r' => 0, 'ring' => 0, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            // ── Ring 1 ────────────────────────────────────────────────────────
            ['q' => 1, 'r' => 0, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            ['q' => 0, 'r' => 1, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            ['q' => -1, 'r' => 1, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            ['q' => -1, 'r' => 0, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            ['q' => 0, 'r' => -1, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
            ['q' => 1, 'r' => -1, 'ring' => 1, 'tile_type' => 'terrain_empty', 'is_colony_zone' => 0, 'is_explored' => 1, 'resource_amount' => null, 'resource_max' => null, 'event_type' => null],
        ];

        $outer = $this->tileService->randomizeOuterRingRows($rngSeed);
        $tiles = array_merge($tiles, $this->findPoolService->assign($outer, $rngSeed));

        $rows = array_map(fn ($t) => array_merge($t, ['colony_id' => $colonyId]), $tiles);
        DB::table('colony_tiles')->insert($rows);

        // Assign colony zone based on CC Level 1 — auto-explores ring 0+1.
        $this->tileService->assignColonyZone($colonyId, 1);
    }

    private function seedStartingBuilding(int $colonyId): void
    {
        // All three start at level 1 but with reduced status (16/20 = 80%) —
        // functional but visibly damaged. Player repairs them via the Reparieren
        // button (1 Construction-AP per click); natural decay makes repair
        // critical within 5-10 Sols.
        DB::table('colony_buildings')->insert([
            [
                'colony_id' => $colonyId,
                'building_id' => BuildingId::CommandCenter->value,
                'level' => 1,
                'status_points' => 16,
                'ap_spend' => 0,
                'tile_x' => null,
                'tile_y' => null,
            ],
            [
                'colony_id' => $colonyId,
                'building_id' => 27, // Harvester
                'level' => 1,
                'status_points' => 16,
                'ap_spend' => 0,
                'tile_x' => 1,
                'tile_y' => 0,
            ],
            [
                'colony_id' => $colonyId,
                'building_id' => 28, // HousingComplex
                'level' => 1,
                'status_points' => 16,
                'ap_spend' => 0,
                'tile_x' => 0,
                'tile_y' => 1,
            ],
        ]);
    }
}
