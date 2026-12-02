<?php

namespace App\Http\Controllers\Colony;

use App\Http\Controllers\BaseController;
use App\Models\Run;
use App\Services\AdvisorService;
use App\Services\ColonyService;
use App\Services\NexusDeliveryService;
use App\Services\NexusImportService;
use App\Services\NexusRepaymentService;
use App\Services\ResourceFlowService;
use App\Services\ResourcesService;
use App\Services\StormFrontService;
use App\Services\TickService;
use App\Services\TradeAdvantagePresenter;
use App\Services\TrustService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

/**
 * CommandCenterController — Kommandozentrale dashboard (GDD, Owner-Konzept
 * 2026-07-10). Bundles colony-overview data that was previously scattered
 * across popups (Phasenziele, Kolonisten-Zulage) or nowhere visible at all
 * (Run-Fortschritt, Wartungsstau, Netto-Sol-Bilanz, Berater-Kurzübersicht,
 * Vertrauens-Ereignisse) into one always-accessible screen (no build-gate —
 * the CC exists from Sol 1).
 */
class CommandCenterController extends BaseController
{
    public function __construct(
        TickService $tick,
        private readonly ColonyService $colonyService,
        private readonly AdvisorService $advisorService,
        private readonly NexusImportService $nexusImportService,
        private readonly NexusDeliveryService $nexusDeliveryService,
        private readonly NexusRepaymentService $nexusRepaymentService,
        private readonly TradeAdvantagePresenter $tradeAdvantagePresenter,
        private readonly TrustService $trustService,
        private readonly ResourcesService $resourcesService,
        private readonly ResourceFlowService $resourceFlowService,
        private readonly StormFrontService $stormFrontService,
    ) {
        parent::__construct($tick);
    }

    /** Dashboard data for the SvelteKit screen — same values as the Blade view, plus tier trust values. */
    public function data(): JsonResponse
    {
        $d = $this->dashboardData();
        $d['stipendTiers'] = collect($d['stipendTiers'])->map(fn (array $tier, string $key) => [
            'key' => $key,
            'cost' => (int) $tier['cost'],
            'trust' => (int) config("game.trust.events.{$tier['event_key']}"),
        ])->values();

        return response()->json($d);
    }

