<?php

namespace Tests\Feature\Playtest;

use App\Enums\BuildingId;
use App\Services\CantinaPresenceService;
use App\Services\PathDepthService;
use App\Services\ResourcesService;
use App\Services\TickService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Feature\Playtest\Utility\BotContext;
use Tests\Feature\Playtest\Utility\Sources\ResearchSource;
use Tests\Feature\Playtest\Utility\UtilityFixtures;
use Tests\Feature\Playtest\Utility\Valuers;
use Tests\TestCase;

/**
 * Spec 2026-11-30-bot-spielertypen: beginner (aimless), run 3/4 player (default) and
 * targeted player (focus) look 1 / 3 / 6 Sols ahead, see only revealed objective cards
 * and all do the obvious thing for them; only those looking ahead prepare.
 */
class BotPlayerTypesTest extends TestCase
{
    use RefreshDatabase;
    use UtilityFixtures;

    public function test_each_profile_has_its_planning_horizon_also_as_the_batch_builds_it(): void
    {
        foreach (['aimless' => 1, 'default' => 3, 'focus' => 6, 'thrifty' => 1, 'eager' => 6, 'lean-explore' => 3] as $name => $horizon) {
            $profile = BotProfile::named($name)->withOpening('hangar')->withEngine('utility');
            $this->assertSame($horizon, $profile->horizon, $name);
            $this->assertSame($horizon > 1, $profile->prepares(), $name);
        }
    }

    public function test_only_revealed_objective_cards_count_in_both_engines(): void
    {
        $bot = $this->boot();
        DB::table('runs')->where('id', $bot->runId)->update(['phase2_start_tick' => 20]);
        // First card is open from the start; the second shows up with its first progress.
        $this->draw($bot, 'task_engineering_output', 'task_expedition_coverage');
        $profile = BotProfile::named('focus');
        BotStrategy::default($profile);

        $this->assertTrue(BotStrategy::hasActiveObjective($bot, 'task_engineering_output'));
        $this->assertFalse(BotStrategy::hasActiveObjective($bot, 'task_expedition_coverage'));
        $this->assertSame(['task_engineering_output'], array_keys(BotContext::capture($bot, $profile)->objectives));

        DB::table('run_objectives')->where('run_id', $bot->runId)->where('task_key', 'task_expedition_coverage')->update(['current_value' => 1]);

        $this->assertTrue(BotStrategy::hasActiveObjective($bot, 'task_expedition_coverage'));
        $this->assertArrayHasKey('task_expedition_coverage', BotContext::capture($bot, $profile)->objectives);
    }

    public function test_announced_cards_are_visible_from_the_start(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_engineering_output', 'task_nexus_repayment');

        $this->assertTrue(BotStrategy::hasActiveObjective($bot, 'task_nexus_repayment'));
    }

    public function test_every_profile_does_the_obvious_thing_for_its_cards_on_every_sol(): void
    {
        foreach (['aimless', 'default', 'focus'] as $name) {
            $names = array_column(BotStrategy::default(BotProfile::named($name)), 'name');
            foreach (['focus_expedition_mission', 'focus_mission_variety', 'focus_cantina_circle', 'focus_trust_building'] as $rule) {
                $this->assertContains($rule, $names, "{$name} {$rule}");
            }
        }

        $bot = $this->boot();
        $this->draw($bot, 'task_colony_prosperity');
        $this->setCc($bot, 5);
        $this->placeAt($bot, BuildingId::Housing->value, 3);
        $this->setResource($bot, 3, 500);
        $this->setResource($bot, 4, 200);
        foreach (['aimless', 'default'] as $name) {
            foreach (range(1, 4) as $sol) {
                $bot->sol = $sol;
                $this->assertNotEmpty($this->rule($name, 'focus_trust_building')['when']($bot), "{$name} Sol {$sol}");
            }
        }
    }

