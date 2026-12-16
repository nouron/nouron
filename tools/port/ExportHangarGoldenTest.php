<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingHintService;
use App\Services\OnboardingService;
use App\Services\TickService;
use App\Support\HangarBays;
use Illuminate\Support\Facades\DB;
use Illuminate\Translation\Translator;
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
        foreach (range(201, 206) as $seed) {
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/hangar.json'),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(6, $runs);
    }

    /** Scripted: the paths the random runs rarely reach (Nexus credit, consul, waiting ship, rolled rewards). */
    public function test_export_hangar_rewards(): void
    {
        $overrides = array_merge(self::OVERRIDES, self::HANGAR_OVERRIDES);
        config($overrides);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(301, 308) as $seed) {
            $runs[] = $this->playHangarRun($seed, true);
        }
        file_put_contents(base_path('game/test/golden/hangar-rewards.json'),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(8, $runs);
    }

    private function rewardScript(): array
    {
        $order = fn (int $shipId, bool $credit = false, int $ap = 0) => ['type' => 'requestShip', 'shipId' => $shipId,
            'nexusCredit' => $credit, 'consulAp' => $ap];
        $fly = fn (int $bay, string $mission, string $difficulty) => ['type' => 'dispatch', 'bay' => $bay,
            'missionKey' => 'mission_'.$mission, 'difficulty' => $difficulty];
        $sols = fn (int $count) => array_fill(0, $count, ['type' => 'sol']);

        return [...$this->buildUp(),
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('trader')],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('pilot')],
            ['type' => 'grant', 'hangarLevel' => 1, 'credits' => 20000, 'organics' => 600],
            $order(85), $order(85),
            ['type' => 'grant', 'hangarLevel' => 2], ['type' => 'assignShip', 'shipId' => 3, 'bay' => 2],
            ['type' => 'grant', 'hangarLevel' => 3], $order(47, true),
            // No bay is left: the corvette waits and expires.
            $order(37, false, 1),
            ...$sols(4),
            ['type' => 'grant', 'hangarLevel' => 3, 'shipStatus' => 20, 'organics' => 600],
            ['type' => 'grant', 'knowledge' => (int) config('knowledge.cartography.id'), 'level' => 3],
            ['type' => 'grant', 'knowledge' => (int) config('knowledge.construction.id'), 'level' => 2],
            $fly(1, 'long_range_expedition', 'hard'), $fly(2, 'long_range_expedition', 'normal'),
            $fly(3, 'salvage_sweep', 'hard'), $fly(0, 'courier_run', 'easy'),
            ...$sols(12),
            ['type' => 'grant', 'hangarLevel' => 3, 'shipStatus' => 20, 'organics' => 600],
            $fly(1, 'long_range_expedition', 'normal'), $fly(2, 'long_range_expedition', 'hard'),
            $fly(3, 'salvage_sweep', 'normal'),
            ...$sols(12),
        ];
    }

    private bool $training = false;

    private bool $screen = false;

    /** @var list<array{method: string, path: string, body: mixed, status: int, response: mixed}> */
    private array $calls = [];

    public function test_export_api_hangar(): void
    {
        $this->screen = true;
        $this->training = true;
        $this->salvage = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 504) as $seed) {
            DB::table('user_preferences')->delete();
            $this->apiStep = 0;
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/api-hangar.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(4, $runs);
    }

    public function postJson($uri, array $data = [], array $headers = [], $options = 0)
    {
        $response = parent::postJson($uri, $data, $headers, $options);
        $path = substr($uri, strlen('/api/v1'));
        if ($this->screen && preg_match('#^/colony/(hangar|path-depth)/#', $path) === 1) {
            $this->numberShips();
            if (isset($data['ship_row_id'])) {
                $data['ship_row_id'] = $this->shipNumbers[$data['ship_row_id']] ?? 999999;
            }
            $this->calls[] = ['method' => 'POST', 'path' => $path, 'body' => (object) $data,
                'status' => $response->status(), 'response' => $this->localIds($response->json())];
        }

        return $response;
    }

    private function numberShips(): void
    {
        foreach (DB::table('colony_ships')->where('colony_id', self::COLONY)->orderBy('id')->pluck('id') as $id) {
            $this->shipNumbers[$id] ??= count($this->shipNumbers) + 1;
        }
    }

    /** Ship row ids become the numbers the local state uses; mission rows lose their database columns. */
    private function localIds(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        if (isset($value['mission_key'], $value['dispatch_tick'])) {
            return array_intersect_key($value, array_flip(['mission_key', 'mission_name', 'return_tick', 'bay',
                'ship_id', 'sol_distance', 'difficulty', 'dispatch_tick', 'state']));
        }
        if (isset($value['id'], $value['ship_id'], $value['ship_state'])) {
            $value['id'] = $this->shipNumbers[$value['id']];
        }

        return array_map(fn ($v) => $this->localIds($v), $value);
    }

    private bool $report = false;

    /** The Sol report over everything recorded so far; texts are recorded as their language keys. */
    public function test_export_hangar_report(): void
    {
        $this->report = true;
        $this->salvage = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 506) as $seed) {
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/sol-report.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(6, $runs);
    }

    private bool $salvage = false;

    private bool $hints = false;

    private bool $api = false;

    private int $apiStep = 0;

    /** What the read endpoints of the colony screen answer, asked on every fifth step. */
    public function test_export_api_reads(): void
    {
        $this->api = true;
        $this->salvage = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 504) as $seed) {
            DB::table('user_preferences')->delete();
            $this->apiStep = 0;
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/api-reads.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(4, $runs);
    }

    private function apiReads(): array
    {
        $user = User::find((int) DB::table('glx_colonies')->where('id', self::COLONY)->value('user_id'));
        Sanctum::actingAs($user);
        $out = [];
        foreach (['/shell', '/sol/remaining-ap', '/colony/buildings/available', '/colony'] as $path) {
            $response = $this->getJson('/api/v1'.$path);
            $out[$path] = ['status' => $response->status(), 'body' => $response->json()];
        }

        return $out;
    }

    /** Which onboarding hints are active after every step, with their text key, parameters and link. */
    public function test_export_hangar_hints(): void
    {
        $this->hints = true;
        $this->salvage = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 506) as $seed) {
            DB::table('user_preferences')->delete();
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/hints.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(6, $runs);
    }

    /** Random play never mines a tile down far enough, so the warning is asked about depleted tiles, then undone. */
    private function warnsWithDepletedTiles(): bool
    {
        DB::beginTransaction();
        foreach (config('game.harvester.resource_max') as $type => $max) {
            DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('tile_type', $type)
                ->update(['resource_amount' => intdiv((int) $max, 5)]);
        }
        $service = app(OnboardingHintService::class);
        $warns = (new \ReflectionMethod($service, 'checkHintHarvesterLowRegolith'))->invoke($service, self::COLONY);
        DB::rollBack();

        return $warns;
    }

    private function activeHints(): array
    {
        $service = app(OnboardingHintService::class);
        $run = DB::table('runs')->where('colony_id', self::COLONY)->where('status', 'active')->first();
        $user = (int) DB::table('glx_colonies')->where('id', self::COLONY)->value('user_id');
        $list = (new \ReflectionMethod($service, 'buildHintList'))
            ->invoke($service, self::COLONY, $run ? (int) $run->current_tick : 0, $user);

        foreach ($list as &$hint) {
            if ($hint['key'] === 'hint_repair' && $hint['active']) {
                $hint['text_params']['building'] = $this->canonicalMostDamaged($hint['text_params']['building']);
            }
        }
        unset($hint);

        return array_values(array_map(
            fn ($h) => [$h['key'], $h['text_key'], (object) ($h['text_params'] ?? []), $h['target_url']],
            array_filter($list, fn ($h) => $h['active']),
        ));
    }

    /** Salvage flights to scanned finds, and data sweeps that really pay into a knowledge. */
    public function test_export_hangar_salvage(): void
    {
        $this->salvage = true;
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 506) as $seed) {
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/hangar-salvage.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(6, $runs);
    }

    /** PHP leaves the choice between equally damaged buildings to MySQL; the recording names the lowest id. */
    private function canonicalMostDamaged(string $named): string
    {
        $rows = DB::table('colony_buildings as cb')->join('buildings as b', 'b.id', '=', 'cb.building_id')
            ->where('cb.colony_id', self::COLONY)->where('cb.level', '>=', 1)
            ->orderBy('b.id')->get(['b.name', 'cb.status_points', 'b.max_status_points']);
        $ratio = fn ($row) => $row->status_points / $row->max_status_points;
        $min = $rows->min($ratio);
        $tied = $rows->filter(fn ($row) => abs($ratio($row) - $min) < 0.0001)->map(fn ($row) => '⟦techtree.'.$row->name.'⟧');
        $this->assertContains($named, $tied->all());

        return $tied->first();
    }

    private function salvageStep(int $bay): array
    {
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->orderBy('ring')->orderBy('q')->orderBy('r')->get();
        $finds = $tiles->filter(fn ($t) => $t->is_deep_scanned && $t->event_type !== null)->values();
        $tile = $this->pick((mt_rand(0, 6) > 0 && $finds->isNotEmpty() ? $finds : $tiles)->all());
        $at = ['q' => $tile->q, 'r' => $tile->r];
        $docked = DB::table('colony_ships')->where('colony_id', self::COLONY)->where('ship_state', 'docked')
            ->whereNotNull('bay')->orderBy('bay')->get();
        $pickBay = function (array $keys) use ($docked, $bay) {
            $fit = $docked->filter(fn ($s) => in_array(HangarBays::shipKey((int) $s->ship_id), $keys, true))->values();

            return mt_rand(0, 7) > 0 && $fit->isNotEmpty() ? (int) $this->pick($fit->all())->bay : $bay;
        };
        $free = $this->pick($tiles->where('ring', '>=', 2)->values()->all());

        return match (mt_rand(0, 11)) {
            0, 1, 2, 3 => ['type' => 'dispatch', 'bay' => $pickBay(['drone', 'freighter']), 'missionKey' => 'mission_find_salvage',
                'difficulty' => 'normal', 'q' => $at['q'], 'r' => $at['r']],
            4, 5, 6 => ['type' => 'grant', 'find' => ['q' => $free->q, 'r' => $free->r,
                'kind' => $this->pick(['find_small', 'find_medium', 'find_large', 'find_large', 'find_false']),
                'scanned' => mt_rand(0, 5) > 0]],
            7 => ['type' => 'salvage', ...$at],
            8 => ['type' => 'grant', 'hangarLevel' => $this->pick([0, 1, 2, 3, 3])],
            9, 10 => ['type' => 'dispatch', 'bay' => $pickBay(['drone']), 'missionKey' => 'mission_data_sweep',
                'difficulty' => $this->pick(['normal', 'hard']), 'researchId' => $this->pick([90, 91, 92, 93, 94, 95, 96])],
            default => ['type' => 'grant', 'knowledge' => 91, 'level' => mt_rand(1, 5)],
        };
    }

    /** Path depth training of the mission families (yield factor) and the data sweep. */
    public function test_export_hangar_training(): void
    {
        $this->training = true;
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 505) as $seed) {
            $runs[] = $this->playHangarRun($seed);
        }
        file_put_contents(base_path('game/test/golden/hangar-training.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(5, $runs);
    }

    private function trainingStep(int $bay): array
    {
        $families = array_keys(config('path_depth.families'));

        return match (mt_rand(0, 5)) {
            0, 1, 2 => ['type' => 'train', 'family' => mt_rand(0, 12) === 0 ? 'nothing' : $this->pick($families),
                'ap' => mt_rand(1, 6)],
            3, 4 => ['type' => 'dispatch', 'bay' => $bay, 'missionKey' => 'mission_data_sweep',
                'difficulty' => $this->pick(['normal', 'hard']),
                'researchId' => $this->pick([90, 91, 92, 93, 94, 95, 96, 12])],
            default => ['type' => 'grant', 'knowledge' => 94, 'level' => mt_rand(1, 5)],
        };
    }

    private function playHangarRun(int $seed, bool $scripted = false): array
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
        $script = $scripted ? $this->rewardScript() : [...$this->buildUp(), ...$this->buildHangar()];
        $recorded = [];
        for ($i = 0; $i < count($script) + ($scripted ? 0 : 260); $i++) {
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

    /**
     * Phase 1 criteria with a hangar, then ships of every class. The hall level is set directly:
     * investing up to level 3 runs into the command center gate and decay.
     */
    private function buildHangar(): array
    {
        $script = [...$this->finishPhase1(), ['type' => 'hire', 'personellId' => AdvisorService::idFor('pilot')],
            ['type' => 'grant', 'hangarLevel' => 3]];
        foreach ([47, 37, 85] as $shipId) {
            $script[] = ['type' => 'requestShip', 'shipId' => $shipId, 'nexusCredit' => false, 'consulAp' => 0];
        }

        return $script;
    }

    private function hangarStep(): array
    {
        $bay = fn () => $this->pick([0, 0, 1, 1, 2, 3]);
        if ($this->training && mt_rand(0, 99) < 30) {
            // The drone sits in the first bay.
            return $this->trainingStep(mt_rand(0, 3) > 0 ? 0 : $bay());
        }
        if ($this->report && mt_rand(0, 99) < 10) {
            return ['type' => 'stipend', 'tier' => $this->pick(['small', 'medium', 'large'])];
        }
        if ($this->salvage && mt_rand(0, 99) < ($this->report ? 25 : 45)) {
            return $this->salvageStep($bay());
        }
        $roll = mt_rand(0, 99);

        return match (true) {
            $roll < 22 => ['type' => 'sol'],
            // Decay and storms take levels away again.
            $roll < 26 => ['type' => 'grant', 'hangarLevel' => $this->pick([1, 2, 3, 3, 3])],
            $roll < 52 => $this->dispatchStep($bay()),
            $roll < 59 => ['type' => 'requestShip', 'shipId' => $this->pick([85, 47, 47, 37, 37, 99]),
                'nexusCredit' => mt_rand(0, 4) === 0, 'consulAp' => $this->pick([0, 0, 0, 1, 2, 5])],
            $roll < 61 => ['type' => 'assignShip', 'shipId' => mt_rand(1, max(1, count($this->shipNumbers))), 'bay' => $this->pick([0, 1, 2, 3])],
            $roll < 63 => ['type' => 'recall', 'bay' => $bay()],
            $roll < 76 => ['type' => 'repairShip', 'bay' => $bay()],
            $roll < 80 => ['type' => 'grant', 'shipStatus' => $this->pick([1, 3, 20, 20, 20])],
            $roll < 83 => ['type' => 'grant', 'knowledge' => $this->pick([90, 91, 92, 93, 94, 95, 96]), 'level' => mt_rand(2, 5)],
            $roll < 87 => ['type' => 'grant', 'organics' => mt_rand(0, 400), 'credits' => mt_rand(0, 3000)],
            default => $this->solStep(),
        };
    }

    /** Mostly a mission the docked ship can fly, so that rewards of every ship class are paid. */
    private function dispatchStep(int $bay): array
    {
        $docked = DB::table('colony_ships')->where('colony_id', self::COLONY)->where('ship_state', 'docked')
            ->whereNotNull('bay')->orderBy('bay')->pluck('ship_id', 'bay')->all();
        if ($docked !== [] && mt_rand(0, 9) > 0) {
            $bay = (int) $this->pick(array_keys($docked));
        }
        $shipKey = HangarBays::shipKey((int) ($docked[$bay] ?? 85));
        $fitting = array_values(array_filter(self::MISSIONS,
            fn (string $key) => in_array($shipKey, config("missions.catalog.{$key}.ships", []), true)));
        $key = mt_rand(0, 9) > 0 ? $this->pick($fitting) : $this->pick(self::MISSIONS);
        $difficulties = config("missions.catalog.{$key}.difficulties", ['normal']);

        return ['type' => 'dispatch', 'bay' => $bay, 'missionKey' => $key,
            'difficulty' => mt_rand(0, 9) > 0 ? $this->pick($difficulties) : $this->pick(['easy', 'normal', 'hard'])];
    }

    protected function apply(array $step): array
    {
        $response = match ($step['type']) {
            'requestShip' => $this->postJson('/api/v1/colony/hangar/request', ['ship_id' => $step['shipId'],
                'use_nexus_credit' => $step['nexusCredit'], 'consul_ap_spent' => $step['consulAp']]),
            'assignShip' => $this->postJson('/api/v1/colony/hangar/assign', [
                'ship_row_id' => array_search($step['shipId'], $this->shipNumbers, true) ?: 999999, 'bay' => $step['bay']]),
            'dispatch' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/dispatch",
                ['mission_key' => $step['missionKey'], 'difficulty' => $step['difficulty']]
                + (isset($step['researchId']) ? ['target' => ['research_id' => $step['researchId']]] : [])
                + (isset($step['q']) ? ['target' => ['q' => $step['q'], 'r' => $step['r']]] : [])),
            'stipend' => $this->postJson('/api/v1/colony/stipend', ['tier' => $step['tier']]),
            'salvage' => $this->postJson('/api/v1/colony/tile/salvage', ['q' => $step['q'], 'r' => $step['r']]),
            'train' => $this->postJson("/api/v1/colony/path-depth/mission_family/{$step['family']}/invest", ['ap' => $step['ap']]),
            'recall' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/recall"),
            'repairShip' => $this->postJson("/api/v1/colony/hangar/{$step['bay']}/repair"),
            default => null,
        };
        if ($response !== null) {
            $this->assertContains($response->status(), [200, 422], json_encode([$step, $response->json()]));

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }
        if ($step['type'] === 'grant') {
            if (isset($step['hangarLevel'])) {
                DB::table('colony_buildings')->where('colony_id', self::COLONY)->where('building_id', 44)
                    ->update(['level' => $step['hangarLevel'], 'status_points' => 20]);
            }
            if (isset($step['find'])) {
                DB::table('colony_tiles')->where(['colony_id' => self::COLONY, 'q' => $step['find']['q'], 'r' => $step['find']['r']])
                    ->update(['event_type' => $step['find']['kind'], 'is_deep_scanned' => $step['find']['scanned']]);
            }
            if (isset($step['shipStatus'])) {
                DB::table('colony_ships')->where('colony_id', self::COLONY)->update(['status_points' => $step['shipStatus']]);
            }
            if (isset($step['knowledge'])) {
                DB::table('colony_researches')->updateOrInsert(
                    ['colony_id' => self::COLONY, 'research_id' => $step['knowledge']], ['level' => $step['level']]);
            }
        }

        return parent::apply($step);
    }

    protected function eventPrefixes(): array
    {
        return [...parent::eventPrefixes(), 'hangar.', ...($this->training || $this->salvage ? ['knowledge.'] : [])];
    }

    private function hangarState(): array
    {
        $ships = DB::table('colony_ships')->where('colony_id', self::COLONY)->orderBy('id')->get();
        foreach ($ships as $ship) {
            $this->shipNumbers[$ship->id] ??= count($this->shipNumbers) + 1;
        }

        $training = ! $this->training ? [] : ['training' => DB::table('colony_path_levels')->where('colony_id', self::COLONY)
            ->where('kind', 'mission_family')->orderBy('entity_key')->get()
            ->map(fn ($r) => [$r->entity_key, (int) $r->level, (int) $r->ap_spend])->all()];

        if ($this->salvage) {
            $training['finds'] = DB::table('colony_tiles')->where('colony_id', self::COLONY)
                ->where(fn ($q) => $q->whereNotNull('event_type')->orWhere('is_deep_scanned', 1))->get()
                ->sortBy([['q', 'asc'], ['r', 'asc']])->values()
                ->map(fn ($t) => [$t->q, $t->r, $t->event_type, (bool) $t->is_deep_scanned])->all();
        }

        if ($this->report && $this->solReport !== null) {
            $training['report'] = ['result_url' => null] + $this->solReport;
            $this->solReport = null;
        }

        if ($this->screen) {
            if ($this->apiStep++ % 3 === 0
                && DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->exists()) {
                $this->numberShips();
                $response = $this->getJson('/api/v1/hangar');
                $this->calls[] = ['method' => 'GET', 'path' => '/hangar', 'body' => null,
                    'status' => $response->status(), 'response' => $this->localIds($response->json())];
            }
            $training['api'] = $this->calls;
            $this->calls = [];
        }
        if ($this->api && $this->apiStep++ % 5 === 0) {
            $training['api'] = $this->apiReads();
        }
        if ($this->hints) {
            $training['hints'] = $this->activeHints();
            $training['lowRegolith'] = $this->warnsWithDepletedTiles();
        }

        return $training + [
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
