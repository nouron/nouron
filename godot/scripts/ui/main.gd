# Colony main screen: header (wordmark, AP ring, Sol), resource rail over the hex map, tile panel
# with actions, build menu sheet, "Sol beenden". Port of frontend/src/routes/(game)/colony.
# Texts come from lang/de via NConfig.text(); tile-type labels are inline for now.
extends Control

const TILE_LABELS := {
	"terrain_empty": "Freies Feld", "terrain_hazard": "Gefahrenzone", "terrain_impassable": "Unpassierbar",
	"regolith_poor": "Regolith (karg)", "regolith_normal": "Regolith (normal)", "regolith_rich": "Regolith (reich)",
}
const ERROR_KEYS := {
	"no_ap": "colony.error_ap_limit", "not_enough_resources": "colony.error_insufficient_resources",
	"max_instances": "colony.error_building_already_placed", "max_level": "colony.error_max_level_reached",
	"unknown_building": "colony.error_building_not_found", "locked": "colony.error_building_not_found",
	"building_not_found": "colony.error_building_not_found", "instance_not_found": "colony.error_instance_not_found",
}

var save_path := "user://savegame.json"
var colony: NColony
var _map: NHexMap
var _root_box: Control
var _ap_ring: NApRing
var _sol_label: Label
var _hint: Label
var _rail: VBoxContainer
var _panel_body: VBoxContainer
var _sheet: Control
var _chip_prev := {}
var _nav_sub: HBoxContainer
var _nav_cantina: Button
var _nav_hangar: Button
var _selected := Vector2i(999, 999)
var _move_mode := false
var _confirm: ConfirmationDialog
var _ld_confirm: ConfirmationDialog
var _ld_target := Vector2i.ZERO  # building_id, instance_id of the pending Rückbau


func _ready() -> void:
	NCodex.persist = true
	theme = NTheme.build()
	NFx.hook_buttons(self)
	colony = _load_or_new()
	_build_ui()
	_refresh()


# ── layout ────────────────────────────────────────────────────────────────────

