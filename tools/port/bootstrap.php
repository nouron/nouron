<?php

use Illuminate\Contracts\Console\Kernel;

// Boots the PHP game (config only, no database) for the TypeScript port exporters.
require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

/** Writes pretty JSON below game/. */
function writeJson(string $path, mixed $data): void
{
    $file = __DIR__.'/../../game/'.$path;
    file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n");
    echo "wrote {$file}\n";
}
