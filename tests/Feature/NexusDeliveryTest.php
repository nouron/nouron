<?php

namespace Tests\Feature;

/**
 * Run objective "Nexus-Lieferauftrag" (spec docs/superpowers/specs/2026-11-28-lieferauftrag.md):
 * a fixed packet of Regolith, Organika and Werkstoffe, at most one per interval,
 * counted from the colony log of the running run.
 */

use App\Enums\BuildingId;
use App\Models\Run;
use App\Models\RunObjective;
use App\Models\User;
use App\Services\ResourceFlowService;
use App\Services\RunProgressService;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class NexusDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private const USER_ID = 3;

    private const COLONY_ID = 1;

    private const UPLINK_ID = 54;

    private const TASK = 'task_nexus_delivery';

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->make(TestSeeder::class)->run();
        config([
            'game.bypass.resource_costs' => false,
            'game.run.tasks.'.self::TASK.'.target' => 3,
            'game.run.tasks.'.self::TASK.'.interval' => 12,
            'game.run.tasks.'.self::TASK.'.packet_regolith' => 60,
            'game.run.tasks.'.self::TASK.'.packet_organics' => 40,
            'game.run.tasks.'.self::TASK.'.packet_compounds' => 6,
        ]);
        $this->setUplinkLevel(1);
        $this->setStock(500, 500, 50);
    }

    public function test_a_delivery_takes_the_whole_packet_and_logs_it(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);

        $this->deliver()->assertOk()->assertJsonPath('delivery.done', 1)->assertJsonPath('delivery.target', 3);

        $this->assertSame([440, 460, 44], $this->stock());
        $this->assertSame(1, DB::table('colony_log')->where('event', 'colony.nexus_delivery')->count());
    }

    public function test_missing_goods_take_nothing(): void
    {
        $this->makeObjective($this->makeRun());
        $this->setStock(500, 500, 5);

        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'delivery_missing_goods');

        $this->assertSame([500, 500, 5], $this->stock());
        $this->assertSame(0, DB::table('colony_log')->where('event', 'colony.nexus_delivery')->count());
    }

    public function test_the_next_delivery_waits_for_the_interval(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);
        $this->deliver()->assertOk();

        $run->update(['current_tick' => 51]);
        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'delivery_too_early');

        $run->update(['current_tick' => 52]);
        $this->deliver()->assertOk()->assertJsonPath('delivery.done', 2);
    }

    public function test_it_needs_the_drawn_and_open_objective(): void
    {
        $run = $this->makeRun();

        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'delivery_not_active');

        $this->makeObjective($run)->update(['completed_at' => 30]);
        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'delivery_not_active');

        $this->assertSame([500, 500, 50], $this->stock());
    }

    public function test_it_needs_the_uplink_station(): void
    {
        $this->makeObjective($this->makeRun());
        $this->setUplinkLevel(0);

        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'uplink_required');
    }

    public function test_deliveries_of_an_earlier_run_do_not_count(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run);
        $this->logDelivery(39, now()->subDay());

        $this->deliver()->assertOk()->assertJsonPath('delivery.done', 1);
        $this->app->make(RunProgressService::class)->updateObjectiveProgress($run);

        $this->assertSame(1, (int) $objective->refresh()->current_value);
    }

    public function test_the_objective_completes_with_the_last_delivery(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run);
        $progress = $this->app->make(RunProgressService::class);

        foreach ([40, 52] as $tick) {
            $run->update(['current_tick' => $tick]);
            $this->deliver()->assertOk();
        }
        $progress->updateObjectiveProgress($run);
        $this->assertNull($objective->refresh()->completed_at);

        $run->update(['current_tick' => 64]);
        $this->deliver()->assertOk();
        $this->deliver()->assertStatus(422)->assertJsonPath('error', 'delivery_not_active');
        $progress->updateObjectiveProgress($run);

        $this->assertSame(64, (int) $objective->refresh()->completed_at);
    }

    /** Owner 2026-11-28: it only progresses by deliberate action, so it must not be hidden. */
    public function test_the_order_is_visible_even_when_it_is_not_the_first_objective(): void
    {
        $run = $this->makeRun();
        $run->update(['phase2_start_tick' => $run->current_tick]); // before the schedule opens the others
        foreach (['task_engineering_output', 'task_self_sufficiency', self::TASK] as $taskKey) {
            RunObjective::create([
                'run_id' => $run->id, 'task_key' => $taskKey, 'target_value' => 30,
                'current_value' => 0, 'streak_value' => 0, 'best_streak_value' => 0,
            ]);
        }

        $objectives = $this->commandCenter()->json('phaseProgress.objectives');

        $this->assertSame([true, false, true], array_column($objectives, 'revealed'));
        $this->assertNotNull($objectives[2]['label']);
    }

    public function test_command_center_shows_the_order_only_while_it_is_open(): void
    {
        $run = $this->makeRun();

        $this->commandCenter()->assertJsonPath('nexusDelivery', null);

        $this->makeObjective($run);
        $this->commandCenter()
            ->assertJsonPath('nexusDelivery.done', 0)
            ->assertJsonPath('nexusDelivery.ready', true)
            ->assertJsonPath('nexusDelivery.hunger_risk', false)
            ->assertJsonPath('nexusDelivery.goods.0', ['resource_id' => 3, 'need' => 60, 'have' => 500]);

        $this->deliver()->assertOk();
        $sol = $this->commandCenter()->json('currentSol');
        $this->commandCenter()
            ->assertJsonPath('nexusDelivery.ready', false)
            ->assertJsonPath('nexusDelivery.next_sol', $sol + 12);
    }

    public function test_it_warns_when_the_rest_and_the_next_harvest_do_not_feed_the_colonists(): void
    {
        $this->makeObjective($this->makeRun());
        // A small harvest: above zero, below the colonists' need.
        config(['game.production_curve.41.5' => [1 => 2]]);
        DB::table('colony_buildings')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'building_id' => BuildingId::BioFacility->value, 'instance_id' => 1],
            ['level' => 1, 'status_points' => 20, 'ap_spend' => 0, 'pending_until_tick' => null]
        );
        DB::table('colony_researches')->where('colony_id', self::COLONY_ID)->where('research_id', (int) config('knowledge.agronomy.id'))->delete();
        $balance = $this->app->make(ResourceFlowService::class)->organicsBalance(self::COLONY_ID);
        // The tick harvests before the colonists eat.
        $short = $balance['need'] - $balance['harvest'];
        $this->assertGreaterThan(0, $balance['harvest']);
        $this->assertGreaterThan(0, $short, 'test data needs a harvest below the need');

        $this->setStock(500, 40 + $short - 1, 50);
        $this->commandCenter()->assertJsonPath('nexusDelivery.hunger_risk', true);

        $this->setStock(500, 40 + $short, 50);
        $this->commandCenter()->assertJsonPath('nexusDelivery.hunger_risk', false);

        // Owner 2026-11-28: a warning only, hunger does not block the delivery.
        $this->setStock(500, 40, 50);
        $this->deliver()->assertOk();
    }

    private function deliver(): TestResponse
    {
        return $this->actingAs(User::where('user_id', self::USER_ID)->firstOrFail())
            ->postJson(route('colony.nexus.deliver'));
    }

    private function commandCenter(): TestResponse
    {
        return $this->actingAs(User::where('user_id', self::USER_ID)->firstOrFail())
            ->getJson(route('colony.command_center'))
            ->assertOk();
    }

    private function makeRun(): Run
    {
        DB::table('runs')->where('colony_id', self::COLONY_ID)->where('status', 'active')->update(['status' => 'failed']);

        return Run::create([
            'user_id' => self::USER_ID,
            'colony_id' => self::COLONY_ID,
            'current_tick' => 40,
            'status' => 'active',
            'phase' => 2,
            'phase2_start_tick' => 20,
            'started_at' => now()->subHour(),
        ]);
    }

    private function makeObjective(Run $run): RunObjective
    {
        return RunObjective::create([
            'run_id' => $run->id,
            'task_key' => self::TASK,
            'target_value' => 3,
            'current_value' => 0,
            'streak_value' => 0,
            'best_streak_value' => 0,
        ]);
    }

    private function logDelivery(int $tick, \DateTimeInterface $at): void
    {
        DB::table('colony_log')->insert([
            'user' => self::USER_ID, 'tick' => $tick, 'event' => 'colony.nexus_delivery',
            'area' => 'colony', 'parameters' => '', 'created_at' => $at,
        ]);
    }

    private function setUplinkLevel(int $level): void
    {
        DB::table('colony_buildings')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'building_id' => self::UPLINK_ID, 'instance_id' => 1],
            ['level' => $level, 'status_points' => 20, 'ap_spend' => 0, 'tile_x' => 2, 'tile_y' => 0]
        );
    }

    private function setStock(int $regolith, int $organics, int $compounds): void
    {
        foreach ([3 => $regolith, 5 => $organics, 4 => $compounds] as $resourceId => $amount) {
            DB::table('colony_resources')->updateOrInsert(
                ['colony_id' => self::COLONY_ID, 'resource_id' => $resourceId],
                ['amount' => $amount]
            );
        }
    }

    /** @return array{int, int, int} Regolith, Organika, Werkstoffe */
    private function stock(): array
    {
        $amounts = DB::table('colony_resources')->where('colony_id', self::COLONY_ID)->pluck('amount', 'resource_id');

        return [(int) $amounts[3], (int) $amounts[5], (int) $amounts[4]];
    }
}