    /** @return array<string, mixed> */
    private function dashboardData(): array
    {
        $colony = $this->colonyService->getPrimeColony(Auth::id());
        $run = Run::where('colony_id', $colony->id)->where('status', 'active')->first();

        $phaseProgress = $this->colonyService->getPhaseProgress($colony);
        $stipendTiers = config('game.stipend.tiers', []);

        $solLimit = $run?->getTickLimit() ?? (int) config('game.run.tick_limit', 100);
        $currentSol = $this->currentSol();
        $nexusDebt = $run === null ? 0 : (int) $run->nexus_debt;
        $nexusDebtMax = (int) config('game.run.nexus_debt_fail_threshold', 12000);
        $nexusPct = $nexusDebtMax > 0 ? ($nexusDebt / $nexusDebtMax) * 100 : 0;
        $nexusDebtTone = match (true) {
            $nexusPct >= 95 => 'danger',
            $nexusPct >= 80 => 'warning',
            default => 'neutral',
        };

        $totalBuildings = DB::table('colony_buildings')
            ->where('colony_id', $colony->id)
            ->where('level', '>=', 1)
            ->count();

        $repairThreshold = (int) config('game.onboarding.hint_repair_urgent_sp', 3);
        $damagedBuildings = DB::table('colony_buildings')
            ->join('buildings', 'colony_buildings.building_id', '=', 'buildings.id')
            ->where('colony_buildings.colony_id', $colony->id)
            ->where('colony_buildings.level', '>=', 1)
            ->where('colony_buildings.status_points', '<=', $repairThreshold)
            ->select(
                'colony_buildings.building_id',
                'colony_buildings.instance_id',
                'colony_buildings.status_points',
                'colony_buildings.tile_x',
                'colony_buildings.tile_y',
                'buildings.name as building_key',
                'buildings.max_status_points',
            )
            ->get()
            ->map(fn ($b) => [
                'building_id' => (int) $b->building_id,
                'instance_id' => (int) $b->instance_id,
                'building_key' => $b->building_key,
                'label' => __('techtree.'.$b->building_key),
                'status_points' => (int) $b->status_points,
                'max_status_points' => (int) $b->max_status_points,
                'tile_x' => $b->tile_x,
                'tile_y' => $b->tile_y,
            ])
            ->values();

        // T59 F3: trust amounts (Sol delta, event values) only with a science lab.
        $trustNumbers = $this->trustService->numbersVisible($colony->id);
        $lastSolDeltas = Cache::get("colony:{$colony->id}:last_sol_deltas");
        if (! $trustNumbers && is_array($lastSolDeltas)) {
            unset($lastSolDeltas['trust']);
        }

        $advisorTypeByPersonellId = collect(config('advisors', []))
            ->mapWithKeys(fn ($cfg, $key) => [$cfg['id'] => $key]);
        $advisors = $this->advisorService->getColonyAdvisors($colony->id)
            ->map(function ($advisor) use ($advisorTypeByPersonellId) {
                $typeKey = $advisorTypeByPersonellId[$advisor->personell_id] ?? null;

                return [
                    'type_key' => $typeKey,
                    'name' => $typeKey ? __('advisors.'.$typeKey) : '?',
                    'rank' => (int) $advisor->rank,
                    'rank_name' => match ((int) $advisor->rank) {
                        1 => 'Junior',
                        2 => 'Senior',
                        3 => 'Experte',
                        default => '?',
                    },
                    'ap_per_tick' => $advisor->getApPerTick(),
                ];
            })
            ->values();

        // Trust events that act on the next Sol (T40): same lines calculateTrust() sums, so the
        // shown numbers are the acting numbers. 'following' = values still to come.
        $trustLines = collect($this->trustService->eventLines($colony->id, $this->getTick() + 1))
            ->map(fn (array $line) => [
                'tick' => $line['tick'],
                'description' => __('trust.event_'.$line['type']),
                'delta' => $line['value'],
                'following' => $line['following'],
            ])
            ->filter(fn (array $line) => $line['delta'] !== 0 || $line['following'] !== [])
            ->sortByDesc('tick')
            ->values();
        $trustEventsSum = $trustLines->sum('delta');
        $trustEventCap = config('game.trust.event_cap');
        $trustEvents = $trustNumbers
            ? $trustLines
            : $trustLines->map(fn (array $line) => ['tick' => $line['tick'], 'description' => $line['description']]);

        // Nexus-Import widget (GDD §3) — gated by Uplink-Station Lv1, checked server-side
        // in ColonyController::nexusImportCompounds() too; here only for the disabled UI state.
        $uplinkId = (int) config('buildings.uplinkStation.id', 54);
        $uplinkLevel = (int) (DB::table('colony_buildings')
            ->where('colony_id', $colony->id)
            ->where('building_id', $uplinkId)
            ->value('level') ?? 0);
        // Prices come from the one central quote (base x 'nexus' Handelsvorteil) that the
        // import actions charge with — the shown price is the charged price. The presenter
        // formats the advantage sources/hints (A13 P4).
        $nexusImport = $this->nexusImportService->quote($colony->id);
        $nexusImport['advantage_view'] = $this->tradeAdvantagePresenter->present($colony->id, $nexusImport['advantage']);

        // Run objective "Nexus-Lieferauftrag": null unless drawn and open.
        $nexusDelivery = $run === null ? null : $this->nexusDeliveryService->status($run);
        if ($nexusDelivery !== null) {
            $nexusDelivery['next_sol'] = $currentSol + $nexusDelivery['next_tick'] - $run->current_tick;
        }

        $nexusRepayment = $run === null ? null : $this->nexusRepaymentService->status($run);
        if ($nexusRepayment !== null) {
            $nexusRepayment['next_sol'] = $currentSol + $nexusRepayment['next_tick'] - $run->current_tick;
        }

        $colonists = $this->resourcesService->colonistsOverview($colony->id);

        // Forewarning of hunger; the trust number follows the science-lab rule (T59 F3).
        $foodOutlook = $this->resourceFlowService->foodOutlook($colony->id);
        if (! $trustNumbers) {
            $foodOutlook['penalty'] = null;
        }

        $stormFront = $this->stormFrontService->outlook($colony->id, $this->getTick());

        $data = compact(
            'colonists',
            'phaseProgress',
            'stipendTiers',
            'solLimit',
            'currentSol',
            'nexusDebt',
            'nexusDebtMax',
            'nexusDebtTone',
            'totalBuildings',
            'damagedBuildings',
            'lastSolDeltas',
            'advisors',
            'trustEvents',
            'trustEventsSum',
            'trustEventCap',
            'uplinkLevel',
            'nexusImport',
            'nexusDelivery',
            'nexusRepayment',
            'foodOutlook',
            'stormFront',
        );
        if (! $trustNumbers) {
            unset($data['trustEventsSum'], $data['trustEventCap']);
        }
        $data['trustNumbersVisible'] = $trustNumbers;

        return $data;
    }
}