func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.color = NTheme.BG
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var root := VBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)
	_root_box = root
	if is_inside_tree():  # the smoke test builds the UI outside the tree
		_apply_safe_area()
		get_viewport().size_changed.connect(_apply_safe_area)

	# header: serif wordmark, Sol box with the red skip button (Sol beenden), AP ring
	var header := PanelContainer.new()
	header.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(18, 10, 18, 10)))
	root.add_child(header)
	var hrow := HBoxContainer.new()
	hrow.add_theme_constant_override("separation", 14)
	header.add_child(hrow)
	var brand := Label.new()
	brand.text = "NOURON"
	brand.add_theme_font_override("font", NTheme.display_font(5))
	brand.add_theme_font_size_override("font_size", 28)
	brand.add_theme_color_override("font_color", NTheme.ACCENT)
	hrow.add_child(brand)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hrow.add_child(spacer)
	var solbox := PanelContainer.new()
	solbox.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER_STRONG, 2, 12, Vector4(14, 4, 6, 4)))
	hrow.add_child(solbox)
	var srow := HBoxContainer.new()
	srow.add_theme_constant_override("separation", 10)
	solbox.add_child(srow)
	_sol_label = Label.new()
	_sol_label.add_theme_font_override("font", NTheme.display_font(2))
	_sol_label.add_theme_font_size_override("font_size", 26)
	srow.add_child(_sol_label)
	var skip := Button.new()
	skip.theme_type_variation = "Primary"
	skip.text = "»"
	skip.tooltip_text = "Sol beenden"
	skip.custom_minimum_size = Vector2(64, 56)
	skip.add_theme_font_size_override("font_size", 30)
	skip.pressed.connect(_on_end_sol)
	srow.add_child(skip)
	_ap_ring = NApRing.new()
	_ap_ring.custom_minimum_size = Vector2(72, 72)
	hrow.add_child(_ap_ring)
	var reset := Button.new()
	reset.text = "Neu"
	reset.add_theme_font_size_override("font_size", 18)
	reset.pressed.connect(func(): _confirm.popup_centered())
	hrow.add_child(reset)

	# hint bar
	var hint_panel := PanelContainer.new()
	hint_panel.add_theme_stylebox_override("panel", NTheme.box(NTheme.ACCENT_WASH, Color.TRANSPARENT, 0, 0, Vector4(18, 8, 18, 8)))
	root.add_child(hint_panel)
	_hint = Label.new()
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_hint.add_theme_font_size_override("font_size", 20)
	hint_panel.add_child(_hint)
	hint_panel.visible = false

	# map + rail overlay
	var map_wrap := Control.new()
	map_wrap.size_flags_vertical = Control.SIZE_EXPAND_FILL
	map_wrap.custom_minimum_size = Vector2(0, 500)
	map_wrap.clip_contents = true
	root.add_child(map_wrap)
	var ground := TextureRect.new()
	ground.texture = load("res://assets/img/tiles/ground_background.webp")
	ground.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	ground.stretch_mode = TextureRect.STRETCH_SCALE
	ground.modulate = Color(1, 1, 1, 0.35)
	ground.set_anchors_preset(Control.PRESET_FULL_RECT)
	map_wrap.add_child(ground)
	_map = NHexMap.new()
	_map.set_anchors_preset(Control.PRESET_FULL_RECT)
	_map.tile_tapped.connect(_on_tile_tapped)
	map_wrap.add_child(_map)
	_rail = VBoxContainer.new()
	_rail.position = Vector2(10, 10)
	_rail.add_theme_constant_override("separation", 6)
	_rail.mouse_filter = Control.MOUSE_FILTER_IGNORE
	map_wrap.add_child(_rail)

	# tile panel
	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(0, 440)
	root.add_child(panel)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	panel.add_child(scroll)
	_panel_body = VBoxContainer.new()
	_panel_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_panel_body.add_theme_constant_override("separation", 8)
	scroll.add_child(_panel_body)

	# bottom navigation (Kolonie, Labor = Techtree; the rest follows with its screens)
	_nav_sub = HBoxContainer.new()
	_nav_sub.visible = false
	_nav_sub.add_theme_constant_override("separation", 0)
	for item in [["nav_map", _toggle_nav_sub], ["nav_advisors", _open_advisors], ["sol_report_screen2_title", _open_run]]:
		var sb := Button.new()
		sb.text = NConfig.text("colony." + item[0])
		sb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		sb.custom_minimum_size = Vector2(0, 64)
		sb.add_theme_font_size_override("font_size", 19)
		sb.pressed.connect(item[1])
		_nav_sub.add_child(sb)
	root.add_child(_nav_sub)
	var nav := PanelContainer.new()
	nav.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(0, 0, 0, 0)))
	root.add_child(nav)
	var nrow := HBoxContainer.new()
	nrow.add_theme_constant_override("separation", 0)
	nav.add_child(nrow)
	for item in [["nav_colony", "Kolonie", true], ["nav_techtree", "Labor", true], ["nav_cantina", "Cantina", true], ["nav_hangar", "Hangar", true], ["nav_group_archive", "Datenarchiv", true]]:
		nrow.add_child(_nav_button(item[0], item[1], item[2]))

	_confirm = ConfirmationDialog.new()
	_confirm.dialog_text = "Neues Spiel starten? Der Spielstand geht verloren."
	_confirm.confirmed.connect(_new_game)
	add_child(_confirm)
	_ld_confirm = ConfirmationDialog.new()
	_ld_confirm.dialog_autowrap = true
	_ld_confirm.min_size = Vector2i(620, 0)
	_ld_confirm.cancel_button_text = NConfig.text("colony.cancel")
	_ld_confirm.confirmed.connect(_do_leveldown)
	add_child(_ld_confirm)


## Keeps the content out of notch / status bar / gesture bar (the background still fills the screen).
func _apply_safe_area() -> void:
	var win := DisplayServer.window_get_size()
	var scale := float(win.x) / maxf(1.0, get_viewport_rect().size.x)
	var v := NSafeArea.insets(DisplayServer.get_display_safe_area(), DisplayServer.screen_get_size(), scale)
	_root_box.offset_left = v.x
	_root_box.offset_top = v.y
	_root_box.offset_right = -v.z
	_root_box.offset_bottom = -v.w


func _toggle_nav_sub() -> void:
	_nav_sub.visible = not _nav_sub.visible


