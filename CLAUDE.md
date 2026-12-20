# CLAUDE.md — Nouron Projektkontext

## Projekt-Überblick

**Nouron** Sci-Fi-Strategiespiel, entwickelt 2008–2014, seit 2026 wieder aktiv.
- GitHub: https://github.com/nouron/nouron
- Techstack: Laravel als reine JSON-API (`/api/v1`, Sanctum-Token), MySQL 8, SvelteKit-Frontend in `frontend/` (Svelte 5, SPA, eigenes CSS auf den Design-Tokens), SVG/Canvas für Spielfelder (ADR 0006)
- **Spielkonzept:** Singleplayer Roguelike Mini-4X (FTL/Catan-Stil). Kleine, ressourcenarme Kolonie am Leben erhalten. Kein Imperiumsaufbau, keine Rassen, keine organisierten Kriege. Runs haben konkretes Ziel + klares Ende.
- **Entfernt (2026-06-20):** Galaxie-/Systemkarte, Flotten, Kommandanten, INNN-Messaging — nicht wieder einführen, siehe `docs/gdd/archiv-flotten-systemkarte.md`.
- **Projektstand, offene Tasks, Prioritäten:** ausschließlich `ROADMAP.md` (Historie: `CHANGELOG.md`).

## Wichtige Korrekturen

- **Datenbank ist MySQL 8** (NICHT SQLite — SQLite gibt es als Dialekt nicht mehr, ADR 0005)
  - Lokal: MySQL 8.0, Installationsweg frei (nativ, Docker, …), User `nouron`: `nouron` (Entwicklungsdatenbank), `nouron_test` (PHPUnit, plus paratest-Worker `nouron_test_test_N`), `nouron_playtest` (PlaytestBot). Einrichtung: `docs/dev-setup-mysql.md`
  - Produktion: Laravel Cloud + Laravel MySQL (`docs/adr/0005-produktions-datenbank-und-hosting.md`, Deploy-Ablauf `docs/deployment-db.md`)
  - Schema: eine Baseline-Migration `database/migrations/0001_01_01_000000_baseline.php`; Test-Fixtures (nur Spielerseite): `data/sql/testdata.sql`
- `Routen.txt` und `code/nouron_(pre_zend)/` veraltet — nur GitHub-Repo relevant
- Vollständige Referenztabellen (Ressourcen, Gebäude, Schiffe, DB-Schema) → `docs/game-reference.md`
- Design System (Farben, Typo, Spacing, Komponenten — verbindlich) → `docs/design-system/` (`readme.md` als Einstieg)
- Frontend Engineering Conventions (AJAX-Contracts, Screen-Kompositionsregeln, Breakpoints — verbindlich) → `docs/frontend-conventions.md`.

## Architektur (Laravel)

```
app/
  Http/Controllers/   -- Route Handler (Colony, Techtree, Advisors, CommLog, ...)
  Services/           -- Game Logic (TickService, TrustService, AdvisorService, ...)
  Models/             -- Eloquent Models
  Console/Commands/   -- game:tick, game:sync-config
config/
  game.php            -- Spielparameter (tick, supply, encounter, advisor, onboarding, ...)
  buildings.php       -- Gebäude-Stammdaten (decay_rate, max_level, supply_cost, ...)
  advisors.php        -- Berater-Stammdaten (id, credits, ...; Rang-Schwellen: game.php → advisor)
database/migrations/  -- Schema-Migrationen
data/sql/
  testdata.sql -- Fixtures (INSERT + UPDATE, nur Spielerseite; Referenzdaten: database/seeders/data/)
routes/api.php        -- JSON-API für das Frontend (routes/web.php leitet nur auf das Frontend um)
public/img/           -- Spielgrafiken (vom Frontend über die Laravel-URL geladen)
frontend/             -- SvelteKit-App
  src/routes/         -- Seiten: (game) im Lauf, (infra) Lobby/Ergebnis/Einstellungen
  src/lib/            -- components/, stores/, styles/, js/ (Hexfeld- und Techtree-Zeichner), i18n.ts
```

Schichtung im Frontend: `Svelte-Seite → api() → game/src/api → game/src/rules` (Spielstand im Browser). Die Laravel-API bedient das Frontend nicht mehr; sie wird entfernt (`docs/superpowers/plans/2026-12-20-php-entfernen.md`).

