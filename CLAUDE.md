# CLAUDE.md — Nouron Projektkontext

## Projekt-Überblick

**Nouron** Sci-Fi-Strategiespiel, entwickelt 2008–2014, seit 2026 wieder aktiv.
- GitHub: https://github.com/nouron/nouron
- Techstack: reines TypeScript, offline im Browser. Spielregeln in `game/` (Spielstand als JSON, in IndexedDB gespeichert), SvelteKit-Frontend in `frontend/` (Svelte 5, SPA, eigenes CSS auf den Design-Tokens), SVG/Canvas für Spielfelder (ADR 0006, ADR 0008). Kein Server, keine Datenbank. Der letzte PHP-Stand (Laravel + MySQL) ist das Git-Tag `letzter-php-stand`.
- **Spielkonzept:** Singleplayer Roguelike Mini-4X (FTL/Catan-Stil). Kleine, ressourcenarme Kolonie am Leben erhalten. Kein Imperiumsaufbau, keine Rassen, keine organisierten Kriege. Runs haben konkretes Ziel + klares Ende.
- **Entfernt (2026-06-20):** Galaxie-/Systemkarte, Flotten, Kommandanten, INNN-Messaging — nicht wieder einführen, siehe `docs/gdd/archiv-flotten-systemkarte.md`.
- **Projektstand, offene Tasks, Prioritäten:** ausschließlich `ROADMAP.md` (Historie: `CHANGELOG.md`). Ideen ohne Termin: `docs/ideenpool.md`.

## Wichtige Korrekturen

- **Kein PHP, keine Datenbank mehr** (seit 2026-12-20, ADR 0008). Der Spielstand liegt im Browser; `game/` ist der einzige Spielkern. Ältere ADRs und Specs, die Laravel/MySQL nennen, beschreiben den Stand bis `letzter-php-stand`.
- `Routen.txt` und `code/nouron_(pre_zend)/` veraltet — nur GitHub-Repo relevant
- Vollständige Referenztabellen (Ressourcen, Gebäude, Schiffe) → `docs/game-reference.md`
- Design System (Farben, Typo, Spacing, Komponenten — verbindlich) → `docs/design-system/` (`readme.md` als Einstieg)
- Frontend Engineering Conventions (Screen-Kompositionsregeln, Breakpoints — verbindlich) → `docs/frontend-conventions.md`.

## Architektur

```
game/                   -- TypeScript-Spielkern (npm run check = Typen + Lint + Tests)
  src/rules/            -- Spielregeln (Aktionen, Sol-Verarbeitung, Begegnungen, Hangar, Cantina, ...)
  src/api/              -- lokale API: beantwortet die Aufrufe des Frontends aus dem Spielstand
  src/data/config/      -- Balance-Werte (game, buildings, advisors, knowledge, missions, ...) mit Kommentaren
  src/data/reference.json, lang/{de,en}.json
  bot/                  -- Playtest-Bot und Auswertung (npm run bot / budget / idle)
  test/                 -- Vitest; test/snapshots/ = Regressions-Snapshots
frontend/               -- SvelteKit-App
  src/routes/           -- Seiten: (game) im Lauf, (infra) Lobby/Ergebnis/Einstellungen
  src/lib/              -- components/, stores/, styles/, js/ (Hexfeld- und Techtree-Zeichner), i18n.ts
  static/img/           -- Spielgrafiken
tools/                  -- uicheck (Browser-Check), image-gen, playtest-wins.py
```

Schichtung im Frontend: `Svelte-Seite → api() → game/src/api → game/src/rules` (Spielstand im Browser).

## Technische Hinweise

- `game/src/data/config/*.ts` sind **canonical source of truth** für alle Spielwerte — GDD folgt Config, nicht umgekehrt. Die Dateien tragen die Balance-Geschichte als Kommentare; Werte ändern, Kommentar mitpflegen.
- Frontend: SvelteKit (`frontend/`, Node 22) — läuft ohne Server, der TS-Spielkern in `game/` antwortet im Browser. Lokal: in `frontend/` `npm run dev`. Texte: `game/src/data/lang/{de,en}.json` (von Hand gepflegt); im Code via `t('bereich.key')`; kein Blade, kein Alpine, kein PicoCSS; nur der `bootstrap-icons`-Font bleibt.
- Stammdaten (Ressourcen, Gebäude, Berater, Schiffe, Gebäudekosten): `game/src/data/reference.json`; Config überschreibt die Zeilen (`game/src/data.ts`).
- Node 22: TS-Skripte laufen mit `node --experimental-strip-types` (keine Parameter-Properties, keine Enums).
- Snapshots in `game/test/snapshots/` nach bewusster Regeländerung neu aufnehmen (API und Langläufe `npx vitest run test/<datei> -u`, Bot `UPDATE_BOT_LOGS=1`; siehe `game/README.md`), Diff prüfen.
- Techtree-Koordinaten phase-lokal (Zeile/Spalte innerhalb Phase), nicht global
- Trust-Events (`game.trust.*`): Keys `encounter_won`, `encounter_lost`, `colony_threatened` (nicht `combat_*`)
- Vertrauen heißt in Code, Config und Spielstand `trust` (nie `moral`); deutscher UI-Label ist `Vertrauen`

