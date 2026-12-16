<?php

namespace Tests\Port;

use App\Models\User;
use App\Services\AdvisorService;
use App\Services\OnboardingService;
use App\Services\TickService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Translation\Translator;
use Laravel\Sanctum\Sanctum;

require_once __DIR__.'/ExportColonyGoldenTest.php';

/**
 * Not part of the suite. The colony recording with status and body of every answer the colony screen
 * gets back for an action: bin/phpunit tools/port/ExportApiGoldenTest.php --filter test_export_api_writes
 */
class ExportApiGoldenTest extends ExportColonyGoldenTest
{
    private const PATHS = [
        '/colony/tile/explore', '/colony/tile/deep-scan', '/colony/tile/salvage',
        '/colony/building/place', '/colony/building/invest', '/colony/building/repair', '/colony/building/secure',
        '/colony/building/leveldown', '/sol/next', '/hint/dismiss',
    ];

    /** @var list<array{method: string, path: string, body: mixed, status: int, response: mixed}> */
    private array $calls = [];

    /** Records the advisor, techtree and command center screens instead of the colony screen. */
    private bool $screens = false;

    private int $snapshots = 0;

    private function recorded(string $path): bool
    {
        if (! $this->screens) {
            return in_array($path, self::PATHS, true);
        }

        return $path === '/sol/next' || preg_match('#^/(advisors/|techtree/research/|colony/stipend$|colony/nexus/)#', $path) === 1;
    }

    public function deleteJson($uri, array $data = [], array $headers = [], $options = 0)
    {
        $response = parent::deleteJson($uri, $data, $headers, $options);
        $path = substr($uri, strlen('/api/v1'));
        if ($this->recorded($path)) {
            $this->calls[] = ['method' => 'DELETE', 'path' => $path, 'body' => null,
                'status' => $response->status(), 'response' => $response->json()];
        }

        return $response;
    }

    public function postJson($uri, array $data = [], array $headers = [], $options = 0)
    {
        $response = parent::postJson($uri, $data, $headers, $options);
        $path = substr($uri, strlen('/api/v1'));
        if ($this->recorded($path)) {
            $this->calls[] = ['method' => 'POST', 'path' => $path, 'body' => (object) $data,
                'status' => $response->status(), 'response' => $response->json()];
        }

        return $response;
    }

    public function test_export_colony(): void
    {
        $this->markTestSkipped('recorded by ExportColonyGoldenTest');
    }

    public function test_export_api_writes(): void
    {
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 504) as $seed) {
            DB::table('user_preferences')->delete();
            $runs[] = $this->playColonyRun($seed);
        }
        file_put_contents(base_path('game/test/golden/api-writes.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(4, $runs);
    }

    public function test_export_api_screens(): void
    {
        $this->screens = true;
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        config(self::OVERRIDES);
        config(['game.bypass.ap_checks' => false, 'game.bypass.resource_costs' => false,
            'game.bypass.supply_checks' => false, 'game.bypass.victory' => false]);
        app()->instance(TickService::class, new TickService(0));
        $runs = [];
        foreach (range(501, 504) as $seed) {
            DB::table('user_preferences')->delete();
            Cache::flush();
            $this->snapshots = 0;
            $runs[] = $this->playColonyRun($seed);
        }
        file_put_contents(base_path('game/test/golden/api-screens.json'),
            json_encode(['overrides' => self::OVERRIDES, 'runs' => $runs], JSON_THROW_ON_ERROR)."\n");
        $this->assertCount(4, $runs);
    }

    public function test_export_api_nexus_db(): void
    {
        app()->instance('translator', new class(app('translation.loader'), 'de') extends Translator
        {
            public function get($key, array $replace = [], $locale = null, $fallback = true)
            {
                return '⟦'.$key.($replace === [] ? '' : '|'.json_encode($replace, JSON_UNESCAPED_UNICODE)).'⟧';
            }
        });
        app()->instance(TickService::class, new TickService(0));
        DB::table('user_preferences')->delete();
        app(OnboardingService::class)->resetColonyToSol1(self::USER, self::COLONY, 501);
        DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->update(['started_at' => now()]);
        Sanctum::actingAs(User::find(self::USER));
        $response = $this->getJson('/api/v1/nexus-db');
        $response->assertOk();
        file_put_contents(base_path('game/test/golden/api-nexus-db.json'), json_encode($response->json(), JSON_THROW_ON_ERROR)."\n");
    }

    protected function apply(array $step): array
    {
        if ($step['type'] === 'importCompounds' || $step['type'] === 'importDelayed') {
            $response = $step['type'] === 'importCompounds'
                ? $this->postJson('/api/v1/colony/nexus/import-compounds', ['amount' => $step['amount']])
                : $this->postJson('/api/v1/colony/nexus/import-delayed', ['resource_id' => $step['resourceId'], 'amount' => $step['amount']]);
            $this->assertContains($response->status(), [200, 422], (string) $response->getContent());

            return array_filter(['ok' => $response->json('ok'), 'error' => $response->json('error')], fn ($v) => $v !== null);
        }
        if ($step['type'] === 'leveldown') {
            $query = http_build_query(['building_id' => $step['buildingId'], 'instance_id' => $step['instanceId']]);
            $response = $this->getJson("/api/v1/colony/building/leveldown-preview?{$query}");
            $this->calls[] = ['method' => 'GET', 'path' => "/colony/building/leveldown-preview?{$query}", 'body' => null,
                'status' => $response->status(), 'response' => $response->json()];
        }
        if ($step['type'] === 'dismiss') {
            $this->postJson('/api/v1/hint/dismiss', ['hint_key' => $step['key']]);

            return ['ok' => true];
        }

        return parent::apply($step);
    }

    protected function colonyStep(): array
    {
        if ($this->screens) {
            return match (mt_rand(0, 19)) {
                0 => ['type' => 'grant', 'building' => $this->pick([31, 54]), 'level' => $this->pick([0, 1, 1, 2])],
                1 => ['type' => 'importCompounds', 'amount' => mt_rand(1, 40)],
                2 => ['type' => 'importDelayed', 'resourceId' => $this->pick([3, 5]), 'amount' => mt_rand(1, 40)],
                3, 4, 5 => ['type' => 'research', 'id' => mt_rand(90, 96), 'order' => 'add', 'ap' => mt_rand(1, 4)],
                6 => ['type' => $this->pick(['hire', 'hire', 'fire', 'promote']), 'personellId' => $this->pick(AdvisorService::allIds())],
                7 => ['type' => $this->pick(['deliver', 'repay'])],
                default => parent::colonyStep(),
            };
        }
        if (mt_rand(0, 14) === 0) {
            return ['type' => 'dismiss', 'key' => $this->pick(['hint_explore', 'hint_cc', 'hint_harvester', 'visit_colony', 'hint_repair'])];
        }

        return parent::colonyStep();
    }

    protected function snapshot(): array
    {
        $calls = $this->calls;
        $this->calls = [];
        if ($this->screens && $this->snapshots++ % 4 === 0
            && DB::table('runs')->where('user_id', self::USER)->where('status', 'active')->exists()) {
            foreach (['/advisors', '/techtree', '/command-center'] as $path) {
                $response = $this->getJson('/api/v1'.$path);
                $calls[] = ['method' => 'GET', 'path' => $path, 'body' => null,
                    'status' => $response->status(), 'response' => $response->json()];
            }
        }

        return parent::snapshot() + ['api' => $calls];
    }
}
