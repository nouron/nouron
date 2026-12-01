<?php

namespace Tests\Feature;

/**
 * A45 "Sieg-Timing / Ziele" — objective parameters from config('game.run.tasks'),
 * the measurements for task_engineering_output / task_expedition_coverage, the
 * best-streak record and the objective labels
 * (displayed number = effective number).
 *
 * Nexus checkpoints and the countdown are covered in RunNexusCheckpointTest; the
 * 2026-11-25 redesign (draw rule, research lead, senior advisors, self-sufficiency)
 * in RunObjectivesRedesignTest.
 */

use App\Models\Advisor;
use App\Models\Colony;
use App\Models\Run;
use App\Models\RunObjective;
use App\Services\ColonyService;
use App\Services\RunProgressService;
use App\Services\RunTaskCatalog;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class RunObjectivesTest extends TestCase
{
    use RefreshDatabase;

    private const USER_ID = 3;

    private const COLONY_ID = 1;

    private const SHIP_DRONE = 85;

    private RunProgressService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->make(TestSeeder::class)->run();
        $this->service = $this->app->make(RunProgressService::class);

        Advisor::where('colony_id', self::COLONY_ID)->delete();
        DB::table('colony_hangar_missions')->where('colony_id', self::COLONY_ID)->delete();
    }

    // ── Config ────────────────────────────────────────────────────────────────

    public function test_every_pool_task_has_a_config_entry_with_category_type_and_target(): void
    {
        $tasks = config('game.run.tasks');

        $this->assertIsArray($tasks);
        foreach (config('game.run.task_pool') as $taskKey) {
            $this->assertArrayHasKey($taskKey, $tasks, "run.tasks is missing {$taskKey}");
            $this->assertIsString($tasks[$taskKey]['category'] ?? null, "{$taskKey} needs a category");
            $this->assertContains($tasks[$taskKey]['type'] ?? null, ['counter', 'streak'], "{$taskKey} needs a type");
            $this->assertIsInt($tasks[$taskKey]['target'] ?? null, "{$taskKey} needs an integer target");
            $this->assertGreaterThan(0, $tasks[$taskKey]['target']);
        }
    }

    public function test_owner_decided_task_values_are_in_config(): void
    {
        $this->assertSame(11, config('game.run.tasks.task_senior_advisors.target'));
        $this->assertSame(6000, config('game.run.tasks.task_credit_reserve.threshold'));
        $this->assertSame(20, config('game.run.tasks.task_credit_reserve.target'));
        $this->assertSame(32, config('game.run.tasks.task_engineering_output.target'));
        $this->assertSame(10, config('game.run.tasks.task_expedition_coverage.target'));
        $this->assertSame('hard', config('game.run.tasks.task_expedition_coverage.min_difficulty'));
        // R1 (Owner 2026-10-01)
        $this->assertSame(35, config('game.run.tasks.task_self_sufficiency.target'));
        $this->assertSame(16, config('game.run.tasks.task_trade_volume.target'));
        $this->assertSame(18, config('game.run.tasks.task_cantina_circle.target'));
        $this->assertSame(18, config('game.run.tasks.task_research_lead.target'));
        // Owner 2026-11-28 (spec 2026-11-28-lieferauftrag)
        $this->assertSame(
            ['category' => 'logistics', 'horizon' => 'medium', 'type' => 'counter', 'target' => 6, 'interval' => 12,
                'packet_regolith' => 60, 'packet_organics' => 40, 'packet_compounds' => 6, 'announced' => true],
            config('game.run.tasks.task_nexus_delivery')
        );
        $this->assertSame('content', config('game.run.tasks.task_colony_prosperity.min_band'));
        $this->assertSame(12, config('game.run.tasks.task_colony_prosperity.target'));
    }

    public function test_draw_objectives_takes_target_values_from_config(): void
    {
        config([
            'game.run.task_pool' => ['task_research_lead', 'task_engineering_output', 'task_senior_advisors'],
            'game.run.tasks.task_research_lead.target' => 7,
            'game.run.tasks.task_engineering_output.target' => 41,
            'game.run.tasks.task_senior_advisors.target' => 2,
        ]);
        $run = $this->makeRun();

        $this->service->drawObjectives($run);

        $targets = array_map('intval', RunObjective::where('run_id', $run->id)->pluck('target_value', 'task_key')->all());
        ksort($targets);
        $this->assertSame(['task_engineering_output' => 41, 'task_research_lead' => 7, 'task_senior_advisors' => 2], $targets);
    }

    public function test_combo_blacklist_reads_categories_from_config(): void
    {
        // Declare two non-economy tasks as economy: they must never be drawn together.
        config([
            'game.run.task_pool' => ['task_research_lead', 'task_engineering_output', 'task_trade_volume', 'task_senior_advisors'],
            'game.run.tasks.task_research_lead.category' => 'economy',
            'game.run.tasks.task_engineering_output.category' => 'economy',
            'game.run.tasks.task_trade_volume.category' => 'research',
        ]);

        foreach (range(1, 12) as $seed) {
            $run = $this->makeRun(['rng_seed' => $seed]);
            $this->service->drawObjectives($run);

            $keys = RunObjective::where('run_id', $run->id)->pluck('task_key')->all();
            $this->assertFalse(
                in_array('task_research_lead', $keys, true) && in_array('task_engineering_output', $keys, true),
                "seed {$seed} drew two economy tasks: ".implode(',', $keys)
            );
            $run->delete();
        }
    }

    // ── task_engineering_output ──────────────────────────────────────────────

    public function test_engineering_output_sums_building_levels_including_every_instance(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_engineering_output', 30);
        $this->replaceBuildings([[25, 1, 5], [28, 1, 5], [28, 2, 5], [41, 1, 5], [31, 1, 5], [44, 1, 5]]);

        $this->service->updateObjectiveProgress($run);

        $objective->refresh();
        $this->assertSame(30, $objective->current_value);
        $this->assertNotNull($objective->completed_at, 'sum of levels 30 meets target 30');
    }

    public function test_engineering_output_one_level_short_does_not_complete(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_engineering_output', 30);
        $this->replaceBuildings([[25, 1, 5], [28, 1, 5], [28, 2, 5], [41, 1, 5], [31, 1, 5], [44, 1, 4]]);

        $this->service->updateObjectiveProgress($run);

        $objective->refresh();
        $this->assertSame(29, $objective->current_value);
        $this->assertNull($objective->completed_at);
    }

    public function test_engineering_output_ignores_status_points(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_engineering_output', 30);
        $this->replaceBuildings([[25, 1, 2]]);
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->update(['status_points' => 400]);

        $this->service->updateObjectiveProgress($run);

        $this->assertSame(2, $objective->refresh()->current_value);
    }

    // ── task_expedition_coverage ─────────────────────────────────────────────

    public function test_expedition_coverage_counts_only_successful_hard_missions(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_expedition_coverage', 3);
        $this->insertMission('hard', succeeded: true);
        $this->insertMission('hard', succeeded: true);
        $this->insertMission('normal', succeeded: true);         // too easy
        $this->insertMission('hard', succeeded: false);          // failed roll
        $this->insertMission('hard', succeeded: null, state: 'aborted');
        $this->insertMission('hard', succeeded: null, state: 'active');

        $this->service->updateObjectiveProgress($run);

        $objective->refresh();
        $this->assertSame(2, $objective->current_value);
        $this->assertNull($objective->completed_at);
    }

    public function test_expedition_coverage_completes_at_target(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_expedition_coverage', 10);
        foreach (range(1, 10) as $i) {
            $this->insertMission('hard', succeeded: true);
        }

        $this->service->updateObjectiveProgress($run);

        $objective->refresh();
        $this->assertSame(10, $objective->current_value);
        $this->assertNotNull($objective->completed_at);
    }

    public function test_expedition_coverage_min_difficulty_comes_from_config(): void
    {
        config(['game.run.tasks.task_expedition_coverage.min_difficulty' => 'hard']);
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_expedition_coverage', 10);
        $this->insertMission('normal', succeeded: true);
        $this->insertMission('hard', succeeded: true);

        $this->service->updateObjectiveProgress($run);

        $this->assertSame(1, $objective->refresh()->current_value);
    }

    // ── Thresholds from config (streak / counter tasks) ──────────────────────

    public function test_credit_reserve_threshold_comes_from_config(): void
    {
        config(['game.run.tasks.task_credit_reserve.threshold' => 100]);
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_credit_reserve', 10);
        DB::table('user_resources')->where('user_id', self::USER_ID)->update(['credits' => 100]);

        $this->service->updateObjectiveProgress($run);

        $this->assertSame(1, $objective->refresh()->streak_value, 'credits >= threshold counts');
    }

    public function test_colony_prosperity_band_comes_from_config(): void
    {
        config(['game.run.tasks.task_colony_prosperity.min_band' => 'euphoric']);
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_colony_prosperity', 10, streak: 3);

        $this->setColonyResource(12, 80);
        $this->service->updateObjectiveProgress($run);
        $this->assertSame(4, $objective->refresh()->streak_value, 'trust at the band lower bound extends the streak');

        $this->setColonyResource(12, 79);
        $this->service->updateObjectiveProgress($run);
        $this->assertSame(0, $objective->refresh()->streak_value, 'trust below the band resets the streak');
    }

    // ── Best streak ──────────────────────────────────────────────────────────

    public function test_best_streak_survives_a_streak_reset(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run, 'task_credit_reserve', 10);
        $threshold = (int) config('game.run.tasks.task_credit_reserve.threshold');

        DB::table('user_resources')->where('user_id', self::USER_ID)->update(['credits' => $threshold]);
        foreach (range(1, 5) as $i) {
            $this->service->updateObjectiveProgress($run);
        }
        $this->assertSame(5, $objective->refresh()->best_streak_value);

        DB::table('user_resources')->where('user_id', self::USER_ID)->update(['credits' => $threshold - 1]);
        $this->service->updateObjectiveProgress($run);

        $objective->refresh();
        $this->assertSame(0, $objective->streak_value);
        $this->assertSame(0, $objective->current_value);
        $this->assertSame(5, $objective->best_streak_value, 'the best streak is kept after a reset');

        DB::table('user_resources')->where('user_id', self::USER_ID)->update(['credits' => $threshold]);
        $this->service->updateObjectiveProgress($run);
        $this->assertSame(5, $objective->refresh()->best_streak_value, 'a shorter new streak does not lower the record');
    }

    public function test_best_streak_is_tracked_for_every_streak_task(): void
    {
        $run = $this->makeRun();
        config(['game.run.tasks.task_colony_prosperity.min_band' => 'riot']);
        $this->setColonyResource(12, 50);
        $objective = $this->makeObjective($run, 'task_colony_prosperity', 10, streak: 6);

        $this->service->updateObjectiveProgress($run);

        $this->assertSame(7, $objective->refresh()->best_streak_value);
    }

    // ── Labels: displayed number = effective number ──────────────────────────

    public function test_task_labels_show_the_configured_values(): void
    {
        config([
            'game.run.tasks.task_credit_reserve.threshold' => 4321,
            'game.run.tasks.task_colony_prosperity.min_band' => 'euphoric',
        ]);
        $catalog = app(RunTaskCatalog::class);

        $credit = $catalog->label('task_credit_reserve', 12);
        $this->assertStringContainsString('4.321', $credit);
        $this->assertStringContainsString('12', $credit);

        $this->assertStringContainsString(__('trust.band_euphoric'), $catalog->label('task_colony_prosperity', 9));

        $this->assertStringContainsString('11', $catalog->label('task_senior_advisors', 11));

        $this->assertStringContainsString('30', $catalog->label('task_engineering_output', 30));
        $this->assertStringContainsString(__('missions.difficulty_hard'), $catalog->label('task_expedition_coverage', 10));
    }

    public function test_every_task_label_is_translated_without_leftover_placeholders(): void
    {
        $catalog = app(RunTaskCatalog::class);

        foreach (config('game.run.task_pool') as $taskKey) {
            $label = $catalog->label($taskKey);
            $this->assertNotSame('run.'.$taskKey, $label);
            $this->assertDoesNotMatchRegularExpression('/:[a-z_]+/', $label, "{$taskKey} label has an unfilled placeholder: {$label}");
        }
    }

    public function test_phase_progress_label_uses_the_objectives_target(): void
    {
        $run = $this->makeRun(['phase' => 2]);
        RunObjective::create([
            'run_id' => $run->id,
            'task_key' => 'task_engineering_output',
            'target_value' => 33,
            'current_value' => 12,
            'streak_value' => 0,
            'completed_at' => null,
        ]);

        $progress = app(ColonyService::class)->getPhaseProgress(Colony::findOrFail(self::COLONY_ID));

        $objective = $progress['objectives'][0];
        $this->assertSame(33, $objective['target']);
        $this->assertStringContainsString('33', $objective['label']);
    }

    public function test_first_drawn_objective_is_revealed_from_the_start_the_others_stay_hidden(): void
    {
        // Announced objectives are always visible; keep them out of this draw.
        config(['game.run.task_pool' => array_values(array_filter(
            config('game.run.task_pool'),
            fn (string $key): bool => ! config("game.run.tasks.{$key}.announced", false)
        ))]);
        $run = $this->makeRun(['phase' => 2, 'rng_seed' => 4242, 'current_tick' => 21, 'phase2_start_tick' => 20]);
        $this->service->drawObjectives($run);

        $progress = app(ColonyService::class)->getPhaseProgress(Colony::findOrFail(self::COLONY_ID));

        $this->assertSame(2, $progress['phase']);
        $this->assertCount(3, $progress['objectives']);
        $this->assertTrue($progress['objectives'][0]['revealed']);
        $this->assertNotNull($progress['objectives'][0]['label']);
        $this->assertFalse($progress['objectives'][1]['revealed']);
        $this->assertFalse($progress['objectives'][2]['revealed']);
        $this->assertNull($progress['objectives'][1]['label']);
    }

    public function test_other_objectives_are_revealed_once_progress_is_above_zero(): void
    {
        $run = $this->makeRun(['phase' => 2, 'rng_seed' => 4242, 'current_tick' => 21, 'phase2_start_tick' => 20]);
        $this->service->drawObjectives($run);
        $second = RunObjective::where('run_id', $run->id)->orderBy('id')->skip(1)->first();
        $second->update(['current_value' => 1]);

        $progress = app(ColonyService::class)->getPhaseProgress(Colony::findOrFail(self::COLONY_ID));

        $this->assertTrue($progress['objectives'][1]['revealed']);
        $this->assertFalse($progress['objectives'][2]['revealed']);
    }

    /** Owner 2026-11-30: card 2 opens by Phase-2 Sol 5, card 3 by Sol 12, progress or not. */
    public function test_the_hidden_cards_open_in_the_course_of_phase_two(): void
    {
        config(['game.run.task_pool' => array_values(array_filter(
            config('game.run.task_pool'),
            fn (string $key): bool => ! config("game.run.tasks.{$key}.announced", false)
        ))]);
        $run = $this->makeRun(['phase' => 2, 'rng_seed' => 4242, 'current_tick' => 20, 'phase2_start_tick' => 20]);
        $this->service->drawObjectives($run);

        foreach ([20 => [true, false, false], 24 => [true, false, false], 25 => [true, true, false],
            31 => [true, true, false], 32 => [true, true, true]] as $tick => $expected) {
            $run->update(['current_tick' => $tick]);
            $this->assertSame($expected, $this->revealed(), "Sol {$tick}");
        }
    }

    public function test_an_opened_card_stays_open_after_its_series_breaks(): void
    {
        $run = $this->makeRun(['phase' => 2, 'rng_seed' => 4242, 'current_tick' => 21, 'phase2_start_tick' => 20]);
        $this->service->drawObjectives($run);
        $third = RunObjective::where('run_id', $run->id)->orderBy('id')->skip(2)->first();
        $third->update(['current_value' => 0, 'streak_value' => 0, 'best_streak_value' => 3]);

        $this->assertTrue($this->revealed()[2]);
    }

    /** @return list<bool> */
    private function revealed(): array
    {
        $progress = app(ColonyService::class)->getPhaseProgress(Colony::findOrFail(self::COLONY_ID));

        return array_column($progress['objectives'], 'revealed');
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private function makeRun(array $overrides = []): Run
    {
        DB::table('runs')->where('colony_id', self::COLONY_ID)->where('status', 'active')->update(['status' => 'failed']);

        return Run::create(array_merge([
            'user_id' => self::USER_ID,
            'colony_id' => self::COLONY_ID,
            'current_tick' => 40,
            'status' => 'active',
            'phase' => 2,
            'phase2_start_tick' => 20,
            'started_at' => now()->subHour(),
        ], $overrides));
    }

    private function makeObjective(Run $run, string $taskKey, int $target, int $streak = 0): RunObjective
    {
        return RunObjective::create([
            'run_id' => $run->id,
            'task_key' => $taskKey,
            'target_value' => $target,
            'current_value' => $streak,
            'streak_value' => $streak,
            'completed_at' => null,
        ]);
    }

    /**
     * @param  array<int, array{0:int, 1:int, 2:int}>  $rows  [building_id, instance_id, level]
     */
    private function replaceBuildings(array $rows): void
    {
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->delete();
        foreach ($rows as [$buildingId, $instanceId, $level]) {
            DB::table('colony_buildings')->insert([
                'colony_id' => self::COLONY_ID,
                'building_id' => $buildingId,
                'instance_id' => $instanceId,
                'level' => $level,
                'status_points' => 20,
            ]);
        }
    }

    private function insertMission(string $difficulty, ?bool $succeeded, string $state = 'completed'): void
    {
        DB::table('colony_hangar_missions')->insert([
            'colony_id' => self::COLONY_ID,
            'bay' => 1,
            'ship_id' => self::SHIP_DRONE,
            'destination' => 'mission_courier_run',
            'sol_distance' => 1,
            'difficulty' => $difficulty,
            'dispatch_tick' => 10,
            'recall_tick' => null,
            'state' => $state,
            'succeeded' => $succeeded,
            'created_at' => now(),
        ]);
    }

    private function setColonyResource(int $resourceId, int $amount): void
    {
        DB::table('colony_resources')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'resource_id' => $resourceId],
            ['amount' => $amount]
        );
    }
}
