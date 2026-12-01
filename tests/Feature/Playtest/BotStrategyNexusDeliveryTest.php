<?php

namespace Tests\Feature\Playtest;

use App\Enums\BuildingId;
use App\Services\NexusImportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Playtest\Utility\BotContext;
use Tests\Feature\Playtest\Utility\Sources\UpgradeSource;
use Tests\Feature\Playtest\Utility\UtilityFixtures;
use Tests\TestCase;

/**
 * Spec 2026-11-28-lieferauftrag "Bot", 2026-11-30-bot-spielertypen. Naive (aimless):
 * ships as soon as the interval is free and the packet is in stock, no preparation.
 * Preparing (default, focus): keeps Regolith and Werkstoffe back from as many Sols
 * before the due date as the profile looks ahead (3 / 6), buys missing
 * Werkstoffe, and ships only when food for two Sols remains.
 */
class BotStrategyNexusDeliveryTest extends TestCase
{
    use RefreshDatabase;
    use UtilityFixtures;

    private const TASK = 'task_nexus_delivery';

    public function test_every_profile_ships_a_complete_packet(): void
    {
        $bot = $this->boot();
        $this->stock($bot, 500, 500, 50);

        foreach (['aimless', 'default', 'focus'] as $profile) {
            $this->assertNotNull($this->rule($profile, 'deliver_nexus_order')['when']($bot), $profile);
        }
        $rule = $this->rule('aimless', 'deliver_nexus_order');
        $this->assertTrue($rule['do']($bot, $rule['when']($bot))['ok']);
        $this->assertNull($rule['when']($bot), 'the interval is running');
    }

    public function test_nobody_ships_with_goods_missing_or_without_the_objective(): void
    {
        $bot = $this->boot();
        $this->stock($bot, 500, 500, 5);
        $this->assertNull($this->rule('aimless', 'deliver_nexus_order')['when']($bot));

        $this->stock($bot, 500, 500, 50);
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();
        $this->assertNull($this->rule('aimless', 'deliver_nexus_order')['when']($bot));
    }

    public function test_only_the_skilled_bot_refuses_a_delivery_that_starves_the_colony(): void
    {
        $bot = $this->boot();
        // Exactly the packet's Organika: nothing left for the next two Sols.
        $this->stock($bot, 500, 40, 50);

        $this->assertNotNull($this->rule('aimless', 'deliver_nexus_order')['when']($bot));
        $this->assertNull($this->rule('focus', 'deliver_nexus_order')['when']($bot));
    }

    public function test_skilled_bot_reserves_goods_only_close_to_the_due_date(): void
    {
        $bot = $this->boot();
        $this->rule('focus', 'deliver_nexus_order');

        $this->assertSame(60, BotStrategy::deliveryReserve($bot, 3), 'the first packet is due at once');
        $this->assertSame(6, BotStrategy::deliveryReserve($bot, 4));

        $this->logDelivery($bot, tickOffset: 0);
        $this->assertSame(0, BotStrategy::deliveryReserve($bot, 3), '12 Sols until the next one');

        $this->advanceRun($bot, 5);
        $this->assertSame(0, BotStrategy::deliveryReserve($bot, 3), '7 Sols left');
        $this->advanceRun($bot, 1);
        $this->assertSame(60, BotStrategy::deliveryReserve($bot, 3), '6 Sols left');

        $this->rule('aimless', 'deliver_nexus_order');
        $this->assertSame(0, BotStrategy::deliveryReserve($bot, 3), 'naive: no preparation');
    }

    public function test_level_ups_keep_the_reserved_regolith(): void
    {
        $bot = $this->boot();
        $this->setCc($bot, 3);
        $this->placeAt($bot, BuildingId::Sciencelab->value, 1);
        $this->giveAp($bot, 4);
        $this->stock($bot, 60, 500, 50);

        foreach (['aimless' => false, 'focus' => true] as $name => $keeps) {
            $profile = BotProfile::named($name);
            BotStrategy::default($profile);
            $candidates = (new UpgradeSource(0))->candidates($bot, BotContext::capture($bot, $profile));
            $spending = array_filter($candidates, fn ($c): bool => $c->regolithCost > 0);

            $this->assertSame($keeps, $spending === [], $name);
        }
    }

    public function test_skilled_bot_buys_the_missing_werkstoffe(): void
    {
        $bot = $this->boot();
        $this->stock($bot, 500, 500, 2);
        DB::table('user_resources')->where('user_id', $bot->userId)->update(['credits' => 8000]);

        $rule = $this->rule('focus', 'import_compounds_for_delivery');
        $this->assertSame(4, $rule['when']($bot));
        $this->assertTrue($rule['do']($bot, 4)['ok']);
        $this->assertNull($rule['when']($bot), 'packet complete');

        $this->stock($bot, 500, 500, 2);
        $this->assertNull($this->rule('aimless', 'import_compounds_for_delivery')['when']($bot));

        $cost = app(NexusImportService::class)->totalCost($bot->colonyId, 4, 4);
        DB::table('user_resources')->where('user_id', $bot->userId)->update(['credits' => $cost - 1]);
        $this->assertNull($this->rule('focus', 'import_compounds_for_delivery')['when']($bot), 'cannot pay');
        DB::table('user_resources')->where('user_id', $bot->userId)->update(['credits' => $cost]);
        $this->assertSame(4, $this->rule('focus', 'import_compounds_for_delivery')['when']($bot), 'no fixed floor');
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private function boot(): BotSession
    {
        config(['game.bypass.resource_costs' => false]);
        $bot = BotSession::boot($this, 1);
        DB::table('runs')->where('id', $bot->runId)->update(['phase' => 2, 'phase2_start_tick' => 1, 'current_tick' => 20]);
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();
        DB::table('run_objectives')->insert([
            'run_id' => $bot->runId, 'task_key' => self::TASK, 'target_value' => 6,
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

    private function stock(BotSession $bot, int $regolith, int $organics, int $compounds): void
    {
        foreach ([3 => $regolith, 5 => $organics, 4 => $compounds] as $resourceId => $amount) {
            DB::table('colony_resources')->updateOrInsert(
                ['colony_id' => $bot->colonyId, 'resource_id' => $resourceId],
                ['amount' => $amount]
            );
        }
    }

    private function logDelivery(BotSession $bot, int $tickOffset): void
    {
        $run = DB::table('runs')->where('id', $bot->runId)->first();
        DB::table('colony_log')->insert([
            'user' => $bot->userId, 'tick' => $run->current_tick + $tickOffset, 'event' => 'colony.nexus_delivery',
            'area' => 'colony', 'parameters' => '', 'created_at' => now(),
        ]);
    }

    private function advanceRun(BotSession $bot, int $sols): void
    {
        DB::table('runs')->where('id', $bot->runId)->increment('current_tick', $sols);
    }
}
