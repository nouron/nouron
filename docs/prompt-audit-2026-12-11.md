# Prompt-Audit der Claude-Code-Konfiguration (2026-12-11)

Vorgeschlagener Diff: `docs/prompt-audit-2026-12-11.patch`. **Nichts wurde geändert.**

## Annahmen und Grenzen

- **Projektwurzel:** `/home/mg/workspace/nouron-godot` (Branch `dev/godot-port`).
- **Zielmodell:** `claude-sonnet-5-5` (das laufende Modell). Kein Subagent legt ein eigenes Modell fest.
- **Umfang:** `CLAUDE.md`, `godot/CLAUDE.md`, `.claude/agents/*`, `.claude/skills/*`, `~/.claude/skills/*`; Plugins nur berichtet. Nicht vorhanden: `CLAUDE.local.md`, `AGENTS.md`, `~/.claude/CLAUDE.md`, Managed-Policy, Vorgängerordner-Dateien, `rules/`, `commands/`, `output-styles/`.
- **Git-Historie übersprungen:** `.git` ist hier eine Datei (Worktree). Ein Audit im Haupt-Checkout hätte `git blame`. Deshalb sind reine Doku-gegen-Doku-Konflikte nur markiert.
- **Nicht gelesen (symbolischer Link):** `.claude/skills/nouron-design`, `cavecrew`, `caveman`, `caveman-commit`, `caveman-compress`, `caveman-help`, `caveman-review`, `caveman-stats`.
- **Nicht im Auftrag:** Memory-Verzeichnis.
- **Nicht geprüft (absolute bzw. externe Pfade):** `~/android/*`, `~/.android/debug.keystore`, `~/.config/godot/*`, `~/.local/share/godot/*`, `/mnt/c/Users/…` in `godot/CLAUDE.md`.
- `.env files, credential files, private keys, and a coding agent's settings and MCP files are outside this audit, so a prompt or model ID kept in one may not have been checked.`
- Zur Patch-Prüfung liefen `git apply --check` und `git status` (nur lesend, entgegen den Git-Regeln des Audit-Leitfadens).

## Wichtigste Befunde

1. **Subagenten arbeiten mit veraltetem Spielstand.** `project-manager` nennt SQLite, Alpine.js, Phase 3e und eine falsche Supply-Formel. `game-designer` nennt fünf AP-Pools und eine alte Gebäude-/Beraterliste. `game-developer` nennt eine DB-Spalte, die es nicht gibt, und falsche Instanz-Caps.
2. **Auswertungs-Befehl führt ins Leere.** `phase1-budget.php --since=…` findet Batch-Unterordner nicht (nur `--dir`).
3. **`CLAUDE.md` widerspricht sich zum game-reference-Hook** und nennt nicht vorhandene Befehle und Dateien.

