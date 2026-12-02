<?php

namespace Tests\Feature\Playtest;

use App\Services\TickService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Druckkonzept Teil B, Bot: a storm front is answered by securing buildings. The beginner
 * reacts only on the last Sol before the storm, the run 3/4 and the targeted player at once.
 */
class BotStrategyStormFrontTest extends TestCase
{
    use RefreshDatabase;

    private const FRONT_TICK = 20;

    private function boot(int $nowTick): BotSession
    {
        config(['game.encounter.storm.warning_sols' => 2]);
        $bot = BotSession::boot($this, 1);
        DB::table('colony_log')->insert([
            'user' => $bot->userId, 'tick' => self::FRONT_TICK, 'event' => 'encounter.storm_warning', 'area' => 'encounter',
            'parameters' => json_encode(['colony_id' => $bot->colonyId]), 'is_read' => 0, 'created_at' => now(),
        ]);
        app(TickService::class)->setTickCount($nowTick);

        return $bot;
    }

    private function rule(string $profile): array
    {
        foreach (BotStrategy::default(BotProfile::named($profile)) as $rule) {
            if ($rule['name'] === 'secure_storm_front') {
                return $rule;
            }
        }
        $this->fail('Rule secure_storm_front not found');
    }

    public function test_nobody_secures_without_a_front(): void
    {
        $bot = $this->boot(self::FRONT_TICK + 5);

        foreach (['aimless', 'default', 'focus'] as $profile) {
            $this->assertNull($this->rule($profile)['when']($bot), $profile);
        }
    }

    public function test_the_prepared_profiles_secure_at_once_the_beginner_on_the_last_sol(): void
    {
        $bot = $this->boot(self::FRONT_TICK);   // two Sols left

        $this->assertNull($this->rule('aimless')['when']($bot));
        foreach (['default', 'focus'] as $profile) {
            $this->assertNotNull($this->rule($profile)['when']($bot), $profile);
        }

        app(TickService::class)->setTickCount(self::FRONT_TICK + 1);   // last Sol
        $this->assertNotNull($this->rule('aimless')['when']($bot));
    }

    public function test_the_rule_secures_the_highest_building_and_stops_at_the_cap(): void
    {
        $bot = $this->boot(self::FRONT_TICK);
        config(['game.encounter.secure.cap_per_sol' => 1]);
        $rule = $this->rule('default');

        $res = $rule['do']($bot, $rule['when']($bot));

        $this->assertTrue($res['ok'], json_encode($res));
        $this->assertNull($rule['when']($bot), 'the cap for this Sol is used up');
    }

    public function test_the_rule_secures_the_building_closest_to_losing_a_level(): void
    {
        $bot = $this->boot(self::FRONT_TICK);
        DB::table('colony_buildings')->where('colony_id', $bot->colonyId)->where('level', '>', 0)->update(['status_points' => 20]);
        DB::table('colony_buildings')->where('colony_id', $bot->colonyId)->where('building_id', 28)->where('instance_id', 1)
            ->update(['level' => 1, 'status_points' => 3]);
        $rule = $this->rule('default');

        $row = $rule['when']($bot);

        $this->assertSame(28, (int) $row->building_id, 'the worst-condition building comes first');
    }
}
