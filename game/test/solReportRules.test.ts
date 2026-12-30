import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/events.ts';
import { newRun } from '../src/rules/newRun.ts';
import { solReport, taskLabel, type Translate } from '../src/rules/solReport.ts';
import type { GameState } from '../src/state.ts';

/** The key and its parameters, so a test sees both. */
const t: Translate = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);

function report(change: (after: GameState) => void, events: [string, Record<string, unknown>?][] = []) {
  const before = newRun(7n);
  const after = structuredClone(before);
  after.tick = 5;
  change(after);
  for (const [event, params] of events)
    after.events.push({ tick: 5, event, area: 'colony', ...(params ? { params } : {}) } as GameEvent);
  return solReport(before, after, t);
}
const lines = (r: ReturnType<typeof report>, key: string) => r.groups.find((g) => g.key === key)?.lines ?? [];

describe('decay', () => {
  it('names a lost level, else only hints at wear', () => {
    const lost = report(() => {}, [['techtree.level_down', { entity_name: 'building_bar', new_level: 1 }]]);
    expect(lines(lost, 'decay')).toEqual([
      {
        label: 'techtree.building_bar',
        detail: 'colony.sol_report_level_to {"level":1}',
        tone: 'danger',
        beat: true,
      },
    ]);
    const worn = report((after) => {
      for (const b of after.buildings) b.statusPoints -= 1;
    });
    expect(lines(worn, 'decay')).toEqual([expect.objectContaining({ label: 'colony.sol_report_wear_label' })]);
    expect(
      lines(
        report(() => {}),
        'decay',
      ),
    ).toEqual([]);
  });
});

describe('happenings of the Sol', () => {
  it('lists missions, stipend, hire and the merchant', () => {
    const r = report(() => {}, [
      ['merchant.visit'],
      ['hangar.mission_completed', { mission_key: 'mission_supply_run' }],
      ['hangar.mission_aborted', { mission_key: 'mission_supply_run' }],
      ['hangar.mission_failed', { mission_key: 'mission_find_salvage', find_missing: true }],
      ['hangar.mission_failed', { mission_key: 'mission_supply_run' }],
      ['colony.stipend_purchased', { tier: 'small', cost: 100 }],
      ['techtree.advisor_hired', { advisor_type: 'engineer', credits_cost: 200 }],
    ]);
    expect(lines(r, 'events').map((l) => [l.label, l.detail, l.tone])).toEqual([
      ['colony.sol_report_event_merchant', '', 'good'],
      ['missions.sol_report_completed', 'missions.mission_supply_run_name', 'good'],
      ['missions.sol_report_aborted', 'missions.mission_supply_run_name', 'warning'],
      ['missions.sol_report_failed', 'missions.sol_report_find_missing', 'warning'],
      ['missions.sol_report_failed', 'missions.mission_supply_run_name', 'warning'],
      ['colony.sol_report_stipend', expect.stringContaining('"cost":100'), 'good'],
      ['colony.sol_report_advisor_hired', expect.stringContaining('advisors.engineer'), 'neutral'],
    ]);
  });

  it.each([
    [{ abgewehrt: 3, beschaedigt: 0, kritisch: 0 }, 'good'],
    [{ abgewehrt: 1, beschaedigt: 1, kritisch: 0 }, 'warning'],
    [{ abgewehrt: 0, beschaedigt: 0, kritisch: 1 }, 'danger'],
  ])('a storm with %o is %s', (counts, tone) => {
    const r = report(() => {}, [['encounter.storm_resolved', { counts }]]);
    expect(lines(r, 'events')[0]?.tone).toBe(tone);
  });

  it('tells an instability and every reason of a plague', () => {
    const r = report(() => {}, [
      ['encounter.instability_triggered', { outage_sols: 3 }],
      ['encounter.plague_triggered', { reason: 'trust', trust_band: 'riot' }],
      ['encounter.plague_triggered', { reason: 'hunger', hunger_streak: 3 }],
      ['encounter.plague_triggered', { reason: 'chance' }],
    ]);
    expect(lines(r, 'events').map((l) => l.detail)).toEqual([
      'colony.sol_report_instability_detail {"sols":3}',
      'colony.sol_report_plague_detail_trust {"trust":"trust.band_riot"}',
      'colony.sol_report_plague_detail_hunger {"streak":3}',
      'colony.sol_report_plague_detail_chance',
    ]);
  });
});

describe('the end of the run', () => {
  it('has a finale for a win and one per reason of a loss', () => {
    expect(report(() => {}).finale).toBeNull();
    expect(report((a) => (a.run.status = 'completed')).finale).toMatchObject({ outcome: 'win' });
    const lost = (reason: string | null) =>
      report((a) => {
        a.run.status = 'failed';
        a.run.failReason = reason;
      }).finale;
    expect(lost('trust_collapse')).toMatchObject({ outcome: 'lose', body: 'run.run_failed_trust' });
    expect(lost('time_limit')?.body).toBe('run.run_failed_time');
    expect(lost(null)?.body).toBe('colony.sol_report_finale_lose_body');
  });
});

describe('task labels', () => {
  it('put targets, thresholds and difficulty into the text, with thousands points', () => {
    expect(taskLabel('task_credit_reserve', 20, t)).toBe('run.task_credit_reserve {"target":"20","threshold":"6.000"}');
    expect(taskLabel('task_colony_prosperity', 12, t)).toContain('trust.band_content');
    expect(taskLabel('task_expedition_coverage', 10, t)).toContain('missions.difficulty_hard');
  });
});
