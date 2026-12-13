# The main scene must build without errors and render the start state.
extends "res://tests/test_base.gd"


func test_main_scene_instantiates_and_survives_interaction() -> void:
	var scene: PackedScene = load("res://scenes/main.tscn")
	ok(scene != null, "scene loads")
	var node: Control = scene.instantiate()
	node.save_path = "user://test_smoke_save.json"  # never touch the player's savegame
	node._ready()  # not in the tree (the runner's root is busy during _init); builds the UI itself
	node.colony = NColony.create(5)  # never depend on a local savegame
	node._refresh()
	eq(node.colony.tick, 0)
	# tap through the screen: every tile, build sheet, harvester move mode
	for k in node.colony.tiles:
		var t: Dictionary = node.colony.tiles[k]
		node._on_tile_tapped(t["q"], t["r"])
	node._on_tile_tapped(-1, 1)
	ok(not node._rail_chips.visible, "first tile tap folds the resource rail")
	node._set_rail_open(true)
	ok(node._rail_chips.visible)
	node._say("Ein sehr langer Hinweistext, der eingeklappt in einer Zeile endet.")
	node._set_hint_open(true)
	eq(node._hint.max_lines_visible, -1, "chevron opens the full text")
	node._set_hint_open(false)
	eq(node._hint.max_lines_visible, 2, "collapsed: two lines")
	node._open_sheet()
	node._close_sheet()
	node._on_tile_tapped(1, 0)
	node._move_mode = true
	node._refresh()
	node._on_end_sol()
	eq(node.colony.tick, 1)
	DirAccess.remove_absolute(node.save_path)
	node.free()


func test_repair_and_leveldown_dialog_paths() -> void:
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_smoke_save.json"
	node._ready()
	node.colony = NColony.create(5)
	node._on_tile_tapped(0, 1)  # housing
	node._refresh()
	node._do(node.colony.repair(28, 1), "Repariert.")
	eq(node.colony.building(28, 1)["status"], 19.0)
	node._ask_leveldown(28, 1)
	node._do_leveldown()
	ok(node.colony.building(28, 1).is_empty(), "housing torn down")
	DirAccess.remove_absolute(node.save_path)
	node.free()


func test_techtree_sheet_lists_knowledge_and_invests() -> void:
	var sheet := NTechtreeSheet.new()
	sheet.setup(NColony.create(5))
	var changed := [0]
	sheet.changed.connect(func(): changed[0] += 1)
	sheet._on_select("research-90")
	sheet._invest(90)
	eq(sheet.colony.knowledge_ap_spend(90), 1)
	eq(changed[0], 1)
	sheet._invest(90)  # today's cap
	ok(sheet._message.visible, "blocker is shown")
	sheet._on_select("research-91")  # locked: renders the "needs" line
	for key in ["building-25", "building-31", "ship-85", "personell-35", "personell-36"]:
		sheet._on_select(key)
	sheet._on_close()
	eq(sheet._selected, "")
	sheet.free()


func test_advisor_sheet_hires_promotes_and_fires() -> void:
	var sheet := NAdvisorSheet.new()
	sheet.setup(NColony.create(5))
	var changed := [0]
	sheet.changed.connect(func(): changed[0] += 1)
	sheet.go_to(1)
	eq(sheet._index, 1)
	sheet.go_to(0)
	sheet._act(NAdvisor.hire(sheet.colony, "engineer"), "advisors.hired")
	eq(changed[0], 1)
	ok(not NAdvisor.get_advisor(sheet.colony, "engineer").is_empty())
	sheet._act(NAdvisor.promote(sheet.colony, "engineer"), "advisors.promoted")
	ok(sheet._message.visible and sheet._message.text != "", "promotion blocker is shown")
	sheet._fire_key = "engineer"
	sheet._do_fire()
	ok(NAdvisor.get_advisor(sheet.colony, "engineer").is_empty())
	sheet.free()


func test_cantina_sheet_accepts_and_negotiates() -> void:
	var c := NColony.create(5)
	c.advisors.append({"key": "trader", "rank": 3, "active_ticks": 0})
	c.bar_offers = [
		{"id": 1, "give_resource": 3, "give_amount": 10, "get_resource": 5, "get_amount": 6, "expires_tick": 5, "accepted": false, "negotiated": false, "roll_key": 100, "visit": -1},
		{"id": 2, "give_resource": 3, "give_amount": 10, "get_resource": 1, "get_amount": 200, "expires_tick": 5, "accepted": false, "negotiated": false, "roll_key": 101, "visit": -1},
	]
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	var changed := [0]
	sheet.changed.connect(func(): changed[0] += 1)
	sheet._act(NBar.accept(c, 1), "ok")
	eq(changed[0], 1)
	ok(c.bar_offers[0]["accepted"])
	sheet._act(NBar.accept(c, 1), "")
	ok(sheet._message.text != "", "blocker is shown")
	sheet.free()


func _texts(n: Node, out: Array) -> Array:
	if n is Label:
		out.append(n.text)
	elif n is Button:
		out.append(n.text)
	for ch in n.get_children():
		_texts(ch, out)
	return out