func _nav_button(key: String, fallback: String, enabled: bool) -> Button:
	var b := Button.new()
	b.text = NConfig.text("colony." + key) if key != "" else fallback
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, 76)
	b.add_theme_font_size_override("font_size", 19)
	b.disabled = not enabled
	var flat := StyleBoxFlat.new()
	flat.bg_color = NTheme.ACCENT_WASH if b.text == NConfig.text("colony.nav_colony") else Color.TRANSPARENT
	flat.border_width_top = 5
	flat.border_color = NTheme.ACCENT if b.text == NConfig.text("colony.nav_colony") else Color.TRANSPARENT
	for st in ["normal", "hover", "pressed", "disabled", "focus"]:
		b.add_theme_stylebox_override(st, flat)
	b.add_theme_color_override("font_disabled_color", NTheme.LOCKED_FG)
	if key == "nav_techtree":
		b.pressed.connect(_open_techtree)
	elif key == "nav_colony":
		b.pressed.connect(_toggle_nav_sub)
	elif key == "nav_hangar":
		_nav_hangar = b
		b.pressed.connect(_open_hangar)
	elif key == "nav_group_archive":
		b.pressed.connect(_open_archive)
	elif key == "nav_cantina":
		_nav_cantina = b
		b.pressed.connect(_open_cantina)
	return b


func _open_cantina() -> void:
	var sheet := NCantinaSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(func(): sheet.queue_free())
	add_child(sheet)
	NFx.fade_in(sheet)


func _open_archive() -> void:
	var sheet := NArchiveSheet.new()
	sheet.setup(colony)
	sheet.closed.connect(func(): sheet.queue_free())
	add_child(sheet)
	NFx.fade_in(sheet)


func _open_hangar() -> void:
	var sheet := NHangarSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(func(): sheet.queue_free())
	add_child(sheet)
	NFx.fade_in(sheet)


func _open_run() -> void:
	var sheet := NRunSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(func(): sheet.queue_free())
	sheet.new_run.connect(func():
		sheet.queue_free()
		_new_game())
	add_child(sheet)
	NFx.fade_in(sheet)


func _open_advisors() -> void:
	var sheet := NAdvisorSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(func(): sheet.queue_free())
	add_child(sheet)
	NFx.fade_in(sheet)


func _open_techtree() -> void:
	var sheet := NTechtreeSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(func(): sheet.queue_free())
	add_child(sheet)
	NFx.fade_in(sheet)


# ── view refresh ──────────────────────────────────────────────────────────────

func _refresh() -> void:
	_map.set_colony(colony)
	_map.selected = _selected
	_map.targets = _compute_targets()
	_sol_label.text = "SOL %d" % colony.tick
	_ap_ring.set_values(colony.ap_left, colony.ap_total())
	_rebuild_rail()
	_rebuild_panel()
	_nav_cantina.disabled = colony.level_of(NBar.BAR) < 1
	_nav_cantina.tooltip_text = NConfig.text("colony.nav_cantina_locked") if _nav_cantina.disabled else ""
	_nav_hangar.disabled = colony.level_of(NHangar.HANGAR) < 1
	var storm := NEncounter.outlook(colony)
	if not storm.is_empty() and _hint.text == "":
		_say(_storm_lead(storm), true)
	_map.queue_redraw()


func _compute_targets() -> Dictionary:
	var out := {}
	if not _move_mode:
		return out
	for k in colony.tiles:
		var t: Dictionary = colony.tiles[k]
		if t["is_explored"] and t["tile_type"].begins_with("regolith_") and colony.building_at(t["q"], t["r"]).is_empty():
			out[k] = NHexMap.HARVESTER_TARGET
	return out


