<?php

namespace App\Http\Controllers\Colony;

use App\Http\Controllers\BaseController;
use App\Services\AdvisorService;
use App\Services\ColonyService;
use App\Services\StormFrontService;
use App\Services\TickService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Sturmfront: "Sichern" a building during the lead time of a storm warning. */
class StormFrontController extends BaseController
{
    public function __construct(
        TickService $tick,
        private readonly ColonyService $colonyService,
        private readonly AdvisorService $advisorService,
        private readonly StormFrontService $stormFront,
    ) {
        parent::__construct($tick);
    }

    public function secure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'building_id' => 'required|integer',
            'instance_id' => 'sometimes|integer',
        ]);
        $colony = $this->colonyService->getPrimeColony(Auth::id());

        $error = $this->stormFront->secure(
            $colony->id, (int) Auth::id(), (int) $data['building_id'], (int) ($data['instance_id'] ?? 1), $this->getTick()
        );

        if ($error !== null) {
            return response()->json(['ok' => false, 'error' => $error, 'message' => __("colony.error_{$error}")], 422);
        }

        return response()->json([
            'ok' => true,
            'stormFront' => $this->stormFront->outlook($colony->id, $this->getTick()),
            'apAvailable' => $this->advisorService->getAvailableActionPoints($colony->id),
        ]);
    }
}
