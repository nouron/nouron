# Offline-Port: Fundament und neuer Lauf (Etappen 1+2)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Subagenten nur sparsam
> (Owner-Vorgabe): klar getrennte Module und ein Review am Ende.

**Goal:** `game/` erzeugt aus einem Seed denselben Startzustand wie das PHP-Spiel und kann ihn speichern.

**Architecture:** Reines TypeScript-Paket; Spielstand als Zod-Objekt; Aktionen auf Kopien; Daten und
Referenzwerte werden aus dem PHP-Code exportiert.

**Tech Stack:** TypeScript strict, Zod, Vitest, ESLint, Prettier, npm, Node 22.

**Spec:** `docs/superpowers/specs/2026-12-13-offline-typescript-port-design.md`

## Global Constraints

- `game/` importiert nichts aus Svelte, DOM oder Node (Tests ausgenommen).
- PHP-Code, Config und Frontend bleiben unverändert.
- Code und Kommentare Englisch. Test zuerst (rot), dann Code.
- Nur lokale Commits, kein Push. Kein `migrate:*`; Datenbankzugriff nur über PHPUnit.

## Review Focus

- Importierter Spielstand ist kaputt oder von einer neueren Version: klarer Fehler, nichts wird überschrieben.
- Seed größer als 2^53: wird als Dezimal-String geführt, keine Rundung.
- Aktion scheitert mitten drin: der alte Stand bleibt unverändert.
- Leerer Speicher (erster Start): `load()` liefert `null`, kein Fehler.
- Unbekannter Kachel- oder Gebäudeschlüssel in den Daten: Fehler statt stillem Standardwert.

## Aufgaben

- [ ] **1 Paket** `game/` (package.json, tsconfig ohne DOM, ESLint, Prettier, Vitest).
  Prüfung: `npm run check` (tsc, lint, test) läuft.
- [ ] **2 Daten** `tools/port/export-data.php` schreibt `game/src/data/{config,reference}.json`;
  `game/src/data.ts` liefert `buildings` mit den Überschreibungen aus `game:sync-config`.
  Test: Harvester `maxInstances === 1`, `supplyCost` aus `config/buildings.php`.
- [ ] **3 Zufall** `game/src/rng.ts`: `generator(seed: bigint): { getInt(min, max): number }`,
  `seededInt(seed, min, max)`, `reduceSeed(seed)`, `crc32(text)`.
  Referenz: `tools/port/export-golden.php` -> `game/test/golden/rng.json`; exakter Vergleich.
- [ ] **4 Spielstand** `state.ts` (`GameState`, Zod, `SAVE_VERSION = 1`, `parseSave`),
  `action.ts` (`dispatch(state, action): { ok, state } | { ok: false, error }`, Protokoll),
  `store.ts` (`SaveStore { load; save; clear }`, `memoryStore`, `indexedDbStore` in eigener Datei
  außerhalb des DOM-freien Kerns).
  Tests: die ersten vier Punkte aus Review Focus.
- [ ] **5 Karte** `rules/map.ts`: `outerRingTiles(seed)`, `assignFinds(tiles, seed)`,
  `colonyZone(tiles, ccLevel)`. Referenz: `game/test/golden/maps.json` aus
  `ColonyTileService::randomizeOuterRingRows` + `FindPoolService::assign` für mehrere Seeds.
- [ ] **6 Neuer Lauf** `rules/newRun.ts`: `newRun(seed: bigint): GameState`.
  Referenz: PHPUnit-Exporter `tools/port/ExportNewRunGoldenTest.php` (nur Testdatenbank) ->
  `game/test/golden/new-run.json`.
- [ ] **7 Abschluss** CHANGELOG, ROADMAP-Eintrag mit Verweis auf Spec, `game/README.md`, Review.

Jede Aufgabe: roter Test, Code, grün, Commit. Bleibt Zeit, folgt Etappe 3 mit Supply und Bauen.
