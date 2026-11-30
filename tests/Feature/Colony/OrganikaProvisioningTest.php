<?php

namespace Tests\Feature\Colony;

use App\Services\AdvisorService;
use App\Services\HangarService;
use App\Services\TickService;
use App\Services\TrustService;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/**
 * Organika provisioning sink (PR 2).
 *
 * Verpflegung (GameTick step 8a): each colony eats floor(used_supply / 4) Organika per
 * Sol. Fed → well_fed event + hunger_streak reset. Short → streak grows and the unfed share
 * sets the trust penalty (TrustService::hungerPenalty). Catalog mission dispatch
 * (GDD §8b, config/missions.php) burns Organika (sol_distance × per-sol rate) +
 * Navigation-AP (sol_distance × 2) and gates on both.
 *
 * Fixture: Colony 1 (Springfield), user_id=3. Organika = resource 5.
 * Uses tick numbers 11400+ (no fleet orders).
 */
class OrganikaProvisioningTest extends TestCase
{
    use RefreshDatabase;

    private const COLONY_ID = 1;

    private const RES_ORGANIKA = 5;

    private const SCIENCELAB = 31;   // supply_cost 6 (config/buildings.php)

    private const HARVESTER = 27;    // supply_cost 2 → together used_supply 8 → food_need 8 (1 per colonist)

    private const SHIP_DRONE = 85;

    private const SHIP_FREIGHTER = 47;

    private const SHIP_CORVETTE = 37;