func test_cantina_offer_previews_accept_and_negotiate_outcomes() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.tick = 3
	c.advisors.append({"key": "trader", "rank": 2, "active_ticks": 0})
	c.bar_offers = [{"id": 1, "give_resource": 3, "give_amount": 10, "get_resource": 5, "get_amount": 6, "expires_tick": 6, "accepted": false, "negotiated": false, "roll_key": 100, "visit": -1}]
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	sheet.open_figure("offer_1")
	var all := "\n".join(_texts(sheet._body, []))
	var ch := NBar.negotiate_chance(c)
	ok(all.contains("sicher:"), "accept shows its safe outcome")
	ok(all.contains("%d %%:" % ch["total_percent"]), "negotiate shows win chance and amount")
	ok(all.contains(NConfig.text("colony.bar_offer_chance_base_only", {"total": ch["total_percent"], "rank": ch["rank"]})), "chance breakdown")
	sheet.free()


func test_cantina_sheet_resolves_a_concern() -> void:
	var c := NColony.create(5)
	c.tick = 3
	NBarConcern.create(c, "doctor", 3)
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	sheet._resolve_concern(c.bar_concern["id"], -1)
	ok(c.bar_concern["resolved"])
	ok(sheet._message.text != "")
	sheet.free()


func test_cantina_sheet_resolves_information() -> void:
	var c := NColony.create(5)
	c.tick = 3
	c.bar_info = {"id": 1, "slug": "veteran", "outcome_key": "narrative_1", "created_tick": 3, "expires_tick": 5, "resolved": false}
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	sheet._resolve_info(1, -1)
	ok(c.bar_info["resolved"])
	sheet.free()


func test_run_sheet_shows_phases_result_and_repays() -> void:
	var c := NColony.create(5)
	var sheet := NRunSheet.new()
	sheet.setup(c)
	c.run_phase = 2
	c.phase2_start = 0
	c.tick = 12
	c.buildings.append(NColony._new_row(54, 1, 1, 0, 2))
	c.objectives = [{"key": "task_nexus_repayment", "target": 8, "current": 0, "streak": 0, "best": 0, "done_at": -1}]
	sheet.rebuild()
	sheet._act(NRun.repay(c))
	sheet._act(NStipend.buy(c, "small"))
	c.advisors.append({"key": "engineer", "rank": 2, "active_ticks": 0})
	c.last_deltas = {"credits": 5, "trust": -1}
	c.buildings[0]["status"] = 2.0
	sheet.rebuild()
	eq(c.trust_events.back()["type"], "stipend_small")
	eq(c.repayments.size(), 1)
	c.run_status = "failed"
	c.fail_reason = "trust_collapse"
	sheet.rebuild()
	var fired := [false]
	sheet.new_run.connect(func(): fired[0] = true)
	ok(sheet.task_label("task_nexus_repayment", 8).contains("8"))
	sheet.free()


func test_hangar_sheet_dispatches_and_orders() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(44, 1, 3, 0, 2))
	NHangar.ensure_gift_drone(c)
	c.credits = 3000
	c.resources[NColony.ORGANIKA] = 100
	c.ap_left = 4
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	sheet._open_bay = 0
	sheet.rebuild()
	sheet._dispatch(0, "mission_courier_run", {}, "normal")
	eq(c.ships[0]["state"], "dispatched")
	sheet._act(NHangar.request_ship(c, 47, false, 0), "ok")
	eq(c.ships.size(), 2)
	sheet.free()


func test_hangar_training_tab() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(44, 1, 2, 0, 2))
	c.ap_left = 4
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	sheet._tab = "training"
	sheet.rebuild()
	sheet._train("exploration")
	eq(NPathDepth.state(c, "mission_family", "exploration")["ap_spend"], 1)
	sheet._train("exploration")
	ok(sheet._message.visible, "daily cap shown")
	sheet.free()


func test_cantina_sheet_bartender_and_relationship() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.buildings.append(NColony._new_row(44, 1, 1, 0, 3))
	c.ap_left = 4
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	sheet._converse("bartender", 1)
	eq(NBartender.level(c), 1)
	sheet._converse("bartender", 1)
	ok(sheet._message.visible and sheet._message.text != "", "second talk today is refused")
	sheet._talk_bartender(NBarInfo.knowledge_id("construction"))
	eq(NKnowledge.ap_spend(c, NBarInfo.knowledge_id("construction")), 1)
	sheet.free()


func test_archive_sheet_tabs_build() -> void:
	NCodex.reset()
	NCodex.record_progress("smuggler")
	var sheet := NArchiveSheet.new()
	sheet.setup(NColony.create(5))
	for tab in NArchiveSheet.TABS:
		sheet._tab = tab
		sheet.rebuild()
		ok(sheet._body.get_child_count() > 0, tab)
	for i in sheet._body.get_child_count():
		pass
	sheet._toggle("x")
	sheet.free()
	NCodex.reset()


func test_sol_report_view_walks_through_its_screens() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	var before := NSolReport.snapshot(c)
	c.end_sol()
	var rep := NSolReport.build(c, before)
	var v := NSolReportView.new()
	v.instant = true
	v.setup(rep)
	for s in ["report", "goals", "launch"]:
		v.screen = s
		v._build()
	var fired := [false]
	v.done.connect(func(): fired[0] = true)
	v.done.emit()
	ok(fired[0])
	v.free()
	c.run_status = "completed"
	var f := NSolReportView.new()
	f.instant = true
	f.setup(NSolReport.build(c, before))
	f.free()


