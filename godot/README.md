# Nouron — Godot-Port (MVP-Spike, Branch zum Wegwerfen)

Ziel: Offline-Mobile (Android zuerst), Spiellogik 1:1 aus Laravel übernommen.
Laravel/Frontend bleiben unberührt; `config/*.php` ist weiter die Quelle der Wahrheit.

## Befehle

```bash
php godot/tools/export_config.php                                   # config/*.php -> godot/data/*.json (nach jedem Balance-Pass)
godot --headless --path godot --import                              # einmalig: class_name-Cache
godot --headless --path godot -s res://tests/run_tests.gd           # Tests (Exit-Code 1 bei Fehlern)
godot --path godot                                                  # Spiel starten (Godot 4.7.x)
```

## Stand

| Portiert | Quelle in Laravel |
|---|---|
| Hinweisleiste (20 Regeln) und „Gebäude fertig“-Texte | `OnboardingHintService` |
| Agrardom vor Fokus-Gebäuden und Kommandozentrale 2, Wegwahl-Sperre | `PathBuildingGateService`, `ColonyController` |
| Stufen-Sperre (Kommandozentrale), Versorgungs-Sperre beim Ausbau, Nahrungsreserve beim Händler | `BuildingService::ccLevelTooLow`, `ColonyController::levelUpBlockedBySupply`, `BarService` |
| Kosten (Errichtung, Level-Up, Platzierung) | `BuildingCostService` |
| Hexkarte: Ring 0–3 (Ring 3 nur 9 Felder), zwei vorerkundete Regolith-Felder mit Kontrastpaar | `OnboardingService::seedStartingTiles`, `ColonyTileService` |
| Koloniezone je CC-Stufe, Erkunden (AP je Ring), „Bauen deckt auf“ | `ColonyTileService`, `ColonyController::placeBuilding` |
| Bauen auf Kachel (1 AP, Kosten, Voraussetzungen, Kolonisten-Gate), Harvester verlegen (AP je Hex, 1 Sol Transit) | `ColonyController::placeBuilding` |
| Reparatur (1 AP, 3 Zustandspunkte, 1 Regolith je Punkt; Kommandozentrale und Harvester ohne Regolith) | `ColonyController::repairBuilding` |
| Rückbau: eine Stufe, kostenlos, keine Rückerstattung; Stufe 0 räumt das Feld, Baustelle abbrechen, Vorschau-Dialog mit Folgen | `BuildingService::leveldown`, `leveldownPreview` |
| AP-Pool, Level-Up per AP, AP-Deckel je Gebäude und Sol | `BuildingService::invest`, `BuildingApCapService` |
| Versorgung, Kolonisten, Beschäftigung, Besetzungsgrad | `ResourcesService` |
| Sol-Ende: Verfall (min. Stufe 1), Harvester je Kachel mit Vorkommen, Agrardom-Kurve, Nahrung | `GameTick` |
| Vertrauen 0–100: Basis + Gebäude (`trust_per_lv`) + Ereignisse (Profile, Sicherheitszentrale) + Hungerabzug; Stufe gibt absolute AP im Sol-Pool | `TrustService`, `GameTick` 8b |
| Startzustand: CC, Harvester (1,0) und Wohnhabitat (0,1) auf Stufe 1, Zustand 16/20, Organika 10 | `OnboardingService` |
| Screen: Header mit AP-Ring, Ressourcenleiste, Hexkarte mit Grafiken, Feld-Panel, Baumenü, „Sol beenden“ | `frontend/src/routes/(game)/colony` |
| Kenntnisse (Logik ohne Screen): Voraussetzungs-Gebäude, 1 AP je Invest, Deckel pro Kenntnis und Sol, CC-Gate ab Stufe 4, Stufenaufstieg, Trust-Ereignis | `ResearchService` |
| Credits (Start 3000 = Nexus-Darlehen, Zuschuss + Uplink-Relais je Sol, Nexus-Schuld) und Berater (4 Typen, Plätze nach CC-Stufe, Pfad-Gebäude-Gate, Anwerben/Entlassen/Befördern, Unterhalt, Pool-AP und Fach-Deckel nach Rang), Berater-Screen | `AdvisorService`, `AdvisorController`, `GameTick` 8c/8d/9 |
| Cantina-Gäste (Block 2): Tauschangebote nach Cantina-Stufe und Konsul-Rang, Handelsvorteil (Konsul, Handelsposten, Kenntnis Handel, stiller Deckel), Annehmen, Verhandeln mit verdeckter Chance; Cantina-Screen als Liste | `BarService`, `TradeAdvantageService` |
| Reisender Händler (Block 4): Besuche ab Sol 15–20, danach alle 5–8 Sole, 2 Sole Aufenthalt, Sonderwaren für Credits (Handelsposten-Rabatt), Alltagsgeschäft-Lose, Marktbericht nach Konsul-Rang | `MerchantService` |
| Cantina-Begegnungen (Block 3a): Einsatz, Auktion, Kontrakt; Anliegen (3b): 9 Figuren (Schmuggler schenkt ein Schiff), Gutscheine auf Bau-AP; Informationen (3c, Deva/Lenn: Kenntnis-Schub und Erzählung; Nav-Rabatt = eine kostenlose Erkundung), Geschichten (3d) | `BarService` |
| Cantina-Besetzung (`NPresence`), Beziehungen (`NPathDepth`), Tomas (`NBartender`), Kodex-Fortschritt (`NCodex`), Missionsfamilien-Training | `CantinaPresenceService`, `PathDepthService`, `CharacterCodexService` |
| Mission Control (`NLobbyView`, `NHistory`), Sol-Bericht (`NSolReport`, `NSolReportView`), Icon-Navigation (`NNavBar`, `NIcon`) | `lobby`, `SolReportService`, `BottomNav` |
| Kolonieprotokoll (`NCommLog`, `NCommLogSheet`) | `CommLogController` (Entity-Chips für Gebäude und Kenntnisse, ohne Tooltip und Nexus-DB-Link) |
| Nexus-Import (`NNexusImport`) + Sturmfront-Karte in der Kommandozentrale (`NRunSheet`) | `NexusImportService`, `ColonyController::nexusImport*`, `GameTick::processNexusImportDeliveries` |
| Cantina-Szene (`NCantinaSheet`, `NCantinaSeats`), Hangar-Karussell (`NHangarSheet`), Nexus-DB (`NArchiveSheet`) | `cantina`, `cantinaSeats.ts`, `hangar`, `nexus-db` (Dialoge als Schublade statt Modal, Tabellen in Nexus-DB als Zeilen) |
| Datenarchiv (`NArchiveSheet`): Kodex + Nexus-DB | `codex`, `nexus-db` Seiten |
| Techtree-Graph (`NTechGraph`, `NTechGraphView`): Gebäude, Kenntnisse, Schiffe, Berater in Phasen-Bändern mit Pfeilen, Detail je Typ, Labor-Vorschau (Fortschritt in Worten ohne Labor) | `TechtreeGraph`, `TechtreeController` |
| Hangar (`NHangar`, `NHangarSheet`): Buchten nach Ausbaustufe, Geschenk-Drohne, Schiff bestellen (Credits, Nexus-Kredit, Konsul-AP), wartende Schiffe mit Verfall, Reparatur, Missionen (Kosten, Erfolgschance, Verschleiß, Rückruf, Abbruch, Belohnungen, Schwierigkeit), Vertrauen aus Schiffen. Funde: Verteilung bei Kartenstart, Tiefenscan, Selbstbergung ohne Hangar, Bergungsflug. Ruinen-Expedition fehlt (Laravel erzeugt nirgends Ruinenfelder) | `HangarService`, `GameTick` |
| Run-Ziele und -Ende (R0–R5): Phase 1 (7 Kriterien, Frist Sol 20), Phase 2 mit 3 gezogenen Zielen, Nexus-Darlehen und -Lieferung, Kontrollpunkte, Schuldenlimit, Vertrauenskollaps, Zeitlimit Sol 100, Score; Ziele-Screen mit Ergebnis | `RunProgressService`, `Nexus*Service` |
| Begegnungen: Sturmfront (Vorwarnung 2 Sole, Sichern 1 AP/Gebäude, Ausgang je Gebäude, Rückbau bei kritisch, Vertrauen einmal), Geologische Instabilität (Harvester 3 Sole aus), Krankheitswelle (nur bei Hunger/Unruhe, −1 AP für 5 Sole) | `GameTick::processEncounters`, `EncounterService`, `StormFrontService` |
| Kenntnis-Effekte: Trust-Anteil, Geologie (Harvester-Ertrag, einmal je Kolonie), Agronomie (Organika, nur mit Agrardom), Kartografie (erste Erkundung je Sol gratis ab Stufe 4) | `TrustService`, `GameTick`, `ColonyTileService` |
| Techtree-Screen (nur Kenntnisse): Knoten-Karten im Look des Originals, Detail mit AP-Knopf, Sperr-Gründe | `frontend/src/routes/(game)/techtree` |
| AP-Rabatte: Labor auf Kenntnis-Aufstiege, Konstruktion auf teure Gebäude-Aufstiege (ab Mindestkosten, mit Boden) | `ProjectBonusService` |
| Texte aus `lang/de` (Gebäude, Fehler, Ressourcen) | `lang/de/*.php` |

