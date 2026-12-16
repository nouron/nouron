<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Illuminate\Translation\Translator;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportSolGoldenTest.php';

/**
 * Not part of the suite. Like the Sol recording, with a cantina, the travelling merchant and every action on them:
 * bin/phpunit tools/port/ExportCantinaGoldenTest.php --filter test_export_cantina  (uses the test database).
 */
class ExportCantinaGoldenTest extends ExportSolGoldenTest
{
    private const TABLES = ['bar_offers', 'bar_encounters', 'bar_concerns', 'bar_information_encounters',
        'colony_information_pool_state', 'cantina_casts', 'colony_path_levels', 'colony_bartender_state',
        'colony_building_discount_vouchers', 'nexus_imports'];

    private const CANTINA_OVERRIDES = [
        'game.run.tasks.task_trade_volume.target' => 3,
        'game.run.tasks.task_cantina_circle.target' => 4,
    ];

    /** @var array<string, array<int, string>> table => row id => the Sol-based name the port uses */
    private array $names = ['bar_offers' => [], 'bar_encounters' => [], 'bar_concerns' => [], 'bar_information_encounters' => []];

    /** What the random runs never reach: rare concerns, knowledge boosts, the nav discount, the trading post. */
    private const RARE_OVERRIDES = [
        'game.bar.concern.spawn_chance_per_level' => ['1' => 1.0, '2' => 1.0, '3' => 1.0, '4' => 1.0, '5' => 1.0],
        'game.bar.concern.character_weights' => ['stranger' => 1, 'mechanic' => 1],
        'game.bar.concern.character_cooldown_sols' => 0,
        'game.bar.encounter.spawn_chance_per_level' => ['1' => 0.0, '2' => 0.0, '3' => 0.0, '4' => 0.0, '5' => 0.0],
        'game.bar.information_pool.spawn_chance_per_tick' => 1.0,
        'game.bar.guests_per_sol' => ['min' => 3, 'max' => 3],
    ];

    private bool $rare = false;

    private bool $screen = false;

    private int $apiStep = 0;

    /** @var list<array{method: string, path: string, body: mixed, status: int, response: mixed}> */
    private array $calls = [];

    public function test_export_api_cantina(): void
    {
        $this->recordScreen('api-cantina', array_merge(self::OVERRIDES, self::CANTINA_OVERRIDES), range(501, 504));
    }

    public function test_export_api_cantina_rare(): void
    {
        $this->rare = true;
        $this->recordScreen('api-cantina-rare', array_merge(self::OVERRIDES, self::CANTINA_OVERRIDES, self::RARE_OVERRIDES), range(601, 602));
    }

    private function recordScreen(string $name, array $overrides, array $seeds): void
    {
        $this->screen = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                $real = parent::get($key, $replace, $locale, $fallback);
                if (is_array($real)) {
                    return $real;
                }

                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }

            public function has($key, $locale = null, $fallback = true)
            {
                return parent::get($key, [], $locale, $fallback) !== '⟦'.$key.'⟧' && $this->exists($key);
            }

