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
bin/phpunit tools/port/ExportActionsGoldenTest.php   # about ten minutes
```

The PHPUnit exporters use the test database. `phpunit.xml` switches the AP, resource and supply
checks off; the action exporter switches them on again.

## Ported

New run (map, finds, colony zone, start state) · explore, place, invest, repair, hire, fire, promote ·
Sol economy: building decay and level-down, production, food, supply cap, trust, passive credits,
advisor upkeep (action `endSol`) · knowledge: invest and level up, per-Sol caps, CC gate, discounts, yield, trust and free
exploration bonuses · run progress after a Sol: phase 1, objective draw, warnings and fail states.

## Not ported yet

- Knowledge effects that belong to unported systems (missions, trading, instability, defense), level-down
- Encounters (storm, instability, plague) and their AP malus
- Hangar, ships, missions; cantina; merchant; trading; Nexus deliveries, loan, imports
- Path depth, discount vouchers
- Objective progress, Nexus checkpoints, winning, score; onboarding hints; Sol report; codex
- The API layer for the frontend, language files, PWA

So a Sol in `game/` is not yet a playable Sol: a run can be lost, but not yet won.

`endSol` (economy plus run progress) is compared with PHP in parts: the economy phases by replay, the run
checks by random situations. The two together are not yet compared with a full `game:tick`.