func _rebuild_rail() -> void:
	for ch in _rail.get_children():
		ch.queue_free()
	var ov := colony.colonists_overview()
	_rail.add_child(_chip("res_credits", str(colony.credits), NConfig.text("resources.res_credits"), NTheme.RES_CREDITS_BG))
	_rail.add_child(_chip("res_regolith", str(colony.resources[3]), NConfig.text("resources.res_regolith"), NTheme.RES_REGOLITH_BG))
	_rail.add_child(_chip("res_compounds", str(colony.resources[4]), NConfig.text("resources.res_werkstoffe"), NTheme.RES_COMPOUNDS_BG))
	_rail.add_child(_chip("res_organics", str(colony.resources[5]), NConfig.text("resources.res_organika"), NTheme.RES_ORGANICS_BG))
	_rail.add_child(_chip("res_colonists", "%d/%d" % [ov["employed"], ov["colonists"]], NConfig.text("resources.res_supply"), NTheme.RES_SUPPLY_BG))
	_rail.add_child(_chip("res_trust", NTrust.chip_text(colony), "%s (%+d AP)" % [NConfig.text("resources.res_trust"), NTrust.ap_bonus(colony.trust)], NTheme.RES_TRUST_BG))


func _chip(icon: String, value: String, tip: String, bg: Color) -> Control:
	var pc := PanelContainer.new()
	pc.tooltip_text = tip
	pc.add_theme_stylebox_override("panel", NTheme.bevel(Color(bg, 0.92), Color(0, 0, 0, 0.08), 1, 10, Vector4(8, 4, 16, 4)))
	pc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if _chip_prev.get(icon, value) != value:
		NFx.flash.call_deferred(pc)
	_chip_prev[icon] = value
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	pc.add_child(row)
	var tr := TextureRect.new()
	tr.texture = load("res://assets/img/icons/%s.webp" % icon)
	tr.custom_minimum_size = Vector2(30, 30)
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(tr)
	var l := Label.new()
	l.text = value
	l.add_theme_font_size_override("font_size", 24)
	row.add_child(l)
	return pc


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


