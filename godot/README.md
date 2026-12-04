# Nouron — Godot-Port (MVP-Spike, Branch zum Wegwerfen)

Ziel: Offline-Mobile (Android zuerst), Spiellogik 1:1 aus Laravel übernommen.
Laravel/Frontend bleiben unberührt; `config/*.php` ist weiter die Quelle der Wahrheit.

## Befehle

```bash
php godot/tools/export_config.php                                   # config/*.php -> godot/data/*.json (nach jedem Balance-Pass)
godot --headless --path godot --import                              # einmalig: class_name-Cache
godot --headless --path godot -s res://tests/run_tests.gd           # Tests (Exit-Code 1 bei Fehlern)
godot --path godot                                                  # Spiel starten (Godot 4.4.x)
```

## Stand

| Portiert | Quelle in Laravel |
|---|---|
| Kosten (Errichtung, Level-Up, Platzierung) | `BuildingCostService` |
| AP-Pool, Level-Up per AP, AP-Deckel je Gebäude und Sol | `BuildingService::invest`, `BuildingApCapService` |
| Versorgung, Kolonisten, Beschäftigung, Besetzungsgrad | `ResourcesService` |
| Sol-Ende: Verfall, Harvester (konstant, Vorkommen), Bioanlage-Kurve, Nahrung | `GameTick` |
| Speichern/Laden (JSON, `user://savegame.json`) | — (neu) |

Nicht portiert: Trust, Begegnungen, Berater, Credits, Bar, Händler, Forschung, Hexfeld, Techtree, Übersetzungen.

## Annahmen im MVP (gegen Laravel prüfen)

- Organika-Startbestand 20 (steht in keiner Config).
- Level-Up-Regolith wird beim ersten investierten AP eines Zyklus bezahlt (0→1 ist bei Platzierung vorausbezahlt).
- Level-Up passiert automatisch, sobald der AP-Schwellwert erreicht ist (in Laravel getrennter Schritt).
- AP-Pool = Basis (`ap.base`) pro Sol, ohne Berater.
- Ein fester Harvester-Platz (`regolith_y1_d1`, 240 Regolith), keine Kachelkarte.
- UI-Texte inline Deutsch; echte Übersetzungen später aus `lang/de/*.php`.

## Offen für Android

Export-Preset und APK-Build brauchen Android SDK/JDK + Export-Templates (im Container nicht vorhanden) — auf dem Entwicklungsrechner einrichten.
GUT (Test-Addon) war im Container nicht erreichbar; `tests/run_tests.gd` ist ein minimaler Ersatz.