    private const FIXED_TICK = 200;

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->make(TestSeeder::class)->run();
        // Dispatch tests need a deterministic tick to reason about locked Nav-AP.
        $this->app->instance(TickService::class, new TickService(self::FIXED_TICK));
    }

    private function organika(): int
    {
        return (int) DB::table('colony_resources')
            ->where('colony_id', self::COLONY_ID)->where('resource_id', self::RES_ORGANIKA)->value('amount');
    }

    private function setOrganika(int $n): void
    {
        DB::table('colony_resources')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'resource_id' => self::RES_ORGANIKA],
            ['amount' => $n]
        );
    }

    private function hungerStreak(): int
    {
        return (int) DB::table('glx_colonies')->where('id', self::COLONY_ID)->value('hunger_streak');
    }

    private function setHungerStreak(int $n): void
    {
        DB::table('glx_colonies')->where('id', self::COLONY_ID)->update(['hunger_streak' => $n]);
    }

    /** Replace colony 1's buildings with a controlled set so used_supply is deterministic. */
    private function onlyBuildings(array $rows): void
    {
        DB::table('colony_buildings')->where('colony_id', self::COLONY_ID)->delete();
        foreach ($rows as $r) {
            DB::table('colony_buildings')->insert(array_merge(
                ['colony_id' => self::COLONY_ID, 'instance_id' => 1, 'level' => 1, 'status_points' => 20, 'ap_spend' => 0],
                $r
            ));
        }
    }

    /** @return array{int, int} unfed colonists and food need as stored for the trust penalty */
    private function shortfall(): array
    {
        $row = DB::table('glx_colonies')->where('id', self::COLONY_ID)->first(['hunger_unfed', 'hunger_need']);

        return [(int) $row->hunger_unfed, (int) $row->hunger_need];
    }

    // ── Verpflegung (GameTick 8a) ──────────────────────────────────────────────

    public function test_a_hungry_sol_stores_how_many_went_unfed(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);   // need 8
        $this->setOrganika(1);

        Artisan::call('game:tick', ['--tick' => 11403]);

        $this->assertSame([7, 8], $this->shortfall());
    }

    public function test_a_fed_sol_clears_the_shortfall(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);
        $this->setOrganika(10);
        DB::table('glx_colonies')->where('id', self::COLONY_ID)->update(['hunger_unfed' => 7, 'hunger_need' => 8]);

        Artisan::call('game:tick', ['--tick' => 11404]);

        $this->assertSame([0, 0], $this->shortfall());
    }

    public function test_a_colony_with_nobody_to_feed_clears_the_shortfall(): void
    {
        $this->onlyBuildings([]);
        DB::table('glx_colonies')->where('id', self::COLONY_ID)->update(['hunger_unfed' => 7, 'hunger_need' => 8]);

        Artisan::call('game:tick', ['--tick' => 11405]);

        $this->assertSame([0, 0], $this->shortfall());
    }

    public function test_well_fed_consumes_organika_and_resets_streak(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);   // used 8 → need 8
        $this->setOrganika(10);
        $this->setHungerStreak(3);

        Artisan::call('game:tick', ['--tick' => 11401]);

        $this->assertSame(2, $this->organika(), 'fed colony consumes food_need (8)');
        $this->assertSame(0, $this->hungerStreak(), 'streak resets when fed');
        $this->assertDatabaseHas('trust_events', [
            'colony_id' => self::COLONY_ID, 'event_type' => 'well_fed', 'tick' => 11401,
        ]);
    }

    public function test_hunger_increments_streak_and_drains_stock(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);   // need 8
        $this->setOrganika(1);                                        // short
        $this->setHungerStreak(0);

        Artisan::call('game:tick', ['--tick' => 11402]);

        $this->assertSame(0, $this->organika(), 'available stock is consumed down to 0');
        $this->assertSame(1, $this->hungerStreak(), 'first hungry Sol → streak 1');
    }

    public function test_hunger_streak_grows(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);
        $this->setOrganika(0);
        $this->setHungerStreak(3);

        Artisan::call('game:tick', ['--tick' => 11403]);

        $this->assertSame(4, $this->hungerStreak());
    }

    public function test_no_eaters_no_consumption(): void
    {
        $this->onlyBuildings([]);   // used_supply 0 → food_need 0
        $this->setOrganika(5);
        $this->setHungerStreak(2);

        Artisan::call('game:tick', ['--tick' => 11404]);

        $this->assertSame(5, $this->organika(), 'nothing eaten when there are no eaters');
        $this->assertSame(0, $this->hungerStreak(), 'streak cleared when food_need is 0');
    }

    // ── Trust penalty (share of unfed colonists) ───────────────────────────────

    public function test_the_hungry_sol_costs_trust_by_the_unfed_share(): void
    {
        $this->onlyBuildings([['building_id' => self::SCIENCELAB], ['building_id' => self::HARVESTER]]);   // need 8
        $this->setOrganika(4);   // half of them go unfed

        Artisan::call('game:tick', ['--tick' => 11406]);

        $this->assertSame(
            -(int) round(0.5 * (int) config('game.food.hunger_share_malus')),
            $this->app->make(TrustService::class)->hungerPenalty(self::COLONY_ID)
        );
    }

    // ── Mission dispatch provisions (catalog missions, GDD §8b) ────────────────

    private function setupDockedShip(int $shipId): HangarService
    {
        DB::table('colony_buildings')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'building_id' => 44, 'instance_id' => 1],
            ['level' => 3, 'status_points' => 20, 'ap_spend' => 0] // Lv3: any ship class may fly (GDD §7)
        );
        // TestSeeder pre-populates bay=1 with several fixture ships
        // (a real hangar bay only ever holds one) — free the bay before assigning ours.
        DB::table('colony_ships')
            ->where('colony_id', self::COLONY_ID)
            ->where('bay', 1)
            ->where('ship_id', '!=', $shipId)
            ->update(['bay' => null]);
        DB::table('colony_ships')->updateOrInsert(
            ['colony_id' => self::COLONY_ID, 'ship_id' => $shipId],
            ['bay' => 1, 'ship_state' => 'docked', 'level' => 1, 'status_points' => 20, 'ap_spend' => 0]
        );

        return $this->app->make(HangarService::class);
    }

    public function test_dispatch_consumes_organika_provisions(): void
    {
        // mission_supply_run: freighter, ungated, sol_distance 1 → 1 × 3 = 3 Organika.
        config(['game.bypass.resource_costs' => false, 'game.bypass.ap_checks' => false]);
        $svc = $this->setupDockedShip(self::SHIP_FREIGHTER);
        $this->setOrganika(20);

        $svc->dispatchShip(self::COLONY_ID, 1, 'mission_supply_run');

        $this->assertSame(17, $this->organika());
        $this->assertSame('dispatched', DB::table('colony_ships')
            ->where('colony_id', self::COLONY_ID)->where('ship_id', self::SHIP_FREIGHTER)->value('ship_state'));
    }

    public function test_dispatch_blocked_without_organika(): void
    {
        // mission_escort_convoy: corvette, ungated, sol_distance 3 → needs 3 × 3 = 9 Organika.
        config(['game.bypass.resource_costs' => false, 'game.bypass.ap_checks' => false]);
        $svc = $this->setupDockedShip(self::SHIP_CORVETTE);
        $this->setOrganika(5);

        try {
            $svc->dispatchShip(self::COLONY_ID, 1, 'mission_escort_convoy');
            $this->fail('dispatch must throw when Organika is insufficient');
        } catch (RuntimeException $e) {
            // expected
        }

        $this->assertSame(5, $this->organika(), 'no Organika spent on a blocked dispatch');
        $this->assertSame('docked', DB::table('colony_ships')
            ->where('colony_id', self::COLONY_ID)->where('ship_id', self::SHIP_CORVETTE)->value('ship_state'));
    }

    public function test_dispatch_blocked_without_nav_ap(): void
    {
        // Shared colony pool (GDD §13.1) — lock every AP for this tick, then attempt
        // mission_courier_run (drone, ungated, needs missions.ap_by_distance[1] = 1 AP).
        config(['game.bypass.resource_costs' => false, 'game.bypass.ap_checks' => false]);
        $svc = $this->setupDockedShip(self::SHIP_DRONE);
        $this->setOrganika(999); // plenty of provisions

        $available = $this->app->make(AdvisorService::class)->getAvailableActionPoints(self::COLONY_ID);
        DB::table('locked_actionpoints')->insert([
            'tick' => self::FIXED_TICK,
            'scope_type' => 'colony',
            'scope_id' => self::COLONY_ID,
            'personell_id' => 89, // pilot (config/advisors.php)
            'spend_ap' => $available,
        ]);

        $this->expectException(RuntimeException::class);
        $svc->dispatchShip(self::COLONY_ID, 1, 'mission_courier_run');
    }
}
