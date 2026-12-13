<?php

namespace Tests\Port;

use App\Services\OnboardingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Not part of the suite (lives outside tests/). Writes the Sol-1 state of the PHP game for the
 * TypeScript port: bin/phpunit tools/port/ExportNewRunGoldenTest.php  (uses the test database).
 */
class ExportNewRunGoldenTest extends TestCase
{
    use RefreshDatabase;

    public function test_export_new_run_states(): void
    {
        $userId = 3;
        $colonyId = 1;
        $runs = [];
        foreach ([1, 7, 42, 4242, 123456789] as $seed) {
            app(OnboardingService::class)->resetColonyToSol1($userId, $colonyId, $seed);

            $run = DB::table('runs')->where('user_id', $userId)->where('status', 'active')->sole();
            $user = DB::table('user_resources')->where('user_id', $userId)->sole();
            $runs[] = [
                'seed' => (string) $seed,
                'run' => ['tick' => $run->current_tick, 'status' => $run->status, 'phase' => $run->phase, 'nexusDebt' => $run->nexus_debt],
                'credits' => (int) $user->credits,
                'supply' => (int) $user->supply,
                'resources' => DB::table('colony_resources')->where('colony_id', $colonyId)->orderBy('resource_id')
                    ->pluck('amount', 'resource_id'),
                'buildings' => DB::table('colony_buildings')->where('colony_id', $colonyId)->orderBy('building_id')
                    ->get(['building_id', 'instance_id', 'level', 'status_points', 'ap_spend', 'tile_x', 'tile_y']),
                'tiles' => DB::table('colony_tiles')->where('colony_id', $colonyId)->orderBy('ring')->orderBy('q')->orderBy('r')
                    ->get(['q', 'r', 'ring', 'tile_type', 'event_type', 'is_colony_zone', 'is_explored', 'is_deep_scanned', 'resource_amount', 'resource_max']),
                'events' => DB::table('colony_log')->where('user', $userId)->orderBy('id')->pluck('event'),
            ];
        }

        $file = base_path('game/test/golden/new-run.json');
        file_put_contents($file, json_encode($runs, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n");
        $this->assertFileExists($file);
    }
}
