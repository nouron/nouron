<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportSolGoldenTest.php';

/** Records deep scan, self-salvage, stipend and building teardown for the TypeScript port. */
class ExportColonyGoldenTest extends ExportSolGoldenTest
{
    public function test_export_sols(): void
    {
        $this->markTestSkipped('recorded by ExportSolGoldenTest');
    }

    public function test_export_colony(): void
    {
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 508) as $seed) {
            $runs[] = $this->playColonyRun($seed);
        }
        file_put_contents(base_path('game/test/golden/colony.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(8, $runs);
    }

    protected function playColonyRun(int $seed): array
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
        $script = [...$this->buildUp(), ...$this->finishPhase1()];
        // Every second run scans for free now and then.
        if ($seed % 2 === 0) {
            $script[] = ['type' => 'grant', 'building' => 54, 'level' => 2];
        }
        $recorded = [];
        for ($i = 0; $i < count($script) + 220; $i++) {
            $step = $script[$i] ?? $this->colonyStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result,
                'state' => $this->snapshot() + $this->solState($runId) + $this->tileState()];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    protected function colonyStep(): array
    {
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->orderBy('ring')->orderBy('q')->orderBy('r')->get();
        $aim = function (\Closure $open) use ($tiles) {
            $wanted = $tiles->filter($open);
            $tile = $this->pick((mt_rand(0, 6) > 0 && $wanted->isNotEmpty() ? $wanted : $tiles)->values()->all());

            return ['q' => $tile->q, 'r' => $tile->r];
        };
        $building = $this->pick(DB::table('colony_buildings')->where('colony_id', self::COLONY)
            ->orderBy('building_id')->orderBy('instance_id')->get()->all());

        return match (mt_rand(0, 19)) {
            0, 1, 2 => ['type' => 'explore', ...$aim(fn ($t) => ! $t->is_explored && $t->event_type !== null)],
            3, 4, 5 => ['type' => 'deepScan', ...$aim(fn ($t) => $t->is_explored && $t->event_type !== null && ! $t->is_deep_scanned)],
            6, 7, 8 => ['type' => 'salvage', ...$aim(fn ($t) => (bool) $t->is_deep_scanned)],
            9, 10 => ['type' => 'stipend', 'tier' => $this->pick(['small', 'medium', 'large', 'large', 'huge'])],
            11, 12, 13 => ['type' => 'leveldown', 'buildingId' => mt_rand(0, 15) === 0 ? 999 : $building->building_id,
                'instanceId' => mt_rand(0, 15) === 0 ? 9 : $building->instance_id],
            14 => ['type' => 'grant', 'building' => 44, 'level' => $this->pick([0, 0, 1, 2])],
            15 => ['type' => 'grant', 'credits' => $this->pick([0, 150, 700, 20000])],
            default => $this->solStep(),
        };
    }

    private function tileState(): array
    {
        return ['finds' => DB::table('colony_tiles')->where('colony_id', self::COLONY)
            ->where(fn ($q) => $q->whereNotNull('event_type')->orWhere('is_deep_scanned', 1))->get()
            ->sortBy([['q', 'asc'], ['r', 'asc']])->values()
            ->map(fn ($t) => [$t->q, $t->r, $t->event_type, (bool) $t->is_deep_scanned])->all()];
    }

    protected function apply(array $step): array
    {
        if ($step['type'] === 'grant' && isset($step['building'])) {
            DB::table('colony_buildings')->updateOrInsert(
                ['colony_id' => self::COLONY, 'building_id' => $step['building'], 'instance_id' => 1],
                ['level' => $step['level'], 'status_points' => 20]);
        }
        $route = match ($step['type']) {
            'deepScan' => ['tile/deep-scan', ['q' => $step['q'] ?? 0, 'r' => $step['r'] ?? 0]],
            'salvage' => ['tile/salvage', ['q' => $step['q'] ?? 0, 'r' => $step['r'] ?? 0]],
            'stipend' => ['stipend', ['tier' => $step['tier'] ?? '']],
            'leveldown' => ['building/leveldown', ['building_id' => $step['buildingId'] ?? 0, 'instance_id' => $step['instanceId'] ?? 0]],
            default => null,
        };
        if ($route === null) {
            return parent::apply($step);
        }
        $response = $this->postJson("/api/v1/colony/{$route[0]}", $route[1]);
        $this->assertContains($response->status(), [200, 422], (string) $response->getContent());

        return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
    }
}
