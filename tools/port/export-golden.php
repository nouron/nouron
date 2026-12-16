<?php

// Reference values computed by the PHP game. Run: php tools/port/export-golden.php
require __DIR__.'/bootstrap.php';

use App\Services\ColonyTileService;
use App\Services\FindPoolService;
use App\Services\RunProgressService;
use App\Support\RunSeed;
use App\Support\SeededRandom;

$seeds = [0, 1, 42, 123456789, 0x7FFFFFFFFFFF, PHP_INT_MAX];
$ranges = [[0, 99], [0, 8], [0, 1], [0, 7], [5, 5], [-3, 3], [0, 255], [0, 3000000000], [0, 4294967295]];

$sequences = [];
foreach ($seeds as $seed) {
    $rng = SeededRandom::generator($seed);
    $draws = [];
    foreach (range(1, 4) as $round) {
        foreach ($ranges as [$min, $max]) {
            $draws[] = [$min, $max, $rng->getInt($min, $max)];
        }
    }
    $sequences[] = ['seed' => (string) $seed, 'draws' => $draws, 'reduced' => (string) RunSeed::reduce($seed)];
}
$texts = ['', 'a', '42|nexus', 'Kolonie äöü', str_repeat('x', 100)];
writeJson('test/golden/rng.json', [
    'sequences' => $sequences,
    'crc32' => array_map(fn ($t) => [$t, crc32($t)], $texts),
]);

$tiles = app(ColonyTileService::class);
$finds = app(FindPoolService::class);
$maps = [];
foreach ([0, 1, 2, 3, 7, 42, 99, 1000, 31337, 123456789, 0x7FFFFFFFFFFF, PHP_INT_MAX] as $seed) {
    $maps[] = ['seed' => (string) $seed, 'tiles' => $finds->assign($tiles->randomizeOuterRingRows($seed), $seed)];
}
writeJson('test/golden/maps.json', $maps);

$progress = app(RunProgressService::class);
$draws = [];
foreach (array_merge(range(0, 60), [123456789, 0x7FFFFFFFFFFF, PHP_INT_MAX]) as $seed) {
    foreach ([null, 'sciencelab', 'hangar', 'bar'] as $opening) {
        $draws[] = [(string) $seed, $opening, $progress->selectObjectives($seed, $opening)];
    }
}
writeJson('test/golden/objectives.json', $draws);