func _action_button(text: String, ap: int, primary: bool, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text + (("   %d AP" % ap) if ap > 0 else "")
	b.custom_minimum_size = Vector2(0, 68)
	if primary:
		b.theme_type_variation = "Primary"
	b.pressed.connect(cb)
	return b


func _tile_title(t: Dictionary) -> String:
	if not t["is_explored"]:
		return NConfig.text("colony.tile_unknown")
	var tt: String = t["tile_type"]
	if tt.begins_with("regolith_"):
		return TILE_LABELS[NHexMap.REGOLITH_BY_YIELD[NMapGen.combo_tiers(tt).x]]
	return TILE_LABELS.get(tt, tt)


func _rebuild_panel() -> void:
	for ch in _panel_body.get_children():
		ch.queue_free()
	if _move_mode:
		_panel_body.add_child(_label(NConfig.text("colony.harvester_move"), 28))
		_panel_body.add_child(_label("Freies, erkundetes Regolith-Feld wählen (hellblau markiert). Die Verlegung kostet AP je Feld Distanz; der Harvester produziert erst im nächsten Sol wieder.", 20, NTheme.TEXT_2))
		_panel_body.add_child(_action_button(NConfig.text("colony.cancel"), 0, false, func(): _move_mode = false; _refresh()))
		if _selected.x != 999:
			_add_move_target_action()
		return
	var t := colony.tile(_selected.x, _selected.y)
	if t.is_empty():
		_panel_body.add_child(_label(NConfig.text("colony.tile_info"), 28))
		_panel_body.add_child(_label("Feld auf der Karte antippen.", 22, NTheme.TEXT_2))
		return
	var b := colony.building_at(_selected.x, _selected.y)
	if b.is_empty() and _selected == Vector2i.ZERO:
		b = colony.building(NColony.CC, 1)
	if not b.is_empty():
		_building_panel(t, b)
	else:
		_tile_panel(t)


func _tile_panel(t: Dictionary) -> void:
	_panel_body.add_child(_label(_tile_title(t), 28))
	var sub := "Ring %d" % t["ring"]
	if t["is_colony_zone"]:
		sub += "  ·  Koloniezone"
	_panel_body.add_child(_label(sub, 20, NTheme.TEXT_2))
	if t["is_explored"] and t["resource_max"] > 0:
		_panel_body.add_child(_label("Vorkommen: %d / %d Regolith" % [t["resource_amount"], t["resource_max"]], 22))
	if not t["is_explored"]:
		var cost := colony.explore_cost(t["q"], t["r"])
		_panel_body.add_child(_action_button(NConfig.text("colony.explore"), cost, false, func(): _do(colony.explore(t["q"], t["r"]), "Erkundet.")))
	if t["is_explored"] and str(t.get("event_type", "")) != "":
		_find_block(t)
	if t["is_colony_zone"] and t["tile_type"].begins_with("terrain_") and t["tile_type"] != "terrain_impassable":
		_panel_body.add_child(_action_button(NConfig.text("colony.build"), 1, true, _open_sheet))
	elif t["tile_type"] == "terrain_hazard" and t["is_explored"]:
		_panel_body.add_child(_label(NConfig.text("colony.hint_hazard"), 20, NTheme.TEXT_2))


func _find_block(t: Dictionary) -> void:
	var q: int = t["q"]
	var r: int = t["r"]
	var a := colony.find_action(q, r)
	if a["reason"] == "unscanned":
		_panel_body.add_child(_label(NConfig.text("colony.find_reason_unscanned"), 20, NTheme.TEXT_2))
		_panel_body.add_child(_action_button(NConfig.text("colony.deep_scan"), colony.scan_cost(), false, func(): _do(colony.deep_scan(q, r), "")))
		return
	_panel_body.add_child(_label(NConfig.text("colony." + t["event_type"]), 22))
	match a["reason"]:
		"false":
			_panel_body.add_child(_label(NConfig.text("colony.find_reason_false"), 20, NTheme.TEXT_2))
		"in_flight":
			_panel_body.add_child(_label(NConfig.text("colony.find_reason_in_flight", {"sol": a["return_sol"]}), 20, NTheme.TEXT_2))
		"self":
			var ap := int(NConfig.game("finds.types." + t["event_type"] + ".ap", 1))
			_panel_body.add_child(_label(NConfig.text("colony.find_reason_self"), 20, NTheme.TEXT_2))
			_panel_body.add_child(_action_button(NConfig.text("colony.find_salvage"), ap, true, func(): _do(colony.salvage_find(q, r), NConfig.text("colony.find_salvaged", {"rg": int(NConfig.game("finds.types." + t["event_type"] + ".rg", 0))}))))
		_:
			_panel_body.add_child(_label(NConfig.text("colony.onboarding_hint_find_flight"), 20, NTheme.TEXT_2))


func _building_panel(t: Dictionary, b: Dictionary) -> void:
	var id: int = b["building_id"]
	var key := NConfig.building_key(id)
	_panel_body.add_child(_label(NConfig.text("techtree.building_" + key), 28))
	var cfg := NConfig.building(id)
	var max_level: Variant = cfg.get("max_level", null)
	var level: int = b["level"]
	var info := "Stufe %d" % level
	if max_level != null:
		info += " / %d" % int(max_level)
	info += "   ·   Zustand %d / %d" % [int(round(b["status"])), int(cfg.get("max_status_points", 20))]
	_panel_body.add_child(_label(info, 22))
	if colony.in_transit(b):
		_panel_body.add_child(_label(NConfig.text("colony.harvester_in_transit"), 20, NTheme.TEXT_2))
	_storm_block(b)
	var maxed: bool = max_level != null and level >= int(max_level)
	if not maxed:
		var need := colony.levelup_threshold(b)
		_panel_body.add_child(_label("Bau/Ausbau: %d / %d AP" % [b["ap_spend"], need], 22))
		var cap_left := colony.ap_cap_remaining(b)
		if cap_left == 0:
			_panel_body.add_child(_label(NConfig.text("colony.error_building_ap_cap", {"cap": colony.ap_cap_per_sol()}), 20, NTheme.TEXT_2))
		var due := colony.cycle_regolith_due(b)
		var label := NConfig.text("colony.build") if level == 0 else "Ausbauen"
		if due > 0:
			label += "  (%d Regolith)" % due
		_panel_body.add_child(_action_button(label, 1, true, func(): _do(colony.invest(id, b["instance_id"]), "AP investiert.")))
	if level > 0:
		var step := colony.repair_step(id, b["status"])
		var full: bool = float(b["status"]) >= float(cfg.get("max_status_points", 20))
		var rep_label := NConfig.text("colony.repair") + "  +%d" % int(ceil(step["sp"]))
		if int(step["rg"]) > 0:
			rep_label += "  (%d Regolith)" % int(step["rg"])
		var rep := _action_button(rep_label, 1, false, func(): _do(colony.repair(id, b["instance_id"]), "Repariert."))
		if full:
			rep.text = NConfig.text("colony.repair")
			rep.disabled = true
			rep.tooltip_text = NConfig.text("colony.repair_full_tooltip")
		_panel_body.add_child(rep)
	if id == NColony.HARVESTER and level > 0 and not colony.in_transit(b):
		_panel_body.add_child(_action_button(NConfig.text("colony.harvester_move"), 0, false, func(): _move_mode = true; _refresh()))
	if colony.leveldown_blocker(id, b["instance_id"]) == "":
		var ld_label := NConfig.text("colony.leveldown_cancel_construction") if level == 0 else NConfig.text("colony.leveldown")
		_panel_body.add_child(_action_button(ld_label, 0, false, func(): _ask_leveldown(id, b["instance_id"])))


## Storm front: warning line and the Sichern button for this building (not the Harvester).
func _storm_block(b: Dictionary) -> void:
	var o := NEncounter.outlook(colony)
	if o.is_empty() or int(b["building_id"]) == NColony.HARVESTER or int(b["level"]) <= 0:
		return
	var id: int = b["building_id"]
	var inst: int = b["instance_id"]
	if NEncounter.is_secured(colony, id, inst):
		_panel_body.add_child(_label("✓ " + NConfig.text("colony.storm_front_secured"), 22, NTheme.SUCCESS))
	else:
		_panel_body.add_child(_label(NConfig.text("colony.storm_front_cap", {"left": o["cap_left"]}), 20, NTheme.TEXT_2))
		_panel_body.add_child(_action_button(NConfig.text("colony.storm_front_secure"), int(o["secure_cost"]), true, func(): _do(colony.secure_building(id, inst), NConfig.text("techtree.building_" + NConfig.building_key(id)) + " " + NConfig.text("colony.storm_front_secured") + ".")))


func _storm_lead(o: Dictionary) -> String:
	var key := "colony.storm_front_lead_one" if int(o["sols_left"]) <= 1 else "colony.storm_front_lead"
	return NConfig.text("colony.storm_front_title") + ": " + NConfig.text(key, {"sols": o["sols_left"]})


## Report lines for the Sol that just ended (SolReportService, storm part).
func _sol_event_text() -> String:
	var out := ""
	for e in colony.sol_events:
		match e["type"]:
			"storm_warning":
				out += "\n" + NConfig.text("colony.encounter_notice_storm_warning")
			"storm_resolved":
				var n: Dictionary = e["counts"]
				out += "\n" + NConfig.text("colony.encounter_notice_storm_resolved", {"abgewehrt": n["abgewehrt"], "beschaedigt": n["beschaedigt"], "kritisch": n["kritisch"]})
			"instability":
				out += "\n" + NConfig.text("colony.sol_report_event_instability") + ": " + NConfig.text("colony.sol_report_instability_detail", {"sols": e["sols_since"]})
			"plague":
				var detail := NConfig.text("colony.sol_report_plague_detail_hunger", {"streak": e["streak"]}) if e["reason"] == "hunger" else NConfig.text("colony.sol_report_plague_detail_trust", {"trust": NConfig.text("trust.band_" + e["trust_band"])})
				out += "\nKrankheitswelle: " + detail
	return out


# ── Rückbau dialog ────────────────────────────────────────────────────────────

func _ask_leveldown(id: int, instance_id: int) -> void:
	var p := colony.leveldown_preview(id, instance_id)
	if p.is_empty():
		return
	var site: bool = p["construction_cancelled"]
	var lines: Array[String] = []
	if site:
		lines.append(NConfig.text("colony.leveldown_construction_cancelled"))
	else:
		lines.append(NConfig.text("colony.leveldown_new_level", {"from": p["current_level"], "to": p["new_level"]}))
		if p["tile_released"]:
			lines.append(NConfig.text("colony.leveldown_tile_released"))
	if int(p["ap_forfeited"]) > 0 and not site:
		lines.append(NConfig.text("colony.leveldown_ap_forfeited", {"ap": p["ap_forfeited"]}))
	if int(p["freed_workplaces"]) > 0:
		lines.append(NConfig.text("colony.leveldown_freed_workplaces", {"count": p["freed_workplaces"]}))
	if int(p["colonists_lost"]) > 0:
		lines.append(NConfig.text("colony.leveldown_colonists_lost", {"count": p["colonists_lost"]}))
	if int(p["unfilled_after"]) > 0:
		lines.append(NConfig.text("colony.leveldown_unfilled", {"count": p["unfilled_after"]}))
	lines.append("")
	lines.append(NConfig.text("colony.leveldown_no_refund"))
	_ld_confirm.title = NConfig.text("colony.leveldown_cancel_construction" if site else "colony.leveldown_title")
	_ld_confirm.ok_button_text = NConfig.text("colony.leveldown_confirm_cancel_construction" if site else "colony.leveldown_confirm")
	_ld_confirm.dialog_text = "\n".join(lines)
	_ld_target = Vector2i(id, instance_id)
	if is_inside_tree():
		_ld_confirm.popup_centered()


func _do_leveldown() -> void:
	var was_site: bool = colony.building(_ld_target.x, _ld_target.y).get("level", 1) == 0
	var blocker := colony.leveldown(_ld_target.x, _ld_target.y)
	_do(blocker, NConfig.text("colony.leveldown_cancelled_done" if was_site else "colony.leveldown_done"))


func _add_move_target_action() -> void:
	var q := _selected.x
	var r := _selected.y
	var blocker := colony.move_blocker(q, r)
	var t := colony.tile(q, r)
	if t.is_empty():
		return
	_panel_body.add_child(_label(_tile_title(t), 24))
	if blocker == "" or blocker == "no_ap":
		_panel_body.add_child(_action_button("Harvester hierher", colony.move_cost(q, r), true, func(): _do_move(q, r)))
	else:
		_panel_body.add_child(_label(_error_text(blocker), 20, NTheme.DANGER))


# ── build sheet ───────────────────────────────────────────────────────────────

func _open_sheet() -> void:
	if _sheet != null:
		_sheet.queue_free()
	var q := _selected.x
	var r := _selected.y
	_sheet = Control.new()
	_sheet.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_sheet)
	NFx.fade_in(_sheet)
	var scrim := ColorRect.new()
	scrim.color = Color(0.055, 0.055, 0.1, 0.55)
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	scrim.gui_input.connect(func(e): if e is InputEventMouseButton and not e.pressed: _close_sheet())
	_sheet.add_child(scrim)
	var panel := PanelContainer.new()
	panel.anchor_left = 0.0
	panel.anchor_right = 1.0
	panel.anchor_top = 0.18
	panel.anchor_bottom = 1.0
	_sheet.add_child(panel)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	panel.add_child(vb)
	var title_row := HBoxContainer.new()
	vb.add_child(title_row)
	var title := _label(NConfig.text("colony.build_mode_title"), 30)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_row.add_child(title)
	var close := Button.new()
	close.text = "Schließen"
	close.pressed.connect(_close_sheet)
	title_row.add_child(close)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vb.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 10)
	scroll.add_child(list)
	for id in NConfig.building_ids():
		if id == NColony.CC or colony.place_blocker(id, q, r) == "max_instances":
			continue  # the build menu only lists what can still be erected
		list.add_child(_sheet_row(id, q, r))


