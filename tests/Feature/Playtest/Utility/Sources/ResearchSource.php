<?php

namespace Tests\Feature\Playtest\Utility\Sources;

use Tests\Feature\Playtest\BotSession;
use Tests\Feature\Playtest\BotStrategy;
use Tests\Feature\Playtest\Utility\BotContext;
use Tests\Feature\Playtest\Utility\Candidate;
use Tests\Feature\Playtest\Utility\CandidateSource;
use Tests\Feature\Playtest\Utility\Valuers;

/** S3 (T30 §14 U6): every researchable knowledge, valued by its next level's effect per AP, above research_min_density. */
final class ResearchSource implements CandidateSource
{
    public function __construct(private readonly int $band) {}

    public function name(): string
    {
        return 'research_knowledge';
    }

    public function band(): int
    {
        return $this->band;
    }

    public function candidates(BotSession $b, BotContext $ctx): array
    {
        if ($ctx->apAvailable < 1) {
            return [];
        }

        $minDensity = (float) $ctx->weights['research_min_density'];
        $candidates = [];
        foreach (BotStrategy::researchableKnowledge($b)['eligible'] as $knowledge) {
            $id = $knowledge->id;
            $estimate = Valuers::research($b, $ctx, $id, $knowledge->level, $knowledge->ap_spend);
            // Review S3 I6: band 19 comes before scans and salvage — only research worth more per AP.
            // An open research objective keeps the knowledge on offer even below the density:
            // the objective is worth the AP as a whole, not per level step (M3 2026-11-24).
            if ($estimate->net() / max(1, $estimate->apCost) < $minDensity && ! isset($estimate->terms['objective']) && ! self::onResearchCard($ctx, $id)) {
                continue;
            }
            $candidates[] = new Candidate(
                name: 'research_knowledge',
                key: 'research:'.$id,
                band: $this->band,
                net: $estimate->net(),
                apCost: $estimate->apCost,
                // Same request as the legacy rule: levelup only once it can succeed.
                do: fn (BotSession $s): array => BotStrategy::researchLevelupReady($s, $id)
                    ? $s->act('research_knowledge', 'POST', "/techtree/research/{$id}/order", ['order' => 'levelup'])
                    : $s->act('research_knowledge', 'POST', "/techtree/research/{$id}/order", ['order' => 'add', 'ap' => 1]),
                terms: $estimate->terms,
                cycleAp: $estimate->cycleAp,
            );
        }

        return $candidates;
    }

    /** Whether a visible research card counts this knowledge — enough for the beginner to take it up (spec 2026-11-30). */
    private static function onResearchCard(BotContext $ctx, int $researchId): bool
    {
        if (isset($ctx->objectives['task_research_lead'])) {
            return true;
        }
        $excluded = array_map(fn (string $key): int => (int) config("knowledge.{$key}.id"), (array) config('game.run.tasks.task_research_breadth.excluded', []));

        return isset($ctx->objectives['task_research_breadth']) && ! in_array($researchId, $excluded, true);
    }
}
