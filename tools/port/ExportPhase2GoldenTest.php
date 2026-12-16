<?php

namespace Tests\Port;

use App\Models\Run;
use App\Services\NexusDeliveryService;
use App\Services\NexusRepaymentService;
use App\Services\OnboardingService;
use App\Services\RunProgressService;
use App\Services\TickService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Not part of the suite. Random phase 2 situations with what the PHP game makes of them:
 * objective progress, Nexus checkpoint, score, repayment and delivery.
 * bin/phpunit tools/port/ExportPhase2GoldenTest.php  (uses the test database).
 */
class ExportPhase2GoldenTest extends TestCase
{
    use RefreshDatabase;

    public function test_export_phase2_checks(): void
    {
        $userId = 3;
        $colonyId = 1;
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false, 'game.bypass.supply_checks' => false]);
        $ticks = new TickService(0);
        app()->instance(TickService::class, $ticks);
        app(OnboardingService::class)->resetColonyToSol1($userId, $colonyId, 1);
        DB::table('advisors')->where('user_id', $userId)->delete();
        $cases = [];
        mt_srand(2);
        $pick = fn (array $list) => $list[mt_rand(0, count($list) - 1)];

        for ($i = 0; $i < 400; $i++) {
            $sol = $pick([3, 10, 30, 30, 50, 50, 65, 65, 55, 70]);
            $start = mt_rand(5, 40);
            $case = [
                'seed' => mt_rand(1, 100000),
                'tick' => $start + $sol,
                'phase2StartTick' => $start,
                'buildings' => [],
                'knowledge' => [],
                'advisors' => [],
                'objectives' => [],
                'past' => [],
                'credits' => $pick([0, 500, 1500, 5999, 6000, 20000]),
                'trust' => $pick([0, 20, 45, 60, 80, 100]),
                'organics' => $pick([0, 39, 40, 500]),
                'regolith' => $pick([0, 60, 500]),
                'compounds' => $pick([0, 6, 100]),
                'supply' => $pick([0, 30, 80, 300]),
                'hunger' => $pick([0, 0, 2]),
                'nexusDebt' => $pick([0, 500, 2000, 3000, 3400, 12001]),
            ];
            foreach ([25, 27, 28, 31, 41, 44, 52, 54] as $id) {
                if (mt_rand(0, 9) < 8) {
                    $case['buildings'][] = ['buildingId' => $id, 'level' => $pick([0, 1, 2, 3, 5, 8])];
                }
            }
            foreach ([90, 91, 92, 93, 94, 95, 96] as $id) {
                if (mt_rand(0, 1) === 1) {
                    $case['knowledge'][] = ['researchId' => $id, 'level' => mt_rand(0, 5)];
                }
            }
            foreach (array_slice([35, 36, 89, 92], 0, mt_rand(0, 4)) as $id) {
                $case['advisors'][] = ['personellId' => $id, 'rank' => mt_rand(1, 3), 'lockedUntilTick' => $pick([null, null, null, 1, 200])];
            }
            $keys = [];
            while (count($keys) < 3) {
                $key = $pick(config('game.run.task_pool'));
                $keys[$key] = true;
            }
            foreach (array_keys($keys) as $key) {
                $target = (int) config("game.run.tasks.{$key}.target");
                $streak = mt_rand(0, $target);
                $case['objectives'][] = ['taskKey' => $key, 'target' => $target, 'current' => $streak, 'streak' => $streak,
                    'best' => max($streak, mt_rand(0, $target)), 'completedAt' => mt_rand(0, 4) === 0 ? $start + 1 : null];
            }
            foreach (['colony.nexus_delivery', 'colony.nexus_repayment'] as $event) {
                $tick = $case['tick'] - mt_rand(20, 30);
                for ($n = mt_rand(0, 3); $n > 0; $n--) {
                    $tick = min($case['tick'], $tick + mt_rand(0, 9));
                    $case['past'][] = ['tick' => $tick, 'event' => $event];
                }
            }

            $cases[] = $case + ['expected' => $this->judge($case, $userId, $colonyId, $ticks)];
        }

        file_put_contents(base_path('game/test/golden/phase2.json'), json_encode($cases, JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(400, $cases);
    }

    private function judge(array $case, int $userId, int $colonyId, TickService $ticks): array
    {
        $ticks->setTickCount($case['tick']);
        $colony = ['colony_id' => $colonyId];
        foreach (['colony_buildings', 'colony_researches', 'advisors'] as $table) {
            DB::table($table)->where($colony)->delete();
        }
        DB::table('colony_log')->where('user', $userId)->delete();
        $run = Run::where('user_id', $userId)->orderByDesc('id')->first();
        $run->fill(['status' => 'active', 'fail_reason' => null, 'score' => null, 'ended_at' => null, 'phase' => 2,
            'current_tick' => $case['tick'], 'phase2_start_tick' => $case['phase2StartTick'], 'nexus_debt' => $case['nexusDebt'],
            'rng_seed' => $case['seed'], 'started_at' => now()->subHour()])->save();
        foreach ($case['buildings'] as $b) {
            DB::table('colony_buildings')->insert($colony + ['building_id' => $b['buildingId'], 'instance_id' => 1,
                'level' => $b['level'], 'status_points' => 20, 'ap_spend' => 0]);
        }
        foreach ($case['knowledge'] as $k) {
            DB::table('colony_researches')->insert($colony + ['research_id' => $k['researchId'], 'level' => $k['level'],
                'ap_spend' => 0, 'status_points' => 20]);
        }
        foreach ($case['advisors'] as $a) {
            DB::table('advisors')->insert($colony + ['user_id' => $userId, 'personell_id' => $a['personellId'],
                'rank' => $a['rank'], 'active_ticks' => 0, 'unavailable_until_tick' => $a['lockedUntilTick']]);
        }
        DB::table('run_objectives')->where('run_id', $run->id)->delete();
        foreach ($case['objectives'] as $o) {
            DB::table('run_objectives')->insert(['run_id' => $run->id, 'task_key' => $o['taskKey'], 'target_value' => $o['target'],
                'current_value' => $o['current'], 'streak_value' => $o['streak'], 'best_streak_value' => $o['best'],
                'completed_at' => $o['completedAt']]);
        }
        foreach ($case['past'] as $p) {
            DB::table('colony_log')->insert(['user' => $userId, 'tick' => $p['tick'], 'event' => $p['event'], 'area' => 'colony',
                'parameters' => json_encode($colony), 'created_at' => now()]);
        }
        DB::table('user_resources')->where('user_id', $userId)->update(['credits' => $case['credits'], 'supply' => $case['supply']]);
        foreach (['regolith' => 3, 'compounds' => 4, 'organics' => 5, 'trust' => 12] as $key => $resourceId) {
            DB::table('colony_resources')->updateOrInsert($colony + ['resource_id' => $resourceId], ['amount' => $case[$key]]);
        }
        DB::table('glx_colonies')->where('id', $colonyId)->update(['hunger_streak' => $case['hunger']]);

        $progress = app(RunProgressService::class);
        $progress->updateObjectiveProgress($run);
        $objectives = DB::table('run_objectives')->where('run_id', $run->id)->orderBy('id')->get()
            ->map(fn ($o) => [$o->task_key, (int) $o->current_value, (int) $o->streak_value, (int) $o->best_streak_value,
                $o->completed_at === null ? null : (int) $o->completed_at])->all();

        // The checkpoint only: the debt fail and the countdown of checkNexusInterventions are compared by the Sol replay.
        $progress->checkNexusInterventions($run->fresh()->fill(['nexus_debt' => 0]));
        $events = DB::table('colony_log')->where('user', $userId)->where('area', 'run')->where('event', 'not like', '%countdown%')
            ->orderBy('id')->pluck('event')->all();
        $locks = DB::table('advisors')->where($colony)->orderBy('personell_id')->pluck('unavailable_until_tick')->all();

        $run = $run->fresh();
        $run->fill(['nexus_debt' => $case['nexusDebt']])->save();
        $score = $progress->calculateScore($run);

        $repay = app(NexusRepaymentService::class)->repay($run);
        $deliver = app(NexusDeliveryService::class)->deliver($run->fresh());
        $amounts = DB::table('colony_resources')->where($colony)->pluck('amount', 'resource_id');

        return [
            'objectives' => $objectives,
            'events' => $events,
            'locks' => $locks,
            'score' => $score,
            'repay' => $repay,
            'deliver' => $deliver,
            'after' => [
                (int) DB::table('user_resources')->where('user_id', $userId)->value('credits'),
                (int) $run->fresh()->nexus_debt,
                (int) ($amounts[3] ?? 0), (int) ($amounts[4] ?? 0), (int) ($amounts[5] ?? 0),
            ],
        ];
    }
}
