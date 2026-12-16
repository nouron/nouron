<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportActionsGoldenTest.php';

/**
 * Not part of the suite. Like the actions recording, but every Sol goes through POST /api/v1/sol/next,
 * so the whole game:tick is compared:
 * bin/phpunit tools/port/ExportSolGoldenTest.php --filter test_export_sols  (uses the test database).
 */
class ExportSolGoldenTest extends ExportActionsGoldenTest
{
    /** Encounters are rare; raise the odds, identically in the TypeScript replay. */
    protected const OVERRIDES = [
        'game.encounter.storm.base_chance' => 0.25,
        'game.encounter.storm.chance_per_building' => 0.02,
        'game.encounter.storm.chance_cap' => 0.5,
        'game.encounter.instability.chance_per_sol_since_relocation' => 0.04,
        'game.encounter.instability.chance_cap' => 0.4,
        'game.encounter.plague.chance_per_sol_when_emergent' => 0.6,
        'game.encounter.plague.trust_below' => 40,
        // Runs must live long enough.
        'game.run.phase1_deadline_sol' => 100,
        'game.run.tick_limit' => 140,
        'game.run.phase1_warning_sol' => 95,
        // Reachable targets and early checkpoints, so that completions, sanctions and victory happen.
        'game.run.nexus_checkpoints' => [
            '3' => ['requirements' => [50], 'event' => 'run.nexus_warning_sol30'],
            '6' => ['requirements' => [75, 50], 'event' => 'run.nexus_warning_sol50'],
            '9' => ['requirements' => [100, 75], 'event' => 'run.nexus_sanction_sol65', 'advisor_lock_sols' => 1],
        ],
        'game.run.countdown_sols_before_limit' => 50,
        'game.run.tasks.task_senior_advisors.target' => 6,
        'game.run.tasks.task_credit_reserve.target' => 14,
        'game.run.tasks.task_colony_prosperity.target' => 12,
        'game.run.tasks.task_research_lead.target' => 6,
        'game.run.tasks.task_self_sufficiency.target' => 8,
        'game.run.tasks.task_self_sufficiency.min_fed' => 5,
        'game.run.tasks.task_engineering_output.target' => 26,
        'game.run.tasks.task_research_breadth.target' => 4,
        'game.run.tasks.task_nexus_delivery.target' => 3,
        'game.run.tasks.task_nexus_delivery.interval' => 4,
        'game.run.tasks.task_nexus_repayment.target' => 3,
        'game.run.tasks.task_nexus_repayment.interval' => 3,
    ];

    /** The inherited recording would overwrite actions.json with Sol semantics. */
    public function test_export_action_sequences(): void
    {
        $this->markTestSkipped('Recorded by ExportActionsGoldenTest.');
    }

    public function test_export_sols(): void
    {
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(101, 112) as $seed) {
            $runs[] = $this->playRun($seed);
        }
        file_put_contents(base_path('game/test/golden/sols.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(12, $runs);
    }

    private function playRun(int $seed): array
    {
        $this->useTick(0);
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, $seed);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        DB::table('advisors')->where('user_id', self::USER)->delete();
        DB::table('glx_colonies')->where('id', self::COLONY)->update(['hunger_streak' => 0, 'hunger_unfed' => 0,
            'hunger_need' => 0, 'plague_until_tick' => null, 'plague_ap_reduction_pct' => null]);
        Sanctum::actingAs(User::find(self::USER));
        $this->logCursor = (int) DB::table('colony_log')->max('id');
        $this->trustCursor = (int) DB::table('trust_events')->max('id');
        $runId = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');

        mt_srand($seed);
        // Every third run stays poor and hungry; the others finish phase 1, half of them after a Harvester move.
        $script = $seed % 3 === 0 ? [] : [...($seed % 2 === 0 ? [$this->moveHarvester()] : []), ...$this->buildUp(), ...$this->finishPhase1()];
        $recorded = [];
        for ($i = 0; $i < 560; $i++) {
            $step = $script[$i] ?? $this->solStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result, 'state' => $this->snapshot() + $this->solState($runId)];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    protected function solStep(): array
    {
        $roll = mt_rand(0, 99);
        $buildings = DB::table('colony_buildings')->where('colony_id', self::COLONY)->where('level', '>', 0)
            ->orderBy('building_id')->orderBy('instance_id')->get();

        return match (true) {
            $roll < 22 => ['type' => 'sol'],
            $roll < 26 => ['type' => 'grant', 'organics' => mt_rand(40, 200)],
            $roll < 28 => ['type' => 'grant', 'damage' => mt_rand(3, 12)],
            $roll < 29 => ['type' => 'grant', 'organics' => 0],
            // Low trust opens the plague gate; the roll comes before the Sol recomputes trust.
            $roll < 33 => ['type' => 'grant', 'trust' => mt_rand(8, 39)],
            $roll < 47 => (fn ($row) => ['type' => 'secure', 'buildingId' => $row->building_id, 'instanceId' => $row->instance_id])($this->pick($buildings->all())),
            $roll < 51 => ['type' => 'research', 'id' => $this->pick([92, 94, 96]), 'order' => 'add', 'ap' => mt_rand(1, 4)],
            $roll < 54 => ['type' => 'place', 'buildingId' => 46, ...$this->tileWhere('terrain_empty')],
            // Moving the Harvester ends an outage.
            $roll < 58 => ['type' => 'place', 'buildingId' => 27, ...$this->tileWhere('regolith%')],
            $roll < 62 => ['type' => $this->pick(['deliver', 'repay'])],
            default => $this->randomStep(),
        };
    }

    private function moveHarvester(): array
    {
        return ['type' => 'place', 'buildingId' => 27, ...$this->tileWhere('regolith%')];
    }

    protected function finishPhase1(): array
    {
        // From the far end of the ring, so the tiles of buildUp() stay free.
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('ring', 2)->where('tile_type', 'terrain_empty')
            ->whereNull('event_type')->orderByDesc('q')->orderByDesc('r')->limit(3)->get()->all();
        $script = [
            ['type' => 'grant', 'regolith' => 5000, 'compounds' => 2000, 'credits' => 20000, 'organics' => 500],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('trader')],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('scientist')],
        ];
        // More housing first: without supply neither the uplink nor a path building goes up.
        foreach ([28, 28, 54] as $i => $building) {
            $script[] = ['type' => 'place', 'buildingId' => $building, 'q' => $tiles[$i]->q, 'r' => $tiles[$i]->r];
            for ($n = 0; $n < 3; $n++) {
                $script[] = ['type' => 'invest', 'buildingId' => $building, 'instanceId' => $building === 28 ? $i + 2 : 1, 'ap' => 4];
                $script[] = ['type' => 'sol'];
            }
        }
        foreach ([28, 25, 54] as $building) {
            $script[] = ['type' => 'invest', 'buildingId' => $building, 'instanceId' => 1, 'ap' => 4];
            $script[] = ['type' => 'sol'];
        }

