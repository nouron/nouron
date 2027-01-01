// GET /shell and GET /sol/remaining-ap: the header of every in-run screen (ShellStateService).
import { openRequest } from '../rules/nexusRequests.ts';
import { sanctionOpen } from '../rules/objectives.ts';
import { unreadNexus } from './log.ts';
import { buildingById, config } from '../data.ts';
import type { GameEvent } from '../events.ts';
import { apAvailable, apTotal, isLocked } from '../rules/ap.ts';
import { freeSupply, isBroken, levelOf, reservesFirstLevel, workingLevel, workplaces } from '../rules/economy.ts';
import { adviceList } from '../rules/advice.ts';
import { activeHint } from '../rules/hints.ts';
import { BAR, COMMAND_CENTER, HANGAR, HARVESTER, HOUSING, SCIENCELAB } from '../rules/ids.ts';
import { relayIncome } from '../rules/homeChannel.ts';
import { curveYield, knowledgeLevel } from '../rules/knowledge.ts';
import { presentCharacters } from '../rules/presence.ts';
import { hungerTrust, nextTrust, organicsBalance, staffingShare, trustBreakdown } from '../rules/tick.ts';
import type { GameState } from '../state.ts';
import type { Translate } from './i18n.ts';
import type { Ctx, Routes } from './index.ts';
import type { Profile } from './session.ts';

const AGRARDOME = 41;
const RESOURCES = [
  [1, 'credits', 'res_credits', 'Cr'],
  [2, 'supply', 'res_supply', 'Sup'],
  [3, 'regolith', 'res_regolith', 'Rg'],
  [4, 'compounds', 'res_werkstoffe', 'Co'],
  [5, 'organics', 'res_organika', 'Or'],
] as const;

const bands = () => {
  const sorted = [...config.game.trust.bands].sort((a, b) => a.min - b.min);
  return sorted.map((band, i) => ({
    key: band.key,
    min: band.min,
    max: (sorted[i + 1]?.min ?? config.game.trust.max + 1) - 1,
    ap: band.ap,
  }));
};

export function bandOf(trust: number) {
  const all = bands();
  const match = all.reduce((found, band) => (trust >= band.min ? band : found), all[0]);
  if (!match) throw new Error('no trust bands configured');
  return match;
}

function trustView(state: GameState) {
  const trust = state.resources.trust;
  const band = bandOf(trust);
  const lab = workingLevel(state, SCIENCELAB) >= 1;
  const live = trustBreakdown(state);
  const known = state.trustParts?.total === trust ? state.trustParts : live.total === trust ? live : null;
  const sources = Object.entries(known ?? {})
    .filter(([key]) => key !== 'total')
    .filter(([key, value]) => lab || key === 'base' || value !== 0)
    .map(([key, value]) => (lab ? { key, value } : { key }));

  const coming = nextTrust(state);
  const next = bandOf(coming).key;
  return {
    band: band.key,
    ap: band.ap,
    bands: bands(),
    lab,
    sources,
    ...(lab
      ? { total: trust, ...(coming !== trust ? { next_total: coming, next_band: next } : {}) }
      : next !== band.key
        ? { next_band: next }
        : {}),
  };
}

export function harvesterFlow(state: GameState, share: number) {
  const fresh: Partial<Record<string, number>> = config.game.harvester.fresh_yield;
  const limits: Partial<Record<string, number>> = config.game.harvester.resource_max;
  const bonus = curveYield(config.game.geology_harvester_bonus_per_level, knowledgeLevel(state, 'geology'));
  let applied = false;
  let harvester = 0;
  let geology = 0;
  for (const b of state.buildings) {
    if (b.buildingId !== HARVESTER || b.level <= 0 || b.tileX === null || isBroken(b)) continue;
    // What the next Sol delivers: a move or an outage that ends with this Sol no longer counts.
    if ((b.pendingUntilTick ?? -1) > state.tick || (b.outageUntilTick ?? -1) > state.tick) continue;
    const tile = state.tiles.find((x) => x.q === b.tileX && x.r === b.tileY);
    const max = tile ? (limits[tile.tileType] ?? 0) : 0;
    if (!tile || max <= 0 || Math.min(tile.resourceAmount ?? max, max) <= 0) continue;
    const base = fresh[tile.tileType] ?? 0;
    if (base <= 0) continue;
    const credited = Math.round((base + (applied ? 0 : bonus)) * share);
    applied = true;
    const own = Math.round(base * share);
    harvester += own;
    geology += credited - own;
  }
  return { sources: { harvester, geology }, net: harvester + geology };
}