func test_sol_screens_are_whole_screens_and_launch_is_a_dark_veil() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	var before := NSolReport.snapshot(c)
	c.end_sol()
	var v := NSolReportView.new()
	v.instant = true
	v.setup(NSolReport.build(c, before))
	for s in ["report", "goals"]:
		v.screen = s
		v._build()
		ok(not (v._card.get_parent() is CenterContainer), "%s is no centered popup" % s)
		eq(v._card.anchor_right - v._card.anchor_left, 1.0)
		eq(v._card.anchor_bottom - v._card.anchor_top, 1.0)
		eq(v._veil.color.a, 1.0, "%s: opaque page" % s)
		eq(v._veil.color, NTheme.BG)
	v.size = Vector2(1600, 900)  # tablet: the page keeps a phone-wide column
	v._fit()
	var gap := v._card.get_theme_stylebox("panel").content_margin_left
	eq(gap, (1600.0 - NSolReportView.MAX_WIDTH) / 2.0)
	v.size = Vector2(500, 900)
	v._fit()
	eq(v._card.get_theme_stylebox("panel").content_margin_left, 0.0, "a phone uses the full width")
	v.screen = "launch"
	v._build()
	ok(v._veil.color.a > 0.5 and v._veil.color.a < 1.0, "launch: dark and see-through")
	ok(v._veil.color.v < 0.3)
	v.free()


func test_comm_log_sheet_tabs() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.ap_left = 4
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs the Agrardom
	c.invest(NColony.CC, 1)
	var sheet := NCommLogSheet.new()
	sheet.setup(c)
	sheet._select("nexus")
	eq(NCommLog.unread(c), 0)
	sheet._select("log")
	var got := []
	sheet.open_link.connect(func(kind, bid, iid): got.append([kind, bid, iid]))
	var chip: Button = _find_chip(sheet)
	ok(chip != null, "log line has a chip pill")
	if chip != null:
		chip.pressed.emit()
		ok(sheet._tip != null and sheet._tip.visible, "tap opens the tooltip")
		sheet._tip_link.pressed.emit()
		eq(got.size(), 1, "tooltip link opens the target")
		eq(got[0][0], "tile")
	sheet.free()


func _find_chip(n: Node) -> Button:
	if n is Button and n.has_meta("chip"):
		return n
	for ch in n.get_children():
		var r := _find_chip(ch)
		if r != null:
			return r
	return null


func test_run_sheet_storm_front_and_nexus_import_cards() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.credits = 3000
	c.ap_left = 4
	c.buildings.append(NColony._new_row(54, 1, 1, 0, 2))
	c.storm_warning_tick = c.tick
	var sheet := NRunSheet.new()
	sheet.setup(c)
	sheet.rebuild()
	sheet._secure(NColony.CC, 1)
	ok(NEncounter.is_secured(c, NColony.CC, 1), "secured from the card")
	sheet._import_now(3)
	eq(c.resources[NColony.COMPOUNDS], 3)
	sheet._import_later(NColony.REGOLITH, 5)
	eq(c.nexus_imports.size(), 1)
	c.buildings.clear()
	sheet._import_now(1)
	ok(sheet._message.visible, "uplink blocker shown")
	sheet.free()


func test_advisor_card_hire_button_carries_cost_and_disables_when_short() -> void:
	var c := NColony.create(5)
	c.credits = 0
	var sheet := NAdvisorSheet.new()
	sheet.setup(c)
	ok(sheet._hire_btn != null, "vacant engineer card has a hire button")
	ok(sheet._hire_btn.disabled, "too few credits: disabled, no message")
	eq(sheet._hire_cost.text, "%d CR" % NAdvisor.hire_cost("engineer"))
	c.credits = 5000
	sheet.rebuild()
	ok(not sheet._hire_btn.disabled)
	sheet.free()


func test_archive_sheet_has_filter_tabs_in_nexus_db_and_none_in_codex() -> void:
	var sheet := NArchiveSheet.new()
	sheet.setup(NColony.create(5))
	sheet._tab = "buildings"
	sheet.rebuild()
	ok(sheet._tabs.visible)
	eq(sheet._tabs.get_child_count(), 5, "five filter tabs, no codex tab")
	sheet._tab = "codex"
	sheet.rebuild()
	ok(not sheet._tabs.visible)
	sheet.free()


func test_entity_chip_tooltip_and_link() -> void:
	var hit := [0]
	var chip := NEntityChip.make("Harvester", "Beschreibung", 2, "Zum Feld", func(): hit[0] += 1)
	chip.pressed.emit()
	ok(chip.tip != null and chip.tip.visible, "tap opens the tooltip")
	ok("\n".join(_texts(chip.tip, [])).contains("Beschreibung"), "tooltip shows the description")
	chip.tip_link.pressed.emit()
	eq(hit[0], 1)
	ok(chip.tip == null, "link closes the tooltip")
	chip.free()


func _grids(n: Node, out: Array) -> Array:
	if n is GridContainer:
		out.append(n)
	for ch in n.get_children():
		_grids(ch, out)
	return out