## Technische Hinweise

- `config/game.php` und `config/buildings.php` sind **canonical source of truth** für alle Spielwerte — GDD folgt Config, nicht umgekehrt
- Frontend: SvelteKit (`frontend/`, Node 22) — läuft ohne Server, der TS-Spielkern in `game/` antwortet im Browser. Texte: `lang/*`, nach Änderungen `php tools/port/export-data.php`; im Code via `t('datei.key')`; kein Blade, kein Alpine, kein PicoCSS; nur der `bootstrap-icons`-Font bleibt. Lokal: in `frontend/` `npm run dev`
- Referenzdaten (resources, buildings, building_costs, personell, researches, ships) kommen aus `ReferenceDataSeeder` (Upsert, Daten in `database/seeders/data/*.php`, danach `game:sync-config`); `TestSeeder` = `ReferenceDataSeeder` + Fixtures aus `data/sql/testdata.sql` (regex-filtered: nur INSERT/UPDATE Statements, nur Spielerseite)
- Techtree-Koordinaten phase-lokal (Zeile/Spalte innerhalb Phase), nicht global
- Trust-Events (`game.trust.*`): Keys `encounter_won`, `encounter_lost`, `colony_threatened` (nicht `combat_*`)
- Vertrauen heißt in Code, Config und DB `trust` (nie `moral`); deutscher UI-Label ist `Vertrauen` (via `__('resources.res_trust')`)

## Grafik-Assets

Spiel-Grafiken: **WebP**, transparent, **2× Zielgröße**; kein SVG für Illustrationen (SVG nur für UI-Struktur). Größen, CSS-Regeln und Ablagepfade → `docs/adr/0001-graphics-asset-format.md` (verbindlich).

## Sprachregeln

| Bereich | Sprache |
|---|---|
| PHP-Code, JS, CSS, Kommentare im Code | **Englisch** |
| Konfigurationskeys, DB-Spaltennamen | **Englisch** |
| `lang/de/*.php` Werte (User-facing Strings) | **Deutsch** |
| GDD, ROADMAP, CHANGELOG, ADRs | **Deutsch** |
| Svelte-Seiten (sichtbare Texte) | immer via `t('key')` aus `lang/*`, nie hardcoded |

## GDD Dokumentation (ADR 0004: Zahlen-Scope)

**Zwei-Schichten-Modell seit 2026-08-21:**

| Schicht | Inhalt | Wartung |
|---|---|---|
| **GDD Prosa** (§1–19) | Mechanik, Design-Intent, Formeln, Beispiel-Herleitungen. **Keine konkreten Zahlenwerte.** Formulierungen: "kosten Credits" statt "kosten 30 Cr"; "deutlich höher" statt "Wert = 150". Exception: narrative Pacing (Sol 30, Sol 80) gehört ins GDD. | Live-Editing, keine Zahlen-Nachzüge nötig |
| **Config** (`config/*.php`) | **Canonical source of truth** für alle Spielwerte. Agenten lesen Config direkt bei konkreten Aufgaben. | Direct Code Change |
| **game-reference.md** | Lookup-Tabellen aller aktuellen Config-Werte. Wird manuell nach größeren Balance-Passes refreshed. GDD verweist via Fußnote: "siehe `docs/game-reference.md#gebäude-kosten`". | Manuell, nach Balance-Pass |

**Konsequenz:** Zahlen-Drift sinkt, GDD bleibt lesbares Designdokument, Agenten arbeiten gegen Config statt Dokumentation.

## Subagenten (`.claude/agents/`)

An einen Subagenten delegieren, wenn sich die Arbeit in klar trennbare Teile mit schmaler Übergabe schneiden lässt und ein Teil groß genug ist, dass sich das Einlesen lohnt; kleine, zusammenhängende Änderungen selbst machen. Zuständigkeiten:

