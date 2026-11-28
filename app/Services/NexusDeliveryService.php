<?php

namespace App\Services;

use App\Models\Run;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Run objective "Nexus-Lieferauftrag" (spec 2026-11-28-lieferauftrag): the colony
 * ships a fixed packet of goods to the Nexus, at most once per interval. No AP,
 * no payment. Every delivery is a colony_log entry — count and interval are read
 * from there, limited to the running run.
 */
class NexusDeliveryService
{
    public const TASK = 'task_nexus_delivery';

    private const EVENT = 'colony.nexus_delivery';

    /** Packet parameter of the task per resource id, in display order. */
    private const GOODS = [
        NexusImportService::RES_REGOLITH => 'packet_regolith',
        NexusImportService::RES_ORGANICS => 'packet_organics',
        NexusImportService::RES_COMPOUNDS => 'packet_compounds',
    ];

    public function __construct(
        private readonly RunTaskCatalog $tasks,
        private readonly ResourcesService $resources,
        private readonly EventService $events,
        private readonly ResourceFlowService $flow,
    ) {}

    /** Deliveries made in this run. */
    public function count(Run $run): int
    {
        return $this->log($run)->count();
    }

    /**
     * The open order as shown to the player, or null when the objective was not
     * drawn or the order is filled. `hunger_risk`: after sending now, stock plus
     * next harvest would not cover what the colonists eat (a warning, not a block).
     *
     * @return array{done: int, target: int, interval: int, next_tick: int, ready: bool,
     *     goods: list<array{resource_id: int, need: int, have: int}>, hunger_risk: bool}|null
     */
    public function status(Run $run): ?array
    {
        $objective = $run->objectives()->where('task_key', self::TASK)->whereNull('completed_at')->first();
        $done = $this->count($run);
        if ($objective === null || $done >= $objective->target_value) {
            return null;
        }

        $interval = (int) $this->tasks->param(self::TASK, 'interval', 12);
        $last = $this->log($run)->max('tick');
        $nextTick = $last === null ? $run->current_tick : max($run->current_tick, (int) $last + $interval);

        $stock = DB::table('colony_resources')->where('colony_id', $run->colony_id)->pluck('amount', 'resource_id');
        $goods = [];
        foreach (self::GOODS as $resourceId => $param) {
            $goods[] = [
                'resource_id' => $resourceId,
                'need' => (int) $this->tasks->param(self::TASK, $param, 0),
                'have' => (int) $stock->get($resourceId, 0),
            ];
        }
        // The tick harvests before the colonists eat.
        $food = $this->flow->organicsBalance((int) $run->colony_id);
        $organicsLeft = $food['harvest'] + (int) $stock->get(NexusImportService::RES_ORGANICS, 0)
            - (int) $this->tasks->param(self::TASK, self::GOODS[NexusImportService::RES_ORGANICS], 0);

        return [
            'done' => $done,
            'target' => (int) $objective->target_value,
            'interval' => $interval,
            'next_tick' => $nextTick,
            'ready' => $nextTick <= $run->current_tick,
            'goods' => $goods,
            'hunger_risk' => $organicsLeft < $food['need'],
        ];
    }

    /**
     * Ship one packet. Returns null on success, otherwise the error code
     * (delivery_not_active, uplink_required, delivery_too_early,
     * delivery_missing_goods). All goods are taken, or none.
     */
    public function deliver(Run $run): ?string
    {
        return DB::transaction(function () use ($run): ?string {
            // Serializes concurrent requests: the interval check reads after the lock.
            $run = Run::whereKey($run->id)->lockForUpdate()->firstOrFail();

            $status = $this->status($run);
            if ($status === null) {
                return 'delivery_not_active';
            }
            $uplink = (int) DB::table('colony_buildings')
                ->where('colony_id', $run->colony_id)
                ->where('building_id', (int) config('buildings.uplinkStation.id', 54))
                ->value('level');
            if ($uplink < 1) {
                return 'uplink_required';
            }
            if (! $status['ready']) {
                return 'delivery_too_early';
            }
            $costs = array_map(
                fn (array $good): array => ['resource_id' => $good['resource_id'], 'amount' => $good['need']],
                $status['goods']
            );
            if (! $this->resources->check($costs, $run->colony_id)) {
                return 'delivery_missing_goods';
            }

            $this->resources->payCosts($costs, $run->colony_id, 'nexus_delivery');
            $this->events->createEvent([
                'user' => $run->user_id,
                'tick' => $run->current_tick,
                'event' => self::EVENT,
                'area' => 'colony',
                'parameters' => json_encode(['colony_id' => $run->colony_id, 'delivery' => $status['done'] + 1]),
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