func test_nexus_db_levels_are_tables() -> void:
	var sheet := NArchiveSheet.new()
	sheet.setup(NColony.create(5))
	for tab in ["buildings", "knowledge", "advisors"]:
		sheet._tab = tab
		sheet._open = {}
		sheet.rebuild()
		var first_key: String = sheet._entry_keys[0]
		sheet._open[first_key] = true
		sheet.rebuild()
		var grids := _grids(sheet._body, [])
		ok(grids.size() >= 1, "%s entry shows a table" % tab)
		if not grids.is_empty():
			eq(grids[0].get_child_count() % grids[0].columns, 0, "table rows are complete")
	sheet.free()


func test_hangar_sheet_shows_one_bay_at_a_time_with_header_status() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(44, 1, 3, 0, 2))
	NHangar.ensure_gift_drone(c)
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	eq(sheet._cards_built, 1, "carousel: one bay card")
	ok(not sheet._pilot_chip.visible, "no pilot advisor yet")
	c.advisors.append({"key": "pilot", "rank": 1, "active_ticks": 0})
	sheet.rebuild()
	ok(sheet._pilot_chip.visible)
	sheet.go_to(2)
	eq(sheet._index, 2)
	eq(sheet._cards_built, 1)
	sheet.go_to(99)
	eq(sheet._index, NHangar.MAX_BAY, "clamped to the last bay (apron + 3)")
	sheet.free()


func test_cantina_scene_seats_figures_and_opens_a_dialog() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.tick = 3
	c.bar_offers = [{"id": 1, "give_resource": 3, "give_amount": 10, "get_resource": 5, "get_amount": 6, "expires_tick": 6, "accepted": false, "negotiated": false, "roll_key": 100, "visit": -1}]
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	ok(sheet._figure_buttons.has("bartender"), "the bartender is always behind the counter")
	ok(sheet._figure_buttons.size() >= 2, "the guest with an offer stands in the scene")
	sheet.go_to(3)
	eq(sheet._index, 3)
	sheet.go_to(9)
	eq(sheet._index, NCantinaSeats.PAGES - 1)
	ok(not sheet._modal.visible)
	sheet.open_figure("bartender")
	ok(sheet._modal.visible)
	eq(sheet._modal_role.text, NConfig.text("characters.role_bartender"), "header shows name and role")
	ok(sheet._body.get_child_count() >= 2, "the bartender's relationship sits in his own dialog")
	sheet.close_figure()
	ok(not sheet._modal.visible)
	sheet.free()


func _button_texts(n: Node) -> Array:
	var out := []
	if n is Button:
		out.append(n.text)
	for ch in n.get_children():
		out.append_array(_button_texts(ch))
	return out


func test_hangar_ship_request_sits_on_the_empty_bay_card() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(44, 1, 3, 0, 2))
	NHangar.ensure_gift_drone(c)
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	var label := NConfig.text("colony.hangar_nexus_request_title")
	ok(not _button_texts(sheet._body).has(label), "the apron card has no request button")
	sheet.go_to(1)
	ok(_button_texts(sheet._card).has(label), "the empty bay card carries the request button")
	sheet.free()


func test_advisor_card_fills_the_screen() -> void:
	var sheet := NAdvisorSheet.new()
	sheet.setup(NColony.create(5))
	var card: Control = sheet._card
	ok(not (card.get_parent() is Container), "free to follow the finger")
	eq([card.anchor_top, card.anchor_bottom, card.anchor_right - card.anchor_left], [0.0, 1.0, 1.0])
	eq(sheet._area.size_flags_vertical, Control.SIZE_EXPAND_FILL, "takes all the free height")
	sheet.free()


## Rebuilding after the swipe made the page flash; paging must only move the strip of cards.
func test_advisor_paging_keeps_the_built_cards() -> void:
	var sheet := NAdvisorSheet.new()
	sheet.setup(NColony.create(5))
	var cards: Array = sheet._track.get_children()
	eq(cards.size(), NAdvisor.slots(sheet.colony).size(), "all cards built at once")
	sheet.go_to(1)
	eq(sheet._index, 1)
	eq(sheet._track.get_children(), cards, "no rebuild")
	eq(sheet._card, cards[1])
	sheet.free()


func test_advisor_card_lists_the_facts_once_and_shows_credits_as_a_chip() -> void:
	var c := NColony.create(5)
	c.credits = 5000
	NAdvisor.hire(c, "engineer")
	var sheet := NAdvisorSheet.new()
	sheet.setup(c)
	var text := " | ".join(_texts(sheet, []))
	for part in [NConfig.text("advisors.ui_card_requires"), NConfig.text("command_center.nav_label"), NConfig.text("advisors.ui_card_rank"), "Junior", "Senior", NConfig.text("advisors.ui_ticks"), NConfig.text("advisors.ui_card_unlocks"), "+1 AP", NConfig.text("advisors.ui_card_costs"), NConfig.text("advisors.ui_card_once"), NConfig.text("advisors.ui_card_per_sol"), "CR"]:
		ok(text.to_upper().contains(part.to_upper()), "missing %s in %s" % [part, text])
	ok(not text.contains(NConfig.text("advisors.ui_slots")), "no slot counter")
	ok(not text.contains(NConfig.text("advisors.effects_engineer")), "old effect line is gone")
	sheet.free()


