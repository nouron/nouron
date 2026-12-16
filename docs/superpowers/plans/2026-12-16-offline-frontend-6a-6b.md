# Offline-Frontend 6a + 6b Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (owner chose inline execution: "kannst anfangen"). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local build of the Svelte frontend plays colony, Sol change, advisors, techtree and command center against `game/`, without Laravel.

**Architecture:** `game/src/api/` answers the same paths with the same JSON as `/api/v1`. `api()` in the frontend calls it instead of `fetch` when the build has `VITE_LOCAL=1`. Parity is checked like the rules: a PHPUnit recorder asks the real endpoints during random play, Vitest compares.

**Tech Stack:** TypeScript strict, Zod, Vitest, IndexedDB, SvelteKit 3 / Vite 8, PHPUnit recorders in `tools/port/`.

**Spec:** `docs/superpowers/specs/2026-12-16-offline-frontend-anbindung-design.md`

## Global Constraints

- Without `VITE_LOCAL=1` the frontend behaves exactly as today. No change to `app/`.
- No UI rework; Svelte pages change only where they build URLs to Laravel or need a login.
- `game/src/` (except `src/browser/`) uses no DOM and no Node APIs. No new runtime dependency.
- Golden files are recorded, never edited by hand; big ones are read at run time (`readGolden`), sampled, one exporter run at a time.
- TDD: recording + failing test before the code.
- Code, comments, commits in English; CHANGELOG/ROADMAP in German.

## Review Focus

1. Reload in the middle of a run → same Sol, same AP, same buildings (Task 2 test, Task 6 browser check).
2. Double click on "Sol beenden" → one Sol: the second call gets Laravel's 409 `sol_advance_in_progress` (Task 1 test).
3. Save write fails (quota, private mode) → the call fails and the in-memory state is unchanged (Task 2 test).
4. Stored save from an older/broken format → not overwritten, error shown (Task 2 test).
5. Failed action (no AP, no Regolith) → Laravel's status, `error` code and translated `message`, state unchanged (Task 4 recordings include failures).

---

## 6a — PR 1 (branch `feat/offline-frontend-6a`)

### Task 1: Local API shell — router, session, queue
**Files:** Create `game/src/api/{index,session,i18n}.ts`; Test `game/test/api.test.ts`
**Produces:**
- `createLocalApi(deps: { store: SessionStore; texts: Texts; newSeed(): number; today(): string }): { handle(method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }> }`
- `type Route = (s: Session, req: Req) => Res` registered per `METHOD /path/:param`
- `translator(texts): (key: string, replace?: Record<string, string|number>) => string`
- [ ] Failing tests: unknown path → 404; ordinary calls run one after the other; a second `POST /sol/next` while one is in flight → 409 `sol_advance_in_progress`; translator replaces `:name` like `frontend/src/lib/i18n.ts`
- [ ] Implement, `npm run check`, commit

### Task 2: Profile and session store
**Files:** Create `game/src/api/profile.ts`, `game/src/browser/sessionStore.ts`; Test `game/test/session.test.ts`
**Produces:** `RunEntry = { id: number; state: GameState; name: string; startedAt: string | null; endedAt: string | null; lastSolDeltas: unknown; nexusReadUpTo: number }` (what Laravel keeps outside the rules state); `Profile` (Zod: version, name, locale, hintsEnabled, dismissed[], encounterSeen, codex, finishedRuns[]); `interface SessionStore { load(): Promise<unknown>; save(data: { run: RunEntry | null; profile: Profile }): Promise<void> }`; `memoryStore()` for tests; `indexedDbStore()` writes both in one transaction.
- [ ] Profile writers, each with a test: milestone building finished → `built_*` key; `/hint/dismiss` for hint keys and `visit_*`; danger during `/sol/next` → `encounterSeen` (tests land with the endpoint in Task 4)
- [ ] Failing tests: review focus 1, 3, 4; finishing a run folds codex + result into the profile exactly once
- [ ] Implement, check, commit