    public function test_the_beginner_does_not_reach_for_the_corvette(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_expedition_coverage');
        $this->placeAt($bot, BuildingId::Hangar->value, 3);
        $wants = new \ReflectionMethod(BotStrategy::class, 'wantsCorvette');

        BotStrategy::default(BotProfile::named('aimless'));
        $this->assertFalse($wants->invoke(null, $bot));
        BotStrategy::default(BotProfile::named('default'));
        $this->assertTrue($wants->invoke(null, $bot));
    }

    public function test_only_those_who_prepare_talk_to_the_closest_figure_first(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_cantina_circle');
        $this->placeAt($bot, BuildingId::Bar->value, 3);
        $this->giveAp($bot, 6);
        config(['game.bar.guests_per_sol' => ['min' => 3, 'max' => 3]]);
        // A concern seats its character in the cantina.
        $tick = app(TickService::class)->getTickCount();
        $guest = (string) collect(array_keys(config('characters')))->first(fn (string $slug): bool => $slug !== 'bartender');
        DB::table('bar_concerns')->insert(['colony_id' => $bot->colonyId, 'character_slug' => $guest, 'created_tick' => $tick, 'expires_tick' => $tick + 3]);
        $present = app(CantinaPresenceService::class)->presentCharacters($bot->colonyId, app(TickService::class)->getTickCount());
        $this->assertGreaterThan(1, count($present), 'fixture needs two figures in the cantina');
        DB::table('colony_path_levels')->updateOrInsert(
            ['colony_id' => $bot->colonyId, 'kind' => PathDepthService::KIND_CHARACTER, 'entity_key' => $present[1]],
            ['level' => 2]
        );

        $this->assertSame($present[0], $this->rule('aimless', 'focus_cantina_circle')['when']($bot)['slug']);
        $this->assertSame($present[1], $this->rule('focus', 'focus_cantina_circle')['when']($bot)['slug']);
    }

    public function test_a_breadth_card_does_not_make_the_excluded_knowledge_worth_researching(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_research_breadth');
        $this->placeAt($bot, BuildingId::Sciencelab->value, 3);
        $this->placeAt($bot, BuildingId::Bar->value, 1); // trade needs the Cantina
        $this->giveAp($bot, 2);
        // Nothing clears the density threshold, so only the card keeps knowledge on offer.
        $ctx = BotContext::capture($bot, BotProfile::named('aimless'), withGoal: true);
        $ids = array_map(fn ($c): int => (int) substr($c->key, strlen('research:')), (new ResearchSource(19))->candidates($bot, $this->withDensity($ctx, 1000.0)));

        $this->assertNotEmpty($ids);
        foreach ((array) config('game.run.tasks.task_research_breadth.excluded') as $excluded) {
            $this->assertNotContains((int) config("knowledge.{$excluded}.id"), $ids, $excluded);
        }
    }

    public function test_without_a_trade_card_every_profile_buys_every_affordable_offer_in_offer_order(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_engineering_output');
        $this->setCredits($bot, 20000);
        [$first, $second] = $this->merchantVisit($bot, [500, 400]);

        foreach (['aimless', 'default', 'focus'] as $name) {
            $this->assertSame($first, $this->rule($name, 'buy_merchant_item')['when']($bot), $name);
        }
        DB::table('merchant_items')->where('id', $first)->update(['sold' => true]);
        foreach (['aimless', 'default', 'focus'] as $name) {
            $this->assertSame($second, $this->rule($name, 'buy_merchant_item')['when']($bot), $name);
        }
    }

    public function test_with_a_trade_card_everyone_buys_on_but_only_those_who_prepare_start_with_the_cheapest(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_trade_volume');
        $this->setCredits($bot, 20000);
        [$first, $cheap] = $this->merchantVisit($bot, [500, 400, 600]);

        $this->assertSame($first, $this->rule('aimless', 'buy_merchant_item')['when']($bot));
        $this->assertSame($cheap, $this->rule('default', 'buy_merchant_item')['when']($bot));
        DB::table('merchant_items')->where('id', $cheap)->update(['sold' => true]);
        $this->assertNotNull($this->rule('aimless', 'buy_merchant_item')['when']($bot));
    }

