# Claude Code Subagents — Nouron Browsergame Team

Subagenten-Definitionen für Nouron-Projekt.

## Sprachregeln (gilt für alle Agenten)

| Bereich | Sprache |
|---|---|
| TypeScript, JS, CSS, Kommentare im Code | **Englisch** |
| Konfigurationskeys, Spielstand-Felder | **Englisch** |
| `game/src/data/lang/de.json` Werte (User-facing Strings) | **Deutsch** |
| GDD, ROADMAP, CHANGELOG, ADRs | **Deutsch** |
| Svelte-Seiten (User-facing Text) | immer via `t('key')` aus `game/src/data/lang/*.json`, nie hardcoded |

## Agenten-Übersicht

| Agent | Zuständig für | DARF NICHT |
|---|---|---|
| `game-designer` | GDD, Mechanics Design, Balancing | Produktionscode schreiben |
| `game-developer` | Spielregeln und lokale API im TS-Kern (`game/`), Sol-Verarbeitung, Bot | GDD schreiben, Frontend bauen |
| `ui-specialist` | SvelteKit-Frontend (`frontend/`) | Spielregeln schreiben, lang-Werte setzen |
| `qa-tester` | Tests, Security, Regression, Cheat-Detection | Produktionscode ändern |
| `project-manager` | Roadmap, ADRs, Feature-Breakdown, CHANGELOG | Code schreiben, lang-Dateien ändern |
| `content-writer` | `lang`-Texte (`game/src/data/lang/*.json`), Lore, Tooltips | Code schreiben, Frontend ändern |

## Typischer Feature-Workflow

```
1. game-designer      → Mechanic definieren, GDD aktualisieren
2. game-developer     → Test zuerst, dann Regel in `game/src/rules` (+ lokale API in `game/src/api`)
3. ui-specialist      → Svelte-Seite gegen die lokale API
4. qa-tester          → Adversarial- und Regressionstests (TDD-Regel: CLAUDE.md)
5. content-writer     → Lang-Texte, Tooltips, Lore (proaktiv bei neuen Entitäten)
6. project-manager    → CHANGELOG-Eintrag, ROADMAP aktualisieren (auf Anfrage)
```

## Frontend-Stack

SvelteKit-SPA in `frontend/` (Svelte 5, eigenes CSS auf den Design-Tokens, SVG/Canvas). Das Spiel läuft offline im Browser; der TypeScript-Kern in `game/` beantwortet die Aufrufe des Frontends (ADR 0006, ADR 0008). Es gibt keinen Server und keine Datenbank.

## Docs-Struktur

```
docs/
├── GDD.md              ← Game Design Document (game-designer)
├── ideenpool.md        ← Ideen ohne Termin (project-manager)
├── adr/                ← Architecture Decision Records (project-manager)
ROADMAP.md              ← Projekt-Roadmap (project-manager)
CHANGELOG.md            ← Release-Log pro Session (project-manager)
```
## Briefing-Vorlage für Agenten-Aufträge

Jeder Auftrag an einen Agenten enthält diese Blöcke (kurz, aber vollständig; sie fehlen sonst erfahrungsgemäß):

1. **Ziel und Kontext:** eine Zeile Ziel; Wünsche des Owners **wörtlich** zitieren, dazu seine schon getroffenen Entscheidungen (Agenten sehen das Memory nicht); gemessene Fakten mit Quelle (Datei/Report), nie nur gerechnete Zahlen.
2. **Grenzen:** welche Dateien erlaubt sind (z. B. nur `game/bot/**` und `game/test/**`); kein Commit/Push; Ports 5173 und 4173 (Server des Owners) tabu; nichts ändern, was der Browser ausliefert, solange der Owner spielt.
3. **Läufe:** Tests in `game/` mit `npm test` (oder `npx vitest run <datei>`); Browser-Checks nach Skill `nouron-ui-check` (`tools/uicheck/uicheck`, eigener Server auf Port 5199); Bot-Batches mit `npm run bot -- --out=<dir> --jobs=N` (Berichte nach `storage/logs/playtest/<batch>`); nur ein Batch gleichzeitig; `--jobs` bewusst wählen (wenig, wenn der Owner parallel arbeitet).
4. **TDD:** Test zuerst, Rot bestätigen, dann Code (`CLAUDE.md`); bei UI-Aufträgen den Test **vor** der Implementierung schreiben.
5. **Messregeln:** vorab Hypothese mit erwarteten Zahlen; eine Änderung pro Messung; Berichtszahlen als *gemessen* (Quelle) oder *gerechnet* kennzeichnen; eigene Deutungen als *Annahme* (siehe Skill `nouron-balance-pass`). Batches mit Zeitfenster in einen Ordner sortieren und je Zelle die Report-Anzahl prüfen.
6. **Berichtsformat:** Höchstzeilen nennen, Fakten zuerst, Datei:Zeile für Fundstellen, Überraschungen als eigener Punkt, am Ende Owner-Fragen mit empfohlener Antwort.
7. **Begriffe:** `GLOSSAR.md` zuerst lesen; im Bericht den **Spielbegriff** verwenden (Labor, Baustelle, AP-Deckel), den Code-Schlüssel nur einmal in Klammern.
8. **Agenten ohne Shell** (game-designer, content-writer, project-manager) bekommen Auswertungen als fertige Tabelle im Auftrag; sie aggregieren nicht selbst.
9. **Texte:** Für jeden spielerseitigen Text gilt der Skill `nouron-schreibstil` (`.claude/skills/nouron-schreibstil/SKILL.md`), auch wenn er nebenbei entsteht; ab etwa drei neuen Texten geht der Auftrag an den `content-writer`.
