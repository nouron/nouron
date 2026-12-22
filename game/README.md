# @nouron/game

The game rules in plain TypeScript, to run Nouron offline in the browser
(ADR 0008, `docs/superpowers/specs/2026-12-13-offline-typescript-port-design.md`).
The frontend (`../frontend`) runs on it; there is no server. The former PHP game is the git tag `letzter-php-stand`.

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
| `src/data/` | hand-kept game data: `config/*.ts` (values, with their history as comments), `reference.json` (resources, buildings, advisors, ships), `lang/*.json` (texts), `cantina_hotspots.json` |
| `src/browser/` | the only place that may use browser APIs |
| `test/` | Vitest; regression snapshots in `test/snapshots/` |
| `bot/` | the playtest bot and its report tools |

## Tests

Regression snapshots live in `test/snapshots/`:

| Test | Frozen | Record anew after a deliberate change |
|---|---|---|
| `apiSnapshots.test.ts` | every screen and command answer of a few scripted situations | `npx vitest run test/apiSnapshots.test.ts -u` |
| `longRun.test.ts` | whole runs, one line per Sol (amounts and the order of effects) | `npx vitest run test/longRun.test.ts -u` |
| `bot.test.ts` | action sequences and balance figures of the playtest bot | `UPDATE_BOT_LOGS=1 npx vitest run test/bot.test.ts` |

Never update blindly: review the diff. Everything else is tested with handwritten expectations.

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

## The frontend on top of the core

`src/api/` answers the frontend's calls from a session (current run and profile, stored in IndexedDB).
`test/apiSnapshots.test.ts` freezes every screen and command answer of a few scripted situations in `test/snapshots/api`
(after a deliberate change: `npx vitest run test/apiSnapshots.test.ts -u`, then review the diff).
How to start it: `../frontend/README.md`.

Texts come from `src/data/lang/*.json`, edited by hand.

## Left out

The ruin expedition (no ruins are generated) and the level-down of knowledge (no screen offers it).

## Save files for manual testing

`npm run scenario -- <name> [--opening=labor|hangar|cantina] [--seed=N]` writes a save to
`../storage/scenarios/`; load it on the settings screen (which also saves the current game to a file).
Names: `fresh`, `pre-phase2` (the next Sol starts phase 2), `phase2`, `near-deadline`, `near-fail-trust`,
`objectives-done` (the next Sol wins). The bot plays up to that point, so the files follow the rules as they
are today; generate them anew rather than keeping them. `near-fail-trust` loads with middling trust: it drops
sharply on the next Sol and the run fails on the one after.

## Playtest bot

`npm run bot -- --seeds=1,2 --profiles=default,focus --openings=labor,hangar,cantina --engine=utility`

Plays through the local API like a player; `--until-sol=21` stops early, `--jobs=N` sets how many runs
play side by side. `--out=<dir>` writes one JSON report per run (`{profile}[.engine]-{opening}-{seed}-YYYYMMDD_HHMMSS.json`).

Reading the reports: `npm run budget -- --dir=<dir>` (Phase-1 Regolith budget, AP per bot rule; `--min=N` overrides the
calculated minimum), `npm run idle -- --dir=<dir>` (unspent AP and milestone Sols), `python3 ../tools/playtest-wins.py <dir>` (wins per profile). Every Regolith booking in
the core names its source (`src/rules/ledger.ts`); `test/bot.test.ts` fails on one that does not.
