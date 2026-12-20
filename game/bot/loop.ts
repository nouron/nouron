// One Sol after the other: fire the first applicable rule until none is left, then end the Sol.
import { config } from '../src/data.ts';
import type { Rule } from './legacy.ts';
import type { Answer, BotSession } from './session.ts';

const MAX_ACTIONS_PER_SOL = 200;
const NO_OP_REPEAT_LIMIT = 3;

function noOp(b: BotSession, from: number, res: Answer): string | null {
  const [entry, more] = b.log.slice(from);
  if (!entry || more) return null;
  if (
    entry.ap_before !== entry.ap_after ||
    entry.regolith_before !== entry.regolith_after ||
    entry.organics_before !== entry.organics_after
  )
    return null;
  return `${entry.rule}|${entry.url}|${JSON.stringify(res.body)}`;
}

export async function playSol(b: BotSession, rules: Rule[]): Promise<void> {
  const blocked: string[] = [];
  b.blockedThisSol = [];
  let last: string | null = null;
  let repeats = 0;

  for (let i = 0; i < MAX_ACTIONS_PER_SOL; i++) {
    let fired = false;
    for (let r = 0; r < rules.length;) {
      const rule = rules[r];
      if (!rule || blocked.includes(rule.name)) {
        r++;
        continue;
      }
      const candidate = await rule.when(b);
      if (!candidate) {
        r++;
        continue;
      }
      const from = b.log.length;
      const res = await rule.do(b, candidate);
      if (!res.ok) {
        // A rejected action blocks what it was for the rest of the Sol.
        const logged = (res as Answer & { block?: string }).block ?? b.log[from]?.rule ?? rule.name;
        const name = blocked.includes(logged) ? rule.name : logged;
        blocked.push(name);
        b.blockedThisSol = blocked;
        if (name === rule.name) r++;
        continue;
      }
      const signature = noOp(b, from, res);
      repeats = signature !== null && signature === last ? repeats + 1 : 0;
      last = signature;
      if (repeats >= NO_OP_REPEAT_LIMIT) throw new Error(`no-op repeat on Sol ${b.sol}: ${String(signature)}`);
      fired = true;
      break;
    }
    if (!fired) return;
  }
  throw new Error(`too many actions on Sol ${b.sol}`);
}

export async function play(
  b: BotSession,
  rules: Rule[],
  untilSol?: number,
  beforeSolEnd?: (b: BotSession) => void,
): Promise<void> {
  const max = config.game.run.tick_limit + 5;
  while (b.active && b.sol < max) {
    await playSol(b, rules);
    beforeSolEnd?.(b);
    await b.nextSol();
    if (untilSol !== undefined && b.sol >= untilSol) return;
  }
}
