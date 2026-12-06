# Plan: Begegnungen und Stürme (Godot-Port)

Stand 2026-12-06. Vorlage: `GameTick::processEncounters` (Zeilen ~1200–1500), `EncounterService`, `StormFrontService`, `config/game.php` → `encounter.*`, Spec `docs/superpowers/specs/2026-11-30-druckkonzept-ereignisse-hunger.md` Teil B.

## Was Laravel tut
Pro Sol, nach der Nahrung, je Kolonie:
1. **Fällige Sturmfront auflösen** (Warnung vor 2 Solen). Jedes Gebäude außer Harvester bekommt eine Stufe aus seinem Zustand (SP-Anteil ≥ 66 % abgewehrt, ≥ 33 % beschädigt, sonst kritisch). Ungesichert = eine Stufe härter. Beschädigt: −20 % Max-SP (Leitstelle mildert um 25 %), bei SP 0 Rückbau um eine Stufe. Kritisch: SP 0 und Rückbau um eine Stufe (nie unter 1). Vertrauen reagiert **einmal** mit dem schlechtesten Ergebnis (`encounter_won` +1, `encounter_lost` −2, `colony_threatened`).
2. **Abklingzeit:** 3 Sole nach jedem aufgelösten Ereignis keine neue Warnung.
3. **Neu würfeln** (erstes Treffer gewinnt, Rest entfällt): Sturm (3,5 %, Deckel 5 %, minus Verteidigungs-Kurve, Phase-1-Anlauf 0 → voll über 15 Sole, nicht doppelt bei offener Front), Instabilität (0,15 % je Sol seit Verlegung, Deckel 5 %, minus Geologie; Harvester 3 Sole aus), Seuche (nur bei Hunger-Serie ≥ 3 oder Vertrauen < 15; 5 %, minus Krankenstation/Gesundheit; −1 AP für 5 Sole, Vertrauen `colony_threatened`).
4. **Sichern** (Spieler, in den 2 Solen Vorwarnung): 1 AP je Gebäude, höchstens 2 je Sol.

## Zielzustand im Port
Neue Kernklasse `NEncounter` (ohne UI) + Zustand in `NColony`: `rng_seed`, `storm_warning_tick` (-1 = keine), `secured` (Liste `building:instance`), `last_encounter_tick`, `plague_until`, `outage_until` je Harvester. `NSolTick._encounters` nach `_food`, vor `_trust`, damit das Vertrauensereignis noch im selben Sol zählt (Prüfen: Reihenfolge in `GameTick::handle`).

UI: Hinweisleiste „Sturmfront in n Solen“, Knopf „Sichern“ im Gebäude-Panel (AP-Chip), Sol-Bericht-Zeile nach dem Ergebnis, Harvester-Ausfall und Seuche als Hinweis.

## Teilschritte (jeweils TDD) — 1–7 erledigt am 2026-12-06 (`NEncounter`, `tests/test_encounter.gd`); Entscheidungen E1–E6 wie vorgeschlagen
1. **Zufall + Zustand:** `rng_seed` je Spiel, `NEncounter.roll(seed, tick, salt)` deterministisch (gleicher Seed = gleicher Lauf). Speichern/Laden mit Defaults.
2. **Ausgang bestimmen:** `NEncounter.outcome(sp, max_sp, hub_active, penalty)` wie `resolveOutcome`; reine Funktion, Tests mit den Schwellen.
3. **Sturm:** Wurf, Warnung, Auflösung mit Rückbau-Folge und Vertrauensereignis; Abklingzeit, Phase-1-Anlauf, Verteidigungs-Kurve.
4. **Sichern:** Aktion mit AP, Deckel, Blocker (`no_storm_front`, `already_secured`, `secure_cap`, `no_ap`, `not_secure_target`), UI-Knopf und Hinweisleiste.
5. **Instabilität:** Harvester-Ausfall (`outage_until`), Geologie-Kurve; Verlegen löscht den Ausfall.
6. **Seuche:** Trigger aus Hunger/Vertrauen, Krankenstation + Gesundheit, AP-Malus in `ap_total()`, Dauer.
7. **Sol-Bericht:** eine Zeile je Ereignis (Texte aus `lang/de`, Export um die Gruppe `events`/`encounter` erweitern).

## Entscheidungen, die ich von dir brauche
- **E1 Zufall:** Die PHP-Zufallsfolge ist nicht reproduzierbar (anderer Generator). OK, dass nur der gleiche Seed im Port dieselben Ereignisse ergibt? (Vorschlag: ja, wie bei der Karte.)
- **E2 Umfang jetzt:** Alle drei Gefahren (Sturm, Instabilität, Seuche) oder erst nur der Sturm mit Sichern und die anderen später? (Vorschlag: Teilschritte 1–4 zuerst, dann 5–7.)
- **E3 Seuche:** Du magst das Wort nicht (Notiz T61). Anderer Name im Port, z. B. „Krankheitswelle“ (so steht es schon in deinen Ideen)? 
- **E4 Anlauf in Phase 1:** Der Port kennt Phasen noch nicht. Vorschlag: Anlauf über die ersten 15 Sole des Spiels statt „Phase 1“.
- **E5 Sichtbarkeit:** Zahlen (Chancen) bleiben verborgen; sichtbar sind nur Warnung und Ergebnis. Passt das, oder soll das Labor Zahlen zeigen wie beim Vertrauen?
- **E6 Begegnungen der Cantina/Händler** (`bar.encounter`, `story_encounter`) sind ein anderes System und kommen mit Berater/Cantina/Händler, nicht hier. Richtig?

## Nicht in diesem Schritt
Beben, mehrtägige Stürme, Schwierigkeitsgrade, Sturm-Animation (Ideen, siehe Notizen zur Sturmfront).