Anzahl: Gruppe 1 (veralteter Prompt-Stil): 1 Befund mit Diff (#19). Gruppe 2 (Fakten, Konflikte): 16 Zeilen mit Diff (#1–10, #13–18), dazu die Markierungen. Gruppe 3 (Tool-Beschreibungen): nicht anwendbar (Agent-`description` ist Trigger-Text und bleibt). Gruppe 4: 1 Markierung. Die Nummern #11 und #12 sind in die Markierungen gewandert.

This audit did not run your code or prompts, so it has not measured what any change does on your project. Test each change before you rely on it.

## Befunde mit Diff

Alle Fakten-/Konflikt-Änderungen (Gruppe 2) sind **Vorschläge zur Bestätigung**.

| # | Ort | Zitat | Muster | Warum veraltet | Sicherheit | Aktion |
|---|---|---|---|---|---|---|
| 1 | `.claude/agents/project-manager.md:11-22` | „Stand: 2026-05-01 … Laravel 12 + SQLite … Alpine.js … Phase 3e nächste … 4/2/3/3/3“ | Volatile Angaben | `CLAUDE.md`: MySQL, Svelte, Stand nur in `ROADMAP.md`; Config: Zonen `[6,3,3,3,0]` | hoch | ersetzen durch Verweis |
| 2 | `project-manager.md:37-39` | „+ Σ(knowledge_cap)“, „4/2/3/3/3“, „Instanz-Cap = `max_level`“ | Volatile Angaben | `config/game.php`: Kenntnisse erhöhen den Cap nicht; `config/buildings.php` trennt `max_instances` und `max_level` | hoch | umschreiben |
| 3 | `game-developer.md:34,36` | „Instanz-Cap = `max_level`-Feld“, „+ Knowledge-Cap“ | Volatile Angaben | wie #2 | hoch | umschreiben |
| 4 | `game-developer.md:75-77` | `$colony->decrement('resource_regolith', …)` | Volatile Angaben | Spalte existiert nicht; Schema hat `colony_resources` | hoch | Beispiel korrigieren |
| 5 | `game-developer.md:59`, `game-designer.md:82`, `nouron-balance-pass/SKILL.md:17` | `phase1-budget.php --since=…` | Volatile Angaben | Skript sucht nur flach in `--dir`; Batches liegen in Unterordnern (Skill Z. 39 sagt das selbst) | hoch | `--dir=…/<batch>` |
| 6 | `game-designer.md:29-32` | „11 aktiv … depot“ | Volatile Angaben | kein `depot`; Config hat 13 Gebäude | hoch | auf Config verweisen, Zahl aus der Überschrift entfernen |
| 7 | `game-designer.md:40-50` | „5 Typen … Stratege“, „5 unabhängige AP-Pools“ | Konflikt | `AdvisorService`: ein Pool; `config/advisors.php`: Stratege zurückgestellt | hoch | umschreiben |
| 8 | `game-designer.md:103-118` | „8. Flotten & Orders … 14. Moralsystem“ | Konflikt | `CLAUDE.md`: Flotten entfernt; GDD §8 = Hangar, §14 = Vertrauen | hoch | auf GDD-Inhaltsverzeichnis verweisen |
| 9 | `content-writer.md:3` | „Fraktionsbeschreibungen“ | Konflikt | `content-writer.md:43` „Keine Fraktionen“; keine Treffer für `fraktion|faction` in `lang/de`, `config`, `app`, `routes` | hoch | streichen |
| 10 | `content-writer.md:60` | `techtree.level_down` — „Wartungsmangel: …“ | Volatile Angaben | Key heißt `events.techtree_level_down`, anderer Text | hoch | aktualisieren |
| 13 | `CLAUDE.md:30,32,34` | `game:sync-techs`, `combat`, `rank_thresholds` in advisors | Volatile Angaben | Befehl und Key existieren nicht; Schwellen in `game.php` | hoch | korrigieren |
| 14 | `CLAUDE.md:175,177` | „wird nicht automatisch geprüft“ | Konflikt | Z. 163 und `docs_check.py`: Hook blockiert fehlende `game-reference.md` | hoch | umschreiben |
| 15 | `CLAUDE.md:76` | „§1–18“ | Volatile Angaben | GDD hat §1–19 | hoch | korrigieren |
| 16 | `godot/CLAUDE.md:45-46` | „Barkeeper wartet … Barkeeper … erledigt“, „ohne Bergungsflug … Bergungsflug erledigt“ | Verlaufs-Erzählung, Selbstwiderspruch | Stand gehört in `godot/README.md`; Android-Export laut README schon gebaut | hoch | auf README verweisen |
| 17 | `CLAUDE.md:21,54` | „`docs/design-guide.md` ist entfernt“, „vollständig … umbenannt“ | Verlaufs-Erzählung | nur der heutige Zustand zählt | mittel | umschreiben |
| 18 | `db-migration-agent.md:49`, `qa-tester.md:88,96`, `backend-coder.md:68`, `game-developer.md:57,71` | „(realer Bug, PR #283 …)“, „Am 2026-10-16 …“ | Verlaufs-Erzählung | Grund bleibt, Vorfall-Details entfallen; Memory-Verweis ist im Agenten nicht auflösbar | mittel | kürzen, Grund behalten |
| 19 | `CLAUDE.md:84` | „**Proaktiv** einsetzen — nicht erst auf Nachfrage“ | Gruppe 1d: pauschales Delegations-Mandat | Sonnet 5.5 braucht keinen Zwang; jeder Agent liest neu ein | mittel | Regel „wann lohnt Delegieren“ |

#19 ist am ehesten Geschmackssache: Wer die proaktive Delegation bewusst will, lässt den Hunk weg.

## Nur markiert (kein Diff)

| Ort | Befund | Vorschlag | Sicherheit |
|---|---|---|---|
| `git-expert.md:13` gegen `:73-81` | Regel sagt PR-Bodies deutsch, das Beispiel ist englisch. Ohne Historie nicht entscheidbar. | Entscheiden: deutsch oder englisch, dann Regel oder Beispiel anpassen. | hoch |
| `.claude/agents/README.md:26` | „INNN“ laut `CLAUDE.md:9` entfernt, Code-Kommentare in `RunProgressService.php` und `lang/de` nennen aber noch „INNN event“. | Klären, ob der Begriff fürs Protokoll weiterlebt. | mittel |
| `CLAUDE.md:18` | „`Routen.txt` und `code/…` veraltet“. Im Worktree nicht vorhanden, nicht in `.gitignore`; die Zeile selbst sagt, nur das GitHub-Repo zählt. Abwesenheit beweist nichts. | Streichen, falls die Dateien nirgends mehr liegen. | niedrig |
| `nouron-balance-pass/SKILL.md:8,19`, `game-designer.md` (Balancing-Abschnitt) | Vorfall-Daten und Memory-Verweise bleiben bewusst stehen: sie begründen „messen vor rechnen“. | Keine Änderung nötig. | niedrig |
| `backend-coder.md:76`, `qa-tester.md:84` | „CSRF … via `web`-Middleware“. Reine Token-API, `statefulApi` nicht aktiv. Sicherheitsregel, daher nicht angefasst. | „Jeder zustandsändernde Endpoint liegt hinter `auth:sanctum` und prüft Besitz.“ | hoch |
| `nouron-balance-pass/SKILL.md:17,26-33` gegen `CLAUDE.md:132` | Skill sagt „zuerst Batch fahren“, ohne die nötige Owner-Freigabe. Freigabe-Regel. | Im Messprotokoll ergänzen: „Vorher Freigabe mit Dauerschätzung einholen, dann `touch .claude/.bot-approved`.“ | hoch |
| `project-manager.md:30,62` gegen `game-designer.md:67` und README-Tabelle | Zwei Agenten pflegen das GDD. | Entscheiden: GDD nur game-designer? | mittel |
| `game-designer.md:69` gegen `:89-99` | „KEIN produktions-PHP“, aber `ResetPlayer.php` pflegen. | Szenario-Pflege an game-developer geben. | mittel |
| `.claude/agents/README.md:36` gegen `CLAUDE.md:103` | „qa-tester proaktiv nach jedem Schritt“ vs. Entwickler schreibt Test selbst. | Eine Reihenfolge wählen. | mittel |
| `backend-coder.md:62`, `game-developer.md:22`, `ui-specialist.md:25` | Drei Platzhalter-Formen; `docs_check.py` erkennt nur `TODO content-writer`. | Überall diesen Marker verlangen. | mittel |
| `backend-coder.md` / `game-developer.md` | Gleiche Tools, beide ändern Services (Gruppe 4, Rollenüberschneidung). | Grenze schärfen oder zusammenlegen. | niedrig |
| `project-manager.md:42` | „Optional: Play-by-Mail-Multiplayer“ bei reinem Singleplayer-Konzept. | Streichen, falls verworfen (ADR 0003 prüfen). | niedrig |
| `git-expert.md:99,119,9` | `rebase -i` läuft in Agent-Shells nicht; `*.db` ist SQLite-Rest; „ausnahmslos“. | Bei Gelegenheit bereinigen. | niedrig |
| `godot/CLAUDE.md:12-13` | Argumentliste von `screenshot.gd` unvollständig. | Auf das Skript verweisen. | niedrig |
| `nouron-balance-pass/SKILL.md:42` | `git checkout config/game.php` verwirft auch fremde, uncommittete Änderungen. | Vorher sauberen Stand verlangen. | niedrig |
| `.claude/agents/README.md:60` | PHPUnit „nur mit `TEST_TOKEN=9`“, Agenten-Dateien nennen `bin/phpunit` ohne. | Angleichen. | niedrig |
| außerhalb Umfang: `godot/README.md:51` | „Nicht portiert“ nennt Händler und Techtree-Graph, die in der Tabelle als portiert stehen. | Vor Anwenden von #16 bereinigen. | hoch |

## `~/.claude/skills` (gilt für alle Projekte)

`grill-me`, `grilling`, `handoff`: gelesen, keine Befunde. `synced/*`: nur per Signal-Suche geprüft (wenige Treffer in `skill-creator`, `pptx`, `pdf`), nicht gelesen; wird vom Sync überschrieben, daher keine Änderungen vorgeschlagen.

## Plugins (nur Bericht, Dateien nur per Signal-Suche geprüft)

- `superpowers/using-superpowers/SKILL.md:10-16`: „EXTREMELY-IMPORTANT … 1% chance … YOU MUST … not negotiable“ (Gruppe 1a). Auf Sonnet 5.5 führt das zu unnötigen Skill-Aufrufen.
- `modern-web-guidance/SKILL.md:4`: „MANDATORY … Execute FIRST“ in der Beschreibung ist Trigger-Text, zulässig.
- `codex/gpt-5-4-prompting`: Anleitung für GPT-Modelle, kein Anthropic-Prompt; unberührt.