    public function test_optional_purchases_leave_the_upkeep_of_the_sols_looked_ahead(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_engineering_output');
        config(['game.credits.nexus_subsidy' => 0, 'game.credits.relay_bonus_per_uplink_level' => 0,
            'game.advisor.upkeep' => [1 => 50, 2 => 50, 3 => 50]]);
        DB::table('advisors')->where('colony_id', $bot->colonyId)->delete();
        DB::table('advisors')->insert(['user_id' => $bot->userId, 'colony_id' => $bot->colonyId, 'personell_id' => 35, 'rank' => 1]);
        $this->merchantVisit($bot, [400]);
        $this->setCredits($bot, 400 + 99);

        $this->assertNotNull($this->rule('aimless', 'buy_merchant_item')['when']($bot), 'one Sol ahead: today');
        $this->assertNull($this->rule('default', 'buy_merchant_item')['when']($bot), 'two further Sols of upkeep: 100');
        $this->setCredits($bot, 400 + 100);
        $this->assertNotNull($this->rule('default', 'buy_merchant_item')['when']($bot));
        $this->assertNull($this->rule('focus', 'buy_merchant_item')['when']($bot), 'five further Sols: 250');
    }

    public function test_an_open_loan_stops_shopping_of_those_who_prepare_except_trust_for_a_prosperity_card(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_nexus_repayment', 'task_colony_prosperity');
        $this->setCredits($bot, 20000);
        [$plain] = $this->merchantVisit($bot, [400]);

        $this->assertSame($plain, $this->rule('aimless', 'buy_merchant_item')['when']($bot));
        foreach (['default', 'focus'] as $name) {
            $this->assertNull($this->rule($name, 'buy_merchant_item')['when']($bot), $name);
        }

        [, $trust] = $this->merchantVisit($bot, [400, 600], ['resource', 'trust_boost']);
        $this->assertSame($trust, $this->rule('focus', 'buy_merchant_item')['when']($bot));
        $this->setCredits($bot, 600 + 999);
        $this->assertNull($this->rule('focus', 'buy_merchant_item')['when']($bot), 'the due rate stays');
    }

    public function test_the_beginner_pays_the_rate_after_shopping_the_others_before(): void
    {
        $rank = function (string $profile, string $rule): int {
            return (int) array_search($rule, array_column(BotStrategy::default(BotProfile::named($profile)), 'name'), true);
        };

        $this->assertGreaterThan($rank('aimless', 'buy_merchant_item'), $rank('aimless', 'repay_nexus_loan'));
        foreach (['default', 'focus'] as $name) {
            $this->assertLessThan($rank($name, 'buy_merchant_item'), $rank($name, 'repay_nexus_loan'), $name);
        }
    }

    public function test_the_rate_is_held_back_from_as_many_sols_ahead_as_the_profile_looks(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_nexus_repayment');
        DB::table('colony_log')->insert([
            'user' => $bot->userId, 'tick' => 20, 'event' => 'colony.nexus_repayment',
            'area' => 'colony', 'parameters' => '', 'created_at' => now(),
        ]);
        $reserve = function (string $profile, int $solsLeft) use ($bot): int {
            DB::table('runs')->where('id', $bot->runId)->update(['current_tick' => 28 - $solsLeft]);
            BotStrategy::default(BotProfile::named($profile));

            return BotStrategy::repaymentReserve($bot);
        };

        $this->assertSame(0, $reserve('aimless', 1));
        $this->assertSame(0, $reserve('default', 4));
        $this->assertGreaterThan(0, $reserve('default', 3));
        $this->assertSame(0, $reserve('focus', 7));
        $this->assertGreaterThan(0, $reserve('focus', 6));
    }