function resourceFlow(state: GameState) {
  const share = staffingShare(state);
  const farm = state.buildings.find((b) => b.buildingId === AGRARDOME);
  const bonus =
    farm && farm.level > 0 && !isBroken(farm)
      ? Math.round(curveYield(config.game.agronomy_agrardom_bonus_per_level, knowledgeLevel(state, 'agronomy')) * share)
      : 0;
  const { harvest, need } = organicsBalance(state);
  const agrardom = farm && farm.level > 0 && !isBroken(farm) ? harvest - bonus : 0;
  const consumption = Math.min(state.resources.organics + agrardom + bonus, need);

  const running = levelOf(state, COMMAND_CENTER) > 0;
  const subsidy = running ? config.game.credits.nexus_subsidy : 0;
  const relay = running ? relayIncome({ ...state, tick: state.tick + 1 }) : 0;
  const perRank: Partial<Record<string, number>> = config.game.advisor.upkeep;
  const upkeep = state.advisors.reduce((sum, a) => sum + (perRank[String(a.rank)] ?? 10), 0);

  return {
    regolith: harvesterFlow(state, share),
    organika: { sources: { agrardom, agronomy: bonus }, consumption, net: agrardom + bonus - consumption },
    werkstoffe: { net: 0 },
    credits: { sources: { subsidy, relay }, upkeep, net: subsidy + relay - upkeep },
  };
}

export function supplyBreakdown(state: GameState) {
  const reserved = state.buildings
    .filter(reservesFirstLevel)
    .reduce((sum, b) => sum + buildingById(b.buildingId).supplyCost, 0);
  const buildings = workplaces(state);
  const free = freeSupply(state);
  return {
    cap: state.resources.supply,
    free,
    sources: {
      cc: levelOf(state, COMMAND_CENTER) > 0 ? config.buildings.commandCenter.supply_cap : 0,
      housing:
        state.buildings.filter((b) => b.buildingId === HOUSING).reduce((sum, b) => sum + b.level, 0) *
        config.buildings.housingComplex.supply_cap,
    },
    used: { buildings, reserved, researches: state.resources.supply - free - buildings, advisors: 0 },
  };
}

export function colonistsOverview(state: GameState) {
  const free = freeSupply(state);
  const colonists = Math.max(0, state.resources.supply);
  const jobs = Math.max(0, state.resources.supply - free);
  const employed = Math.min(colonists, jobs);
  return { colonists, employed, free: colonists - employed, unfilled: Math.max(0, jobs - colonists) };
}

function apBreakdown(state: GameState) {
  const perRank: Partial<Record<string, number>> = config.game.advisor.ap_per_rank;
  const advisor = state.advisors
    .filter((a) => !isLocked(state, a))
    .reduce((sum, a) => sum + (perRank[String(a.rank)] ?? 1), 0);
  const plague = state.plague && state.plague.untilTick >= state.tick ? -state.plague.apReduction : 0;
  return {
    base: config.game.ap.base,
    advisor,
    trust_ap: bandOf(state.resources.trust).ap,
    plague_ap: plague === 0 ? 0 : plague,
    total: apTotal(state),
  };
}