- `game-designer` — Mechanics definieren, GDD aktualisieren (vor jeder neuen Mechanik)
- `game-developer` — Game Logic, Services, Tick-Verarbeitung
- `backend-coder` — Controller, Routes, API-Endpoints, Middleware
- `ui-specialist` — SvelteKit-Frontend (`frontend/`), Svelte 5 + eigenes CSS auf Design-Tokens
- `db-migration-agent` — Schema, Migrations, MySQL, Seeder/Fixtures (`database/seeders/data/`, `data/sql/testdata.sql`)
- `qa-tester` — Tests schreiben: VOR der Implementierung (TDD-Pflicht, siehe unten) + danach für Security-/Adversarial-/Regressionstests
- `content-writer` — lang/de/*.php Texte, Lore, Tooltips (bei neuen Entitäten automatisch)
- `project-manager` — ROADMAP, CHANGELOG, ADRs, Feature-Breakdown

## Test-Driven Development (TDD) — verbindlich

Für jeden neuen Code mit Verhalten (Services, Controller-Logik, Game-Mechaniken, Migrations mit Datenlogik/Backfills) gilt Red-Green-Refactor, keine Ausnahme auf Zuruf:

1. **Red** — Erst einen fehlschlagenden Test schreiben, der das gewünschte Verhalten beschreibt. Test laufen lassen, Fehlschlag bestätigen (sonst weiß niemand, ob der Test überhaupt etwas prüft).
2. **Green** — Minimale Implementierung, bis der Test grün ist. Kein Code, der nicht durch einen Test motiviert ist.
3. **Refactor** — Aufräumen, Tests bleiben grün.

**Reihenfolge ist verbindlich:** kein Produktionscode schreiben, bevor der zugehörige Test existiert und rot war. `game-developer`, `backend-coder` und `db-migration-agent` schreiben den Test selbst zuerst, wenn sie allein an einer Aufgabe sitzen — nicht auf `qa-tester` warten. `qa-tester` wird zusätzlich eingesetzt für Security-/Adversarial-Fälle und Regressionsabdeckung, die über den TDD-Test der Kernlogik hinausgehen.

**Ausnahmen** (keine Umgehung, sondern echte Nicht-Anwendbarkeit): reine Config-/Doku-/Lang-Änderungen ohne Codepfad, Migrations ohne Logik (Spalte hinzufügen, kein Backfill/keine Berechnung), vom Owner explizit als Wegwerf-Spike/Prototyp markierter Code. Im Zweifel: Test schreiben.

Bei reaktivierten/bestehenden Dateien mit Coverage-Lücke (siehe `bin/phpunit --coverage-html`) gilt dieselbe Reihenfolge für jede Änderung daran: nicht "code first, Test irgendwann nachziehen".

## Workflow-Hinweise

- Entwicklungsumgebung: System frei wählbar (Owner nutzt u. a. Ubuntu unter WSL2 und Arch Linux). Verbindlich: PHP ≥ 8.2 (CI 8.4), MySQL 8.0 — siehe `docs/dev-setup-mysql.md`. Keine Befehle oder Pfade eines bestimmten Systems als gegeben annehmen.
- Owner: Mario (tech.mario@outlook.de)
- **Balance-Arbeit** (Kosten, AP, Einnahmen, Pacing, Bot-Messungen): zuerst Skill `nouron-balance-pass` und `docs/superpowers/specs/2026-10-16-phase1-pacing-entscheidungen.md` lesen — messen vor rechnen, eine Änderung pro Messung.
- **Begriffe:** `GLOSSAR.md` (Spielbegriff ↔ Code-Schlüssel ↔ Bedeutung) zuerst lesen. Berichte an den Owner nennen den **Spielbegriff** (Labor, Baustelle, AP-Deckel), den Code-Schlüssel höchstens einmal in Klammern. Neue Entität oder Mechanik bekommt einen Glossar-Eintrag (eine Zeile, ein Satz, keine Zahlen).
- **Agenten-Aufträge:** Briefing-Vorlage in `.claude/agents/README.md` verwenden; Browser-Checks mit `tools/uicheck/uicheck` (eigener Dev-Server auf Port 5199).

### Pre-commit Lint-Hook

`.githooks/pre-commit` lintet gestagte Dateien vor jedem Commit: PHP → Laravel Pint (Auto-Fix) + Larastan für `app/`, JS/CSS außerhalb von `frontend/` → Prettier (Auto-Fix). Das Frontend prüft `npm run check` (svelte-check) in `frontend/`. Nicht behebbare Fehler brechen den Commit ab.

**Aktivierung pro Clone** (nicht via Git geklont — lokale Config):
```
npm install
git config core.hooksPath .githooks
```
Configs: `pint.json` (laravel preset, `database/migrations` exkludiert), `.prettierrc.json`, `.prettierignore`.

### Weitere Schutz-Hooks

- **Pre-commit** blockt zusätzlich ungelöste Merge-Konflikt-Markierungen (`<<<<<<<` und `>>>>>>>` in derselben gestagten Datei).
- **`.claude/hooks/guards.py`** (Claude-Hook auf Bash, Modus je Schutz in `.claude/hooks/guards.json`: `warn` oder `block`): zerstörerische Artisan-Befehle (`migrate:fresh`, `db:wipe`, `db:seed`, `game:reset-player` …) nie gegen die Dev-DB `nouron` — Wegwerf-DB per `DB_DATABASE=…` oder Freigabe des Owners (`NOURON_ALLOW_DEV_DB=1` vor dem Befehl); `game:playtest` nur mit Freigabe (`touch .claude/.bot-approved`, gilt 3 Stunden, nach Absprache der Dauerschätzung).
- **Merge-Hook** (`docs_check.py`) prüft zusätzlich die GitHub-CI (fehlgeschlagen blockiert, laufend warnt) und warnt vor neuen `TODO content-writer`-Markern im PR.
- Tests der Hooks: `python3 .claude/hooks/test_docs_check.py` und `python3 .claude/hooks/test_guards.py`.

### Git-Workflow (verbindlich)

**Nie direkt auf `master` committen oder pushen.**

1. `git checkout -b feat/<name>`
2. Commits auf Branch
3. `git push origin feat/<name>`
4. PR auf GitHub erstellen

Bei GitHub-Warnung *"Changes must be made through a pull request"*: Push abbrechen, Branch anlegen, PR erstellen.

## Changelog-Pflege

Ende jeder Session mit Code-Arbeit: Eintrag in `CHANGELOG.md` ergänzen.

```
## YYYY-MM-DD

- Kurze Beschreibung (1–3 Sätze pro Thema, auf Deutsch, prägnant)
```

### Doku-Matrix (automatisch geprüft, `.claude/hooks/docs_check.py`)

Gilt für jede Änderung, auch ohne ausdrücklichen Auftrag. Der Hook prüft beim Merge (`mcp__github__merge_pull_request` und `gh pr merge`) und beim Session-Ende.

| Änderung | Pflicht-Doku | Hook |
|---|---|---|
| Code, Config, Lang, Frontend, Datenbank | `CHANGELOG.md` (eine Zeile im Tagesblock) | **blockiert** |
| `config/{game,buildings,advisors,ships,missions,knowledge}.php` | `docs/game-reference.md` (oder im PR-Text `game-reference: nicht nötig` mit Grund) | **blockiert** |
| Mechanik, Regel, Owner-Entscheidung (`app/`, `config/`) | GDD (zahlenfrei, ADR 0004) und ROADMAP (Status, neue Punkte) | warnt |
| Neue Spec oder Entscheidung | ROADMAP-Eintrag mit Verweis auf die Spec | — |

Reine Test-/Tooling-/Doku-PRs lösen die harten Regeln nicht aus.

### Vor jedem Merge (Pflicht-Checkliste)

Vor `mcp__github__merge_pull_request` immer prüfen:

1. **CHANGELOG** — Eintrag für heute (`## YYYY-MM-DD`) vorhanden?
2. **PR-Beschreibung** — spiegelt alle Commits seit dem letzten Merge wider?
3. **`docs/game-reference.md`** — falls der PR Config-Werte ändert, die dort gelistet sind (Kenntnis-/Gebäude-Kurven, Kosten, o.ä.): Tabelle aktuell? `docs_check.py` blockiert nur, wenn die Datei im Diff fehlt, nicht wenn ihre Tabellen falsch sind.

Der Pre-Merge-Hook (`.claude/hooks/pre-merge-check.sh`) blockiert automatisch wenn CHANGELOG fehlt. PR-Beschreibung und den Inhalt von `docs/game-reference.md` selbst prüfen.