Nicht portiert: Trust-Anteile aus Forschung/Schiffen und Trust-Ereignisse außer Gebäudestufe/Nahrung, Cantina-Begegnungen (Einsatz/Auktion/Auftrag, Anliegen, Informationen, Geschichten, Barkeeper), Händler, Techtree-Graph (Gebäude, Schiffe, Berater; Vorlage in `godot/docs/original-ui/`), Kenntnis-Effekte von Kartografie-Missionsrabatt, Handel, Gesundheit, Verteidigung, Missionen, Cantina-Gutscheine auf Gebäude-Aufstiege, Funde/Sondieren, CC-Stufen-Gate für Gebäudestufen, Pfad-Gebäude-Gate.

## Annahmen

- Techtree auf dem Handy: eine Spalte in der Mitte, Nachbarspalten ragen an den Rändern an, 4 Punkte darunter (Wunsch des Owners; Original zeigt ~1,7 Spalten). Nur zwei Ansichten als Reiter, „Start“ und „Übersicht“ (ganzer Baum), keine Zoom-Knöpfe.
- Berater-Karte (Wunsch des Owners): Faktenraster statt Fließtext, Name als Platzhalter („Name folgt“, Berater haben noch keine Namen), Einstellpreis steht im Raster statt als Chip im Knopf, keine Slot-Anzeige. Neue Texte unter `advisors.ui_card_*` / `unlock_*` in `lang/de/advisors.php`.
- Berater-Karte, Effekte (Wunsch des Owners, nicht im Original): Fakten tippen sich je Karte einmal ein, Scanlinie läuft über das Porträt, nach Einstellen/Befördern/Entlassen steht 1 s die Bestätigung im Knopf, dann lädt die Karte neu. Eingestellte Berater zeigen unter „Kosten“/„Schaltet frei“ den nächsten Rang; Preise stehen nur im Raster, nicht in den Knöpfen.
- Sol-Bericht und Zielvereinbarungen sind Vollbild-Seiten (Handy; auf Tablets eine 720-px-Spalte in der Mitte), im Original eine Karte im Overlay; „Sol n startet“ bleibt wie im Original ein dunkler Schleier.
- Hinweise (`NHint`): Ausblendungen gelten pro Run und kommen im nächsten wieder (Owner-Entscheidung 2026-12-13; Original: pro Spieler). Der Schalter „Hinweise aus“ sitzt in der Lobby. Nicht portiert: Pulsieren des Gebäudes auf der Karte, ✓-Animation beim Wechsel. Eine Leiste für beides: Aktionsmeldungen verdecken den Hinweis einige Sekunden, eine Sturmwarnung so lange sie offen ist (Original: eigene Zeile). Hinweise mit Ziel Kolonie öffnen nur die Karte, nicht das Baumenü. „Gebäude fertig“-Karten erscheinen beim ersten Auffrischen mit fertigem Gebäude.
- Run-Start (Wunsch des Owners): Nexus-Erstkontakt und Phase-1-Ziele als zwei Seiten; im Original steht die Meldung nur im Nexus-Funk.
- Versorgungs-Warnung über der Karte erscheint, solange keine Kolonisten frei sind (Original: nach einmaligem Auslöser beim Sol-Ende). Hangar-Verschleiß und Sperrgründe stehen auf der Missionskarte statt im Startdialog.
- Android-Zurück schließt zuerst Popup, Baumenü, Seite oder Feld-Panel; erst dann endet die App.
- Keine Seitenüberschriften: wo man ist, zeigt die Navigation unten (Wunsch des Owners).
- Sanktion (Sol 65): gesperrter Berater liefert nur während der Sperre keine AP/Deckel/Effekte. Laravel filtert `whereNull('unavailable_until_tick')` und löscht den Wert nie, der Berater bliebe dort dauerhaft ohne Wirkung; das ist hier bewusst nicht übernommen.