func _advisor_sheet_with_engineer() -> NAdvisorSheet:
	var c := NColony.create(5)
	c.credits = 5000
	NAdvisor.hire(c, "engineer")
	var sheet := NAdvisorSheet.new()
	sheet.setup(c)
	return sheet


func test_advisor_hired_card_keeps_fire_button_in_a_drawer_that_can_slide() -> void:
	var sheet := _advisor_sheet_with_engineer()
	var drawer: Control = sheet._card.get_meta("drawer")
	ok(drawer.clip_contents, "the button slides in from below, clipped")
	ok(_texts(drawer, []).has(NConfig.text("advisors.dialog_fire")))
	ok(drawer.custom_minimum_size.y >= 64.0, "open when there is nothing to animate")
	sheet.free()


func test_advisor_button_confirms_in_place() -> void:
	var sheet := _advisor_sheet_with_engineer()
	var b := Button.new()
	b.text = "Einstellen"
	sheet._show_done(b, "advisors.ui_done_hired")
	var texts := _texts(b, [])
	ok(texts.has(NConfig.text("advisors.ui_done_hired")), "says what happened, got %s" % [texts])
	ok(texts.has(NIcon.glyph("check-lg")), "with a check mark")
	ok(not texts.has("Einstellen"), "old caption is gone")
	ok(b.get_meta("held", false), "stays pressed in, no release spring")
	b.free()
	sheet.free()


func test_advisor_info_types_in_without_moving_the_layout() -> void:
	var sheet := _advisor_sheet_with_engineer()
	var labels: Array = sheet._info_labels(sheet._card)
	ok(labels.size() > 6, "the facts of the card")
	sheet._hide_info(sheet._card)
	for l in labels:
		eq(l.visible_ratio, 0.0)
		eq(l.visible_characters_behavior, TextServer.VC_CHARS_AFTER_SHAPING)
	sheet.free()


func test_advisor_portrait_has_a_scanline() -> void:
	var sheet := _advisor_sheet_with_engineer()
	ok(sheet._card.has_meta("scan"), "scanline over the portrait")
	sheet.free()


func test_open_sheet_shows_the_new_sol_after_ending_it() -> void:
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_smoke_save.json"
	node._ready()
	node.colony = NColony.create(5)
	var sheet := NAdvisorSheet.new()
	sheet.setup(node.colony)
	node._current_sheet = sheet
	sheet._act("dismissed_this_tick", "advisors.hired")
	node.colony.credits = 1234
	node._do_end_sol()
	ok(_texts(sheet, []).has(str(node.colony.credits)), "credits chip is current")
	ok(not sheet._message.visible, "yesterday's message is gone")
	node._current_sheet = null
	sheet.free()
	DirAccess.remove_absolute(node.save_path)
	node.free()


func test_advisor_hired_card_shows_what_the_promotion_costs_and_brings() -> void:
	var sheet := _advisor_sheet_with_engineer()
	var texts := _texts(sheet._card, [])
	ok(texts.has("%d CR" % int(NConfig.game("advisor.promotion_costs.2"))), "promotion price, got %s" % [texts])
	ok(not texts.has("%d CR" % NAdvisor.hire_cost("engineer")), "the paid hire price is gone")
	ok(texts.has("%d CR" % NAdvisor.upkeep(2)), "upkeep as Senior")
	ok(texts.has("+%d AP" % NAdvisor.ap_per_rank(2)), "AP as Senior")
	ok(texts.has(NConfig.text("advisors.ui_card_cap", {"n": int(NConfig.game("advisor.cap_bonus_per_rank.2"))})), "the field cap is what Senior adds")
	ok(texts.has(NConfig.text("advisors.ui_promote")), "price is in the grid only")
	sheet.free()


func test_advisor_fire_button_rides_the_bottom_edge_of_its_drawer() -> void:
	var sheet := _advisor_sheet_with_engineer()
	var b: Control = sheet._card.get_meta("drawer").get_child(0)
	eq([b.anchor_top, b.anchor_bottom], [1.0, 1.0], "so it rises into the card as the drawer opens")
	sheet.free()


func _main_node() -> Control:
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_smoke_save.json"
	node._ready()
	node.colony = NColony.create(5)
	node._refresh()
	return node


func test_hint_bar_shows_the_hint_and_messages_take_turns() -> void:
	var node := _main_node()
	eq(node._hint.text, NConfig.text("colony.onboarding_hint_1"))
	ok(node._hint_panel.visible)
	node._say("Repariert.")
	node._refresh()
	eq(node._hint.text, "Repariert.", "a message is not overwritten by the hint")
	node._close_hint()
	eq(node._hint.text, NConfig.text("colony.onboarding_hint_1"), "closing the message brings the hint back")
	node._close_hint()
	ok("hint_1" in node.colony.hints_dismissed)
	ok(node._hint.text != NConfig.text("colony.onboarding_hint_1"))
	node.free()


func test_tapping_the_hint_opens_its_screen() -> void:
	var node := _main_node()
	node._follow_hint()
	ok(node._current_sheet is NAdvisorSheet)
	node.free()


func test_finished_milestone_building_explains_itself_once() -> void:
	var node := _main_node()
	node.colony.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
	node._refresh()
	node._refresh()
	var found := _texts(node, []).filter(func(t): return t == NConfig.text("colony.built_popup_sciencelab_title"))
	eq(found.size(), 1)
	node.free()


