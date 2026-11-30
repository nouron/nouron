<?php

namespace Tests\Feature\Playtest;

use App\Enums\BuildingId;
use App\Services\NexusImportService;
use App\Services\ResourceFlowService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Playtest\Utility\BotContext;
use Tests\Feature\Playtest\Utility\UtilityFixtures;
use Tests\TestCase;

/**
 * Spec 2026-11-29-vorschuss-tilgen "Bot", 2026-11-30-bot-spielertypen. Naive (aimless):
 * pays when the interval is free and the Credits suffice after shopping. Preparing
 * (default, focus): pay before the Merchant, keep the due amount back from as many Sols
 * ahead as they look (hiring, promoting and ships excepted), pay only if the next upkeep and the
 * Werkstoffe for the delivery due soon stay covered.
 */
class BotStrategyNexusRepaymentTest extends TestCase
{
    use RefreshDatabase;
    use UtilityFixtures;

    private const TASK = 'task_nexus_repayment';

    public function test_every_profile_pays_in_both_engines_rank(): void
    {
        $bot = $this->boot();
        $this->credits($bot, 5000);

        foreach (['aimless', 'default', 'focus'] as $profile) {
            $this->assertNotNull($this->rule($profile, 'repay_nexus_loan')['when']($bot), $profile);
        }
        $names = array_column(BotStrategy::default(BotProfile::named('default')), 'name');
        $rank = fn (string $name): int => array_search($name, $names, true);
        $this->assertGreaterThan($rank('promote_advisor'), $rank('repay_nexus_loan'));
        $this->assertLessThan($rank('buy_merchant_item'), $rank('repay_nexus_loan'));

        $rule = $this->rule('aimless', 'repay_nexus_loan');
        $this->assertTrue($rule['do']($bot, $rule['when']($bot))['ok']);
        $this->assertNull($rule['when']($bot), 'the interval is running');
    }

    public function test_nobody_pays_without_the_credits_or_the_objective(): void
    {
        $bot = $this->boot();
        $this->credits($bot, 999);
        $this->assertNull($this->rule('aimless', 'repay_nexus_loan')['when']($bot));

        $this->credits($bot, 5000);
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();
        $this->assertNull($this->rule('aimless', 'repay_nexus_loan')['when']($bot));
    }

    /** M14: a two-Sol upkeep buffer left rates unpaid; only the screen's upkeep warning counts. */
    public function test_the_skilled_bot_only_waits_when_the_next_upkeep_would_be_uncovered(): void
    {
        config(['game.advisor.upkeep' => [1 => 200, 2 => 200, 3 => 200]]);
        $bot = $this->boot();
        $this->hire($bot);
        $buffer = max(0, -app(ResourceFlowService::class)->creditsFlow($bot->colonyId)['net']);
        $this->assertGreaterThan(0, $buffer, 'fixture: the advisors cost more than the colony earns');
        $this->credits($bot, 1000 + $buffer - 1);

        $this->assertNotNull($this->rule('aimless', 'repay_nexus_loan')['when']($bot));
        $this->assertNull($this->rule('focus', 'repay_nexus_loan')['when']($bot));

        $this->credits($bot, 1000 + $buffer);
        $this->assertNotNull($this->rule('focus', 'repay_nexus_loan')['when']($bot));
        $this->assertNotNull($this->rule('default', 'repay_nexus_loan')['when']($bot));
    }

    public function test_skilled_bot_reserves_the_rate_only_close_to_the_due_date(): void
    {
        $bot = $this->boot();
        $this->rule('focus', 'repay_nexus_loan');
        $this->assertSame(1000, BotStrategy::repaymentReserve($bot), 'the first rate is due at once');

        DB::table('colony_log')->insert([
            'user' => $bot->userId, 'tick' => 20, 'event' => 'colony.nexus_repayment',
            'area' => 'colony', 'parameters' => '', 'created_at' => now(),
        ]);
        $this->assertSame(0, BotStrategy::repaymentReserve($bot), '8 Sols until the next one');

        DB::table('runs')->where('id', $bot->runId)->update(['current_tick' => 21]);
        $this->assertSame(0, BotStrategy::repaymentReserve($bot), '7 Sols left');
        DB::table('runs')->where('id', $bot->runId)->update(['current_tick' => 22]);
        $this->assertGreaterThanOrEqual(1000, BotStrategy::repaymentReserve($bot), '6 Sols left');

        $this->rule('aimless', 'repay_nexus_loan');
        $this->assertSame(0, BotStrategy::repaymentReserve($bot), 'naive: no preparation');
    }