    public function test_the_agrardom_is_extended_earlier_by_those_who_look_further(): void
    {
        $bot = $this->boot();
        $this->setCc($bot, 3);
        $this->placeAt($bot, BuildingId::BioFacility->value, 1);
        $this->giveAp($bot, 2);
        $this->setResource($bot, 3, 500);
        $need = app(ResourcesService::class)->foodNeed($bot->colonyId);
        // A harvest of half the need: the stock covers exactly one Sol's gap.
        config(['game.production_curve.41.5' => [1 => intdiv($need, 2), 2 => $need]]);
        $this->setResource($bot, 5, $need - intdiv($need, 2));
        $this->setSupply($bot, 200);

        $this->assertNull($this->rule('aimless', 'feed_colony')['when']($bot), 'next Sol is covered');
        $this->assertNotNull($this->rule('default', 'feed_colony')['when']($bot), 'three Sols are not');
    }

    /** @return array<string, array{0: string, 1: int}> */
    public static function targetMissions(): array
    {
        return ['knowledge target' => ['mission_data_sweep', 'drone'], 'ruin tile' => ['mission_ruin_expedition', 'freighter']];
    }

    #[DataProvider('targetMissions')]
    public function test_a_new_mission_kind_may_be_one_with_a_target(string $missionKey, string $shipKey): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_mission_variety');
        $this->placeAt($bot, BuildingId::Hangar->value, 3);
        $this->setKnowledge($bot, (int) config('knowledge.cartography.id'), 1);
        $this->setResource($bot, 5, 200);
        $this->giveAp($bot, 4);
        DB::table('colony_ships')->where('colony_id', $bot->colonyId)->delete();
        DB::table('colony_ships')->insert([
            'colony_id' => $bot->colonyId, 'ship_id' => (int) config("ships.{$shipKey}.id"), 'level' => 1,
            'status_points' => 20, 'ap_spend' => 0, 'bay' => 1, 'ship_state' => 'docked',
        ]);
        $this->makeFind($bot, 'event_ruin');
        // Every other kind has already been flown.
        foreach (array_diff(array_keys(config('missions.catalog')), [$missionKey]) as $done) {
            DB::table('colony_hangar_missions')->insert([
                'colony_id' => $bot->colonyId, 'destination' => $done, 'state' => 'completed', 'succeeded' => 1,
                'difficulty' => 'normal', 'bay' => 1, 'ship_id' => (int) config("ships.{$shipKey}.id"), 'sol_distance' => 1, 'dispatch_tick' => 1,
            ]);
        }

        $rule = $this->rule('aimless', 'focus_mission_variety');
        $candidate = $rule['when']($bot);
        $this->assertSame($missionKey, $candidate['mission_key'] ?? null);

