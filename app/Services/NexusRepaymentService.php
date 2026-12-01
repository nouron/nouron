<?php

namespace App\Services;

use App\Models\Run;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Run objective "Nexus-Darlehen ablösen" (spec 2026-11-29-vorschuss-tilgen): the
 * colony pays fixed rates to the Nexus, at most one per interval. The planned debt
 * after n rates is max(0, start loan − n × rate): the first rates clear the loan,
 * the rest is the Nexus' share. Debt above the plan (unpaid upkeep, ship on Nexus
 * credit) is added to the next rate. Count and interval come from the colony log
 * of the running run.
 */
class NexusRepaymentService
{
    public const TASK = 'task_nexus_repayment';

    private const EVENT = 'colony.nexus_repayment';

    public function __construct(
        private readonly RunTaskCatalog $tasks,
        private readonly EventService $events,
        private readonly ResourceFlowService $flow,
    ) {}

    /** Rates paid in this run. */
    public function count(Run $run): int
    {
        return $this->log($run)->count();
    }

    /**
     * The open rate as shown to the player, or null when the objective was not
     * drawn or all rates are paid. `loan_part`: share of the plain rate that clears
     * the start loan. `upkeep_risk`: after paying now, the rest plus the next income
     * would not cover the advisor upkeep (a warning, not a block).
     *
     * @return array{done: int, target: int, interval: int, next_tick: int, ready: bool, rate: int,
     *     due: int, arrears: int, loan_part: int, debt: int, debt_after: int, credits: int, upkeep_risk: bool}|null
     */
    public function status(Run $run): ?array
    {
        $objective = $run->objectives()->where('task_key', self::TASK)->whereNull('completed_at')->first();
        $done = $this->count($run);
        if ($objective === null || $done >= $objective->target_value) {
            return null;
        }

        $interval = (int) $this->tasks->param(self::TASK, 'interval', 8);
        $rate = (int) $this->tasks->param(self::TASK, 'rate', 1000);
        $loan = (int) config('game.run.start_loan', 3000);
        $planned = fn (int $paid): int => max(0, $loan - $paid * $rate);

        $last = $this->log($run)->max('tick');
        $nextTick = $last === null ? $run->current_tick : max($run->current_tick, (int) $last + $interval);

        $debt = (int) $run->nexus_debt;
        $arrears = max(0, $debt - $planned($done));
        $credits = (int) DB::table('user_resources')->where('user_id', $run->user_id)->value('credits');

        return [
            'done' => $done,
            'target' => (int) $objective->target_value,
            'interval' => $interval,
            'next_tick' => $nextTick,
            'ready' => $nextTick <= $run->current_tick,
            'rate' => $rate,
            'due' => $rate + $arrears,
            'arrears' => $arrears,
            'loan_part' => $planned($done) - $planned($done + 1),
            'debt' => $debt,
            'debt_after' => min($debt, $planned($done + 1)),
            'credits' => $credits,
            'upkeep_risk' => $credits - $rate - $arrears + $this->flow->creditsFlow((int) $run->colony_id)['net'] < 0,
        ];
    }

    /**
     * Pay the next rate. Returns null on success, otherwise the error code
     * (repayment_not_active, uplink_required, repayment_too_early,
     * repayment_no_credits). The full amount is paid, or nothing.
     *
     * @param  int|null  $amount  set to the Credits actually paid
     */
    public function repay(Run $run, ?int &$amount = null): ?string
    {
        return DB::transaction(function () use ($run, &$amount): ?string {
            // Serializes concurrent requests: the interval check reads after the lock.
            $run = Run::whereKey($run->id)->lockForUpdate()->firstOrFail();

            $status = $this->status($run);
            if ($status === null) {
                return 'repayment_not_active';
            }
            $uplink = (int) DB::table('colony_buildings')
                ->where('colony_id', $run->colony_id)
                ->where('building_id', (int) config('buildings.uplinkStation.id', 54))
                ->value('level');
            if ($uplink < 1) {
                return 'uplink_required';
            }
            if (! $status['ready']) {
                return 'repayment_too_early';
            }
            // Check and deduct in one statement: the tick writes credits too.
            $paid = DB::table('user_resources')
                ->where('user_id', $run->user_id)
                ->where('credits', '>=', $status['due'])
                ->decrement('credits', $status['due']);
            if ($paid === 0) {
                return 'repayment_no_credits';
            }

            $amount = $status['due'];
            $run->update(['nexus_debt' => $status['debt_after']]);
            $this->events->createEvent([
                'user' => $run->user_id,
                'tick' => $run->current_tick,
                'event' => self::EVENT,
                'area' => 'colony',
                'parameters' => json_encode(['colony_id' => $run->colony_id, 'rate' => $status['done'] + 1, 'amount' => $status['due']]),
            ]);

            return null;
        });
    }

    private function log(Run $run): Builder
    {
        return DB::table('colony_log')
            ->where('user', $run->user_id)
            ->where('event', self::EVENT)
            ->where('created_at', '>=', $run->started_at);
    }
}
