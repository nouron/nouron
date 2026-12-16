<?php

namespace Tests\Port;

use App\Console\Commands\GameTick;
use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use App\Support\RunSeed;
use Illuminate\Console\OutputStyle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use ReflectionMethod;
use ReflectionProperty;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\NullOutput;
use Tests\TestCase;

/**
 * Not part of the suite. Plays random colony actions against the PHP API and records every result and
 * resulting state: bin/phpunit tools/port/ExportActionsGoldenTest.php  (uses the test database).
 *
 * "sol" runs the economy phases of the Sol tick and moves to the next Sol; "grant" is not a game action
 * but changes the state directly, identically in the TypeScript replay, to reach limits quickly.
 */
class ExportActionsGoldenTest extends TestCase
{
    use RefreshDatabase;

    protected const USER = 3;

    protected const COLONY = 1;

    protected const BUILDINGS = [25, 27, 28, 31, 32, 41, 44, 46, 52, 53, 54];

    protected int $tick = 0;

    protected int $logCursor = 0;

    protected int $trustCursor = 0;

    public function test_export_action_sequences(): void
    {
        // phpunit.xml bypasses AP, resource and supply checks: the port must be measured against the real rules.
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false, 'game.bypass.supply_checks' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as $seed) {
            $runs[] = $this->play($seed, 180);
        }
        file_put_contents(base_path('game/test/golden/actions.json'), json_encode($runs, JSON_THROW_ON_ERROR)."\n");
        $this->assertNotEmpty($runs);
    }

    protected function play(int $seed, int $steps): array
    {
        $this->useTick(0);
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, $seed);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        DB::table('advisors')->where('user_id', self::USER)->delete();
        DB::table('glx_colonies')->where('id', self::COLONY)->update(['hunger_streak' => 0, 'hunger_unfed' => 0, 'hunger_need' => 0,
            'plague_until_tick' => null, 'plague_ap_reduction_pct' => null]);
        Sanctum::actingAs(User::find(self::USER));
        $this->logCursor = (int) DB::table('colony_log')->max('id');
        $this->trustCursor = (int) DB::table('trust_events')->max('id');

        mt_srand($seed);
        $recorded = [];
        // Half of the runs start with a scripted build-up, so that upgrades of the command center, the zone
        // growth and the path buildings are reached; random play alone rarely gets past level 1.
        $script = match (true) {
            $seed > 10 => array_merge($this->buildUp(), $this->study()),
            $seed > 8 => array_merge($this->buildUp(), $this->scarcity()),
            $seed > 4 => $this->buildUp(),
            default => [],
        };
        for ($i = 0; $i < $steps + count($script); $i++) {
            $step = $script[$i] ?? $this->randomStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result, 'state' => $this->snapshot()];
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    protected function buildUp(): array
    {
        $tile = DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('is_colony_zone', 1)->whereNull('event_type')
            ->where('ring', 1)->whereNotIn(DB::raw("CONCAT(q, ',', r)"), ['1,0', '0,1'])->orderBy('q')->orderBy('r')->first();
        $script = [
            ['type' => 'grant', 'regolith' => 5000, 'compounds' => 2000, 'credits' => 20000],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('engineer')],
            ['type' => 'place', 'buildingId' => 41, 'q' => $tile->q, 'r' => $tile->r],
        ];
        $invest = function (int $buildingId, int $sols) use (&$script) {
            for ($i = 0; $i < $sols; $i++) {
                $script[] = ['type' => 'invest', 'buildingId' => $buildingId, 'instanceId' => 1, 'ap' => 4];
                $script[] = ['type' => 'sol'];
            }
        };
        $invest(41, 4);
        $invest(25, 6);
        $invest(28, 4);
        $invest(25, 20);
        // Path buildings and their advisors.
        foreach ([31, 44, 52] as $pathBuilding) {
            $tile = DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('ring', 2)->where('tile_type', 'terrain_empty')
                ->whereNull('event_type')->orderBy('q')->orderBy('r')->skip(array_search($pathBuilding, [31, 44, 52], true))->first();
            $script[] = ['type' => 'place', 'buildingId' => $pathBuilding, 'q' => $tile->q, 'r' => $tile->r];
            $invest($pathBuilding, 3);
        }
        $invest(25, 20);

        return $script;
    }

    /** Runs into the AP, resource and supply limits. */
    private function scarcity(): array
    {
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->orderBy('ring')->orderBy('q')->orderBy('r')->get();
        $script = [['type' => 'sol'], ['type' => 'grant', 'regolith' => 3000, 'compounds' => 1000]];
        // More workplaces than the start colonists can fill.
        foreach ($tiles->where('tile_type', 'terrain_empty')->whereNull('event_type')->take(20) as $tile) {
            foreach ([46, 53, 54, 32] as $building) {
                $script[] = ['type' => 'place', 'buildingId' => $building, 'q' => $tile->q, 'r' => $tile->r];
            }
            $script[] = ['type' => 'sol'];
        }
        $script[] = ['type' => 'grant', 'regolith' => 0, 'compounds' => 0, 'damage' => 6];
        foreach ([41, 44, 52, 31, 54, 53, 46] as $building) {
            $script[] = ['type' => 'invest', 'buildingId' => $building, 'instanceId' => 1, 'ap' => 2];
            $script[] = ['type' => 'repair', 'buildingId' => $building, 'instanceId' => 1];
            $script[] = ['type' => 'place', 'buildingId' => 28, 'q' => $tiles[$building % 12]->q, 'r' => $tiles[$building % 12]->r];
        }
        // Far more exploration than one Sol's AP pays for.
        foreach ($tiles->where('is_explored', 0) as $tile) {
            $script[] = ['type' => 'explore', 'q' => $tile->q, 'r' => $tile->r];
        }

        return $script;
    }

    /**
     * The colony phases of game:tick, in their order. Left out: hangar, imports, research decay,
     * bar, merchant (not ported) and run progress (compared in ExportSolGoldenTest).
     */
    private function economyTick(): void
    {
        $command = app(GameTick::class);
        $command->setOutput(new OutputStyle(new ArrayInput([]), new NullOutput));
        (new ReflectionProperty($command, 'colonyId'))->setValue($command, self::COLONY);
        $call = fn (string $phase, mixed ...$args) => (new ReflectionMethod($command, $phase))->invoke($command, ...$args);

        $call('processBuildingDecay', $this->tick);
        $call('generateResources', $this->tick);
        $call('processFoodConsumption', $this->tick);
        $seed = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('rng_seed');
        $call('processEncounters', $this->tick, RunSeed::reduce($seed), 1);
        $call('calculateSupply');
        $call('calculateTrust', $this->tick);
        $call('generatePassiveCredits', $this->tick);
        $run = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');
        $call('deductAdvisorUpkeep', $this->tick, $run);
        $call('incrementAdvisorTicks');
    }

    /** Raises every knowledge as far as it goes: caps, discounts, yield and trust bonuses, free exploration. */
    private function study(): array
    {
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->orderBy('ring')->orderBy('q')->orderBy('r')->get();
        $script = [['type' => 'grant', 'regolith' => 5000, 'compounds' => 2000, 'credits' => 20000, 'organics' => 3000]];
        foreach ([AdvisorService::idFor('scientist'), AdvisorService::idFor('engineer')] as $advisor) {
            $script[] = ['type' => 'hire', 'personellId' => $advisor];
        }
        foreach ([46, 53] as $building) {
            foreach ($tiles->where('tile_type', 'terrain_empty')->whereNull('event_type')->where('ring', 2)->slice(3, 6) as $tile) {
                $script[] = ['type' => 'place', 'buildingId' => $building, 'q' => $tile->q, 'r' => $tile->r];
            }
            for ($i = 0; $i < 4; $i++) {
                $script[] = ['type' => 'invest', 'buildingId' => $building, 'instanceId' => 1, 'ap' => 4];
                $script[] = ['type' => 'sol'];
            }
        }
        $hidden = $tiles->where('is_explored', 0)->values();
        for ($sol = 0; $sol < 90; $sol++) {
            foreach ([91, 90, 92, 93, 94, 95, 96] as $offset => $id) {
                if (($sol + $offset) % 2 === 0 || $id === 91) {
                    $script[] = ['type' => 'research', 'id' => $id, 'order' => 'add', 'ap' => 2];
                }
            }
            // Promotions: too early, affordable, without money, and beyond the last rank.
            if ($sol % 10 === 0) {
                if ($sol === 50) {
                    $script[] = ['type' => 'grant', 'credits' => 0];
                }
                foreach (['scientist', 'engineer'] as $key) {
                    $script[] = ['type' => 'promote', 'personellId' => AdvisorService::idFor($key)];
                }
                if ($sol === 50) {
                    $script[] = ['type' => 'grant', 'credits' => 20000];
                }
            }
            if ($sol % 6 === 0 && $hidden->isNotEmpty()) {
                $tile = $hidden->shift();
                $script[] = ['type' => 'explore', 'q' => $tile->q, 'r' => $tile->r];
            }
            foreach ([31, 25] as $building) {
                $script[] = ['type' => 'invest', 'buildingId' => $building, 'instanceId' => 1, 'ap' => 1];
            }
            if ($sol % 3 === 0) {
                foreach ([27, 41, 31, 44, 25] as $building) {
                    $script[] = ['type' => 'repair', 'buildingId' => $building, 'instanceId' => 1];
                }
            }
            $script[] = ['type' => 'sol'];
        }

        return $script;
    }

    protected function useTick(int $tick): void
    {
        $this->tick = $tick;
        // Laravel keeps controller instances (and their injected services) on the route between
        // requests of one test: move the one TickService and drop the cached controllers.
        app(TickService::class)->setTickCount($tick);
        foreach (app('router')->getRoutes() as $route) {
            $route->flushController();
        }
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['current_tick' => $tick]);
    }

    protected function pick(array $list): mixed
    {
        return $list[mt_rand(0, count($list) - 1)];
    }

    protected function randomStep(): array
    {
        $tiles = DB::table('colony_tiles')->where('colony_id', self::COLONY)->orderBy('ring')->orderBy('q')->orderBy('r')->get();
        $buildings = DB::table('colony_buildings')->where('colony_id', self::COLONY)->orderBy('building_id')->orderBy('instance_id')->get();
        $roll = mt_rand(0, 99);

        if ($roll < 8) {
            return ['type' => 'sol'];
        }
        if ($roll < 16) {
            return $this->pick([
                ['type' => 'grant', 'regolith' => 2000, 'compounds' => 500, 'credits' => 5000],
                ['type' => 'grant', 'regolith' => mt_rand(0, 40), 'compounds' => mt_rand(0, 20), 'credits' => mt_rand(0, 600)],
                ['type' => 'grant', 'trust' => mt_rand(0, 100)],
                ['type' => 'grant', 'organics' => mt_rand(0, 200)],
                ['type' => 'grant', 'organics' => 0, 'credits' => mt_rand(0, 20)],
                ['type' => 'grant', 'damage' => mt_rand(1, 12)],
            ]);
        }
        if ($roll < 21) {
            return $this->pick([
                ['type' => 'research', 'id' => mt_rand(90, 96), 'order' => 'add', 'ap' => mt_rand(1, 4)],
                ['type' => 'research', 'id' => mt_rand(90, 96), 'order' => 'add', 'ap' => mt_rand(1, 4)],
                ['type' => 'research', 'id' => mt_rand(90, 93), 'order' => 'levelup', 'ap' => 1],
            ]);
        }
        if ($roll < 26) {
            $tile = $this->pick($tiles->all());

            return ['type' => 'explore', 'q' => $tile->q, 'r' => $tile->r];
        }
        if ($roll < 46) {
            $building = $this->pick(self::BUILDINGS);
            // Mostly aim at a tile the building can plausibly go to, so that placements succeed.
            $good = $building === 27
                ? $tiles->filter(fn ($t) => str_starts_with($t->tile_type, 'regolith_'))->values()
                : $tiles->where('is_colony_zone', 1)->values();
            $tile = $this->pick(mt_rand(0, 4) > 0 && $good->isNotEmpty() ? $good->all() : $tiles->all());

            return ['type' => 'place', 'buildingId' => $building, 'q' => $tile->q, 'r' => $tile->r];
        }
        if ($roll < 76) {
            // The command center gates everything else: favour it.
            $row = mt_rand(0, 3) === 0 ? $buildings->firstWhere('building_id', 25) : $this->pick($buildings->all());

            return ['type' => 'invest', 'buildingId' => $row->building_id, 'instanceId' => $row->instance_id, 'ap' => mt_rand(1, 4)];
        }
        if ($roll < 86) {
            $row = $this->pick($buildings->all());

            return ['type' => 'repair', 'buildingId' => $row->building_id, 'instanceId' => $row->instance_id];
        }
        if ($roll < 95) {
            return ['type' => 'hire', 'personellId' => $this->pick(AdvisorService::allIds())];
        }

        return ['type' => mt_rand(0, 1) === 0 ? 'fire' : 'promote', 'personellId' => $this->pick(AdvisorService::allIds())];
    }

    protected function apply(array $step): array
    {
        if ($step['type'] === 'sol') {
            // As in SolController: raise the Sol first, the tick then books the new one.
            $this->useTick($this->tick + 1);
            $this->economyTick();

            return ['ok' => true];
        }
        if ($step['type'] === 'grant') {
            foreach (['regolith' => 3, 'compounds' => 4, 'organics' => 5, 'trust' => 12] as $key => $resourceId) {
                if (isset($step[$key])) {
                    DB::table('colony_resources')->updateOrInsert(
                        ['colony_id' => self::COLONY, 'resource_id' => $resourceId], ['amount' => $step[$key]]);
                }
            }
            if (isset($step['credits'])) {
                DB::table('user_resources')->where('user_id', self::USER)->update(['credits' => $step['credits']]);
            }
            if (isset($step['damage'])) {
                foreach (DB::table('colony_buildings')->where('colony_id', self::COLONY)->get() as $row) {
                    DB::table('colony_buildings')
                        ->where(['colony_id' => self::COLONY, 'building_id' => $row->building_id, 'instance_id' => $row->instance_id])
                        ->update(['status_points' => max(0, $row->status_points - $step['damage'] - 0.4)]);
                }
            }

            return ['ok' => true];
        }

        $api = '/api/v1';
        $response = match ($step['type']) {
            'explore' => $this->postJson("{$api}/colony/tile/explore", ['q' => $step['q'], 'r' => $step['r']]),
            'place' => $this->postJson("{$api}/colony/building/place", ['building_id' => $step['buildingId'], 'q' => $step['q'], 'r' => $step['r']]),
            'invest' => $this->postJson("{$api}/colony/building/invest", ['building_id' => $step['buildingId'], 'instance_id' => $step['instanceId'], 'ap' => $step['ap']]),
            'repair' => $this->postJson("{$api}/colony/building/repair", ['building_id' => $step['buildingId'], 'instance_id' => $step['instanceId']]),
            'hire' => $this->postJson("{$api}/advisors/hire", ['personell_id' => $step['personellId']]),
            'research' => $this->postJson("{$api}/techtree/research/{$step['id']}/order", ['order' => $step['order'], 'ap' => $step['ap']]),
            'fire' => $this->deleteJson("{$api}/advisors/".$this->advisorRowId($step['personellId'])),
            'promote' => $this->postJson("{$api}/advisors/".$this->advisorRowId($step['personellId']).'/promote'),
        };
        $json = $response->json();
        $this->assertContains($response->status(), [200, 404, 422], json_encode([$step, $json]));

        return array_filter([
            'ok' => $json['ok'] ?? $json['success'] ?? false,
            'error' => $json['error'] ?? null,
            'applied' => $json['applied'] ?? null,
            'stoppedBy' => $json['stopped_by'] ?? null,
            'leveledUp' => $step['type'] === 'research' ? ($json['leveled_up'] ?? null) : null,
            'blocked' => $json['levelup_blocked_reason'] ?? null,
        ], fn ($v) => $v !== null);
    }

    protected function eventPrefixes(): array
    {
        return ['colony.', 'techtree.', 'encounter.'];
    }

    protected function advisorRowId(int $personellId): int
    {
        return (int) DB::table('advisors')->where('colony_id', self::COLONY)->where('personell_id', $personellId)->value('id');
    }

    protected function snapshot(): array
    {
        $colony = ['colony_id' => self::COLONY];
        $amounts = DB::table('colony_resources')->where($colony)->pluck('amount', 'resource_id');
        $user = DB::table('user_resources')->where('user_id', self::USER)->sole();
        $tiles = DB::table('colony_tiles')->where($colony)->get();
        $keys = fn (string $column) => $tiles->where($column, 1)->map(fn ($t) => "{$t->q},{$t->r}")->sort()->values();

        $events = DB::table('colony_log')->where('id', '>', $this->logCursor)->orderBy('id')->get(['id', 'event']);
        $prefixes = $this->eventPrefixes();
        $this->logCursor = (int) ($events->max('id') ?? $this->logCursor);
        $trust = DB::table('trust_events')->where('id', '>', $this->trustCursor)->orderBy('id')->get(['id', 'tick', 'event_type']);
        $this->trustCursor = (int) ($trust->max('id') ?? $this->trustCursor);

        return [
            'tick' => $this->tick,
            'credits' => (int) $user->credits,
            'supply' => (int) $user->supply,
            'regolith' => (int) ($amounts[3] ?? 0),
            'compounds' => (int) ($amounts[4] ?? 0),
            'organics' => (int) ($amounts[5] ?? 0),
            'nexusDebt' => (int) DB::table('runs')->where('user_id', self::USER)->orderByDesc('id')->value('nexus_debt'),
            'hunger' => array_values((array) DB::table('glx_colonies')->where('id', self::COLONY)
                ->first(['hunger_streak', 'hunger_unfed', 'hunger_need'])),
            'deposits' => $tiles->whereNotNull('resource_amount')->sortBy(['q', 'r'])->values()
                ->map(fn ($t) => [$t->q, $t->r, $t->resource_amount]),
            'trust' => (int) ($amounts[12] ?? 0),
            'apAvailable' => app(AdvisorService::class)->getAvailableActionPoints(self::COLONY),
            'buildings' => DB::table('colony_buildings')->where($colony)->orderBy('building_id')->orderBy('instance_id')->get()
                ->map(fn ($b) => [
                    $b->building_id, $b->instance_id, $b->level, round((float) $b->status_points, 3), $b->ap_spend,
                    $b->tile_x, $b->tile_y, $b->pending_until_tick, $b->placed_at_tick,
                    $b->ap_cap_tick === $this->tick ? (int) $b->ap_cap_spent : 0,
                ]),
            'advisors' => DB::table('advisors')->where($colony)->orderBy('personell_id')->get()->map(fn ($a) => [$a->personell_id, $a->rank, $a->active_ticks]),
            'knowledge' => DB::table('colony_researches')->where($colony)->orderBy('research_id')->get()
                ->map(fn ($r) => [$r->research_id, $r->level, $r->ap_spend, $r->status_points]),
            'explored' => $keys('is_explored'),
            'zone' => $keys('is_colony_zone'),
            'events' => $events->pluck('event')->filter(fn ($e) => Str::startsWith($e, $prefixes))->values(),
            'trustEvents' => $trust->map(fn ($t) => [$t->tick, $t->event_type])->values(),
        ];
    }
}
