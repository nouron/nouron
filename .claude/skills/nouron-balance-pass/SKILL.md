---
name: nouron-balance-pass
description: Proaktiv einsetzen, auch ohne dass der Owner den Skill nennt, sobald es um Nouron-Balancing geht - Kosten/Einnahmen/AP-Werte ändern, Pacing-Ziele (Phase-1-Ende, Sol-Fenster), Bot-Messungen (npm run bot, Playtest-Bot-Verhalten), "zu teuer/zu schnell/zu langsam", Hebel für Gebäude-, Regolith- oder AP-Werte vorschlagen. Erzwingt Messen vor Rechnen, eine Änderung pro Messung und ein gepflegtes Entscheidungsdokument.
---

# Nouron Balance-Pass

Verfahren für jede Balancing- oder Pacing-Arbeit. Hintergrund: Am 2026-10-16 kreisten wir, weil Hebel (Kosten, AP, Start-Rg) diskutiert wurden, bevor die Größen zerlegt waren. Gerechnete Zahlen (445 Rg, 125 AP) stimmten nicht mit den Reports überein; der Bot (nicht die Balance) verursachte die Fehlschläge; neue Variablen (Erkundung = 38 % der Phase-1-AP) tauchten nach jeder Entscheidung auf.

## Vor allem anderen lesen

1. Das aktuelle Entscheidungsdokument (z. B. `docs/superpowers/specs/2026-10-16-phase1-pacing-entscheidungen.md`): Ziel, Entscheidungen mit Status/Auslöser, fixierte Größen, offene Variablen, Messhistorie.
2. `game/src/data/config/game.ts`, `game/src/data/config/buildings.ts` sind die Quelle für Werte (nicht GDD, nicht Memory).

## Ablauf

1. **Baseline messen, nicht rechnen.** Neuesten Batch auswerten: `npm run budget -- --dir=../storage/logs/playtest/<batch>` (in `game/`; Leerlauf-AP und Meilensteine: `npm run idle -- --dir=…`). Liefert pro Eröffnung Phase-1-Ende, AP je Bot-Regel, Rg-Senken, Rg-Puffer. Gibt es keinen frischen Batch, zuerst einen fahren (siehe Messprotokoll, nur mit Freigabe).
2. **Bot-Fehler von Balance-Wand trennen.** Vor jedem Hebel prüfen: Baut der Bot Pflicht-Gebäude nicht (fehlende Regel), verbraucht er eine knappe Ressource für Nicht-Pflichtiges (myopische Regel) oder hortet er (unbegrenzte Instanz)? Erst wenn der Bot das Ziel nachweislich anpeilt, ist ein Ergebnis eine Balance-Aussage. Siehe Memory `feedback_zero_rule_gap_pattern` und `feedback_playtest_balance_investigation_method`.
3. **Kausale Aussagen belegen, nicht nur korrelieren.** "X fehlt, wenn Y" ist noch keine Ursache: vor einem Fix den Entscheidungsweg eines Einzelfalls im Log bis zur Wahl verfolgen oder per Eingriff prüfen (2026-10-16: der Housing-Instanz-Fix griff in keinem Lauf). Den wirksamen Wert prüfen (der Bot stellt den Baumeister in Sol 0 ein, der Deckel ist base+Bonus).
4. **Gerechnet und gemessen trennen.** Jede Zahl im Gespräch trägt ein Etikett. Zahlen aus Agenten oder eigener Rechnung sind Annahmen, bis sie gegen Reports geprüft sind. Dem Owner keine Entscheidung auf Basis nur gerechneter Zahlen vorlegen.
5. **Hypothese vorher notieren.** Vor jeder Messung: welcher eine Hebel ändert sich, welche Zahlen erwarte ich. Eine Änderung pro Messung. Weicht das Ergebnis ab, zuerst mit der Tabelle erklären (welche Zeile hat sich bewegt?), dann erst neuer Hebel.
6. **Bot-Profil einfrieren.** Bot-Verhalten ist eine fixierte Größe. Änderungen am Bot (Regeln, Erkundung, Extras) sind eigene, benannte Schritte mit Test (TDD), nie ein Nebeneffekt einer Balance-Messung.
7. **Metriken, die täuschen.** "Rg-Bestand am Ende" ist als Puffer ungeeignet (Bot gibt Reste aus). Puffer = verfügbares Rg bis Phase-1-Ende minus Minimum. Siehe auch Seed-Regel: mind. 8 Seeds, nicht 3; Same-Seed-Vergleiche erst ab Fix vom 2026-09-13 zuverlässig.
8. **Streuung und Nebenwirkung.** Bei 48 Läufen je Profil (16 Karten) schwanken Siege um etwa ±4, bei 96 (32 Karten) um etwa ±6, also ±8 und ±6 Prozentpunkte; kleinere Unterschiede sind kein Befund. Ein Hebel kann über eine andere Größe umgekehrt wirken: weniger Kolonisten je Wohnhabitat machten das Spiel leichter, weil der Hunger sank (M22). Deshalb die Kopplungen in der Hypothese nennen.
9. **Schwierigkeit zuerst per Bot.** Ist es schon für die Bots zu leicht, keinen Handtest vorschlagen (Owner 2026-12-22).
10. **Entscheidungsdokument pflegen.** Neue Erkenntnis -> Zeile in "Messhistorie", geänderte Entscheidung -> Eintrag unter "Änderungen" mit Datum und Abhängigem. Entscheidungen des Owners dürfen sich ändern; jede hat Status (fest/vorläufig) und Auslöser. Eigene Deutungen als Annahme markieren, nie als Owner-Entscheidung.

