<?php

namespace App\Services;

use App\Enums\BuildingId;
use Illuminate\Support\Facades\DB;

/**
 * Sturmfront (Druckkonzept Teil B): reads the pending storm warning and lets the player
 * "sichern" buildings during the lead time. State lives in colony_log: the warning
 * (`encounter.storm_warning`) and one `colony.building_secured` row per secured building.
 */
class StormFrontService
{
    public const SECURED_EVENT = 'colony.building_secured';

    public function __construct(
        private readonly AdvisorService $advisorService,
        private readonly EventService $eventService,
    ) {}

    public static function warningSols(): int
    {
        return max(1, (int) config('game.encounter.storm.warning_sols', 2));
    }

    /**
     * The warning that has not struck yet, seen from $currentTick (the last processed Sol).
     *
     * @return array{warning_tick: int, resolve_tick: int, sols_left: int}|null
     */
    public function pending(int $colonyId, int $currentTick): ?array
    {
        $rows = DB::table('colony_log')
            ->where('area', 'encounter')->where('event', 'encounter.storm_warning')
            ->where('tick', '>', $currentTick - self::warningSols())
            ->where('tick', '<=', $currentTick)
            ->orderByDesc('tick')->get();

        foreach ($rows as $row) {
            if ($this->rowIsColony($row->parameters, $colonyId)) {
                return [
                    'warning_tick' => (int) $row->tick,
                    'resolve_tick' => (int) $row->tick + self::warningSols(),
                    'sols_left' => (int) $row->tick + self::warningSols() - $currentTick,
                ];
            }
        }

        return null;
    }

    /** @return array<int, string> "buildingId:instanceId" of the buildings secured against this warning. */
    public function securedKeys(int $colonyId, int $warningTick): array
    {
        $keys = [];
        foreach (DB::table('colony_log')->where('event', self::SECURED_EVENT)->where('area', 'colony')->get() as $row) {
            $p = json_decode($row->parameters, true);
            if (is_array($p) && (int) ($p['colony_id'] ?? -1) === $colonyId && (int) ($p['warning_tick'] ?? -1) === $warningTick) {
                $keys[] = ((int) $p['building_id']).':'.((int) $p['instance_id']);
            }
        }

        return $keys;
    }

    /** Whether the colony's front is pending and this building is secured against it. */
    public function isSecured(array $securedKeys, int $buildingId, int $instanceId): bool
    {
        return in_array("{$buildingId}:{$instanceId}", $securedKeys, true);
    }

    public function secureCost(): int
    {
        return max(0, (int) config('game.encounter.secure.ap_per_building', 1));
    }

    private function capPerSol(): int
    {
        return max(1, (int) config('game.encounter.secure.cap_per_sol', 2));
    }

    private function securedThisSol(int $colonyId, int $tick): int
    {
        return DB::table('colony_log')->where('event', self::SECURED_EVENT)->where('area', 'colony')->where('tick', $tick)->get()
            ->filter(fn ($row) => $this->rowIsColony($row->parameters, $colonyId))->count();
    }

    /**
     * Pending front for the Command Center (null without a front).
     *
     * @return array{sols_left: int, secure_cost: int, cap_left: int, buildings: list<array<string, mixed>>}|null
     */
    public function outlook(int $colonyId, int $currentTick): ?array
    {
        $front = $this->pending($colonyId, $currentTick);
        if ($front === null) {
            return null;
        }

        $secured = $this->securedKeys($colonyId, $front['warning_tick']);
        $buildings = DB::table('colony_buildings as cb')
            ->join('buildings as b', 'b.id', '=', 'cb.building_id')
            ->where('cb.colony_id', $colonyId)->where('cb.level', '>', 0)
            ->where('cb.building_id', '!=', BuildingId::Harvester->value)
            ->orderBy('cb.building_id')->orderBy('cb.instance_id')
            ->get(['cb.building_id', 'cb.instance_id', 'b.name'])
            ->map(fn ($r) => [
                'building_id' => (int) $r->building_id,
                'instance_id' => (int) $r->instance_id,
                'building_key' => (string) $r->name,
                'label' => __('techtree.'.$r->name),
                'secured' => $this->isSecured($secured, (int) $r->building_id, (int) $r->instance_id),
            ])->all();

        return [
            'sols_left' => $front['sols_left'],
            'secure_cost' => $this->secureCost(),
            'cap_left' => max(0, $this->capPerSol() - $this->securedThisSol($colonyId, $currentTick)),
            'buildings' => $buildings,
        ];
    }

    /** @return string|null error code, null on success */
    public function secure(int $colonyId, int $userId, int $buildingId, int $instanceId, int $currentTick): ?string
    {
        $front = $this->pending($colonyId, $currentTick);
        if ($front === null) {
            return 'no_storm_front';
        }

        $eligible = $buildingId !== BuildingId::Harvester->value && DB::table('colony_buildings')
            ->where('colony_id', $colonyId)->where('building_id', $buildingId)->where('instance_id', $instanceId)
            ->where('level', '>', 0)->exists();
        if (! $eligible) {
            return 'not_secure_target';
        }

        if ($this->isSecured($this->securedKeys($colonyId, $front['warning_tick']), $buildingId, $instanceId)) {
            return 'already_secured';
        }

        if ($this->securedThisSol($colonyId, $currentTick) >= $this->capPerSol()) {
            return 'secure_cap';
        }

        $cost = $this->secureCost();
        if (! config('game.bypass.ap_checks')) {
            if ($this->advisorService->getAvailableActionPoints($colonyId) < $cost) {
                return 'ap_limit';
            }
            $this->advisorService->lockActionPoints($colonyId, $cost);
        }

        $this->eventService->createEvent([
            'user' => $userId,
            'tick' => $currentTick,
            'event' => self::SECURED_EVENT,
            'area' => 'colony',
            'parameters' => json_encode([
                'colony_id' => $colonyId,
                'building_id' => $buildingId,
                'instance_id' => $instanceId,
                'warning_tick' => $front['warning_tick'],
            ]),
        ]);

        return null;
    }

    private function rowIsColony(string $parameters, int $colonyId): bool
    {
        $p = json_decode($parameters, true);

        return is_array($p) && (int) ($p['colony_id'] ?? -1) === $colonyId;
    }
}