## Grafik-Assets

Spiel-Grafiken: **WebP**, transparent, **2× Zielgröße**; kein SVG für Illustrationen (SVG nur für UI-Struktur). Größen, CSS-Regeln und Ablagepfade → `docs/adr/0001-graphics-asset-format.md` (verbindlich).

## Sprachregeln

| Bereich | Sprache |
|---|---|
| TypeScript, JS, CSS, Kommentare im Code | **Englisch** |
| Konfigurationskeys, Spielstand-Felder | **Englisch** |
| `game/src/data/lang/de.json` Werte (User-facing Strings) | **Deutsch** |
| GDD, ROADMAP, CHANGELOG, ADRs | **Deutsch** |
| Svelte-Seiten (sichtbare Texte) | immer via `t('key')` aus `game/src/data/lang/*`, nie hardcoded |

## GDD Dokumentation (ADR 0004: Zahlen-Scope)

**Zwei-Schichten-Modell seit 2026-08-21:**

| Schicht | Inhalt | Wartung |
|---|---|---|
| **GDD Prosa** (§1–19) | Mechanik, Design-Intent, Formeln, Beispiel-Herleitungen. **Keine konkreten Zahlenwerte.** Formulierungen: "kosten Credits" statt "kosten 30 Cr"; "deutlich höher" statt "Wert = 150". Exception: narrative Pacing (Sol 30, Sol 80) gehört ins GDD. | Live-Editing, keine Zahlen-Nachzüge nötig |
| **Config** (`game/src/data/config/*.ts`) | **Canonical source of truth** für alle Spielwerte. Agenten lesen Config direkt bei konkreten Aufgaben. | Direct Code Change |
| **game-reference.md** | Lookup-Tabellen aller aktuellen Config-Werte. Wird manuell nach größeren Balance-Passes refreshed. GDD verweist via Fußnote: "siehe `docs/game-reference.md#gebäude-kosten`". | Manuell, nach Balance-Pass |

**Konsequenz:** Zahlen-Drift sinkt, GDD bleibt lesbares Designdokument, Agenten arbeiten gegen Config statt Dokumentation.

## Subagenten (`.claude/agents/`)

An einen Subagenten delegieren, wenn sich die Arbeit in klar trennbare Teile mit schmaler Übergabe schneiden lässt und ein Teil groß genug ist, dass sich das Einlesen lohnt; kleine, zusammenhängende Änderungen selbst machen. Zuständigkeiten:

- `game-designer` — Mechanics definieren, GDD aktualisieren (vor jeder neuen Mechanik)
- `game-developer` — Spielregeln, Sol-Verarbeitung und lokale API im TS-Kern (`game/`), Bot
- `ui-specialist` — SvelteKit-Frontend (`frontend/`), Svelte 5 + eigenes CSS auf Design-Tokens
- `qa-tester` — Tests schreiben: VOR der Implementierung (TDD-Pflicht, siehe unten) + danach für Adversarial-/Regressionstests
- `content-writer` — Lang-Texte (`game/src/data/lang/*.json`), Lore, Tooltips (bei neuen Entitäten automatisch)
- `project-manager` — ROADMAP, CHANGELOG, ADRs, Feature-Breakdown

## Test-Driven Development (TDD) — verbindlich

Für jeden neuen Code mit Verhalten (Spielregeln, lokale API, Game-Mechaniken, Bot) gilt Red-Green-Refactor, keine Ausnahme auf Zuruf:

1. **Red** — Erst einen fehlschlagenden Test schreiben, der das gewünschte Verhalten beschreibt. Test laufen lassen, Fehlschlag bestätigen (sonst weiß niemand, ob der Test überhaupt etwas prüft).
2. **Green** — Minimale Implementierung, bis der Test grün ist. Kein Code, der nicht durch einen Test motiviert ist.
3. **Refactor** — Aufräumen, Tests bleiben grün.

**Reihenfolge ist verbindlich:** kein Produktionscode schreiben, bevor der zugehörige Test existiert und rot war. `game-developer` schreibt den Test selbst zuerst, wenn er allein an einer Aufgabe sitzt — nicht auf `qa-tester` warten. `qa-tester` wird zusätzlich eingesetzt für Adversarial-Fälle und Regressionsabdeckung, die über den TDD-Test der Kernlogik hinausgehen.

**Ausnahmen** (keine Umgehung, sondern echte Nicht-Anwendbarkeit): reine Config-/Doku-/Lang-Änderungen ohne Codepfad, vom Owner explizit als Wegwerf-Spike/Prototyp markierter Code. Im Zweifel: Test schreiben.

Bei reaktivierten/bestehenden Dateien mit Coverage-Lücke (siehe `npx vitest run --coverage` in `game/`) gilt dieselbe Reihenfolge für jede Änderung daran: nicht "code first, Test irgendwann nachziehen".

