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
bin/phpunit tools/port/ExportColonyGoldenTest.php --filter test_export_colony           # a few minutes
bin/phpunit tools/port/ExportActionsGoldenTest.php --filter test_export_action_sequences   # ~10 minutes
bin/phpunit tools/port/ExportSolGoldenTest.php --filter test_export_sols                 # ~7 minutes
bin/phpunit tools/port/ExportHangarGoldenTest.php --filter test_export_hangar            # ~15 minutes, two files
```

The PHPUnit exporters use the test database. `phpunit.xml` switches the AP, resource and supply
checks off; the action exporter switches them on again.

## Ported

New run (map, finds, colony zone, start state) · explore, deep scan, self-salvage of finds, place, invest, repair,
teardown of buildings, hire, fire, promote · stipend for the colonists ·
Sol economy: building decay and level-down, production, food, supply cap, trust, passive credits,
advisor upkeep (action `endSol`) · knowledge: invest and level up, per-Sol caps, CC gate, discounts, yield, trust and free
exploration bonuses · run progress after a Sol: phase 1, objective draw, warnings and fail states · encounters: storm with
warning, securing and damage, geological instability, plague · phase 2: task progress, Nexus delivery and
repayment, checkpoints with advisor sanction, winning and score · hangar: gift drone, ordering (credits, Nexus
credit, consul discount), deliveries, waiting ships, bays, missions without a target (dispatch, wear, abort, success
roll, rewards), recall, repair, the hangar tasks, the data sweep, the salvage flight, training of the mission families and its effect on rewards · cantina: guest offers (accept, negotiate), wager, auction and
contract, character concerns, Deva and Lenn, story figures, the cast of the Sol, Tomas' advice, conversations,
building vouchers · merchant: visits, special items, commodity trade · Nexus direct imports and the trade advantage
(consul, trading post, trade knowledge) · the trade and cantina tasks · the Sol report (`rules/solReport.ts`: takes the
state before and after the Sol change and a translate function; recorded with language keys instead of texts).

The offers, events and visits of the game state are named by their Sol, not by row ids: `rollKey` for an offer,
`createdTick` for an encounter, concern or information, `tickStart` for a merchant visit.

The exporters `ExportTradeGoldenTest` (`--filter test_export_trade`, ~4 minutes) and `ExportCantinaGoldenTest`
(`--filter test_export_cantina`, ~13 minutes) record these.

## Offline build of the frontend

`src/api/` answers the frontend's `/api/v1` calls from a session (current run and profile, stored in IndexedDB).
`test/apiReads.test.ts` and `test/apiWrites.test.ts` compare status and body with recordings of Laravel.

```bash
npm ci                                   # in game/
cd ../frontend && npm ci
npm run dev:local                        # dev server without Laravel
npm run build:local                      # static site in frontend/build, images included
```

`build:local` also writes a service worker: after the first visit the app starts without server or network. Browsers
only allow that on HTTPS or `localhost`.

Texts come from `src/data/lang/*.json`; after a change in `lang/` run `php tools/port/export-data.php`.
Connected so far: lobby, run result, colony screen with all its actions, ending a Sol, advisors, techtree, command
center, hangar, cantina with merchant, log, codex, data archive, settings (name, hints, language). The other screens show a
placeholder.

## Not ported yet

- Left out on purpose: the ruin expedition (PHP never generates ruins) and the level-down of knowledge (no screen
  offers it)

A run can be lost and won. It is not yet the full game.

`endSol` as a whole is compared with `POST /sol/next` (the full `game:tick`) by `test/sols.test.ts`, with
raised encounter odds and shortened targets; `test/hangarSols.test.ts` does the same with a hangar.
`test/phase2.test.ts` adds random phase 2 situations.

## Playtest bot

`npm run bot -- --seeds=1,2 --profiles=default,focus --openings=labor,hangar,cantina --engine=utility`

Plays through the local API like a player; `--until-sol=21` stops early, `--jobs=N` sets how many runs
play side by side. `--out=<dir>` writes one JSON report per run, with the figures the PHP tools read
(`tools/phase1-budget.php`, `tools/ap-idle.php`, `tools/playtest-wins.py`). `--compare=<report.json>`
replays a report of the PHP bot and shows where actions or figures differ. Every Regolith booking in
the core names its source (`src/rules/ledger.ts`); `test/bot.test.ts` fails on one that does not.