### Task 3: Read endpoints of 6a
**Files:** Create `game/src/api/{shell,colony,buildingRows}.ts`, `tools/port/ExportApiGoldenTest.php`; Test `game/test/apiReads.test.ts`, golden `game/test/golden/api-colony.json`
**Endpoints:** `GET /shell`, `GET /colony`, `GET /colony/buildings/available`, `GET /sol/remaining-ap`
**Sources:** `ShellStateService`, `TrustService::view`, `ResourceFlowService::perSol`, `EncounterNoticeService`, `ResourcesService::{getSupplyBreakdown,colonistsOverview}`, `ColonyController::{hexviewData,availableBuildings}`, `ColonyService::getPhaseProgress`
- [ ] Recorder: existing random colony play + the four GETs on a sample of steps, texts as `⟦key⟧`, row ids normalised, `user_preferences` reset per seed
- [ ] One red/green cycle and commit per endpoint, in this order: `/sol/remaining-ap`, `/shell`, `/colony/buildings/available`, `/colony`. The parity test reports the first differing JSON path. Merchant fields of `/colony` excluded until 6d
- [ ] Check `lang/de` for placeholder forms the frontend translator does not know (`:Name`, `|` plurals) in keys used here

### Task 4: Write endpoints of 6a
**Files:** Create `game/src/api/colonyActions.ts`; Test `game/test/apiActions.test.ts`, golden `game/test/golden/api-actions.json`
**Endpoints:** `POST /colony/tile/{explore,deep-scan,salvage}`, `POST /colony/building/{place,invest,repair,secure,leveldown}`, `GET /colony/building/leveldown-preview`, `POST /sol/next`, `POST /hint/dismiss`
- [ ] Recorder: status + body of every step, successes and failures
- [ ] Failing parity test, implement (responses built from `rules/` actions, `RuleError.code` mapped to Laravel's `error`), check, commit

### Task 5: Lobby and run lifecycle
**Files:** Create `game/src/api/lobby.ts`; Test `game/test/apiLobby.test.ts`
**Endpoints:** `GET /lobby`, `POST /lobby/start`, `POST /run/new`, `POST /lobby/:id/abandon`, `PATCH /colony/name`, `GET /run/:id/result`
- [ ] Failing tests against the shapes of `LobbyController::data` and `RunResultController::data`: empty profile → new run → active → abandon → finished with result
- [ ] Implement, check, commit

### Task 6: Frontend switch
**Files:** Modify `frontend/src/lib/stores/auth.ts`, `frontend/src/lib/i18n.ts`, `frontend/vite.config.ts`, `frontend/package.json` (scripts `dev:local`, `build:local`); Create `frontend/src/lib/local.ts`, `frontend/src/lib/components/ComingSoon.svelte`
- [ ] `VITE_LOCAL=1`: `api()` → `handle()` (same `ApiError` semantics), token always set, texts from `lang/*` exported to JSON by `tools/port/export-data.php`, images served from `public/img`
- [ ] Screens not ported yet render `ComingSoon`
- [ ] `npm run check` in `frontend/`; browser check with Playwright: start run, place a building, end Sol, reload, state still there; screenshot
- [ ] Docs (README, ROADMAP, CHANGELOG), commit, push, PR to master

## 6b — PR 2 (branch `feat/offline-frontend-6b`, stacked)

### Task 7: Advisors
**Files:** Create `game/src/api/advisors.ts`; golden `api-advisors.json`; Test `game/test/apiAdvisors.test.ts`
**Endpoints:** `GET /advisors`, `POST /advisors/hire`, `DELETE /advisors/:id`, `POST /advisors/:id/promote`
- [ ] Recording, failing parity test, implement, check, commit

### Task 8: Techtree
**Files:** Create `game/src/api/techtree.ts`; golden `api-techtree.json`; Test `game/test/apiTechtree.test.ts`
**Endpoints:** `GET /techtree`, `POST /techtree/:type/:id/order`
- [ ] Recording, failing parity test, implement, check, commit

### Task 9: Command center
**Files:** Create `game/src/api/commandCenter.ts`; golden `api-command-center.json`; Test `game/test/apiCommandCenter.test.ts`
**Endpoints:** `GET /command-center`, `POST /colony/stipend`, `POST /colony/nexus/{import-compounds,import-delayed,deliver,repay}`
- [ ] Recording (including the cached net Sol deltas, which the local session keeps), failing parity test, implement, check, commit

### Task 10: End to end
- [ ] Unlock the three screens in the local build; Playwright: phase 1 actions on all three screens, reload
- [ ] Docs, commit, push, PR stacked on 6a
