<?php

namespace Tests\Feature\GameTick;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\TickService;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Sturmfront (Druckkonzept Teil B, Stufe 1): a storm warning gives `warning_sols` Sols of lead
 * time; in that window the player can "sichern" buildings for AP. Unsecured buildings are hit one
 * tier harder than their condition alone, secured ones are resolved by condition as before.
 *
 * Fixture: colony 1 with two eligible buildings — CC (sp 20/20) and housing (sp 20/20) — so a
 * secured one stays untouched and an unsecured one drops from abgewehrt to beschaedigt.
 */
class StormFrontTest extends TestCase
{
    use RefreshDatabase;

    private const COLONY_ID = 1;

    private const CC_ID = 25;

    private const HOUSING_ID = 28;

    private const T = 11800;

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->make(TestSeeder::class)->run();
        config([
            'game.food.hunger_share_malus' => 0,
            'game.encounter.cooldown_sols' => 0,
            'game.encounter.storm.base_chance' => 1.0,
            'game.encounter.storm.chance_cap' => 1.0,
            'game.encounter.storm.warning_sols' => 2,
            'game.encounter.storm.unsecured_tier_penalty' => 1,
            'game.encounter.secure.ap_per_building' => 1,
            'game.encounter.secure.cap_per_sol' => 2,
            'game.bypass.ap_checks' => false,
        ]);

        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->whereIn('building_id', [31, 44, 46])->update(['level' => 0]);
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->where('building_id', self::HOUSING_ID)
            ->where('instance_id', '!=', 1)->delete();
        DB::table('buildings')->whereIn('id', [self::CC_ID, self::HOUSING_ID, 27])->update(['decay_rate' => 0]);
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->where('building_id', self::CC_ID)
            ->update(['level' => 3, 'status_points' => 20]);
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->where('building_id', self::HOUSING_ID)
            ->update(['level' => 2, 'status_points' => 20]);
    }

    private function bart(): User
    {
        return User::find(3);
    }

    private function sp(int $buildingId): int
    {
        return (int) DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->where('building_id', $buildingId)->value('status_points');
    }

    private function stormEvents(string $event)
    {
        return DB::table('colony_log')->where('area', 'encounter')->where('event', $event)->get();
    }

    /** Run the warning tick and put the player's clock on it (the player acts after the tick). */
    private function warn(): void
    {
        Artisan::call('game:tick', ['--tick' => self::T]);
        app(TickService::class)->setTickCount(self::T);
    }

    private function secure(int $buildingId, int $instanceId = 1)
    {
        return $this->actingAs($this->bart())->postJson(route('colony.building.secure'), [
            'building_id' => $buildingId, 'instance_id' => $instanceId,
        ]);
    }

    public function test_the_storm_resolves_after_the_configured_lead_time_not_before(): void
    {
        $this->warn();
        Artisan::call('game:tick', ['--tick' => self::T + 1]);

        $this->assertCount(0, $this->stormEvents('encounter.storm_resolved'), 'one Sol after the warning nothing is resolved yet');
        $this->assertSame(20, $this->sp(self::CC_ID));

        Artisan::call('game:tick', ['--tick' => self::T + 2]);

        $this->assertCount(1, $this->stormEvents('encounter.storm_resolved'));
    }

    public function test_no_second_storm_is_rolled_while_a_front_is_pending(): void
    {
        $this->warn();
        Artisan::call('game:tick', ['--tick' => self::T + 1]);

        $this->assertCount(1, $this->stormEvents('encounter.storm_warning'));
    }

    public function test_an_unsecured_sound_building_is_hit_one_tier_harder(): void
    {
        $this->warn();
        Artisan::call('game:tick', ['--tick' => self::T + 1]);
        Artisan::call('game:tick', ['--tick' => self::T + 2]);

        // beschaedigt: loses 20 % of max SP (4 of 20), although it was at full condition.
        $this->assertSame(16, $this->sp(self::CC_ID));
        $this->assertSame(16, $this->sp(self::HOUSING_ID));
    }

    public function test_a_secured_building_is_resolved_by_its_condition_alone(): void
    {
        $this->warn();
        $this->secure(self::CC_ID)->assertOk()->assertJsonPath('ok', true);

        Artisan::call('game:tick', ['--tick' => self::T + 1]);
        Artisan::call('game:tick', ['--tick' => self::T + 2]);

        $this->assertSame(20, $this->sp(self::CC_ID), 'secured and sound: unharmed');
        $this->assertSame(16, $this->sp(self::HOUSING_ID), 'unsecured neighbour is still hit');
    }

    public function test_securing_costs_ap_per_building(): void
    {
        $this->warn();
        $before = app(AdvisorService::class)->getAvailableActionPoints(self::COLONY_ID);

        $this->secure(self::CC_ID)->assertOk();

        $this->assertSame($before - 1, app(AdvisorService::class)->getAvailableActionPoints(self::COLONY_ID));
    }

    public function test_securing_without_a_front_is_refused(): void
    {
        app(TickService::class)->setTickCount(self::T);

        $this->secure(self::CC_ID)->assertStatus(422)->assertJsonPath('error', 'no_storm_front');
    }

    public function test_securing_twice_is_refused_and_costs_nothing_extra(): void
    {
        $this->warn();
        $this->secure(self::CC_ID)->assertOk();
        $ap = app(AdvisorService::class)->getAvailableActionPoints(self::COLONY_ID);

        $this->secure(self::CC_ID)->assertStatus(422)->assertJsonPath('error', 'already_secured');

        $this->assertSame($ap, app(AdvisorService::class)->getAvailableActionPoints(self::COLONY_ID));
    }

    public function test_the_harvester_cannot_be_secured(): void
    {
        $this->warn();

        $this->secure(27)->assertStatus(422)->assertJsonPath('error', 'not_secure_target');
    }

    public function test_the_per_sol_cap_limits_securing(): void
    {
        config(['game.encounter.secure.cap_per_sol' => 1]);
        $this->warn();
        $this->secure(self::CC_ID)->assertOk();

        $this->secure(self::HOUSING_ID)->assertStatus(422)->assertJsonPath('error', 'secure_cap');

        // The cap is per Sol: one Sol later the second building can be secured.
        app(TickService::class)->setTickCount(self::T + 1);
        $this->secure(self::HOUSING_ID)->assertOk();
    }

    public function test_securing_is_refused_without_ap(): void
    {
        $this->warn();
        DB::table('locked_actionpoints')->insert([
            'tick' => self::T, 'scope_type' => 'colony', 'scope_id' => self::COLONY_ID,
            'personell_id' => 1, 'spend_ap' => 999,
        ]);

        $this->secure(self::CC_ID)->assertStatus(422)->assertJsonPath('error', 'ap_limit');
    }

    public function test_the_command_center_shows_the_front_with_lead_time_and_secured_buildings(): void
    {
        $this->warn();
        $this->secure(self::CC_ID)->assertOk();

        $front = $this->actingAs($this->bart())->getJson(route('colony.command_center'))
            ->assertOk()->json('stormFront');

        $this->assertSame(2, $front['sols_left']);
        $this->assertSame(1, $front['secure_cost']);
        $this->assertSame(1, $front['cap_left']);
        $byId = collect($front['buildings'])->keyBy('building_id');
        $this->assertTrue($byId[self::CC_ID]['secured']);
        $this->assertFalse($byId[self::HOUSING_ID]['secured']);
        $this->assertFalse($byId->has(27), 'the harvester is not listed');
        $this->assertNotSame('', $byId[self::CC_ID]['label']);

        app(TickService::class)->setTickCount(self::T + 1);
        $this->assertSame(1, $this->actingAs($this->bart())->getJson(route('colony.command_center'))->json('stormFront.sols_left'));
    }

    public function test_the_command_center_has_no_front_when_none_is_pending(): void
    {
        app(TickService::class)->setTickCount(self::T);

        $this->actingAs($this->bart())->getJson(route('colony.command_center'))->assertOk()->assertJsonPath('stormFront', null);
    }
}
