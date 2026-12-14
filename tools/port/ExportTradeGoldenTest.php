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
 * Not part of the suite. Like the Sol recording, with the Nexus direct imports and the trade advantage:
 * bin/phpunit tools/port/ExportTradeGoldenTest.php --filter test_export_trade  (uses the test database).
 */
class ExportTradeGoldenTest extends ExportSolGoldenTest
{
    public function test_export_sols(): void
    {
        $this->markTestSkipped('Recorded by ExportSolGoldenTest.');
    }

    public function test_export_trade(): void
    {
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(401, 404) as $seed) {
            $runs[] = $this->playTradeRun($seed);
        }
        file_put_contents(base_path('game/test/golden/trade.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(4, $runs);
    }

    private function playTradeRun(int $seed): array
    {
        $this->useTick(0);
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, $seed);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        DB::table('advisors')->where('user_id', self::USER)->delete();
        DB::table('nexus_imports')->where('colony_id', self::COLONY)->delete();
        DB::table('glx_colonies')->where('id', self::COLONY)->update(['hunger_streak' => 0, 'hunger_unfed' => 0,
            'hunger_need' => 0, 'plague_until_tick' => null, 'plague_ap_reduction_pct' => null]);
        Sanctum::actingAs(User::find(self::USER));
        $this->logCursor = (int) DB::table('colony_log')->max('id');
        $this->trustCursor = (int) DB::table('trust_events')->max('id');
        $runId = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');

        mt_srand($seed);
        $script = [...$this->buildUp(), ...$this->finishPhase1()];
        // Without an uplink first, then with it.
        array_unshift($script, ['type' => 'importCompounds', 'amount' => 1], ['type' => 'importDelayed', 'resourceId' => 3, 'amount' => 1]);
        $recorded = [];
        for ($i = 0; $i < count($script) + 150; $i++) {
            $step = $script[$i] ?? $this->tradeStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result,
                'state' => $this->snapshot() + $this->solState($runId) + $this->tradeState()];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    private function tradeStep(): array
    {
        $roll = mt_rand(0, 99);
        $trader = AdvisorService::idFor('trader');

        return match (true) {
            $roll < 22 => ['type' => 'sol'],
            $roll < 37 => ['type' => 'importCompounds', 'amount' => $this->pick([0, 1, 3, 7, 25, 10000])],
            $roll < 57 => ['type' => 'importDelayed', 'resourceId' => $this->pick([3, 3, 5, 5, 4]),
                'amount' => $this->pick([0, 1, 9, 40, 130])],
            $roll < 65 => ['type' => 'grant', 'building' => 55, 'level' => mt_rand(0, 3)],
            $roll < 73 => ['type' => 'grant', 'building' => 54, 'level' => mt_rand(0, 3)],
            $roll < 82 => ['type' => 'grant', 'knowledge' => (int) config('knowledge.trade.id'), 'level' => mt_rand(0, 5)],
            $roll < 87 => ['type' => $this->pick(['hire', 'hire', 'fire']), 'personellId' => $trader],
            $roll < 91 => ['type' => 'grant', 'credits' => $this->pick([0, 50, 400, 20000])],
            default => $this->solStep(),
        };
    }

    protected function apply(array $step): array
    {
        if ($step['type'] === 'importCompounds' || $step['type'] === 'importDelayed') {
            $response = $step['type'] === 'importCompounds'
                ? $this->postJson('/api/v1/colony/nexus/import-compounds', ['amount' => $step['amount']])
                : $this->postJson('/api/v1/colony/nexus/import-delayed',
                    ['resource_id' => $step['resourceId'], 'amount' => $step['amount']]);
            $this->assertContains($response->status(), [200, 422], (string) $response->getContent());

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }
        if ($step['type'] === 'grant' && isset($step['building'])) {
            DB::table('colony_buildings')->updateOrInsert(
                ['colony_id' => self::COLONY, 'building_id' => $step['building'], 'instance_id' => 1],
                ['level' => $step['level'], 'status_points' => 20]);
        }
        if ($step['type'] === 'grant' && isset($step['knowledge'])) {
            DB::table('colony_researches')->updateOrInsert(
                ['colony_id' => self::COLONY, 'research_id' => $step['knowledge']], ['level' => $step['level']]);
        }

        return parent::apply($step);
    }

    private function tradeState(): array
    {
        return [
            'imports' => DB::table('nexus_imports')->where('colony_id', self::COLONY)->orderBy('id')->get()
                ->map(fn ($i) => [(int) $i->resource_id, (int) $i->amount, (int) $i->deliver_at_tick])->all(),
        ];
    }
}