func _sheet_row(id: int, q: int, r: int) -> Control:
	var key := NConfig.building_key(id)
	var cfg := NConfig.building(id)
	var ref := NConfig.ref_building(id)
	var blocker := colony.place_blocker(id, q, r)
	var hard_locked := blocker in ["locked", "max_instances"]
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.box(NTheme.LOCKED if hard_locked else NTheme.SURFACE, NTheme.BORDER, 1, 4, Vector4(12, 10, 12, 10)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	pc.add_child(row)
	var slug := "cantina" if key == "bar" else NHexMap._kebab(key)
	var img := TextureRect.new()
	img.texture = load("res://assets/img/buildings/%s.webp" % slug)
	img.custom_minimum_size = Vector2(84, 84)
	img.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	img.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	if hard_locked:
		img.modulate = Color(1, 1, 1, 0.5)
	row.add_child(img)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	col.add_child(_label(NConfig.text("techtree.building_" + key), 24))
	var parts: Array[String] = []
	var cost := NBuildingCost.placement_cost(id)
	for rid in cost:
		parts.append("%d %s" % [cost[rid], NConfig.text("resources.res_" + ("regolith" if rid == 3 else ("werkstoffe" if rid == 4 else "organika")))])
	parts.append("%d AP" % int(ref.get("ap_for_levelup", 4)))
	if int(cfg.get("supply_cost", 0)) > 0:
		parts.append("%d Kolonisten" % int(cfg["supply_cost"]))
	col.add_child(_label(" · ".join(parts), 19, NTheme.TEXT_2))
	if blocker == "locked":
		var need_id := int(ref.get("required_building_id", 0))
		col.add_child(_label("Braucht %s Stufe %d" % [NConfig.text("techtree.building_" + NConfig.building_key(need_id)), int(ref.get("required_building_level", 1))], 19, NTheme.DANGER))
	elif blocker != "" and blocker != "no_ap" and blocker != "not_enough_resources":
		col.add_child(_label(_error_text(blocker), 19, NTheme.DANGER))
	var btn := Button.new()
	btn.text = NConfig.text("colony.build")
	btn.theme_type_variation = "Primary"
	btn.custom_minimum_size = Vector2(130, 64)
	btn.disabled = hard_locked or blocker in ["tile_occupied", "tile_outside_colony", "tile_not_buildable", "tile_not_found", "supply_limit"]
	btn.pressed.connect(func():
		_close_sheet()
		_do(colony.place(id, q, r), "Gebäude platziert."))
	row.add_child(btn)
	return pc


func _close_sheet() -> void:
	if _sheet != null:
		_sheet.queue_free()
		_sheet = null


# ── actions ───────────────────────────────────────────────────────────────────

func _error_text(blocker: String) -> String:
	var key: String = ERROR_KEYS.get(blocker, "colony.error_" + blocker)
	var txt := NConfig.text(key, {"cap": colony.ap_cap_per_sol(), "level": 1})
	return blocker if txt == key else txt


func _say(text: String, error: bool = false) -> void:
	_hint.text = text
	_hint.get_parent().visible = text != ""
	_hint.add_theme_color_override("font_color", NTheme.DANGER if error else NTheme.ACCENT)


func _do(blocker: String, ok_text: String) -> void:
	if blocker == "":
		_say(ok_text)
	else:
		_say(_error_text(blocker), true)
	_save()
	_refresh()


func _do_move(q: int, r: int) -> void:
	var blocker := colony.move_harvester(q, r)
	if blocker == "":
		_move_mode = false
		_say("Harvester ist unterwegs — erst im nächsten Sol wieder produktiv.")
	else:
		_say(_error_text(blocker), true)
	_save()
	_refresh()


func _on_tile_tapped(q: int, r: int) -> void:
	_selected = Vector2i(q, r)
	_refresh()
	NFx.fade_in(_panel_body, 0.15)


func _on_end_sol() -> void:
	var before := colony.resources.duplicate()
	var logged := colony.run_log.size()
	colony.end_sol()
	var txt := "Sol %d: Regolith %+d, Organika %+d" % [colony.tick, colony.resources[3] - before[3], colony.resources[5] - before[5]]
	if colony.hunger_streak > 0:
		txt += "  — Hunger seit %d Sol(en)!" % colony.hunger_streak
	var ev := _sol_event_text()
	_say(txt + ev, colony.hunger_streak > 0 or ev != "")
	if colony.run_status == "completed" or colony.run_status == "failed" or colony.run_log.size() > logged:
		_open_run()
	_move_mode = false
	_save()
	_refresh()


# ── persistence ───────────────────────────────────────────────────────────────

func _save() -> void:
	var f := FileAccess.open(save_path, FileAccess.WRITE)
	f.store_string(JSON.stringify(colony.to_dict()))


func _load_or_new() -> NColony:
	if FileAccess.file_exists(save_path):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(save_path))
		if parsed is Dictionary and parsed.has("tiles"):
			return NColony.from_dict(parsed)
	return NColony.create(randi())


func _new_game() -> void:
	colony = NColony.create(randi())
	_selected = Vector2i(999, 999)
	_move_mode = false
	_say("Neues Spiel gestartet.")
	_save()
	_refresh()
