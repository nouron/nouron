<?php

namespace Tests\Port;

use App\Models\Run;
use App\Services\OnboardingService;
use App\Services\PathBuildingGateService;
use App\Services\RunProgressService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Not part of the suite. Random colony situations with what the PHP game concludes about them:
 * bin/phpunit tools/port/ExportRunGoldenTest.php  (uses the test database).
 */
class ExportRunGoldenTest extends TestCase
{
    use RefreshDatabase;

    public function test_export_run_checks(): void
    {
        $userId = 3;
        $colonyId = 1;
        app(OnboardingService::class)->resetColonyToSol1($userId, $colonyId, 1);
        DB::table('advisors')->where('user_id', $userId)->delete();
        $progress = app(RunProgressService::class);
        $cases = [];
        mt_srand(1);
        $pick = fn (array $list) => $list[mt_rand(0, count($list) - 1)];

        for ($i = 0; $i < 300; $i++) {
            DB::table('colony_buildings')->where('colony_id', $colonyId)->delete();
            $buildings = [];
            foreach ([25, 27, 28, 31, 41, 44, 52, 54] as $id) {
                if (mt_rand(0, 9) < 8) {
                    $buildings[] = ['buildingId' => $id, 'level' => $pick([0, 1, 1, 2, 3]), 'placedAtTick' => $pick([null, 0, 3, 7])];
                }
            }
            foreach ($buildings as $b) {
                DB::table('colony_buildings')->insert(['colony_id' => $colonyId, 'building_id' => $b['buildingId'], 'instance_id' => 1,
                    'level' => $b['level'], 'status_points' => 20, 'ap_spend' => 0, 'placed_at_tick' => $b['placedAtTick']]);
            }
            $advisors = array_slice([35, 36, 89, 92], 0, mt_rand(0, 3));
            DB::table('advisors')->where('colony_id', $colonyId)->delete();
            foreach ($advisors as $advisor) {
                DB::table('advisors')->insert(['user_id' => $userId, 'colony_id' => $colonyId, 'personell_id' => $advisor, 'rank' => 1, 'active_ticks' => 0]);
            }
            $case = [
                'buildings' => $buildings,
                'advisors' => $advisors,
                'tick' => $pick([0, 5, 17, 19, 20, 21, 60, 99, 100, 101]),
                'phase' => $pick([1, 1, 2]),
                'trust' => $pick([0, 4, 5, 9, 10, 50]),
                'nexusDebt' => $pick([0, 3000, 12000, 12001]),
            ];
            DB::table('colony_resources')->updateOrInsert(['colony_id' => $colonyId, 'resource_id' => 12], ['amount' => $case['trust']]);

            $run = Run::where('user_id', $userId)->where('status', 'active')->sole();
            $run->fill(['current_tick' => $case['tick'], 'phase' => $case['phase'], 'nexus_debt' => $case['nexusDebt']])->save();

            $cases[] = $case + [
                'criteria' => $progress->phase1Criteria($colonyId, $case['tick']),
                'fail' => $progress->checkFailStates($run),
                'opening' => app(PathBuildingGateService::class)->opening($colonyId),
            ];
        }

        file_put_contents(base_path('game/test/golden/run.json'), json_encode($cases, JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(300, $cases);
    }
}
