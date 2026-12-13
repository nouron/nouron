<?php

// Exports config/*.php and the reference data to game/src/data/. Run: php tools/port/export-data.php
require __DIR__.'/bootstrap.php';

$config = [];
foreach (['game', 'buildings', 'advisors', 'knowledge', 'missions', 'path_depth', 'ships', 'researches', 'characters', 'tile_types'] as $name) {
    $config[$name] = require config_path("{$name}.php");
}
// Server-only settings have no meaning in the offline game.
unset($config['game']['playtest']);
writeJson('src/data/config.json', $config);

$reference = [];
foreach (['resources', 'buildings', 'personell', 'researches', 'ships', 'building_costs'] as $table) {
    $reference[$table] = require database_path("seeders/data/{$table}.php");
}
writeJson('src/data/reference.json', $reference);
