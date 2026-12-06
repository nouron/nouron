# Plan: Run-Ziele und Run-Ende (Godot-Port)

Quelle: `RunProgressService` (858 Zeilen), `RunTaskCatalog`, `NexusRepaymentService`, `NexusDeliveryService`, `config/game.php` (`run.*`), Lobby/Ergebnis im Frontend. 1:1 übernehmen, nichts Neues. Stand: Plan, noch kein Code.

## Bausteine (Reihenfolge)

| Block | Inhalt | Laravel |
|---|---|---|
| R0 | Run-Zustand in `NColony`: `phase` (1/2), `phase2_start_tick`, `status` (läuft/gewonnen/verloren), `fail_reason`, `objectives[]` (task_key, target, current, streak, done), Nexus-Ereignis-Marker | `Run`, `RunObjective` |
| R1 | Phase 1: 7 Kriterien (CC Stufe 2, Harvester, Wohnhabitat, Agrardom, Uplink, Pfadgebäude, 2 Berater) → Übergang in Phase 2, Ziele ziehen (seed-deterministisch, Eröffnung beachten) | `phase1Criteria`, `transitionToPhase2`, `selectObjectives` |
| R2 | Ziel-Tracker je Sol (Zähler/Serie). Ohne Hangar tragbar: Senior-Berater, Kreditreserve, Kolonie-Wohlstand, Forschungsvorsprung, Selbstversorgung, Bau-Ausstoß, Handelsvolumen, Forschungsbreite, Cantina-Kreis. **Raus bis Hangar:** Expeditions-Abdeckung, Missions-Vielfalt | `updateObjectiveProgress` |
| R3 | Nexus: Rückzahlung und Lieferung (Siegbedingung), Interventionen/Checkpoints, Warnungen (Phase-1-Frist, Vertrauen) | `NexusRepaymentService`, `NexusDeliveryService`, `checkNexusInterventions` |
| R4 | Fail-States (Schulden-Schwelle, Vertrauen < Schwelle, Frist) und `endRun`, Score | `checkFailStates`, `endRun`, `calculateScore` |
| R5 | UI: Zielanzeige (Phase 2), Ergebnis-Screen, Neustart/Lobby | Svelte `(infra)` |

Vor R1: `config/game.php` `run.*` lesen und per `export_config.php` exportieren (falls noch nicht), Texte aus `lang/de/run.php`.

## Risiken
- Größte Einzelposition; R2 hat ~10 Tracker mit je eigener Regel.
- Ziele, die Hangar/Missionen brauchen, fehlen im Port-Pool; Auswahl-Regel (`fitsDraw`, Kategorien/Horizonte) muss mit kleinerem Pool noch aufgehen.
- Balance (Siegquote) ist im Original bot-gemessen; im Port nicht nachmessbar. Nur Werte übernehmen.
