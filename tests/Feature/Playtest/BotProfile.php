<?php

namespace Tests\Feature\Playtest;

/**
 * Tunable bot playstyle dials. Continuous float knobs (not a fixed enum) so
 * future dimensions (risk tolerance, exploration eagerness, ...) slot in
 * without restructuring — named presets are just convenience constructors
 * over the same typed shape. Add a new property + a case in named() when a
 * new dimension is needed; existing profiles keep their old default (0.0)
 * for it automatically, so nothing else needs to change.
 *
 * Besides the float dials there is one discrete, orthogonal dimension: $opening
 * (which path building the bot builds first, see OPENINGS). 'auto' = today's behaviour.
 */
final class BotProfile
{
    public const OPENINGS = ['auto', 'labor', 'hangar', 'cantina'];

    /** legacy = BotStrategy rule list; utility = UtilityStrategy (spec 4, both until S9). */
    public const ENGINES = ['legacy', 'utility', 'shadow'];

    public function __construct(
        public readonly string $name = 'default',
        // 0.0 = today's behaviour (spend whenever affordable, no reserve
        // awareness). 1.0 = maximum thrift: hold back discretionary spends
        // once task_credit_reserve is drawn and not yet complete.
        public readonly float $savingsAggressiveness = 0.0,
        // 0.0 = generalist (today's behaviour). > 0.0 = plays towards the drawn,
        // still-open Phase-2 objectives (A45 focus rules in BotStrategy) — the
        // "targeted play" half of the GDD §15 calibration rule.
        public readonly float $objectiveFocus = 0.0,
        // Discrete dimension, orthogonal to the float dials above: which path building the
        // bot builds FIRST (labor = sciencelab 31, hangar 44, cantina 52). 'auto' keeps
        // today's behaviour (sciencelab-first by menu order). Only affects Sol 1-~15.
        public readonly string $opening = 'auto',
        // Which decision engine plays (spec 4): legacy rule list or utility selector.
        public readonly string $engine = 'legacy',
        // false = the bot explores unconditionally (today's behaviour). true = explore only
        // while a harvester relocation lacks an explored regolith target (Q19, `lean-explore`).
        public readonly bool $exploreOnlyWhenNeeded = false,
        // Sols the player looks ahead (spec 2026-11-30): food and due dates. Above 1 the
        // bot also prepares for its objective cards.
        public readonly int $horizon = 1,
        // true = prepares only the first drawn objective card, the others get the obvious
        // action like a beginner's (Owner 2026-11-30: the run 3/4 player's mistake).
        public readonly bool $oneCard = false,
    ) {
        if (! in_array($opening, self::OPENINGS, true)) {
            throw new \InvalidArgumentException("Unknown bot opening: {$opening}");
        }
        if (! in_array($engine, self::ENGINES, true)) {
            throw new \InvalidArgumentException("Unknown bot engine: {$engine}");
        }
    }

    /** NOTE: when adding a new dial to the constructor, copy it here and in withEngine() too. */
    public function withOpening(string $opening): self
    {
        return new self($this->name, $this->savingsAggressiveness, $this->objectiveFocus, $opening, $this->engine, $this->exploreOnlyWhenNeeded, $this->horizon, $this->oneCard);
    }

    public function withEngine(string $engine): self
    {
        return new self($this->name, $this->savingsAggressiveness, $this->objectiveFocus, $this->opening, $engine, $this->exploreOnlyWhenNeeded, $this->horizon, $this->oneCard);
    }

    /**
     * Utility weights (spec 2.9): base set from Utility/weights.php, explicit
     * profile overrides, then what the dials and the opening derive.
     *
     * @return array<string, mixed>
     */
    public function weights(): array
    {
        $file = require __DIR__.'/Utility/weights.php';
        $w = array_replace_recursive($file['base'], $file['profiles'][$this->name] ?? []);
        // Mechanism tests pinned to the pre-scale AP numbers (PinsPreScaleApValues) keep the matching λ values.
        if (app()->bound('config') && config('playtest.pre_scale_ap')) {
            $w = array_replace($w, $file['pre_scale_ap']);
        }

        $w['w_objective'] = $this->objectiveFocus * (float) $w['objective_base'];
        $w['price']['credits'] = (float) $w['price']['credits'] * (1.0 + $this->savingsAggressiveness);
        $w['credit_reserve_factor'] = 1.1 + 0.4 * $this->savingsAggressiveness;
        if ($this->opening === 'auto') {
            $w['opening_bias'] = 0.0;
        }

        return $w;
    }

    /** Whether the player holds things back and acquires them for an objective card. */
    public function prepares(): bool
    {
        return $this->horizon > 1;
    }

    public static function named(string $name): self
    {
        return match ($name) {
            // The three player types (spec 2026-11-30): run 3/4 player, beginner, targeted
            // player. Their meaning changed on 2026-11-26 and 2026-11-30 — batches before
            // those dates are not comparable.
            'default' => new self('default', objectiveFocus: 0.3, horizon: 3, oneCard: true),
            'aimless' => new self('aimless'),
            'thrifty' => new self('thrifty', savingsAggressiveness: 1.0),
            'focus' => new self('focus', savingsAggressiveness: 1.0, objectiveFocus: 1.0, horizon: 6),
            // Targets the objectives like 'focus' but without the credit-reserve brake.
            'eager' => new self('eager', savingsAggressiveness: 0.0, objectiveFocus: 1.0, horizon: 6),
            // Q19: offshoot of 'default' that explores only when a harvester relocation needs it.
            'lean-explore' => new self('lean-explore', objectiveFocus: 0.3, exploreOnlyWhenNeeded: true, horizon: 3, oneCard: true),
            default => throw new \InvalidArgumentException("Unknown bot profile: {$name}"),
        };
    }
}