export function hintView(state: GameState, profile: Profile, t: Translate) {
  if (!profile.hintsEnabled) return null;
  const hint = activeHint(state, t, profile.dismissed);
  return (
    hint && {
      rank: hint.rank,
      key: hint.key,
      text_key: hint.textKey,
      text_params: hint.textParams,
      target_url: hint.targetUrl,
      text: t(hint.textKey, hint.textParams),
    }
  );
}

function notices(state: GameState, t: Translate) {
  const notice = (e: GameEvent): string | null => {
    switch (e.event) {
      case 'encounter.storm_warning':
        return t('colony.encounter_notice_storm_warning');
      case 'encounter.storm_resolved':
        return t('colony.encounter_notice_storm_resolved', e.params.counts);
      case 'encounter.instability_triggered':
        return t('comm_log.desc.instability_triggered', { sols: e.params.outage_sols });
      case 'encounter.plague_triggered':
        return t('comm_log.desc.plague_triggered');
      default:
        return null;
    }
  };
  return state.events.flatMap((e) => {
    const text = e.tick === state.tick ? notice(e) : null;
    return text === null ? [] : [{ event: e.event, text }];
  });
}

const built = (state: GameState, id: number): boolean =>
  state.buildings.some((b) => b.buildingId === id && b.level > 0);

/** Characters in the cantina today for the first time or never talked to. A copy, because drawing the cast stores it. */
const newGuests = (state: GameState): number =>
  presentCharacters({ ...state, cantina: { ...state.cantina } }).filter((slug) => {
    const row = state.cantina.relationships.find((r) => r.character === slug);
    return row ? row.firstSeen === state.tick && row.level + row.apSpent === 0 : slug !== 'bartender';
  }).length;

function shell({ session, t }: Ctx) {
  const { run, profile } = session;
  const active = run?.state.run.status === 'active' ? run.state : null;
  const limit = config.game.run.tick_limit;
  const state = run?.state ?? null;
  const base = {
    username: profile.name,
    locale: profile.locale,
    is_admin: false,
    resource_bar_possessions: state
      ? Object.fromEntries(
          RESOURCES.map(([id, key, name, abbreviation]) => [
            id,
            { resource_id: id, amount: state.resources[key], id, name, abbreviation },
          ]),
        )
      : {},
    current_sol: state?.run.status === 'active' ? Math.min(limit, Math.max(1, state.tick + 1)) : null,
    sol_limit: limit,
    nexus_debt: active ? active.run.nexusDebt : null,
    nexus_debt_max: config.game.run.nexus_debt_fail_threshold,
    in_active_run: active !== null,
    new_guests: active ? newGuests(active) : 0,
    bar_built: active !== null && built(active, BAR),
    hangar_built: active !== null && built(active, HANGAR),
    sciencelab_built: active !== null && built(active, SCIENCELAB),
    unread_nexus_count: run ? unreadNexus(run) : 0,
    advice_count:
      active && profile.hintsEnabled
        ? adviceList(active, t).filter((a) => !profile.dismissed.includes(a.key)).length
        : 0,
    sanction_open: active !== null && sanctionOpen(active),
    request_due: active !== null && openRequest(active)?.solsLeft === 1,
  };
  if (!state) return { body: base };

  const trust = trustView(state);
  const overview = supplyBreakdown(state);
  return {
    body: {
      ...base,
      trust,
      colony_ap: apAvailable(state),
      supply_breakdown: overview,
      colonists_overview: colonistsOverview(state),
      staffing_share: staffingShare(state),
      resource_flow: resourceFlow(state),
      ap_breakdown: apBreakdown(state),
      active_hint: hintView(state, profile, t),
      active_encounter_notices: state.run.status === 'active' ? notices(state, t) : [],
      ...(trust.lab ? { hunger_penalty: hungerTrust(state) } : {}),
    },
  };
}

export const shellRoutes: Routes = {
  'GET /shell': shell,
  'GET /sol/remaining-ap': ({ session }) => {
    const ap = session.run ? apAvailable(session.run.state) : 0;
    return { body: { colonyAp: ap, total: ap } };
  },
};
