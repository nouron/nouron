<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportSolGoldenTest.php';

/**
 * Not part of the suite. Like the Sol recording, with a hangar, ships and missions:
 * bin/phpunit tools/port/ExportHangarGoldenTest.php --filter test_export_hangar  (uses the test database).
 */
class ExportHangarGoldenTest extends ExportSolGoldenTest
{
    private const HANGAR_OVERRIDES = [
        'game.run.phase1_deadline_sol' => 250,
        'game.run.phase1_warning_sol' => 240,
        'game.run.tick_limit' => 320,
        'game.run.tasks.task_expedition_coverage.target' => 3,
        'game.run.tasks.task_expedition_coverage.min_difficulty' => 'normal',
        'game.run.tasks.task_mission_variety.target' => 3,
    ];

    /** Salvage flight, data sweep and ruin expedition are not ported yet. */
    private const MISSIONS = ['mission_courier_run', 'mission_recon_flight', 'mission_long_range_expedition',
        'mission_supply_run', 'mission_trade_convoy', 'mission_aid_transport', 'mission_salvage_sweep',
        'mission_escort_convoy', 'mission_perimeter_patrol', 'mission_unknown'];

    /** @var array<int, int> colony_ships.id => number of the ship within the run */
    private array $shipNumbers = [];

    public function test_export_sols(): void
    {
        $this->markTestSkipped('Recorded by ExportSolGoldenTest.');
    }

    public function test_export_hangar(): void
    {
        $overrides = array_merge(self::OVERRIDES, self::HANGAR_OVERRIDES);
        config($overrides);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(201, 208) as $seed) {
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/hangar.json'),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(8, $runs);
    }

    private function playHangarRun(int $seed): array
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
        $this->shipNumbers = [];
        $runId = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');

        mt_srand($seed);
        $script = [...$this->buildUp(), ...$this->buildHangar()];
        $recorded = [];
        for ($i = 0; $i < count($script) + 420; $i++) {
            $step = $script[$i] ?? $this->hangarStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result,
                'state' => $this->snapshot() + $this->solState($runId) + $this->hangarState()];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    /** buildUp() leaves a level 1 hangar; raise it so that every ship class can be ordered. */
    private function buildHangar(): array
    {
        $script = [
            ['type' => 'grant', 'regolith' => 5000, 'compounds' => 2000, 'credits' => 20000, 'organics' => 600],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('trader')],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('pilot')],
        ];
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('ring', 2)->where('tile_type', 'terrain_empty')
            ->whereNull('event_type')->orderByDesc('q')->orderByDesc('r')->limit(2)->get()->all();
        foreach ($tiles as $i => $tile) {
            $script[] = ['type' => 'place', 'buildingId' => 28, 'q' => $tile->q, 'r' => $tile->r];
            for ($n = 0; $n < 3; $n++) {
                $script[] = ['type' => 'invest', 'buildingId' => 28, 'instanceId' => $i + 2, 'ap' => 4];
                $script[] = ['type' => 'sol'];
            }
        }
        $script[] = ['type' => 'requestShip', 'shipId' => 47, 'nexusCredit' => false, 'consulAp' => 0];
        for ($n = 0; $n < 14; $n++) {
            $script[] = ['type' => 'invest', 'buildingId' => 44, 'instanceId' => 1, 'ap' => 4];
            $script[] = ['type' => 'sol'];
        }

        return $script;
    }

    private function hangarStep(): array
    {
        $roll = mt_rand(0, 99);
        $bay = fn () => $this->pick([0, 0, 1, 1, 2, 3]);

        return match (true) {
            $roll < 24 => ['type' => 'sol'],
            $roll < 48 => ['type' => 'dispatch', 'bay' => $bay(), 'missionKey' => $this->pick(self::MISSIONS),
                'difficulty' => $this->pick(['easy', 'normal', 'normal', 'hard', 'hard'])],
            $roll < 55 => ['type' => 'requestShip', 'shipId' => $this->pick([85, 47, 47, 37, 37, 99]),
                'nexusCredit' => mt_rand(0, 4) === 0, 'consulAp' => $this->pick([0, 0, 0, 1, 2, 5])],
            $roll < 58 => ['type' => 'assignShip', 'shipId' => mt_rand(1, max(1, count($this->shipNumbers))), 'bay' => $this->pick([0, 1, 2, 3])],
            $roll < 61 => ['type' => 'recall', 'bay' => $bay()],
            $roll < 68 => ['type' => 'repairShip', 'bay' => $bay()],
            $roll < 70 => ['type' => 'grant', 'shipStatus' => $this->pick([1, 2, 3, 20])],
            $roll < 73 => ['type' => 'grant', 'knowledge' => $this->pick([90, 91, 92, 93, 94, 95, 96]), 'level' => mt_rand(1, 4)],
            $roll < 78 => ['type' => 'grant', 'organics' => mt_rand(0, 300), 'credits' => mt_rand(0, 3000)],
            default => $this->solStep(),
        };
    }

    protected function apply(array $step): array
    {
        $response = match ($step['type']) {
            'requestShip' => $this->postJson('/api/v1/colony/hangar/request', ['ship_id' => $step['shipId'],
                'use_nexus_credit' => $step['nexusCredit'], 'consul_ap_spent' => $step['consulAp']]),
            'assignShip' => $this->postJson('/api/v1/colony/hangar/assign', [
                'ship_row_id' => array_search($step['shipId'], $this->shipNumbers, true) ?: 999999, 'bay' => $step['bay']]),
            'dispatch' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/dispatch",
                ['mission_key' => $step['missionKey'], 'difficulty' => $step['difficulty']]),
            'recall' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/recall"),
            'repairShip' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/repair"),
            default => null,
        };
        if ($response !== null) {
            $this->assertContains($response->status(), [200, 422], json_encode([$step, $response->json()]));

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }
        if ($step['type'] === 'grant' && isset($step['shipStatus'])) {
            DB::table('colony_ships')->where('colony_id', self::COLONY)->update(['status_points' => $step['shipStatus']]);

            return ['ok' => true];
        }
        if ($step['type'] === 'grant' && isset($step['knowledge'])) {
            DB::table('colony_researches')->updateOrInsert(
                ['colony_id' => self::COLONY, 'research_id' => $step['knowledge']], ['level' => $step['level']]);

            return ['ok' => true];
        }

        return parent::apply($step);
    }

    protected function eventPrefixes(): array
    {
        return [...parent::eventPrefixes(), 'hangar.'];
    }

    private function hangarState(): array
    {
        $ships = DB::table('colony_ships')->where('colony_id', self::COLONY)->orderBy('id')->get();
        foreach ($ships as $ship) {
            $this->shipNumbers[$ship->id] ??= count($this->shipNumbers) + 1;
        }

        return [
            'ships' => $ships->map(fn ($s) => [$this->shipNumbers[$s->id], (int) $s->ship_id,
                $s->bay === null ? null : (int) $s->bay, $s->ship_state, round((float) $s->status_points, 3), (int) $s->ap_spend,
                $s->deliver_at_tick === null ? null : (int) $s->deliver_at_tick,
                $s->pending_until_tick === null ? null : (int) $s->pending_until_tick])->all(),
            'missions' => DB::table('colony_hangar_missions')->where('colony_id', self::COLONY)->orderBy('id')->get()
                ->map(fn ($m) => [$m->destination, (int) $m->bay, (int) $m->sol_distance, $m->difficulty, (int) $m->dispatch_tick,
                    $m->recall_tick === null ? null : (int) $m->recall_tick, $m->state,
                    $m->succeeded === null ? null : (bool) $m->succeeded])->all(),
        ];
    }
}