- Run: Expeditions-/Missionsvielfalt-Ziele zählen erfolgreiche Missionen; die Sanktion bei Sol 65 sperrt einen Berater (`NAdvisor.lock_random`). Start-Nexus-Schuld = Startdarlehen.
- Barkeeper Tomas (3d): braucht die Beziehungsstufe aus der Pfadtiefe (`PathDepthService`) und kommt mit dem Datenarchiv/den Beziehungen. im MVP (gegen Laravel prüfen)

- Die Zufallsfolge der Karte ist die von Godot: gleiche Verteilung wie in Laravel, aber derselbe Seed ergibt nicht dieselbe Karte wie dort.
- Level-Up-Regolith wird beim ersten investierten AP eines Zyklus bezahlt (0→1 ist bei Platzierung vorausbezahlt).
- Level-Up passiert automatisch, sobald der AP-Schwellwert erreicht ist (in Laravel getrennter Schritt).
- AP-Pool = Basis (`ap.base`) pro Sol, ohne Berater.
- Kenntnisse: Deckel pro Sol bleibt beim Config-Basiswert (ohne Analytiker-Bonus); keine stille Forschung/`investBonus`; das veraltete `ap_for_levelup` der Seeder-Daten wird ignoriert (Kosten aus `config/knowledge.php`).
- Kenntnisse: Ist die Schwelle erreicht, aber das CC-Gate hält die Stufe, nimmt ein weiterer Invest laut Laravel AP und bleibt wirkungslos; im Port bleibt die Stufe ebenso stehen (`knowledge_levelup` löst sie nach dem CC-Ausbau).
- Rückbau auf Stufe 0 löscht die Zeile mehrfach errichtbarer Gebäude (Laravel lässt eine leere Zeile ohne Feld stehen); Harvester und Einzelgebäude behalten ihre Zeile, ein Wiederaufbau nutzt sie wieder.
- Begegnungen: eigene Zufallsfolge (gleicher Seed = gleiche Ereignisse, nicht dieselben wie in PHP); der Anlauf der Chance (0 → voll über 15 Sole) gilt für die ersten 15 Sole des Spiels, da der Port keine Phasen kennt; Chancen bleiben verborgen. „Seuchenausbruch“ heißt im Port „Krankheitswelle“.
- Zerfall und Stürme teilen sich die Rückbau-Folge inkl. Recycling der Leitstelle ab Stufe 3 (`forced_level_down`).
- Berater: Entlassene Berater landen nicht in einem Pool (Laravel behält die Zeile), nur die Sperre „im selben Sol nicht neu einstellen“ ist übernommen; die Nexus-Schuld wird nur geführt (Wirkung mit den Run-Zielen); einen Außendienst des Raumfahrers kennt Laravel nicht, Unverfügbarkeit gibt es nur durch die Sanktion.
- Dialoge (Sol-Ende, Rückbau, Legende) nutzen den Dialograhmen des Originals (`NDialog`), nicht die Fenster von Godot.
- Kachel-Beschriftungen („Freies Feld“ …) stehen noch inline im Code.
- UI: Die Filter-Reiter der Nexus-DB sind auf Wunsch des Owners schlichte Unterstreich-Reiter; das Original zeichnet sie als geschrägte Knöpfe.

## Screenshots ohne Handy (Container/CI)

```bash
xvfb-run -a godot --path godot --rendering-method gl_compatibility --resolution 720x1280 \
  -s res://tools/screenshot.gd -- out.png -1,1 sheet     # Feld wählen, Baumenü öffnen (Optionen: q,r | sheet | move | sol)
```

## Offen für Android

Export-Preset und APK-Build sind auf dem Entwicklungsrechner eingerichtet (siehe `CLAUDE.md`). Am 2026-12-09 im Emulator (Medium Phone API 37) geprüft: Start, Karte, Techtree, Nav-Untermenü, Nexus-DB laufen, Touch geht. Nicht geprüft: Safe-Areas mit Notch (Emulator hat keine), Cantina/Hangar im Emulator (im Test-Spielstand gesperrt), Leistung auf echtem Gerät.
GUT (Test-Addon) war im Container nicht erreichbar; `tests/run_tests.gd` ist ein minimaler Ersatz.

- Hangar: Ruinen-Expedition fehlt, da keine Ruinenfelder entstehen; Kenntnis-Auswahl des Datensammelflugs kommt aus den Kenntnissen der Config.