        return $script;
    }

    protected function tileWhere(string $type): array
    {
        $tile = $this->pick(DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('tile_type', 'like', $type)
            ->orderBy('ring')->orderBy('q')->orderBy('r')->get()->all());

        return ['q' => $tile->q, 'r' => $tile->r];
    }

    /** The Sol report of the last Sol change. */
    protected ?array $solReport = null;

    protected function apply(array $step): array
    {
        if ($step['type'] === 'sol') {
            $response = $this->postJson('/api/v1/sol/next')->assertStatus(200);
            $this->solReport = $response->json();
            $this->useTick($this->tick + 1);

            return ['ok' => true];
        }
        if ($step['type'] === 'secure') {
            $response = $this->postJson('/api/v1/colony/building/secure',
                ['building_id' => $step['buildingId'], 'instance_id' => $step['instanceId']]);
            $this->assertContains($response->status(), [200, 422], (string) $response->getContent());

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }

        if ($step['type'] === 'deliver' || $step['type'] === 'repay') {
            $response = $this->postJson("/api/v1/colony/nexus/{$step['type']}");
            $this->assertContains($response->status(), [200, 422], (string) $response->getContent());

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }

        return parent::apply($step);
    }

    protected function eventPrefixes(): array
    {
        return ['colony.', 'techtree.', 'encounter.', 'run.'];
    }

    protected function solState(int $runId): array
    {
        $run = DB::table('runs')->where('id', $runId)->sole();
        $colony = DB::table('glx_colonies')->where('id', self::COLONY)->sole();

        return [
            'run' => [$run->status, (int) $run->phase, $run->fail_reason],
            'objectives' => DB::table('run_objectives')->where('run_id', $runId)->orderBy('id')->get()
                ->map(fn ($o) => [$o->task_key, (int) $o->current_value, (int) $o->best_streak_value,
                    $o->completed_at === null ? null : (int) $o->completed_at])->all(),
            'score' => $run->score === null ? null : (int) $run->score,
            'locked' => DB::table('advisors')->where('colony_id', self::COLONY)->whereNotNull('unavailable_until_tick')
                ->orderBy('personell_id')->get()
                ->map(fn ($a) => [(int) $a->personell_id, (int) $a->unavailable_until_tick])->all(),
            'plague' => $colony->plague_until_tick === null ? null : [(int) $colony->plague_until_tick, (int) $colony->plague_ap_reduction_pct],
            'outages' => DB::table('colony_buildings')->where('colony_id', self::COLONY)->whereNotNull('instability_outage_until_tick')
                ->orderBy('building_id')->orderBy('instance_id')->get()
                ->map(fn ($b) => [$b->building_id, $b->instance_id, (int) $b->instability_outage_until_tick])->all(),
        ];
    }
}