func test_run_start_shows_briefing_then_goals() -> void:
	var c := NColony.create(5)
	var v := NSolReportView.new()
	v.instant = true
	v.setup(NSolReport.intro(c))
	eq(v.screen, "briefing")
	var all := " ".join(_texts(v, []))
	ok(all.contains(c.colony_name), all)
	ok(all.contains(NConfig.text("colony.intro_nexus_where")))
	var done := [false]
	v.done.connect(func(): done[0] = true)
	v._next()
	eq(v.screen, "goals")
	all = " ".join(_texts(v, []))
	ok(all.contains(NConfig.text("colony.sol_report_screen2_title").to_upper()), all)
	ok(all.contains(NConfig.text("colony.intro_goals_where")))
	v._next()
	ok(done[0], "goals is the last screen")
	v.free()


func test_storm_warning_stays_up_and_closing_it_keeps_the_hint() -> void:
	var node := _main_node()
	node.colony.storm_warning_tick = node.colony.tick
	node.colony.buildings.append(NColony._new_row(NColony.BIO, 1, 1, -1, 0))  # a storm needs a target
	node._refresh()
	var lead: String = NConfig.text("colony.storm_front_title")
	ok(node._hint.text.begins_with(lead), node._hint.text)
	eq(node._flash, "", "not a passing message")
	node._close_hint()
	eq(node._hint.text, NConfig.text("colony.onboarding_hint_1"))
	ok(node.colony.hints_dismissed.is_empty(), "closing the storm dismisses no hint")
	node._refresh()
	eq(node._hint.text, NConfig.text("colony.onboarding_hint_1"), "closed for this Sol")
	node.free()


func _buttons(n: Node, out: Array) -> Array:
	if n is Button and not n.is_queued_for_deletion():
		out.append(n)
	for ch in n.get_children():
		_buttons(ch, out)
	return out


func _button(root: Node, label: String) -> Button:
	var hit := _buttons(root, []).filter(func(b): return b.text.begins_with(label))
	return hit[0] if not hit.is_empty() else null


func test_upgrade_button_carries_the_ap_bar_and_locks_when_it_cannot_be_used() -> void:
	var node := _main_node()
	node.colony.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs it
	node._selected = Vector2i.ZERO
	node._refresh()
	var b: Button = _button(node._panel_body, "Stufe 2 starten")
	ok(b is NApButton, "segmented button")
	eq(b.row["ap_for_levelup"], node.colony.levelup_threshold(node.colony.building(NColony.CC, 1)))
	eq(b.row["ap_cap"]["remaining"], node.colony.ap_cap_per_sol())
	ok(not b.disabled)
	node.colony.ap_left = 0
	node._refresh()
	b = _button(node._panel_body, "Stufe 2 starten")
	ok(b.disabled)
	ok(b.text.contains(NConfig.text("colony.reason_ap")), b.text)
	node.free()


func test_paid_buttons_say_why_they_are_locked() -> void:
	var node := _main_node()
	node.colony.ap_left = 0
	node._move_mode = true
	node._selected = Vector2i(99, 99)
	for k in node.colony.tiles:
		var t: Dictionary = node.colony.tiles[k]
		if t["is_explored"] and t["tile_type"].begins_with("regolith_"):
			node._selected = Vector2i(t["q"], t["r"])
	node._refresh()
	var b: Button = _button(node._panel_body, NConfig.text("colony.harvester_move_here"))
	ok(b != null and b.disabled, "no AP, no move")
	ok(b != null and b.text.contains(NConfig.text("colony.reason_ap")))
	node.free()


func test_knowledge_and_training_use_the_same_ap_button() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.ap_left = 4
	c.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
	c.buildings.append(NColony._new_row(44, 1, 1, -1, 2))
	var tree := NTechtreeSheet.new()
	tree.setup(c)
	var k := NKnowledge.CARTOGRAPHY
	var kb: Button = tree._invest_button(k)
	ok(kb is NApButton and kb.row["cap_at_start"], "knowledge shows its allowance from the start")
	kb.free()
	tree.free()
	var hangar := NHangarSheet.new()
	hangar.setup(c)
	hangar._tab = "training"
	hangar.rebuild()
	ok(_buttons(hangar, []).any(func(x): return x is NApButton), "training button has the bar")
	hangar.free()


func test_tapping_a_resource_opens_its_details() -> void:
	var node := _main_node()
	var tap := InputEventMouseButton.new()
	tap.button_index = MOUSE_BUTTON_LEFT
	node._rail_chips.get_children().filter(func(x): return x is PanelContainer and not x.is_queued_for_deletion())[0].gui_input.emit(tap)
	var title := NConfig.text("resources.popup_cr_title")
	ok(node._info != null and title in _texts(node._info, []), "credits popup")
	node._open_info("trust")
	ok(NConfig.text("resources.popup_trust_title") in _texts(node._info, []))
	node._close_info()
	ok(node._info == null)
	node.free()