    /** M10, Cantina 16 and Labor 16: a Credit buffer must not block the delivery order. */
    public function test_the_werkstoffe_for_the_delivery_come_before_the_rate(): void
    {
        $bot = $this->boot();
        DB::table('run_objectives')->insert([
            'run_id' => $bot->runId, 'task_key' => 'task_nexus_delivery', 'target_value' => 6,
            'current_value' => 0, 'streak_value' => 0, 'completed_at' => null,
        ]);
        $this->stock($bot, 500, 500, 2);
        $import = app(NexusImportService::class)->totalCost($bot->colonyId, 4, 4);
        // Rate and import together do not fit by one Credit.
        $this->credits($bot, 1000 + $import - 1);

        $this->assertNull($this->rule('focus', 'repay_nexus_loan')['when']($bot));
        $this->assertSame(4, $this->rule('focus', 'import_compounds_for_delivery')['when']($bot));
        $this->assertNotNull($this->rule('aimless', 'repay_nexus_loan')['when']($bot));

        // M14: no fixed Credit floor on top.
        $this->credits($bot, 1000 + $import);
        $this->assertNotNull($this->rule('focus', 'repay_nexus_loan')['when']($bot));
    }

    public function test_the_open_rate_raises_the_credit_demand_of_those_who_prepare_only(): void
    {
        $bot = $this->boot();
        $this->credits($bot, 500);

        $price = function (string $name) use ($bot): float {
            $profile = BotProfile::named($name);
            BotStrategy::default($profile);

            return BotContext::capture($bot, $profile)->price('credits');
        };
        $focusWith = $price('focus');
        $naiveWith = $price('aimless');
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();

        $this->assertGreaterThan($price('focus'), $focusWith);
        $this->assertSame($price('aimless'), $naiveWith);
    }

    /** M14: keeping the rate back before buying ships delayed the first one by about 20 Sols. */
    public function test_ships_are_bought_regardless_of_the_open_rate(): void
    {
        $bot = $this->boot();
        $this->placeAt($bot, BuildingId::Hangar->value, 1);
        $this->credits($bot, (int) config('ships.drone.nexus_cost'));

        foreach (['aimless', 'default', 'focus'] as $profile) {
            $this->assertNotNull($this->rule($profile, 'request_ship')['when']($bot), $profile);
        }
    }

    /** M11: the open runs of the skilled bot spent the money for the rates at the Merchant. */
    public function test_the_skilled_bot_buys_nothing_at_the_merchant_while_the_loan_is_open(): void
    {
        $bot = $this->boot();
        $this->credits($bot, 20000);
        $this->merchantOffer($bot, 400);

        $this->assertNotNull($this->rule('aimless', 'buy_merchant_item')['when']($bot));
        $this->assertNull($this->rule('default', 'buy_merchant_item')['when']($bot));
        $this->assertNull($this->rule('focus', 'buy_merchant_item')['when']($bot));

        DB::table('run_objectives')->where('run_id', $bot->runId)->update(['completed_at' => 19]);
        $this->assertNotNull($this->rule('focus', 'buy_merchant_item')['when']($bot));
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private function boot(): BotSession
    {
        config(['game.bypass.resource_costs' => false, 'game.run.tasks.'.self::TASK.'.rate' => 1000]);
        $bot = BotSession::boot($this, 1);
        DB::table('runs')->where('id', $bot->runId)->update(['phase' => 2, 'phase2_start_tick' => 1, 'current_tick' => 20]);
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();
        DB::table('run_objectives')->insert([
            'run_id' => $bot->runId, 'task_key' => self::TASK, 'target_value' => 8,
            'current_value' => 0, 'streak_value' => 0, 'completed_at' => null,
        ]);
        $this->placeAt($bot, BuildingId::UplinkStation->value, 1);

        return $bot;
    }

    private function rule(string $profile, string $name): array
    {
        foreach (BotStrategy::default(BotProfile::named($profile)) as $rule) {
            if ($rule['name'] === $name) {
                return $rule;
            }
        }

        $this->fail("Rule {$name} not found");
    }

    private function hire(BotSession $bot): void
    {
        $rule = $this->rule('aimless', 'hire_advisor');
        $this->credits($bot, 5000);
        $rule['do']($bot, $rule['when']($bot));
    }

    private function credits(BotSession $bot, int $credits): void
    {
        DB::table('user_resources')->where('user_id', $bot->userId)->update(['credits' => $credits]);
    }

    private function merchantOffer(BotSession $bot, int $cost): void
    {
        DB::table('merchant_visits')->where('colony_id', $bot->colonyId)->delete();
        $visitId = DB::table('merchant_visits')->insertGetId([
            'colony_id' => $bot->colonyId, 'tick_start' => 0, 'tick_end' => 2000000000, 'was_visited' => false,
        ]);
        DB::table('merchant_items')->insert([
            'visit_id' => $visitId, 'item_type' => 'resource', 'label' => 'Organika', 'cost_credits' => $cost,
            'payload' => json_encode(['resource_id' => 5, 'amount' => 10]), 'sold' => false,
        ]);
    }

    private function stock(BotSession $bot, int $regolith, int $organics, int $compounds): void
    {
        foreach ([3 => $regolith, 5 => $organics, 4 => $compounds] as $resourceId => $amount) {
            DB::table('colony_resources')->updateOrInsert(
                ['colony_id' => $bot->colonyId, 'resource_id' => $resourceId],
                ['amount' => $amount]
            );
        }
    }
}