            private function exists(string $key): bool
            {
                [$file, $item] = array_pad(explode('.', $key, 2), 2, null);
                $lines = require lang_path("de/{$file}.php");

                return $item !== null && Arr::get($lines, $item) !== null;
            }
        });
        config($overrides);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach ($seeds as $seed) {
            DB::table('user_preferences')->delete();
            DB::table('character_codex_entries')->delete();
            DB::table('colony_log')->delete();
            $this->apiStep = 0;
            $this->calls = [];
            $runs[] = $this->playCantinaRun($seed);
        }
        file_put_contents(base_path("game/test/golden/{$name}.json"),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(count($seeds), $runs);
    }

    public function postJson($uri, array $data = [], array $headers = [], $options = 0)
    {
        $path = substr($uri, strlen('/api/v1'));
        $local = $this->screen ? $this->localPath($path) : null;
        $response = parent::postJson($uri, $data, $headers, $options);
        if ($local !== null) {
            $this->calls[] = ['method' => 'POST', 'path' => $local, 'body' => (object) $data,
                'status' => $response->status(), 'response' => $response->json()];
        }

        return $response;
    }

    /** The path with the database id replaced by the id the local API uses; null for paths not recorded. */
    private function localPath(string $path): ?string
    {
        if (str_starts_with($path, '/colony/bar/talk-to-bartender') || str_starts_with($path, '/colony/path-depth/character/')) {
            return $path;
        }
        $tables = ['accept' => 'bar_offers', 'negotiate' => 'bar_offers', 'accept-encounter' => 'bar_encounters',
            'concern' => 'bar_concerns', 'information-encounter' => 'bar_information_encounters'];
        if (preg_match('#^/colony/bar/([a-z-]+)/(\d+)$#', $path, $m) === 1) {
            return "/colony/bar/{$m[1]}/".($this->names[$tables[$m[1]]][(int) $m[2]] ?? 999999);
        }
        if (preg_match('#^/colony/merchant/buy/(\d+)$#', $path, $m) === 1) {
            return '/colony/merchant/buy/'.($this->itemNames()[(int) $m[1]] ?? 999999);
        }
        if (preg_match('#^/colony/merchant/visit/(\d+)/open$#', $path, $m) === 1) {
            return '/colony/merchant/visit/'.($this->visitNames()[(int) $m[1]] ?? 999999).'/open';
        }

        return null;
    }

    private function visitNames(): array
    {
        return $this->rows('merchant_visits')->pluck('tick_start', 'id')->map(fn ($t) => (int) $t)->all();
    }

    private function itemNames(): array
    {
        $names = [];
        foreach ($this->visitNames() as $id => $start) {
            foreach (DB::table('merchant_items')->where('visit_id', $id)->orderBy('id')->pluck('id') as $i => $item) {
                $names[$item] = $start * 10 + $i;
            }
        }

        return $names;
    }

    private function screenRead(): array
    {
        $response = $this->getJson('/api/v1/cantina');
        $body = $response->json();
        if ($response->status() === 200) {
            $visits = $this->visitNames();
            $items = $this->itemNames();
            $offer = fn ($id) => (int) $this->names['bar_offers'][(int) $id];
            $only = fn (?array $row, array $keys) => $row === null ? null : array_intersect_key($row, array_flip($keys));
            $body['offers'] = array_map(fn ($o) => ['id' => $offer($o['id']),
                'visit_id' => $o['visit_id'] === null ? null : ($visits[$o['visit_id']] ?? null)]
                + $only($o, ['give_resource_id', 'give_amount', 'get_resource_id', 'get_amount', 'expires_tick', 'is_accepted', 'is_negotiated']), $body['offers']);
            foreach (['offerTerms', 'offerDialogs', 'negotiatedOffers', 'offerSpots'] as $key) {
                $mapped = [];
                foreach ($body[$key] as $id => $value) {
                    if (isset($this->names['bar_offers'][(int) $id])) {
                        $mapped[$offer($id)] = $value;
                    }
                }
                $body[$key] = $mapped === [] ? [] : (object) $mapped;
            }
            foreach (['encounter' => ['bar_encounters', ['type', 'give_resource_id', 'give_amount', 'credits_amount', 'duration_ticks', 'expires_tick', 'is_accepted', 'resolved', 'ends_tick']],
                'concern' => ['bar_concerns', ['character_slug', 'created_tick', 'expires_tick', 'is_resolved']],
                'informationEncounter' => ['bar_information_encounters', ['character_slug', 'outcome_key', 'created_tick', 'expires_tick', 'is_resolved']]] as $key => [$table, $keys]) {
                if ($body[$key] !== null) {
                    $body[$key] = ['id' => (int) $this->names[$table][$body[$key]['id']]] + $only($body[$key], $keys);
                }
            }
            if ($body['merchantVisit'] !== null) {
                $body['merchantVisit'] = ['id' => $visits[$body['merchantVisit']['id']]]
                    + $only($body['merchantVisit'], ['tick_start', 'tick_end', 'was_visited']);
            }
            $body['merchantItems'] = array_map(fn ($i) => ['id' => $items[$i['id']], 'visit_id' => $visits[$i['visit_id']]]
                + $only($i, ['item_type', 'cost_credits', 'sold', 'price_credits']), $body['merchantItems']);
        }

        return ['method' => 'GET', 'path' => '/cantina', 'body' => null, 'status' => $response->status(), 'response' => $body];
    }

    /** Log entries without their row id and raw parameters: the screen shows neither. */
    private function plainRead(string $path): array
    {
        $response = $this->getJson('/api/v1'.$path);
        $body = $response->json();
        foreach ($body['entries'] ?? [] as $i => $entry) {
            unset($body['entries'][$i]['id'], $body['entries'][$i]['params'], $body['entries'][$i]['_collapsed']);
        }

        return ['method' => 'GET', 'path' => $path, 'body' => null, 'status' => $response->status(), 'response' => $body];
    }

    private function apiCalls(): array
    {
        if (! $this->screen) {
            return [];
        }
        if (DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->exists()) {
            if ($this->apiStep % 3 === 0) {
                $this->calls[] = $this->screenRead();
            }
            if ($this->apiStep % 20 === 10) {
                foreach (['/comm-log?tab=log', '/comm-log?tab=nexus', '/codex'] as $path) {
                    $this->calls[] = $this->plainRead($path);
                }
            }
        }
        $this->apiStep++;
        $calls = $this->calls;
        $this->calls = [];

        return ['api' => $calls];
    }

    public function test_export_sols(): void
    {
        $this->markTestSkipped('Recorded by ExportSolGoldenTest.');
    }

    public function test_export_cantina(): void
    {
        $overrides = array_merge(self::OVERRIDES, self::CANTINA_OVERRIDES);
        config($overrides);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 516) as $seed) {
            $runs[] = $this->playCantinaRun($seed);
        }
        file_put_contents(base_path('game/test/golden/cantina.json'),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(16, $runs);
    }

    public function test_export_cantina_rare(): void
    {
        $this->rare = true;
        $overrides = array_merge(self::OVERRIDES, self::CANTINA_OVERRIDES, self::RARE_OVERRIDES);
        config($overrides);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(601, 605) as $seed) {
            $runs[] = $this->playCantinaRun($seed);
        }
        file_put_contents(base_path('game/test/golden/cantina-rare.json'),
            json_encode(['overrides' => $overrides, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(5, $runs);
    }

    private function playCantinaRun(int $seed): array
    {
        $this->useTick(0);
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, $seed);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        DB::table('advisors')->where('user_id', self::USER)->delete();
        // Leftovers of the previous seed would shift the merchant schedule and the cooldowns.
        DB::table('merchant_items')->whereIn('visit_id', DB::table('merchant_visits')->where('colony_id', self::COLONY)->pluck('id'))->delete();
        DB::table('merchant_visits')->where('colony_id', self::COLONY)->delete();
        DB::table('character_codex_entries')->where('user_id', self::USER)->delete();
        foreach ([...self::TABLES, 'colony_ships'] as $table) {
            DB::table($table)->where('colony_id', self::COLONY)->delete();
        }
        DB::table('glx_colonies')->where('id', self::COLONY)->update(['hunger_streak' => 0, 'hunger_unfed' => 0,
            'hunger_need' => 0, 'plague_until_tick' => null, 'plague_ap_reduction_pct' => null]);
        Sanctum::actingAs(User::find(self::USER));
        $this->logCursor = (int) DB::table('colony_log')->max('id');
        $this->trustCursor = (int) DB::table('trust_events')->max('id');
        $runId = (int) DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->value('id');

        mt_srand($seed);
        $this->names = array_map(fn () => [], $this->names);
        // Every second run opens with the cantina, so that its phase 2 tasks are drawn.
        $barOpening = $seed % 2 === 0
            ? [['type' => 'grant', 'building' => 31, 'level' => 0], ['type' => 'grant', 'building' => 44, 'level' => 0]] : [];
        // What the build-up does not manage on this map is granted, so that phase 2 is reached.
        $phase2 = [['type' => 'grant', 'building' => 25, 'level' => 3], ['type' => 'grant', 'building' => 54, 'level' => 1],
            ['type' => 'grant', 'building' => 31, 'level' => $seed % 2 === 0 ? 0 : 1],
            // A cantina with a place on the map, so that the consul can be hired.
            ['type' => 'grant', 'building' => 52, 'level' => 2, 'tile' => 99],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('trader')],
            ['type' => 'hire', 'personellId' => AdvisorService::idFor('scientist')], ['type' => 'sol']];
        $script = [...$this->buildUp(), ...$barOpening, ...$this->finishPhase1(), ...$phase2];
        $recorded = [];
        for ($i = 0; $i < count($script) + 420; $i++) {
            $step = $script[$i] ?? $this->cantinaStep();
            $result = $this->apply($step);
            $recorded[] = ['step' => $step, 'result' => $result,
                'state' => $this->snapshot() + $this->solState($runId) + $this->cantinaState() + $this->apiCalls()];
            if (DB::table('runs')->where('id', $runId)->value('status') !== 'active') {
                break;
            }
        }

        return ['seed' => (string) $seed, 'steps' => $recorded];
    }

    protected function cantinaStep(): array
    {
        $roll = mt_rand(0, 99);

        if ($this->rare && mt_rand(0, 99) < 30) {
            return $this->rareStep();
        }
        if (mt_rand(0, 99) < 45 && ($action = $this->cantinaAction()) !== null) {
            return $action;
        }

        return match (true) {
            $roll < 30 => ['type' => 'sol'],
            $roll < 34 => ['type' => 'grant', 'building' => 44, 'level' => mt_rand(0, 3)],
            $roll < 38 => ['type' => 'grant', 'regolith' => mt_rand(0, 300), 'compounds' => mt_rand(0, 120)],
            $roll < 44 => ['type' => 'grant', 'building' => 52, 'level' => $this->pick([0, 1, 2, 3, 4, 5, 5])],
            $roll < 49 => ['type' => 'grant', 'building' => 25, 'level' => mt_rand(1, 5)],
            $roll < 54 => ['type' => 'grant', 'knowledge' => (int) config('knowledge.trade.id'), 'level' => mt_rand(0, 5)],
            // Knowledge at its limit takes boosts and Sarka's concern out of the draw.
            $roll < 60 => ['type' => 'grant', 'knowledge' => mt_rand(90, 96), 'level' => $this->pick([0, 2, 5, 5])],
            $roll < 64 => ['type' => $this->pick(['hire', 'hire', 'fire']), 'personellId' => AdvisorService::idFor('trader')],
            $roll < 68 => ['type' => 'grant', 'rank' => mt_rand(1, 3)],
            $roll < 76 => ['type' => 'grant', 'organics' => mt_rand(0, 250)],
            $roll < 80 => ['type' => 'grant', 'credits' => $this->pick([0, 40, 300, 2000, 20000])],
            default => $this->solStep(),
        };
    }

    private function rareStep(): array
    {
        $open = fn (string $table) => (int) ($this->rows($table)
            ->filter(fn ($r) => ! $r->is_resolved && $r->expires_tick > $this->tick)->last()?->created_tick ?? 999999);
        $hidden = DB::table('colony_tiles')->where('colony_id', self::COLONY)->where('is_explored', 0)
            ->orderBy('ring')->orderBy('q')->orderBy('r')->first();

        return match (mt_rand(0, 6)) {
            0 => ['type' => 'resolveConcern', 'concern' => $open('bar_concerns'), 'knowledgeId' => $this->pick([91, 92, 93, 94, 95])],
            1 => ['type' => 'resolveInformation', 'encounter' => $open('bar_information_encounters'), 'knowledgeId' => $this->pick([92, 94])],
            2 => $hidden === null ? ['type' => 'sol'] : ['type' => 'explore', 'q' => $hidden->q, 'r' => $hidden->r],
            3 => ['type' => 'grant', 'building' => 55, 'level' => mt_rand(0, 3)],
            4 => ['type' => 'grant', 'compounds' => $this->pick([0, 45, 200]), 'credits' => 20000],
            // A cantina and knowledge buildings, so that the figures come and the boosts have a target.
            5 => ['type' => 'grant', 'building' => $this->pick([52, 27, 46, 44, 41]), 'level' => mt_rand(1, 3), 'tile' => 99],
            default => $this->buyStep(),
        };
    }

    /** Aims mostly at something still open, sometimes at something done or missing. */
    private function cantinaAction(): ?array
    {
        $pickName = function (string $table, \Closure $name, \Closure $open): int {
            $rows = $this->rows($table);
            $wanted = $rows->filter($open);
            $from = mt_rand(0, 9) > 0 && $wanted->isNotEmpty() ? $wanted : $rows;

            return $from->isEmpty() || mt_rand(0, 29) === 0 ? 999999 : $name($this->pick($from->values()->all()));
        };
        $knowledge = fn () => $this->pick([null, 90, 91, 92, 93, 94, 94, 95]);
        $duration = (int) config('game.bar.encounter.offer_duration');
        $offers = fn () => $pickName('bar_offers', fn ($r) => (int) $r->roll_key,
            fn ($r) => ! $r->is_accepted && $r->expires_tick > $this->tick);
        $met = DB::table('colony_path_levels')->where('colony_id', self::COLONY)->orderBy('entity_key')->pluck('entity_key')->all();

        return match (mt_rand(0, 13)) {
            0, 1 => ['type' => 'acceptOffer', 'offer' => $offers(),
                'characterSlug' => $this->pick([null, null, 'mechanic', 'gambler', 'nobody'])],
            2, 3 => ['type' => 'negotiate', 'offer' => $offers()],
            4 => ['type' => 'acceptEncounter', 'encounter' => $pickName('bar_encounters',
                fn ($r) => (int) $r->expires_tick - $duration, fn ($r) => ! $r->is_accepted && $r->expires_tick > $this->tick)],
            5, 6 => ['type' => 'resolveConcern', 'concern' => $pickName('bar_concerns', fn ($r) => (int) $r->created_tick,
                fn ($r) => ! $r->is_resolved && $r->expires_tick > $this->tick), 'knowledgeId' => $knowledge()],
            7 => ['type' => 'resolveInformation', 'encounter' => $pickName('bar_information_encounters',
                fn ($r) => (int) $r->created_tick, fn ($r) => ! $r->is_resolved && $r->expires_tick > $this->tick),
                'knowledgeId' => $knowledge()],
            8 => $this->buyStep(),
            9, 10 => ['type' => 'converse', 'character' => mt_rand(0, 2) === 0 ? 'bartender'
                : $this->pick($met !== [] && mt_rand(0, 3) > 0 ? $met : array_keys(config('characters'))),
                'ap' => $this->pick([...array_values(config('path_depth.conversation_options')), 4])],
            11 => ['type' => 'talkToBartender', 'knowledgeId' => $this->pick([90, 91, 92, 93, 94, 95, 96, 12])],
            12 => ['type' => 'hire', 'personellId' => AdvisorService::idFor('trader')],
            default => $this->pick([['type' => 'openMerchant'], ['type' => 'explore', ...$this->tileWhere('%')]]),
        };
    }

    private function buyStep(): array
    {
        $visit = $this->rows('merchant_visits')->last();
        $types = array_keys(config('game.merchant.items'));

        return ['type' => 'buyItem', 'visit' => $visit === null || mt_rand(0, 9) === 0 ? 999999 : (int) $visit->tick_start,
            'item' => $this->pick($types)];
    }

    private function rowId(string $table, int $name): int
    {
        return array_search((string) $name, $this->names[$table], true) ?: 999999;
    }

    private function cantinaRequest(array $step): ?TestResponse
    {
        $base = '/api/v1/colony';
        $knowledge = array_filter(['knowledge_id' => $step['knowledgeId'] ?? null], fn ($v) => $v !== null);

        return match ($step['type']) {
            'acceptOffer' => $this->postJson("{$base}/bar/accept/".$this->rowId('bar_offers', $step['offer']),
                ['character_slug' => $step['characterSlug']]),
            'negotiate' => $this->postJson("{$base}/bar/negotiate/".$this->rowId('bar_offers', $step['offer'])),
            'acceptEncounter' => $this->postJson("{$base}/bar/accept-encounter/".$this->rowId('bar_encounters', $step['encounter'])),
            'resolveConcern' => $this->postJson("{$base}/bar/concern/".$this->rowId('bar_concerns', $step['concern']), $knowledge),
            'resolveInformation' => $this->postJson("{$base}/bar/information-encounter/"
                .$this->rowId('bar_information_encounters', $step['encounter']), $knowledge),
            'buyItem' => $this->postJson("{$base}/merchant/buy/".(int) (DB::table('merchant_items')
                ->join('merchant_visits', 'merchant_visits.id', '=', 'merchant_items.visit_id')
                ->where('merchant_visits.colony_id', self::COLONY)->where('tick_start', $step['visit'])
                ->where('item_type', $step['item'])->value('merchant_items.id') ?? 999999)),
            'openMerchant' => $this->postJson("{$base}/merchant/visit/"
                .(int) ($this->rows('merchant_visits')->last()->id ?? 999999).'/open'),
            'converse' => $this->postJson("{$base}/path-depth/character/{$step['character']}/invest", ['ap' => $step['ap']]),
            'talkToBartender' => $this->postJson("{$base}/bar/talk-to-bartender", ['knowledge_id' => $step['knowledgeId']]),
            default => null,
        };
    }

    protected function apply(array $step): array
    {
        if (($response = $this->cantinaRequest($step)) !== null) {
            $this->assertContains($response->status(), [200, 422], json_encode([$step, $response->json()]));

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }
        if ($step['type'] === 'grant') {
            if (isset($step['building'])) {
                DB::table('colony_buildings')->updateOrInsert(
                    ['colony_id' => self::COLONY, 'building_id' => $step['building'], 'instance_id' => 1],
                    ['level' => $step['level'], 'status_points' => 20]
                    + (isset($step['tile']) ? ['tile_x' => $step['tile'], 'tile_y' => $step['tile']] : []));
            }
            if (isset($step['knowledge'])) {
                DB::table('colony_researches')->updateOrInsert(
                    ['colony_id' => self::COLONY, 'research_id' => $step['knowledge']], ['level' => $step['level']]);
            }
            if (isset($step['rank'])) {
                DB::table('advisors')->where('colony_id', self::COLONY)->where('personell_id', AdvisorService::idFor('trader'))
                    ->update(['rank' => $step['rank']]);
            }
        }

        return parent::apply($step);
    }

    protected function eventPrefixes(): array
    {
        return [...parent::eventPrefixes(), 'merchant.', 'hangar.', 'trade.', 'knowledge.'];
    }

    private function rows(string $table): Collection
    {
        return DB::table($table)->where('colony_id', self::COLONY)->orderBy('id')->get();
    }

    protected function cantinaState(): array
    {
        $int = fn ($v) => $v === null ? null : (int) $v;
        $visits = $this->rows('merchant_visits');
        $duration = (int) config('game.bar.encounter.offer_duration');
        $columns = ['bar_offers' => fn ($r) => (int) $r->roll_key, 'bar_encounters' => fn ($r) => (int) $r->expires_tick - $duration,
            'bar_concerns' => fn ($r) => (int) $r->created_tick, 'bar_information_encounters' => fn ($r) => (int) $r->created_tick];
        foreach ($columns as $table => $name) {
            foreach ($this->rows($table) as $row) {
                $this->names[$table][$row->id] = (string) $name($row);
            }
        }
        $info = DB::table('colony_information_pool_state')->where('colony_id', self::COLONY)->first();
        $bartender = DB::table('colony_bartender_state')->where('colony_id', self::COLONY)->first();
        $cast = DB::table('cantina_casts')->where('colony_id', self::COLONY)->first();
        $tables = ['offer' => 'bar_offers', 'encounter' => 'bar_encounters', 'concern' => 'bar_concerns',
            'information' => 'bar_information_encounters'];
        $figure = function (string $key) use ($tables) {
            [$kind, $id] = [strtok($key, '_'), strtok('')];

            return isset($tables[$kind]) ? $kind.'_'.$this->names[$tables[$kind]][(int) $id] : $key;
        };

        return [
            'offers' => $this->rows('bar_offers')->map(fn ($o) => [(int) $o->roll_key, $o->visit_id !== null,
                (int) $o->give_resource_id, (int) $o->give_amount, (int) $o->get_resource_id, (int) $o->get_amount,
                (int) $o->expires_tick, (bool) $o->is_accepted, (bool) $o->is_negotiated])->all(),
            'encounters' => $this->rows('bar_encounters')->map(fn ($e) => [$e->type, $int($e->give_resource_id), $int($e->give_amount),
                (int) $e->credits_amount, $int($e->duration_ticks), (int) $e->expires_tick, (bool) $e->is_accepted,
                (bool) $e->resolved, $int($e->ends_tick)])->all(),
            'concerns' => $this->rows('bar_concerns')->map(fn ($c) => [$c->character_slug, (int) $c->created_tick,
                (int) $c->expires_tick, (bool) $c->is_resolved])->all(),
            'informations' => $this->rows('bar_information_encounters')->map(fn ($c) => [$c->character_slug, $c->outcome_key,
                (int) $c->created_tick, (int) $c->expires_tick, (bool) $c->is_resolved])->all(),
            'visits' => $visits->map(fn ($v) => [(int) $v->tick_start, (int) $v->tick_end,
                DB::table('merchant_items')->where('visit_id', $v->id)->orderBy('id')->get()
                    ->map(fn ($i) => [$i->item_type, (int) $i->cost_credits, (bool) $i->sold])->all()])->all(),
            'codex' => DB::table('character_codex_entries')->where('user_id', self::USER)
                ->selectRaw('character_slug, count(*) as entries')->groupBy('character_slug')->orderBy('character_slug')->get()
                ->map(fn ($c) => [$c->character_slug, (int) $c->entries])->all(),
            'relationships' => DB::table('colony_path_levels')->where('colony_id', self::COLONY)->where('kind', 'character')
                ->orderBy('entity_key')->get()->map(fn ($r) => [$r->entity_key, (int) $r->level, (int) $r->ap_spend])->all(),
            'bartender' => $bartender === null ? null : [(int) $bartender->interaction_count, (int) $bartender->last_interaction_tick],
            'used' => [(bool) ($info->deva_buff_used ?? false), (bool) ($info->deva_knowledge_used ?? false),
                (bool) ($info->lenn_nav_used ?? false), (bool) ($info->lenn_knowledge_used ?? false),
                (bool) ($info->active_drill_buffer ?? false), (bool) ($info->active_nav_voucher ?? false)],
            'vouchers' => $this->rows('colony_building_discount_vouchers')
                ->map(fn ($v) => [(int) $v->discount_pct, $int($v->expires_tick), $v->consumed_tick !== null])->all(),
            'cast' => $cast === null ? null : [(int) $cast->tick, (int) $cast->size,
                array_map($figure, json_decode((string) $cast->figures, true))],
            'ships' => $this->rows('colony_ships')->map(fn ($s) => [(int) $s->ship_id, $int($s->bay), $s->ship_state,
                $int($s->deliver_at_tick), $int($s->pending_until_tick)])->all(),
        ];
    }
}
