<?php

namespace Tests\Port;

use App\Services\TickService;
use Illuminate\Support\Facades\DB;
use Illuminate\Translation\Translator;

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

    public function postJson($uri, array $data = [], array $headers = [], $options = 0)
    {
        $response = parent::postJson($uri, $data, $headers, $options);
        $path = substr($uri, strlen('/api/v1'));
        if (in_array($path, self::PATHS, true)) {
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

    protected function apply(array $step): array
    {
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
        if (mt_rand(0, 14) === 0) {
            return ['type' => 'dismiss', 'key' => $this->pick(['hint_explore', 'hint_cc', 'hint_harvester', 'visit_colony', 'hint_repair'])];
        }

        return parent::colonyStep();
    }

    protected function snapshot(): array
    {
        $calls = $this->calls;
        $this->calls = [];

        return parent::snapshot() + ['api' => $calls];
    }
}