## Welche Stellschraube zu welchem Befund passt

Aus dem früheren GDD (§13.7), am 2026-12-31 an den heutigen Stand angepasst. „Sockel“ sind Harvester und Agrardom.

| Befund | zuerst ändern | nicht, weil |
|---|---|---|
| Regolith staut sich an | Baukosten anheben | Sockel senken: trifft auch die Instandhaltung und kann eine Verfallsspirale auslösen |
| Regolith ist dauernd leer, Reparatur und Bau konkurrieren | Sockel anheben | Reparaturkosten senken: der Verfall verliert seine Bedeutung |
| Verfall ist folgenlos | `decay_rate` anheben (trifft Regolith und AP zugleich) | Reparaturkosten anheben: trifft nur Regolith |
| Instandhaltung ist spät zu leicht | weniger Zustand je Klick auf hohen Stufen (bisher nicht gebaut) | `decay_rate` überall anheben: trifft den Anfang am härtesten |
| Ein Pfad hängt zurück | den eigenen Vorteil dieses Pfads stärken | Sockel oder Baukosten: sie wirken auf alle Pfade gleich |
| Früh fehlt mehrere Sole lang Regolith | Startbestand, dann Errichtungspreise | Vorteile der Pfade: sie greifen dafür zu spät |
| Phase 1 dauert zu lang (Ziel in GDD §15) | zuerst Bot-Fehler ausschließen, dann Startbestand | Vorrat der Vorkommen: er ist in Phase 1 nicht die Grenze |
| Phase 1 ist zu kurz | AP-Deckel, danach Startbestand | Stufe 3 der Kommandozentrale zur Bedingung machen: sie gehört in Phase 2 |

## Messprotokoll

**Wie viele Karten (Owner 2026-12-28):** 16 zum Ausprobieren, 32 (`--seeds=1,…,32`, 288 Läufe, etwa 8–26 Minuten) für alles, was danach entschieden oder gemergt wird, und immer beim Vergleich der Eröffnungen. Alte und neue Werte auf denselben Karten spielen und paarweise vergleichen (welche Läufe kippen in welche Richtung). Vorhandene Karten nicht neu rechnen, nur die fehlenden ergänzen.

**Sole:** Die Berichte zählen ab 0, das Spiel zeigt immer einen Sol mehr an. Dem Owner die angezeigte Zahl nennen.

Vor jedem Batch die Freigabe des Owners mit Dauerschätzung einholen, danach `touch .claude/.bot-approved` (gilt 3 Stunden).

```
cd game
npm run bot -- --engine=utility --openings=labor,hangar,cantina --seeds=1,2,3,4,5,6,7,8 \
  --until-sol=25 --jobs=12 --out=../storage/logs/playtest/YYYYMMDD_mN
npm run budget -- --dir=../storage/logs/playtest/YYYYMMDD_mN
```

- Jeder Batch hat einen eigenen Ordner (`--out=…`); `storage/` ist nicht im Git. Ein voller Lauf dauert ca. 13 s, 24 Läufe bis Sol 25 mit `--jobs=12` deutlich unter einer Minute bis wenige Minuten.
- Je Zelle genau die erwartete Zahl Berichte im Batch-Ordner prüfen. Maße wie das Rg-Minimum aus der Config ableiten (`npm run budget`, Standard `--min=auto`), nie fest verdrahten.
- Wert-Sweeps ohne Code: Config-Zeile in `game/src/data/config/game.ts` ändern, Batch fahren, danach `git checkout game/src/data/config/game.ts`. Immer prüfen, dass die Config danach sauber ist.
- Siege je Profil: `python3 tools/playtest-wins.py <batch> [<alter batch>]`.
- Kleine Bot-/UI-Fixes ohne Batch abschließen; Batches nur bei Balance-Änderungen.

## Nach Wertänderungen

`docs/game-reference.md` aktualisieren (Hook blockiert sonst), CHANGELOG-Zeile, ROADMAP-Status, GDD zahlenfrei (ADR 0004). Bei Kosten-/Rabatt-Wiring die Checkliste im `qa-tester`-Agent anwenden.
