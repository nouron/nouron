<?php

return [

    'engineer' => 'Baumeister',
    'engineer_plural' => 'Baumeister',
    'engineer_desc' => 'Er kennt jeden Bolzen dieser Anlage. Ohne Baumeister steht der Ausbau still; mit ihm kommen Gebäude hoch und bleiben in Schuss.',

    'scientist' => 'Analytiker',
    'scientist_plural' => 'Analytiker',
    'scientist_desc' => 'Sie denkt in Modellen, Messwerten und Fragen, die noch niemand gestellt hat. Ohne Analytiker bleiben die Kenntnisse auf dem Stand von gestern.',

    'pilot' => 'Raumfahrer',
    'pilot_plural' => 'Raumfahrer',
    'pilot_desc' => 'Er kennt das System besser, als andere ihre Karte kennen. Ohne Raumfahrer bleibt die Erkundung auf ein paar Felder beschränkt; mit ihm reicht der Blick weit über die Koloniezone hinaus.',

    'trader' => 'Konsul',
    'trader_plural' => 'Konsuln',
    'trader_desc' => 'Sie verhandelt, als käme der nächste Frachter nie wieder. Der Konsul öffnet Handelskanäle und spart Credits, wo andere welche ausgeben.',

    'strategist' => 'Stratege',
    'strategist_plural' => 'Strategen',
    'strategist_desc' => 'Ruhig, präzise, selten zu hören — bis etwas schiefläuft. Der Stratege koordiniert den Schutz und hält Zwischenfälle klein.',

    // AP label (unified pool — no AP types since 2026-08-02)
    'ap_label' => 'Aktionspunkte',

    // Flash / JSON response messages
    'hired' => 'Berater eingestellt.',
    'fired' => 'Berater entlassen.',
    'promoted' => 'Berater befördert.',
    'error_duplicate' => 'Für diesen Beratertyp ist bereits ein Berater auf dieser Kolonie aktiv.',
    'error_slot_full' => 'Kein freier Berater-Slot. Erhöhe die Stufe der Kommandozentrale.',
    'error_insufficient_credits' => 'Nicht genug Credits, um diesen Berater einzustellen.',
    'error_dismissed_this_tick' => 'Dieser Berater wurde gerade erst entlassen und kann erst im nächsten Sol wieder eingestellt werden.',
    'error_generic' => 'Berater konnte nicht eingestellt werden.',
    'error_path_building_missing' => 'Das zugehörige Fokus-Gebäude (Labor, Hangar oder Cantina) muss zuerst gebaut und platziert werden.',
    'error_promotion_not_eligible' => 'Dieser Berater hat die nötige Erfahrung für eine Beförderung noch nicht erreicht.',
    'error_promotion_max_rank' => 'Dieser Berater hat bereits den höchsten Rang erreicht.',
    'error_promotion_insufficient_credits' => 'Nicht genug Credits für diese Beförderung.',
    'desc_path_open' => 'Noch kein Fokus-Gebäude gebaut — erst Analytik-Labor, Hangar oder Cantina errichten, um diesen Slot freizuschalten.',

    // Path choice descriptions shown in the advisor carousel for path_open slots
    'path_label_scientist' => 'Analytiker-Fokus',
    'path_label_pilot' => 'Raumfahrer-Fokus',
    'path_label_trader' => 'Konsul-Fokus',
    'path_choice_scientist' => 'Analytik-Labor bauen, dann Analytiker einstellen — öffnet den Techtree und gibt AP. Die erste Grundlage für wissenschaftlichen Fortschritt.',
    'path_choice_pilot' => 'Hangar bauen, dann Raumfahrer einstellen — öffnet Erkundungsmissionen und AP für Erkundung. Der erste Schritt raus aus der Koloniezone.',
    'path_choice_trader' => 'Cantina bauen, dann Konsul einstellen — öffnet Handelsangebote und AP. Der schnellste Weg zu Werkstoffen und Extraeinnahmen.',
    'path_unlock_scientist' => 'Techtree + Kenntnisforschung + AP',
    'path_unlock_pilot' => 'Missionen + Hangar-Events + AP',
    'path_unlock_trader' => 'Handel + Cantina-Events + AP',

    // Hire/fire confirmation dialogs
    'dialog_fire_title' => 'Berater entlassen',
    'dialog_rank_junior' => 'Junior',
    'dialog_upkeep' => 'Unterhalt',
    'dialog_fire_confirm' => 'wirklich entlassen? Bereits gesammelte Erfahrung (Rang) geht verloren.',
    'dialog_hire' => 'Einstellen',
    'dialog_fire' => 'Entlassen',
    'dialog_cancel' => 'Abbrechen',

    'error_not_found' => 'Berater nicht gefunden.',
    // Svelte advisors screen (ADR 0006) — were hardcoded in advisors/index.blade.php + advisors.js
    'ui_title' => 'Berater',
    'ui_slots' => 'Slots',
    'ui_prereq' => 'Voraussetzung',
    'ui_path_pending' => 'Fokus ausstehend',
    'ui_ticks' => 'Sole im Dienst',
    'ui_promotion' => 'Aufstieg',
    'ui_max' => 'Max',
    'ui_inactive_until' => 'Inaktiv bis Sol :tick',
    'ui_active' => 'Aktiv',
    'ui_promote' => 'Befördern',
    'ui_path_guidance' => 'Oben Gebäude wählen → bauen → Berater-Slot wird freigeschaltet.',
    'ui_terms_per_sol' => 'je Sol',
    'ui_locked_needs' => 'Braucht Kommandozentrale Stufe :level und :building.',
    'ui_cc_required' => 'CC Stufe :level erforderlich',
    'ui_prev' => 'Vorheriger Berater',
    'ui_next' => 'Nächster Berater',
    'ui_error_hire' => 'Fehler beim Einstellen.',
    'ui_error_fire' => 'Fehler beim Entlassen.',
    'ui_error_promote' => 'Beförderung fehlgeschlagen.',
    // Godot port: advisor card
    'ui_card_name_pending' => 'Name folgt',
    'ui_card_requires' => 'Benötigt',
    'ui_card_rank' => 'Rang',
    'ui_card_next_rank' => 'Nächster Rang',
    'ui_card_unlocks' => 'Schaltet frei',
    'ui_card_costs' => 'Kosten',
    'ui_card_once' => 'einmalig',
    'ui_card_per_sol' => 'Unterhalt je Sol',
    'ui_done_hired' => 'Eingestellt',
    'ui_done_promoted' => 'Befördert',
    'ui_done_fired' => 'Entlassen',
    'unlock_engineer' => 'Gebäudeausbau und Reparatur',
    'unlock_scientist' => 'Techtree und Kenntnisforschung',
    'unlock_pilot' => 'Missionen und Events im Hangar',
    'unlock_trader' => 'Handel und Events in der Cantina',
    'effects_engineer' => 'AP · Gebäudeausbau · Reparatur',
    'effects_scientist' => 'AP · Techtree · Kenntnisforschung',
    'effects_pilot' => 'AP · Missionen · Hangar-Events',
    'effects_trader' => 'AP · Handel · Cantina-Events',
];
