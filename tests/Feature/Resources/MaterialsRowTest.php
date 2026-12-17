<?php

namespace Tests\Feature\Resources;

use Tests\TestCase;

/** Materials sit in a full-width row in the header; trust and AP sit top right, the Sol number on the end-Sol button. */
class MaterialsRowTest extends TestCase
{
    private function src(string $path): string
    {
        return file_get_contents(base_path('frontend/src/'.$path));
    }

    public function test_materials_row_is_part_of_the_header_and_cannot_be_collapsed(): void
    {
        $header = $this->src('lib/components/AppHeader.svelte');
        $this->assertStringContainsString('<div class="materials"><ResourceBar {s} bind:open /></div>', $header);
        $this->assertFileDoesNotExist(base_path('frontend/src/lib/components/ResourceRail.svelte'));
    }

    public function test_header_shows_trust_ap_and_sol_and_the_row_leaves_them_out(): void
    {
        $header = $this->src('lib/components/AppHeader.svelte');
        $this->assertStringContainsString("keys={['trust', 'ap']} top", $header);
        $this->assertStringContainsString('<SolButton ready={s.colony_ap === 0} sol={s.current_sol} />', $header);

        $bar = $this->src('lib/components/ResourceBar.svelte');
        $this->assertStringContainsString("const HEADER_KEYS = ['sol', 'trust', 'ap'];", $bar);
        $this->assertStringContainsString('class:spent={i < apSegments - apLeft}', $bar);

        $this->assertStringContainsString('class:btn-sol--ready={ready && !loading}', $this->src('lib/components/SolButton.svelte'));
    }

    public function test_chips_are_real_buttons_with_aria_expanded(): void
    {
        $bar = $this->src('lib/components/ResourceBar.svelte');
        $this->assertStringContainsString('aria-expanded={open === chip.key}', $bar);
        $this->assertStringNotContainsString('a11y_click_events_have_key_events', $bar);
    }
}