        $result = $rule['do']($bot, $candidate);
        $this->assertTrue($result['ok'], json_encode($result['body']));
    }

    public function test_only_the_run_three_player_prepares_a_single_card(): void
    {
        foreach (['aimless' => false, 'default' => true, 'focus' => false, 'eager' => false, 'lean-explore' => true] as $name => $one) {
            $this->assertSame($one, BotProfile::named($name)->withOpening('hangar')->withEngine('utility')->oneCard, $name);
        }
    }

    /** Owner 2026-11-30: the run 3/4 player has one goal in mind — the first drawn card [A]. */
    public function test_the_run_three_player_prepares_the_first_card_only(): void
    {
        $wants = new \ReflectionMethod(BotStrategy::class, 'wantsCorvette');
        foreach ([true, false] as $loanFirst) {
            $bot = $this->boot();
            $this->placeAt($bot, BuildingId::Hangar->value, 3);
            $cards = ['task_nexus_repayment', 'task_expedition_coverage'];
            $this->draw($bot, ...($loanFirst ? $cards : array_reverse($cards)));
            DB::table('run_objectives')->where('run_id', $bot->runId)->update(['current_value' => 1]);

            BotStrategy::default(BotProfile::named('default'));
            $this->assertSame($loanFirst, BotStrategy::repaymentReserve($bot, always: true) > 0);
            $this->assertSame(! $loanFirst, $wants->invoke(null, $bot));

            BotStrategy::default(BotProfile::named('focus'));
            $this->assertGreaterThan(0, BotStrategy::repaymentReserve($bot, always: true), 'focus prepares every card');
            $this->assertTrue($wants->invoke(null, $bot));
        }
    }

    public function test_only_the_prepared_card_gets_the_objective_weight_the_others_stay_visible(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_engineering_output', 'task_research_lead');
        DB::table('run_objectives')->where('run_id', $bot->runId)->update(['current_value' => 1]);

        $default = BotContext::capture($bot, BotProfile::named('default'));
        $this->assertSame(['task_engineering_output'], array_keys($default->weighted()));
        $this->assertCount(2, $default->objectives, 'the obvious thing still follows every card');
        $this->assertCount(2, BotContext::capture($bot, BotProfile::named('focus'))->weighted());

        $research = Valuers::research($bot, $default, 90, 0, 0);
        $this->assertArrayNotHasKey('objective', $research->terms);
        $this->assertArrayHasKey('objective', Valuers::research($bot, BotContext::capture($bot, BotProfile::named('focus')), 90, 0, 0)->terms);

        // Once the prepared card is done, no other one takes its place [A].
        DB::table('run_objectives')->where('run_id', $bot->runId)->where('task_key', 'task_engineering_output')->update(['completed_at' => 15]);
        $this->assertSame([], BotContext::capture($bot, BotProfile::named('default'))->weighted());
    }

    public function test_the_extra_levelup_for_engineering_needs_it_to_be_the_prepared_card(): void
    {
        $bot = $this->boot();
        $this->draw($bot, 'task_cantina_circle', 'task_engineering_output');
        DB::table('run_objectives')->where('run_id', $bot->runId)->update(['current_value' => 1]);
        $this->setCc($bot, 5);
        $this->placeAt($bot, BuildingId::Housing->value, 3);
        $this->placeAt($bot, BuildingId::Sciencelab->value, 1);
        $this->setSupply($bot, 200);
        $this->setResource($bot, 3, 500);
        $this->giveAp($bot, 4);

        $this->assertNotEmpty($this->rule('focus', 'focus_engineering_levelup')['when']($bot));
        $this->assertEmpty($this->rule('default', 'focus_engineering_levelup')['when']($bot));
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private function boot(): BotSession
    {
        config(['game.bypass.resource_costs' => false]);
        $bot = BotSession::boot($this, 1);
        DB::table('runs')->where('id', $bot->runId)->update(['phase' => 2, 'phase2_start_tick' => 1, 'current_tick' => 20]);
        DB::table('run_objectives')->where('run_id', $bot->runId)->delete();

        return $bot;
    }

    /**
     * @param  list<int>  $costs
     * @param  list<string>  $types
     * @return list<int> item ids in offer order
     */
    private function merchantVisit(BotSession $bot, array $costs, array $types = []): array
    {
        DB::table('merchant_visits')->where('colony_id', $bot->colonyId)->delete();
        $visitId = DB::table('merchant_visits')->insertGetId([
            'colony_id' => $bot->colonyId, 'tick_start' => 0, 'tick_end' => 2000000000, 'was_visited' => false,
        ]);

        return array_map(fn (int $cost, int $i): int => (int) DB::table('merchant_items')->insertGetId([
            'visit_id' => $visitId, 'item_type' => $types[$i] ?? 'resource', 'label' => 'x', 'cost_credits' => $cost,
            'payload' => json_encode(['resource_id' => 5, 'amount' => 10]), 'sold' => false,
        ]), $costs, array_keys($costs));
    }

    private function withDensity(BotContext $ctx, float $density): BotContext
    {
        $values = get_object_vars($ctx);
        unset($values['goal']);
        $values['weights']['research_min_density'] = $density;

        return new BotContext(...$values);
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

    private function draw(BotSession $bot, string ...$taskKeys): void
    {
        foreach ($taskKeys as $taskKey) {
            DB::table('run_objectives')->insert([
                'run_id' => $bot->runId, 'task_key' => $taskKey,
                'target_value' => (int) config("game.run.tasks.{$taskKey}.target"),
                'current_value' => 0, 'streak_value' => 0, 'completed_at' => null,
            ]);
        }
    }
}
