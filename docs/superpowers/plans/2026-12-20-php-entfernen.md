# Plan: PHP vollständig entfernen

Stand 2026-12-20, freigegeben. Grundlage: ADR 0008.

## Entscheidungen (Owner, 2026-12-20)

- Der Playtest-Bot wird nach TypeScript portiert.
- Online-Elemente (Login, Feedback, Online-Beta) werden gestrichen. Ein Online-Zusatz bleibt für später möglich.
- Hosting wird nach der Migration entschieden. Zum Testen reicht `localhost`.
- Die breitere Koloniekarte wird erst nach der Migration gebaut, nur in TypeScript.

## Bestand

| Bereich | Umfang (Zeilen PHP) | Verbleib |
|---|---|---|
| `tests/` (davon Bot etwa 15.600) | 70.000 | Verhalten nach `game/test` übernehmen, Rest entfällt |
| `app/` | 27.000 | schon portiert, entfällt |
| `lang/` | 5.000 | wird JSON in `game/src/data/lang` |
| `tools/` | 4.500 | Exporter entfallen, Rest prüfen |
| `config/` | 3.600 | wird Quelle in `game/src/data` |
| `database/` | 1.200 | Referenzdaten nach `game/src/data` |

## Reihenfolge

Jede Etappe ist ein eigener PR. PHP bleibt bis Etappe 5 als Prüfstein stehen. Freigegeben 2026-12-20. Die TypeScript-Ersatzteile für
CI, Commit- und Schutz-Hooks und Werkzeuge entstehen als eigener Schritt nach Etappe 5.

1. **Lücken finden.** PHPUnit-Tests nach Bereichen mit `game/test` abgleichen. Fehlendes Spielverhalten als
   TypeScript-Test nachziehen. Ergebnis: Liste, was nur PHP prüft.
2. **Bot portieren.** `game:playtest` als Node-Skript über den Regeln in `game/`. Abnahme: gleiche Seeds im
   Vergleich mit dem PHP-Bot.
3. **Quelle umziehen.** `config/`, Referenzdaten und `lang/` werden die handgepflegten Dateien in `game/src/data`.
   Die Begründungs-Kommentare aus `config/` bleiben erhalten (deshalb TypeScript statt reinem JSON). Bilder von
   `public/img` nach `frontend/static/img`.
4. **Online streichen.** Login, Feedback-Knopf, `API_URL`-Weg und die Weichen `LOCAL` im Frontend entfallen. Der
   Offline-Build ist der einzige Build.
5. **PHP löschen.** `app/`, `tests/`, `routes/`, `database/`, `config/`, `composer.*`, Exporter. CI, Commit-Hooks,
   Schutz-Hooks, `tools/uicheck`, CLAUDE.md, Agenten-Beschreibungen, `docs/dev-setup-mysql.md` anpassen. Die
   Vergleichsaufzeichnungen (`game/test/golden`) bleiben als eingefrorene Regressionstests. Vorher Git-Tag
   `letzter-php-stand`. Dazu ein Skript, das die Vergleichsaufzeichnungen aus dem TypeScript-Kern neu erzeugt:
   bewusste Regeländerungen werden damit neu aufgezeichnet und im Diff geprüft.
6. **Karte verbreitern** (siehe ROADMAP).

## Offen

- **Bot-Umfang: erledigt.** Portiert sind die Regel-Liste und die Nutzwert-Bewertung (mit ihr liefen die letzten
  Messungen). Die Balance-Kennzahlen (`game/bot/report.ts`) sind portiert und stimmen mit
  den PHP-Berichten überein. Nicht portiert, weil niemand sie liest: die Vergleichsmodi `shadow`/`adapter`,
  `decisions`/`utility_summary` und `place_null_reasons`.
- **Offene PHP-Fehler aus der ROADMAP** (Hungerzähler beim neuen Lauf, Anliegen ohne Kenntniswahl,
  Fach-Deckel nach Nexus-Sanktion) entscheiden, sobald PHP weg ist: in `game/` beheben oder streichen.
- **Spielstand:** ändert sich die Kartenform (Etappe 6), bleiben gespeicherte Läufe bei der alten Karte.

## Ergebnis Etappe 1 (2026-12-20)

Abdeckung von `game/src` durch die Tests vor der Etappe: 98 % der Zeilen, 86 % der Verzweigungen
(`@vitest/coverage-v8`). Die ungeprüften Regeln haben jetzt eigene Tests: `rules.test.ts` (Zielaufgaben,
Laufende, Kenntnis-Bonus, abgelehnte Aktionen, Hinweis-Ziele) und `apiRefusals.test.ts` (Meldungen mit Zahlen).

Bewusst nicht übernommen, fällt mit PHP weg:

| PHP-Testgruppe | Grund |
|---|---|
| Auth, Register, Feedback, Admin, User | Online-Elemente sind gestrichen |
| Database, Console, Seeders, Testing, Support, Isolation, DB-Config | prüfen Datenbank und Entwicklungswerkzeug |
| Security (fremde Kolonie) | es gibt nur noch den eigenen Spielstand; `guards.test.ts` prüft ihn |
| Playtest, OpeningComparison, TestRunPlan | wandern mit dem Bot (Etappe 2) oder entfallen mit den Werkzeugen (Etappe 5) |
| Bildschirm- und API-Tests | durch die Vergleichsaufzeichnungen abgedeckt |

Grenze der Methode: Abdeckung findet keine Regel, die beim Portieren ganz vergessen wurde.
