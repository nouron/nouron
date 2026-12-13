<?php

/**
 * Exports the Laravel game config to JSON for the Godot port.
 * config/*.php stays the single source of truth — run this after every balance change:
 *
 *   php godot/tools/export_config.php
 */
if (! function_exists('env')) {
    function env(string $key, mixed $default = null): mixed
    {
        return $default;
    }
}

$root = dirname(__DIR__, 2);
$out = $root.'/godot/data';

$files = [
    'game.json' => $root.'/config/game.php',
    'buildings.json' => $root.'/config/buildings.php',
    // Reference data that is not in config/ (levelup AP, prerequisites, instancing).
    'ref_buildings.json' => $root.'/database/seeders/data/buildings.php',
    'advisors.json' => $root.'/config/advisors.php',
    'missions.json' => $root.'/config/missions.php',
    'ships.json' => $root.'/config/ships.php',
    'knowledge.json' => $root.'/config/knowledge.php',
    'path_depth.json' => $root.'/config/path_depth.php',
    'characters.json' => $root.'/config/characters.php',
    'ref_ships.json' => $root.'/database/seeders/data/ships.php',
    'ref_personell.json' => $root.'/database/seeders/data/personell.php',
    'ref_researches.json' => $root.'/database/seeders/data/researches.php',
];

// German UI strings (lang/de/*.php stays the source). Only the files the Godot screens use.
$lang = [];
foreach (['colony', 'techtree', 'resources', 'trust', 'knowledge', 'advisors', 'run', 'missions', 'ships', 'pathdepth', 'nexusdb', 'buildings', 'characters', 'command_center', 'lobby', 'comm_log', 'entity_chip', 'settings'] as $group) {
    $lang[$group] = require $root.'/lang/de/'.$group.'.php';
}
file_put_contents($out.'/lang_de.json', json_encode($lang, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n");
echo "wrote godot/data/lang_de.json\n";

foreach ($files as $name => $path) {
    $data = require $path;
    file_put_contents($out.'/'.$name, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n");
    echo "wrote godot/data/$name\n";
}

copy($root.'/data/cantina_hotspots.json', $out.'/cantina_hotspots.json');
echo "wrote godot/data/cantina_hotspots.json\n";

copy($root.'/frontend/src/lib/cantina-seats.json', $out.'/cantina_seats.json');
echo "wrote godot/data/cantina_seats.json\n";
