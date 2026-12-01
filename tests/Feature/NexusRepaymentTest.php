<?php

namespace Tests\Feature;

/**
 * Run objective "Nexus-Darlehen ablösen" (spec docs/superpowers/specs/2026-11-29-vorschuss-tilgen.md):
 * fixed rates, at most one per interval. The first rates clear the start loan, the
 * rest is the Nexus' share. Debt above the planned level is added to the next rate.
 */

use App\Models\Run;
use App\Models\RunObjective;
use App\Models\User;
use App\Services\OnboardingService;
use App\Services\RunProgressService;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class NexusRepaymentTest extends TestCase
{
    use RefreshDatabase;

    private const USER_ID = 3;

    private const COLONY_ID = 1;

    private const UPLINK_ID = 54;

    private const TASK = 'task_nexus_repayment';

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->make(TestSeeder::class)->run();
        config([
            'game.run.start_loan' => 3000,
            'game.run.tasks.'.self::TASK.'.target' => 4,
            'game.run.tasks.'.self::TASK.'.rate' => 1000,
            'game.run.tasks.'.self::TASK.'.interval' => 8,
        ]);
        $this->setUplinkLevel(1);
        $this->setCredits(20000);
    }

    public function test_the_pool_offers_the_repayment_instead_of_the_credit_reserve(): void
    {
        $pool = config('game.run.task_pool');
        $this->assertContains(self::TASK, $pool);
        $this->assertNotContains('task_credit_reserve', $pool);
        // Running games keep their credit reserve objective.
        $this->assertNotNull(config('game.run.tasks.task_credit_reserve'));
    }

    public function test_a_rate_costs_credits_and_lowers_the_debt(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);

        $this->repay()->assertOk()
            ->assertJsonPath('repayment.done', 1)
            ->assertJsonPath('repayment.target', 4)
            ->assertJsonPath('repayment.paid', 1000);

        $this->assertSame(19000, $this->credits());
        $this->assertSame(2000, (int) $run->refresh()->nexus_debt);
        $this->assertSame(1, DB::table('colony_log')->where('event', 'colony.nexus_repayment')->count());
    }

    public function test_debt_above_the_plan_is_added_to_the_next_rate(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);
        $run->update(['nexus_debt' => 3016]);

        $this->repay()->assertOk()->assertJsonPath('repayment.paid', 1016);
        $this->assertSame(2000, (int) $run->refresh()->nexus_debt);

        // A ship on Nexus credit between two rates.
        $run->update(['nexus_debt' => 2500, 'current_tick' => 48]);
        $this->repay()->assertOk()->assertJsonPath('repayment.paid', 1500);
        $this->assertSame(1000, (int) $run->refresh()->nexus_debt);
    }

    public function test_the_loan_comes_first_then_the_share_and_the_debt_stays_at_zero(): void
    {
        config(['game.run.tasks.'.self::TASK.'.rate' => 1200]);
        $run = $this->makeRun();
        $this->makeObjective($run);

        foreach ([[40, 1200, 1800], [48, 1200, 600], [56, 600, 0], [64, 0, 0]] as [$tick, $loanPart, $debtAfter]) {
            $run->update(['current_tick' => $tick]);
            $this->commandCenter()->assertJsonPath('nexusRepayment.loan_part', $loanPart);
            $this->repay()->assertOk()->assertJsonPath('repayment.paid', 1200);
            $this->assertSame($debtAfter, (int) $run->refresh()->nexus_debt);
        }
    }

    public function test_a_rate_never_raises_the_debt(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);
        $run->update(['nexus_debt' => 0]);

        $this->repay()->assertOk()->assertJsonPath('repayment.paid', 1000);

        $this->assertSame(0, (int) $run->refresh()->nexus_debt);
    }

    public function test_too_few_credits_change_nothing(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);
        $run->update(['nexus_debt' => 3001]);
        $this->setCredits(1000);

        $this->repay()->assertStatus(422)->assertJsonPath('error', 'repayment_no_credits');

        $this->assertSame(1000, $this->credits());
        $this->assertSame(3001, (int) $run->refresh()->nexus_debt);
        $this->assertSame(0, DB::table('colony_log')->where('event', 'colony.nexus_repayment')->count());
    }

    public function test_the_next_rate_waits_for_the_interval(): void
    {
        $run = $this->makeRun();
        $this->makeObjective($run);
        $this->repay()->assertOk();

        $run->update(['current_tick' => 47]);
        $this->repay()->assertStatus(422)->assertJsonPath('error', 'repayment_too_early');

        $run->update(['current_tick' => 48]);
        $this->repay()->assertOk()->assertJsonPath('repayment.done', 2);
    }

    public function test_it_needs_the_drawn_and_open_objective(): void
    {
        $run = $this->makeRun();

        $this->repay()->assertStatus(422)->assertJsonPath('error', 'repayment_not_active');

        $this->makeObjective($run)->update(['completed_at' => 30]);
        $this->repay()->assertStatus(422)->assertJsonPath('error', 'repayment_not_active');

        $this->assertSame(20000, $this->credits());
    }

    public function test_it_needs_the_uplink_station(): void
    {
        $this->makeObjective($this->makeRun());
        $this->setUplinkLevel(0);

        $this->repay()->assertStatus(422)->assertJsonPath('error', 'uplink_required');
    }

    public function test_the_objective_completes_with_the_last_rate_and_ignores_earlier_runs(): void
    {
        $run = $this->makeRun();
        $objective = $this->makeObjective($run);
        DB::table('colony_log')->insert([
            'user' => self::USER_ID, 'tick' => 39, 'event' => 'colony.nexus_repayment',
            'area' => 'colony', 'parameters' => '', 'created_at' => now()->subDay(),
        ]);
        $progress = $this->app->make(RunProgressService::class);

        foreach ([40, 48, 56] as $tick) {
            $run->update(['current_tick' => $tick]);
            $this->repay()->assertOk();
        }
        $progress->updateObjectiveProgress($run);
        $this->assertSame(3, (int) $objective->refresh()->current_value);
        $this->assertNull($objective->completed_at);

        $run->update(['current_tick' => 64]);
        $this->repay()->assertOk();
        $this->repay()->assertStatus(422)->assertJsonPath('error', 'repayment_not_active');
        $progress->updateObjectiveProgress($run);

        $this->assertSame(64, (int) $objective->refresh()->completed_at);
    }

    public function test_command_center_shows_the_rate_only_while_it_is_open(): void
    {
        $run = $this->makeRun();
        $this->commandCenter()->assertJsonPath('nexusRepayment', null);

        $this->makeObjective($run);
        $run->update(['nexus_debt' => 3016]);
        $this->commandCenter()
            ->assertJsonPath('nexusRepayment.done', 0)
            ->assertJsonPath('nexusRepayment.target', 4)
            ->assertJsonPath('nexusRepayment.ready', true)
            ->assertJsonPath('nexusRepayment.due', 1016)
            ->assertJsonPath('nexusRepayment.arrears', 16)
            ->assertJsonPath('nexusRepayment.loan_part', 1000)
            ->assertJsonPath('nexusRepayment.debt', 3016)
            ->assertJsonPath('nexusRepayment.credits', 20000);

        $this->repay()->assertOk();
        $sol = $this->commandCenter()->json('currentSol');
        $this->commandCenter()
            ->assertJsonPath('nexusRepayment.ready', false)
            ->assertJsonPath('nexusRepayment.next_sol', $sol + 8);
    }

    /** Owner 2026-11-29: paying may lead to upkeep debt; the card warns. */
    public function test_it_warns_when_the_rest_and_the_next_income_do_not_cover_the_upkeep(): void
    {
        $this->makeObjective($this->makeRun());
        config(['game.credits.nexus_subsidy' => 0, 'game.credits.relay_bonus_per_uplink_level' => 0,
            'game.advisor.upkeep' => [1 => 10, 2 => 10, 3 => 10]]);
        $upkeep = 10 * DB::table('advisors')->where('colony_id', self::COLONY_ID)->count();
        $this->assertGreaterThan(0, $upkeep, 'test data needs an advisor');

        $this->setCredits(1000 + $upkeep - 1);
        $this->commandCenter()->assertJsonPath('nexusRepayment.upkeep_risk', true);

        $this->setCredits(1000 + $upkeep);
        $this->commandCenter()->assertJsonPath('nexusRepayment.upkeep_risk', false);

        $this->setCredits(1000);
        $this->repay()->assertOk();
    }

    public function test_a_new_run_starts_with_the_configured_loan_as_credits_and_debt(): void
    {
        config(['game.run.start_loan' => 2000]);
        DB::table('runs')->where('user_id', self::USER_ID)->delete();

        $this->app->make(OnboardingService::class)->resetColonyToSol1(self::USER_ID, self::COLONY_ID, 1);

        $this->assertSame(2000, $this->credits());
        $this->assertSame(2000, (int) Run::where('user_id', self::USER_ID)->latest('id')->value('nexus_debt'));
    }

    private function repay(): TestResponse
    {
        return $this->actingAs(User::where('user_id', self::USER_ID)->firstOrFail())
            ->postJson(route('colony.nexus.repay'));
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
            'nexus_debt' => 3000,
            'started_at' => now()->subHour(),
        ]);
    }

    private function makeObjective(Run $run): RunObjective
    {
        return RunObjective::create([
            'run_id' => $run->id, 'task_key' => self::TASK, 'target_value' => 4,
            'current_value' => 0, 'streak_value' => 0, 'best_streak_value' => 0,
        ]);
    }

    private function setUplinkLevel(int $level): void
    {
        DB::table('colony_buildings')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'building_id' => self::UPLINK_ID, 'instance_id' => 1],
            ['level' => $level, 'status_points' => 20, 'ap_spend' => 0, 'tile_x' => 2, 'tile_y' => 0]
        );
    }

    private function setCredits(int $credits): void
    {
        DB::table('user_resources')->updateOrInsert(['user_id' => self::USER_ID], ['credits' => $credits]);
    }

    private function credits(): int
    {
        return (int) DB::table('user_resources')->where('user_id', self::USER_ID)->value('credits');
    }
}