func test_tile_panel_names_zone_terrain_and_position() -> void:
	var node := _main_node()
	var soon: String = node.colony.next_zone_keys().keys()[0]
	var t: Dictionary = node.colony.tiles[soon]
	node._selected = Vector2i(t["q"], t["r"])
	node._refresh()
	var all := " ".join(_texts(node._panel_body, []))
	ok(all.contains(NConfig.text("colony.zone_soon")), all)
	ok(all.contains("Ring %d" % t["ring"]))
	ok(all.contains(NConfig.text("colony.chip_unexplored" if not t["is_explored"] else "colony.chip_explored")) or not t["is_explored"], all)
	node.free()


func test_a_decoded_signal_announces_the_find() -> void:
	var node := _main_node()
	var t: Dictionary = node.colony.tile(1, 0)
	var far: Dictionary = node.colony.tiles.values().filter(func(x): return x["is_explored"] and x["tile_type"].begins_with("regolith_"))[0]
	far["event_type"] = "find_small"
	far["is_deep_scanned"] = false
	node.colony.ap_left = 4
	node._selected = Vector2i(far["q"], far["r"])
	node._refresh()
	ok(" ".join(_texts(node._panel_body, [])).contains(NConfig.text("colony.chip_signal")))
	node._do_deep_scan(far["q"], far["r"])
	var all := " ".join(_texts(node, []))
	ok(all.contains(NConfig.text("colony.discovery_title")), all)
	ok(all.contains(NConfig.text("colony.find_small_desc")))
	node.free()


func _panel_text(node: Control, q: int, r: int) -> String:
	node._selected = Vector2i(q, r)
	node._refresh()
	return " ".join(_texts(node._panel_body, []))


func test_building_panel_explains_cost_crew_and_unlocks() -> void:
	var node := _main_node()
	var all := _panel_text(node, 0, 1)  # housing level 1
	ok(all.contains(NConfig.text("buildings.housingComplex_desc")), all)
	ok(all.contains(NConfig.text("colony.levelup_cost_label")), all)
	ok(all.contains(NConfig.text("colony.levelup_cost_suffix")))
	ok(_button(node._panel_body, NConfig.text("colony.levelup_start", {"level": 2, "ap": node.colony.levelup_threshold(node.colony.building(NColony.HOUSING, 1))})) != null, "button names the next level")
	all = _panel_text(node, 0, 0)
	ok(all.contains(NConfig.text("techtree.detail_unlocks_next_level")), all)
	ok(all.contains(NConfig.text("techtree.building_sciencelab")), "CC 2 unlocks the lab")
	all = _panel_text(node, 1, 0)  # harvester
	ok(all.contains(NConfig.text("colony.tile_colonists")), all)
	ok(_button(node._panel_body, NConfig.text("colony.harvester_move")) != null)
	ok(all.contains(NConfig.text("colony.ap_per_tile", {"n": int(NConfig.game("harvester.relocate_ap_per_hex"))})), all)
	node.free()


func test_finished_level_is_announced_and_move_tip_shows_once() -> void:
	var node := _main_node()
	var row: Dictionary = node.colony.building(NColony.HOUSING, 1)
	node.colony.building(NColony.CC, 1)["level"] = 2
	row["ap_spend"] = node.colony.levelup_threshold(row) - 1
	node._do_invest(NColony.HOUSING, 1)
	ok(node._hint.text.begins_with(NConfig.text("colony.levelup_built")), node._hint.text)
	var far: Dictionary = node.colony.tiles.values().filter(func(x): return x["is_explored"] and x["tile_type"].begins_with("regolith_"))[0]
	node.colony.ap_left = 9
	node._do_move(far["q"], far["r"])
	ok(node._hint.text.contains(NConfig.text("colony.onboarding_trigger_harvester_move")), node._hint.text)
	ok("tip_harvester_move" in node.colony.hints_dismissed)
	node.free()


func test_build_list_names_open_sites_and_the_focus() -> void:
	var node := _main_node()
	node.colony.building(NColony.CC, 1)["level"] = 2
	node.colony.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))
	node._selected = Vector2i(-1, 1)
	node._open_sheet()
	var all := " ".join(_texts(node._sheet, []))
	ok(all.contains(NConfig.text("colony.inprogress_label")), all)
	ok(all.contains(NConfig.text("colony.focus_building_sciencelab")), all)
	node.free()


func test_full_colony_warns_over_the_map() -> void:
	var node := _main_node()
	ok(not node._supply_banner.visible)
	node.colony.building(NColony.HOUSING, 1)["level"] = 0
	for i in 4:
		node.colony.buildings.append(NColony._new_row(NColony.BIO, 2 + i, 1, -2, i))
	node._refresh()
	ok(node._supply_banner.visible)
	node.free()


func test_command_center_explains_rate_delivery_and_risks() -> void:
	var c := NColony.create(5)
	c.run_status = "active"
	c.run_phase = 2
	c.tick = 20
	c.phase2_start = 0
	c.objectives = [{"key": "task_nexus_repayment", "target": 3, "current": 0, "done_at": -1}, {"key": "task_nexus_delivery", "target": 2, "current": 0, "done_at": -1}]
	c.credits = 1000
	for key in ["engineer", "scientist"]:  # upkeep above the Nexus subsidy
		c.advisors.append({"key": key, "rank": 3, "active_ticks": 0})
	c.resources[NColony.REGOLITH] = 500
	c.resources[NColony.COMPOUNDS] = 50
	c.resources[NColony.ORGANIKA] = 41
	var st := NRun.repayment_status(c)
	eq([st["interval"], st["loan_part"], st["upkeep_risk"]], [8, 1000, true])
	ok(NRun.delivery_status(c)["hunger_risk"])
	var sheet := NRunSheet.new()
	sheet.setup(c)
	var all := " ".join(_texts(sheet, []))
	for key in ["nexus_repayment_purpose_loan", "nexus_repayment_upkeep_warning", "nexus_delivery_hunger_warning"]:
		ok(all.contains(NConfig.text("colony." + key)), key)
	ok(all.contains(NConfig.text("colony.nexus_repayment_progress", {"done": 0, "target": 3})), all)
	ok(_button(sheet, NConfig.text("colony.nexus_delivery_confirm")) != null)
	sheet.free()