## Workflow-Hinweise

- Entwicklungsumgebung: System frei wählbar (Owner nutzt u. a. Ubuntu unter WSL2 und Arch Linux). Verbindlich: Node 22 (CI ebenso). Keine Befehle oder Pfade eines bestimmten Systems als gegeben annehmen.
- Owner: Mario (tech.mario@outlook.de)
- **Balance-Arbeit** (Kosten, AP, Einnahmen, Pacing, Bot-Messungen): zuerst Skill `nouron-balance-pass` und `docs/superpowers/specs/2026-10-16-phase1-pacing-entscheidungen.md` lesen — messen vor rechnen, eine Änderung pro Messung.
- **Begriffe:** `GLOSSAR.md` (Spielbegriff ↔ Code-Schlüssel ↔ Bedeutung) zuerst lesen. Berichte an den Owner nennen den **Spielbegriff** (Labor, Baustelle, AP-Deckel), den Code-Schlüssel höchstens einmal in Klammern. Neue Entität oder Mechanik bekommt einen Glossar-Eintrag (eine Zeile, ein Satz, keine Zahlen).
- **Spielertexte** (Hinweise, Dialoge, Lang-Dateien, Webseite): zuerst Skill `nouron-schreibstil` lesen, auch bei einem einzelnen Satz.
- **Neue Mechanik, die in mehrere Regeln eingreift:** vor dem Merge von einem Agenten prüfen lassen, der sie nicht gebaut hat (`qa-tester`, nur Bericht, Verdacht mit Test belegt). Dem Owner die Prüfung zusammen mit dem Merge vorschlagen.
- **Zwischenfragen des Owners:** Spontane Ideen zu anderen Themen sofort einsortieren: kurze Frage gleich beantworten, Idee ohne Termin in `docs/ideenpool.md`, Aufgabe in `ROADMAP.md`, größere Prüfung oder Konzept an einen Subagenten. Das laufende Thema geht weiter, offene Einwürfe stehen am Ende des Berichts.
- **Agenten-Aufträge:** Briefing-Vorlage in `.claude/agents/README.md` verwenden; Browser-Checks nach Skill `nouron-ui-check` (`tools/uicheck/uicheck`, eigener Server auf Port 5199).

### Pre-commit Lint-Hook

`.githooks/pre-commit` lintet gestagte Dateien unter `game/` (ESLint + Prettier, `npm run lint` in `game/`). Das Frontend prüft `npm run check` (svelte-check) in `frontend/`; den Kern vollständig `npm run check` in `game/`. Nicht behebbare Fehler brechen den Commit ab (`npm run format` in `game/` formatiert).

**Aktivierung pro Clone** (nicht via Git geklont — lokale Config):
```
git config core.hooksPath .githooks
```

### Weitere Schutz-Hooks

- **Pre-commit** blockt zusätzlich ungelöste Merge-Konflikt-Markierungen (`<<<<<<<` und `>>>>>>>` in derselben gestagten Datei).
- **`.claude/hooks/guards.py`** (Claude-Hook auf Bash, Modus je Schutz in `.claude/hooks/guards.json`: `warn` oder `block`): Bot-Läufe (`npm run bot`) nur mit Freigabe (`touch .claude/.bot-approved`, gilt 3 Stunden, nach Absprache der Dauerschätzung).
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
| Code, Config, Lang, Frontend | `CHANGELOG.md` (eine Zeile im Tagesblock) | **blockiert** |
| `game/src/data/config/{game,buildings,advisors,ships,missions,knowledge}.ts` | `docs/game-reference.md` (oder im PR-Text `game-reference: nicht nötig` mit Grund) | **blockiert** |
| Mechanik, Regel, Owner-Entscheidung (`game/src/rules`, `game/src/data/config`) | GDD (zahlenfrei, ADR 0004) und ROADMAP (Status, neue Punkte) | warnt |
| Neue Spec oder Entscheidung | ROADMAP-Eintrag mit Verweis auf die Spec | — |

Reine Test-/Tooling-/Doku-PRs lösen die harten Regeln nicht aus.

### Vor jedem Merge (Pflicht-Checkliste)

Vor `mcp__github__merge_pull_request` immer prüfen:

1. **CHANGELOG** — Eintrag für heute (`## YYYY-MM-DD`) vorhanden?
2. **PR-Beschreibung** — spiegelt alle Commits seit dem letzten Merge wider?
3. **`docs/game-reference.md`** — falls der PR Config-Werte ändert, die dort gelistet sind (Kenntnis-/Gebäude-Kurven, Kosten, o.ä.): Tabelle aktuell? `docs_check.py` blockiert nur, wenn die Datei im Diff fehlt, nicht wenn ihre Tabellen falsch sind.

Der Pre-Merge-Hook (`.claude/hooks/pre-merge-check.sh`) blockiert automatisch wenn CHANGELOG fehlt. PR-Beschreibung und den Inhalt von `docs/game-reference.md` selbst prüfen.
