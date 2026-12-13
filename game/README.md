# @nouron/game

The game rules in plain TypeScript, to run Nouron offline in the browser
(ADR 0008, `docs/superpowers/specs/2026-12-13-offline-typescript-port-design.md`).
Not connected to the frontend yet; the PHP game is still the one you play.

```
npm install
npm run check      # types, lint, tests
```

## Layout

| Path | Content |
|---|---|
| `src/state.ts`, `src/store.ts` | save format (checked with Zod), where it is kept |
| `src/action.ts`, `src/rules/actions.ts` | player actions: all or nothing, logged in the save |
| `src/rules/` | ported rules |
| `src/data/` | exported from `config/` and the seeders, do not edit |
| `src/browser/` | the only place that may use browser APIs |
| `test/golden/` | recorded from the PHP game, do not edit |

## Keeping up with the PHP game

After rule or balance changes on the PHP side, from the repository root:

```
php tools/port/export-data.php
php tools/port/export-golden.php
bin/phpunit tools/port/ExportNewRunGoldenTest.php
bin/phpunit tools/port/ExportRunGoldenTest.php
bin/phpunit tools/port/ExportPhase2GoldenTest.php
bin/phpunit tools/port/ExportActionsGoldenTest.php --filter test_export_action_sequences   # ~10 minutes
bin/phpunit tools/port/ExportSolGoldenTest.php --filter test_export_sols                 # ~7 minutes
bin/phpunit tools/port/ExportHangarGoldenTest.php --filter test_export_hangar            # ~15 minutes, two files
```

The PHPUnit exporters use the test database. `phpunit.xml` switches the AP, resource and supply
checks off; the action exporter switches them on again.

## Ported

New run (map, finds, colony zone, start state) · explore, place, invest, repair, hire, fire, promote ·
Sol economy: building decay and level-down, production, food, supply cap, trust, passive credits,
advisor upkeep (action `endSol`) · knowledge: invest and level up, per-Sol caps, CC gate, discounts, yield, trust and free
exploration bonuses · run progress after a Sol: phase 1, objective draw, warnings and fail states · encounters: storm with
warning, securing and damage, geological instability, plague · phase 2: task progress, Nexus delivery and
repayment, checkpoints with advisor sanction, winning and score · hangar: gift drone, ordering (credits, Nexus
credit, consul discount), deliveries, waiting ships, bays, missions without a target (dispatch, wear, abort, success
roll, rewards), recall, repair, the hangar tasks.

## Not ported yet

- Knowledge effects that belong to unported systems (missions, trading), level-down
- The cantina veteran's drill buffer (softens instability and plague)
- Salvage flight, data sweep, ruin expedition, the smuggled ship, path depth training
- Cantina; merchant; trading; Nexus deliveries, loan, imports
- Path depth, discount vouchers
- Progress of the trade and cantina tasks (their systems are missing); onboarding hints;
  Sol report; codex
- The API layer for the frontend, language files, PWA

A run can be lost and, through the tasks already covered, won. It is not yet the full game.

`endSol` as a whole is compared with `POST /sol/next` (the full `game:tick`) by `test/sols.test.ts`, with
raised encounter odds and shortened targets; `test/hangarSols.test.ts` does the same with a hangar.
`test/phase2.test.ts` adds random phase 2 situations.