func test_mission_card_says_wear_and_why_it_cannot_start() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.ap_left = 0
	c.buildings.append(NColony._new_row(44, 1, 1, -1, 2))
	NHangar.ensure_gift_drone(c)
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	sheet._open_bay = 0
	sheet.rebuild()
	var all := " ".join(_texts(sheet, []))
	ok(all.contains(NConfig.text("missions.wear_line").split(":wear")[0]), all)
	ok(all.contains(NConfig.text("colony.reason_ap")), all)
	var starts := _buttons(sheet, []).filter(func(b): return b.text.contains("%"))
	ok(not starts.is_empty() and starts.all(func(b): return b.disabled), "no AP, no start")
	c.ships[0]["sp"] = 0.1
	sheet.rebuild()
	ok(" ".join(_texts(sheet, [])).contains("reicht nicht für Verschleiß"))
	sheet.free()


func test_cantina_warns_about_wasted_and_capped_conversation_ap() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 1, -1, 2))
	var sheet := NCantinaSheet.new()
	sheet.setup(c)
	var conv := {"talked_today": false, "to_next_level": 1, "cap": {}, "options": [{"key": "a", "name": "A", "ap": 2, "wasted": 1, "capped": false, "available": true, "locked_line": ""}]}
	var rel := {"key": "bartender", "level": 0, "present": true, "ap_spend": 3, "ap_for_levelup": 4, "conversation": conv}
	var card := sheet._relation_card(rel)
	ok(" ".join(_texts(card, [])).contains(NConfig.text("pathdepth.conversation_wasted_hint", {"n": 1})))
	card.free()
	conv["options"][0].merge({"capped": true, "wasted": 0}, true)
	card = sheet._relation_card(rel)
	ok(" ".join(_texts(card, [])).contains(NConfig.text("pathdepth.ui_conversation_cap_tooltip")))
	card.free()
	sheet._body.get_parent()
	sheet._relationships_block()
	ok(" ".join(_texts(sheet, [])).contains(NConfig.text("pathdepth.ui_relationship_met_only")))
	sheet.free()


func test_techtree_building_links_back_to_the_colony() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	var tree := NTechtreeSheet.new()
	tree.setup(c)
	var got := []
	tree.open_tile.connect(func(q, r): got.append([q, r]))
	tree.open_build.connect(func(): got.append("build"))
	tree._selected = "building-%d" % NColony.HOUSING
	tree.rebuild()
	var tile := _button(tree, NConfig.text("techtree.detail_instance_tile_link"))
	var build := _button(tree, NConfig.text("techtree.detail_colony_link"))
	ok(tile != null and build != null, "both links")
	if tile != null and build != null:
		tile.pressed.emit()
		build.pressed.emit()
		eq(got, [[0, 1], "build"])
	tree.free()


func test_open_advisor_path_says_how_to_unlock_it() -> void:
	var c := NColony.create(5)
	c.building(NColony.CC, 1)["level"] = 2
	var sheet := NAdvisorSheet.new()
	sheet.setup(c)
	ok(" ".join(_texts(sheet, [])).contains(NConfig.text("advisors.ui_path_guidance")))
	sheet.free()


func test_onboarding_hints_can_be_switched_off_for_good() -> void:
	var node := _main_node()
	node._set_hints(false)
	ok(not node._hint_panel.visible, node._hint.text)
	node._new_game()
	ok(node.colony.hints_off, "stays off in the next run")
	ok(NColony.from_dict(JSON.parse_string(JSON.stringify(node.colony.to_dict()))).hints_off)
	node._set_hints(true)
	ok(node._hint_panel.visible)
	node._show_lobby()
	var boxes := _buttons(node._lobby, []).filter(func(b): return b is CheckButton and b.text == NConfig.text("settings.onboarding_label"))
	eq(boxes.size(), 1)
	node.free()


func test_android_back_closes_what_is_open_before_leaving() -> void:
	var node := _main_node()
	node._open_info("regolith")
	node._on_tile_tapped(0, 0)
	node._open_info("regolith")
	ok(node._go_back())
	eq(node._info, null)
	ok(node._go_back(), "tile panel")
	ok(not node._panel.visible)
	node._open_sheet()
	ok(node._go_back(), "build sheet")
	eq(node._sheet, null)
	ok(not node._go_back(), "nothing left, the app may close")
	node.free()


func test_leaving_the_map_ends_the_move_mode() -> void:
	var node := _main_node()
	node._move_mode = true
	node._present(Control.new(), "lab")
	ok(not node._move_mode)
	node.free()
