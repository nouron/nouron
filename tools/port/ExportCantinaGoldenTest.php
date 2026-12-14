<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportSolGoldenTest.php';

/**
 * Not part of the suite. Like the Sol recording, with a cantina and the travelling merchant:
 * bin/phpunit tools/port/ExportCantinaGoldenTest.php --filter test_export_cantina  (uses the test database).
 */
class ExportCantinaGoldenTest extends ExportSolGoldenTest
{
    private const TABLES = ['bar_offers', 'bar_encounters', 'bar_concerns', 'bar_information_encounters',
        'colony_information_pool_state', 'cantina_casts', 'colony_path_levels', 'colony_bartender_state',
        'colony_building_discount_vouchers', 'nexus_imports'];

    public function test_export_sols(): void
    {
        $this->markTestSkipped('Recorded by ExportSolGoldenTest.');
    }

    public function test_export_cantina(): void
    {
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 508) as $seed) {
            $runs[] = $this->playCantinaRun($seed);
        }
        file_put_contents(base_path('game/test/golden/cantina.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(8, $runs);
    }

    private function playCantinaRun(int $seed): array
    {
        $this->useTick(0);
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, $seed);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        DB::table('advisors')->where('user_id', self::USER)->delete();
        // Leftovers of the previous seed would shift the merchant schedule and the cooldowns.
        DB::table('merchant_items')->whereIn('visit_id', DB::table('merchant_visits')->where('colony_id', self::COLONY)->pluck('id'))->delete();
        DB::table('merchant_visits')->where('colony_id', self::COLONY)->delete();
        foreach (self::TABLES as $table) {
            DB::table($table)->where('colony_id', self::COLONY)->delete();
        }
        DB::table('glx_colonies')->where('id', self::COLONY)->update(['hunger_streak' => 0, 'hunger_unfed' => 0,
            'hunger_need' => 0, 'plague_until_tick' => null, 'plague_ap_reduction_pct' => null]);
        Sanctum::actingAs(User::find(self::USER));
        $this->logCursor = (int) DB::table('colony_log')->max('id');
        $this->trustCursor = (int) DB::table('trust_events')->max('id');
        $runId = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');

        mt_srand($seed);
        $script = [...$this->buildUp(), ...$this->finishPhase1()];
        $recorded = [];
        for ($i = 0; $i < count($script) + 320; $i++) {
            $step = $script[$i] ?? $this->cantinaStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result,
                'state' => $this->snapshot() + $this->solState($runId) + $this->cantinaState()];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    protected function cantinaStep(): array
    {
        $roll = mt_rand(0, 99);

        return match (true) {
            $roll < 38 => ['type' => 'sol'],
            $roll < 44 => ['type' => 'grant', 'building' => 52, 'level' => $this->pick([0, 1, 2, 3, 4, 5, 5])],
            $roll < 49 => ['type' => 'grant', 'building' => 25, 'level' => mt_rand(1, 5)],
            $roll < 54 => ['type' => 'grant', 'knowledge' => (int) config('knowledge.trade.id'), 'level' => mt_rand(0, 5)],
            // Knowledge at its limit takes boosts and Sarka's concern out of the draw.
            $roll < 60 => ['type' => 'grant', 'knowledge' => mt_rand(90, 96), 'level' => $this->pick([0, 2, 5, 5])],
            $roll < 64 => ['type' => $this->pick(['hire', 'hire', 'fire']), 'personellId' => AdvisorService::idFor('trader')],
            $roll < 68 => ['type' => 'grant', 'rank' => mt_rand(1, 3)],
            $roll < 76 => ['type' => 'grant', 'organics' => mt_rand(0, 250)],
            $roll < 80 => ['type' => 'grant', 'credits' => $this->pick([0, 40, 300, 2000, 20000])],
            default => $this->solStep(),
        };
    }

    protected function apply(array $step): array
    {
        if ($step['type'] === 'grant') {
            if (isset($step['building'])) {
                DB::table('colony_buildings')->updateOrInsert(
                    ['colony_id' => self::COLONY, 'building_id' => $step['building'], 'instance_id' => 1],
                    ['level' => $step['level'], 'status_points' => 20]);
            }
            if (isset($step['knowledge'])) {
                DB::table('colony_researches')->updateOrInsert(
                    ['colony_id' => self::COLONY, 'research_id' => $step['knowledge']], ['level' => $step['level']]);
            }
            if (isset($step['rank'])) {
                DB::table('advisors')->where('colony_id', self::COLONY)->where('personell_id', AdvisorService::idFor('trader'))
                    ->update(['rank' => $step['rank']]);
            }
        }

        return parent::apply($step);
    }

    protected function eventPrefixes(): array
    {
        return [...parent::eventPrefixes(), 'merchant.'];
    }

    private function rows(string $table): Collection
    {
        return DB::table($table)->where('colony_id', self::COLONY)->orderBy('id')->get();
    }

    protected function cantinaState(): array
    {
        $int = fn ($v) => $v === null ? null : (int) $v;
        $visits = $this->rows('merchant_visits');

        return [
            'offers' => $this->rows('bar_offers')->map(fn ($o) => [(int) $o->roll_key, $o->visit_id !== null,
                (int) $o->give_resource_id, (int) $o->give_amount, (int) $o->get_resource_id, (int) $o->get_amount,
                (int) $o->expires_tick, (bool) $o->is_accepted, (bool) $o->is_negotiated])->all(),
            'encounters' => $this->rows('bar_encounters')->map(fn ($e) => [$e->type, $int($e->give_resource_id), $int($e->give_amount),
                (int) $e->credits_amount, $int($e->duration_ticks), (int) $e->expires_tick, (bool) $e->is_accepted,
                (bool) $e->resolved, $int($e->ends_tick)])->all(),
            'concerns' => $this->rows('bar_concerns')->map(fn ($c) => [$c->character_slug, (int) $c->created_tick,
                (int) $c->expires_tick, (bool) $c->is_resolved])->all(),
            'informations' => $this->rows('bar_information_encounters')->map(fn ($c) => [$c->character_slug, $c->outcome_key,
                (int) $c->created_tick, (int) $c->expires_tick, (bool) $c->is_resolved])->all(),
            'visits' => $visits->map(fn ($v) => [(int) $v->tick_start, (int) $v->tick_end,
                DB::table('merchant_items')->where('visit_id', $v->id)->orderBy('id')->get()
                    ->map(fn ($i) => [$i->item_type, (int) $i->cost_credits, (bool) $i->sold])->all()])->all(),
            'met' => DB::table('colony_path_levels')->where('colony_id', self::COLONY)->where('kind', 'character')
                ->orderBy('entity_key')->pluck('entity_key')->all(),
        ];
    }
}
