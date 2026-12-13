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
	"building_not_found": "colony.error_building_not_found", "supply_limit": "colony.onboarding_trigger_supply_full", "instance_not_found": "colony.error_instance_not_found",
}

var save_path := "user://savegame.json"
var colony: NColony
var _map: NHexMap
var _root_box: Control
var _ap_ring: NApRing
var _sol_label: Label
var _trust_label: Label
var _hint: Label
var _hint_panel: Control
var _hint_more: Button
var _hint_open := false
var _flash := ""  # message of the last action; covers the onboarding hint for a moment
var _flash_error := false
var _flash_no := 0
var _storm_closed := -1  # Sol in which the player closed the storm warning
const FLASH_SECONDS := 4.0
var _rail: VBoxContainer
var _rail_chips: VBoxContainer
var _rail_handle: Button
var _rail_auto_done := false
var _info: Control  # open detail popup of a resource number
var _supply_banner: Label
var _panel_body: VBoxContainer
var _panel: PanelContainer
var _finds_label: Label
var _legend: NDialog
var _sheet: Control
var _chip_prev := {}
var _nav: NNavBar
var _current_sheet: Control
var _map_wrap: Control
var _selected := Vector2i(999, 999)
var _move_mode := false
var _lobby: NLobbyView
var _sol_confirm: NDialog
var _ld_confirm: NDialog
var _brand: Label
var _ld_target := Vector2i.ZERO  # building_id, instance_id of the pending Rückbau


func _ready() -> void:
	if is_inside_tree():
		get_tree().quit_on_go_back = false
	NCodex.persist = true
	NHistory.persist = true
	theme = NTheme.build()
	NFx.hook_buttons(self)
	colony = _load_or_new()
	_build_ui()
	_refresh()
	if is_inside_tree() and not _run_active():
		_show_lobby()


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
	# wordmark (AppHeader .logo): serif 0.9rem, 0.45em tracking, primary text colour
	var brand := Label.new()
	brand.text = "NOURON"
	brand.add_theme_font_override("font", NTheme.display_font(10))
	brand.add_theme_font_size_override("font_size", 24)
	brand.add_theme_color_override("font_color", NTheme.TEXT)
	brand.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	hrow.add_child(brand)
	_brand = brand
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hrow.add_child(spacer)
	# trust chip: icon + "Vertrauen" over the band word
	var tchip := PanelContainer.new()
	tchip.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER, 1, 10, Vector4(12, 6, 14, 6), true))
	var tcol := VBoxContainer.new()
	tcol.add_theme_constant_override("separation", 0)
	var trow := HBoxContainer.new()
	trow.add_theme_constant_override("separation", 6)
	var ticon := TextureRect.new()
	ticon.texture = load("res://assets/img/icons/res_trust.webp")
	ticon.custom_minimum_size = Vector2(26, 26)
	ticon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	ticon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	trow.add_child(ticon)
	var tname := Label.new()
	tname.text = NConfig.text("resources.res_trust")
	tname.add_theme_font_size_override("font_size", 17)
	tname.add_theme_color_override("font_color", NTheme.TEXT_2)
	trow.add_child(tname)
	tcol.add_child(trow)
	_trust_label = Label.new()
	_trust_label.add_theme_font_size_override("font_size", 22)
	tcol.add_child(_trust_label)
	tchip.add_child(tcol)
	_tappable(tchip, "trust")
	hrow.add_child(tchip)
	_ap_ring = NApRing.new()
	_ap_ring.custom_minimum_size = Vector2(78, 78)
	hrow.add_child(_ap_ring)
	_tappable(_ap_ring, "ap")
	# Sol block: label on the box edge, red skip button below it
	var sol := VBoxContainer.new()
	sol.add_theme_constant_override("separation", 2)
	_sol_label = Label.new()
	_sol_label.add_theme_font_override("font", NTheme.bold_font())
	_sol_label.add_theme_font_size_override("font_size", 19)
	_sol_label.add_theme_color_override("font_color", NTheme.TEXT_2)
	_sol_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sol.add_child(_sol_label)
	_tappable(_sol_label, "sol")
	var skip := Button.new()
	skip.theme_type_variation = "Primary"
	skip.tooltip_text = NConfig.text("colony.next_sol_button")
	skip.custom_minimum_size = Vector2(110, 56)
	var sk := NIcon.label("skip-forward-fill", 30, Color.WHITE)
	sk.set_anchors_preset(Control.PRESET_FULL_RECT)
	sk.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	skip.add_child(sk)
	skip.pressed.connect(_on_end_sol)
	sol.add_child(skip)
	hrow.add_child(sol)
	var profile := Button.new()
	profile.flat = true
	profile.custom_minimum_size = Vector2(64, 64)
	profile.tooltip_text = NConfig.text("lobby.page_title")
	var pi := NIcon.label("person-circle", 44, NTheme.TEXT)
	pi.set_anchors_preset(Control.PRESET_FULL_RECT)
	pi.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	profile.add_child(pi)
	profile.pressed.connect(_show_lobby)
	hrow.add_child(profile)

	# hint bar: yellow strip, orange "!" badge, close cross
	var hint_panel := PanelContainer.new()
	hint_panel.add_theme_stylebox_override("panel", NTheme.box(Color("#fdf3c7"), Color("#f0e1a0"), 1, 0, Vector4(18, 8, 12, 8)))
	root.add_child(hint_panel)
	var hrow2 := HBoxContainer.new()
	hrow2.add_theme_constant_override("separation", 12)
	hint_panel.add_child(hrow2)
	var badge := PanelContainer.new()
	badge.add_theme_stylebox_override("panel", NTheme.round_box(Color("#e08a00"), Vector4(14, 0, 14, 0)))
	badge.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var bl := Label.new()
	bl.text = "!"
	bl.add_theme_font_size_override("font_size", 22)
	bl.add_theme_color_override("font_color", Color.WHITE)
	badge.add_child(bl)
	hrow2.add_child(badge)
	_hint = Label.new()
	_hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_hint.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_hint.add_theme_font_size_override("font_size", 20)
	_hint.mouse_filter = Control.MOUSE_FILTER_STOP
	_hint.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT and not e.pressed:
			_follow_hint())
	hrow2.add_child(_hint)
	_hint_more = Button.new()
	_hint_more.flat = true
	_hint_more.custom_minimum_size = Vector2(52, 52)
	_hint_more.text = "⌄"
	_hint_more.add_theme_font_size_override("font_size", 28)
	_hint_more.pressed.connect(func(): _set_hint_open(not _hint_open))
	hrow2.add_child(_hint_more)
	var x := Button.new()
	x.flat = true
	x.custom_minimum_size = Vector2(52, 52)
	var xi := NIcon.label("x-lg", 28, Color("#7a4a00"))
	xi.set_anchors_preset(Control.PRESET_FULL_RECT)
	xi.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	x.add_child(xi)
	x.pressed.connect(_close_hint)
	hrow2.add_child(x)
	_hint_panel = hint_panel
	_set_hint_open(false)
	hint_panel.visible = false

	# map + rail overlay
	var map_wrap := Control.new()
	_map_wrap = map_wrap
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
	_supply_banner = Label.new()
	_supply_banner.text = NConfig.text("colony.onboarding_trigger_supply_full")
	_supply_banner.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_supply_banner.anchor_left = 0.3
	_supply_banner.anchor_right = 1.0
	_supply_banner.offset_right = -10
	_supply_banner.offset_top = 10
	_supply_banner.add_theme_font_size_override("font_size", 19)
	_supply_banner.add_theme_color_override("font_color", NTheme.DANGER)
	_supply_banner.add_theme_stylebox_override("normal", NTheme.bevel(NTheme.DANGER_BG, NTheme.DANGER, 1, 8, Vector4(12, 8, 12, 8), true))
	_supply_banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	map_wrap.add_child(_supply_banner)
	_rail = VBoxContainer.new()
	_rail.position = Vector2(10, 10)
	_rail.add_theme_constant_override("separation", 6)
	_rail.mouse_filter = Control.MOUSE_FILTER_IGNORE
	map_wrap.add_child(_rail)
	_rail_handle = Button.new()
	_rail_handle.custom_minimum_size = Vector2(56, 44)
	_rail_handle.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	for st in ["normal", "hover", "pressed", "hover_pressed"]:  # .handle: small square button, --bevel-sm
		_rail_handle.add_theme_stylebox_override(st, NTheme.bevel(Color(1, 1, 1, 0.9) if st == "normal" else NTheme.SURFACE, NTheme.BORDER_STRONG, 1.5, NTheme.BEVEL_SM, Vector4(8, 4, 8, 4), true))
	_rail_handle.pressed.connect(func(): _set_rail_open(not _rail_chips.visible))
	_rail.add_child(_rail_handle)
	_rail_chips = VBoxContainer.new()
	_rail_chips.add_theme_constant_override("separation", 6)
	_rail_chips.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_rail.add_child(_rail_chips)
	_set_rail_open(true)

	# info bar under the map: find counters + legend
	var info := PanelContainer.new()
	info.add_theme_stylebox_override("panel", NTheme.box(Color("#f7f7f5"), NTheme.BORDER, 1, 0, Vector4(18, 8, 18, 8)))
	root.add_child(info)
	var irow := HBoxContainer.new()
	info.add_child(irow)
	_finds_label = Label.new()
	_finds_label.add_theme_font_size_override("font_size", 19)
	_finds_label.add_theme_color_override("font_color", NTheme.TEXT_2)
	_finds_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	irow.add_child(_finds_label)
	var legend := Button.new()
	legend.text = NConfig.text("colony.legend_title") + "  ›"
	legend.add_theme_font_size_override("font_size", 19)
	legend.pressed.connect(_show_legend)
	irow.add_child(legend)

	# tile panel: bottom sheet over the map, only while a tile is selected
	_panel = PanelContainer.new()
	_panel.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER_STRONG, 2, 26, Vector4(18, 14, 18, 14)))
	_panel.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_panel.custom_minimum_size = Vector2(0, 420)
	_panel.visible = false
	map_wrap.add_child(_panel)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_panel.add_child(scroll)
	_panel_body = VBoxContainer.new()
	_panel_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_panel_body.add_theme_constant_override("separation", 8)
	scroll.add_child(_panel_body)

	_nav = NNavBar.new()
	_nav.chosen.connect(_on_nav)
	map_wrap.resized.connect(_fit_sheet)  # the hint bar above may come and go
	_nav.layout_changed.connect(_fit_sheet)  # the sub-row of an opened group makes the bar taller
	root.add_child(_nav)
	_nav.rebuild()

	_sol_confirm = NDialog.new()
	_sol_confirm.setup(NConfig.text("colony.sol_confirm_title"), "", NConfig.text("colony.sol_confirm_end_anyway"), NConfig.text("colony.sol_confirm_keep_playing"))
	_sol_confirm.confirmed.connect(_do_end_sol)
	add_child(_sol_confirm)
	_ld_confirm = NDialog.new()
	_ld_confirm.ok_variation = "Danger"  # tearing down loses something: danger, not the accent face
	_ld_confirm.setup("", "", "", NConfig.text("colony.cancel"))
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


func _on_nav(key: String) -> void:
	match key:
		"map":
			_dismiss_sheet()
		"cc":
			_open_run()
		"advisors":
			_open_advisors()
		"techtree":
			_open_techtree()
		"cantina":
			_open_cantina()
		"hangar":
			_open_hangar()
		"log":
			_open_log()
		"nexusdb":
			_open_archive("concepts")
		"codex":
			_open_archive("codex")


## Shows a screen between header and navigation (like the original's routes), one at a time.
func _fit_sheet() -> void:
	var sheet := _current_sheet
	if sheet != null and is_instance_valid(sheet) and is_inside_tree() and _map_wrap.is_inside_tree():
		sheet.offset_top = _map_wrap.get_global_rect().position.y
		sheet.offset_bottom = -(size.y - _nav.get_global_rect().position.y)


func _present(sheet: Control, key: String) -> void:
	_dismiss_sheet()
	if _move_mode:  # like the original: leaving the map drops the relocation
		_move_mode = false
		_refresh()
	_current_sheet = sheet
	_fit_sheet()
	add_child(sheet)
	NFx.fade_in(sheet)
	_nav.active = key
	_nav.rebuild()
	if colony.first_visit("nexusdb" if key == "nexusdb" else key):
		_save()
		sheet.add_child(_first_visit_popup(key))


## One-time intro card per screen (first-visit-popup): info badge, title, text, "Verstanden".
func _first_visit_popup(screen: String) -> Control:
	return _info_card(NConfig.text("colony.first_visit_%s_title" % screen), NConfig.text("colony.first_visit_%s_text" % screen))


func _info_card(title: String, text: String) -> Control:
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.dialog_frame(Vector4(28, 30, 28, 22)))
	pc.set_anchors_preset(Control.PRESET_TOP_WIDE)
	pc.offset_left = 16
	pc.offset_right = -16
	pc.offset_top = 16
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	pc.add_child(col)
	col.add_child(_label(title, 28))
	col.add_child(_label(text, 21, NTheme.TEXT_2))
	var b := Button.new()
	b.text = NConfig.text("colony.first_visit_dismiss")
	b.size_flags_horizontal = Control.SIZE_SHRINK_END
	b.pressed.connect(pc.queue_free)
	col.add_child(b)
	return pc


## Android back: close the topmost thing; false = nothing open, the app may close.
func _go_back() -> bool:
	if _info != null:
		_close_info()
	elif _sheet != null:
		_close_sheet()
	elif _current_sheet != null:
		_dismiss_sheet()
		_nav.rebuild()
	elif _panel.visible:
		_selected = Vector2i(999, 999)
		_move_mode = false
		_refresh()
	else:
		return false
	return true


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and not _go_back():
		get_tree().quit()


func _dismiss_sheet() -> void:
	if _current_sheet != null and is_instance_valid(_current_sheet):
		_current_sheet.queue_free()
	_current_sheet = null
	if _nav != null:
		_nav.active = "map"
		_nav.rebuild()


func _open_cantina() -> void:
	var sheet := NCantinaSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(_dismiss_sheet)
	_present(sheet, "cantina")


func _open_log() -> void:
	var sheet := NCommLogSheet.new()
	sheet.setup(colony)
	sheet.read.connect(func():
		_save()
		_update_nav_badges())
	sheet.closed.connect(_dismiss_sheet)
	sheet.open_link.connect(_follow_chip_link)
	_present(sheet, "log")


## Entity chip links of the log: "Zum Feld" focuses the building's tile, otherwise the Nexus-DB.
func _follow_chip_link(kind: String, building_id: int, instance_id: int) -> void:
	if kind == "tile":
		var rows := colony.instances_of(building_id).filter(func(b): return instance_id <= 0 or b["instance_id"] == instance_id)
		if rows.is_empty():
			rows = colony.instances_of(building_id)
		if not rows.is_empty():
			_dismiss_sheet()
			_on_tile_tapped(int(rows[0]["tile_x"]), int(rows[0]["tile_y"]))
			return
	_open_archive("buildings" if kind == "tile" else "knowledge")


func _update_nav_badges() -> void:
	var n := NCommLog.unread(colony)
	_nav.badges = {"archive": n, "log": n}
	_nav.rebuild()


func _open_archive(tab: String = "codex") -> void:
	var sheet := NArchiveSheet.new()
	sheet.setup(colony)
	sheet._tab = tab
	sheet.rebuild()
	sheet.closed.connect(_dismiss_sheet)
	_present(sheet, "codex" if tab == "codex" else "nexusdb")


func _open_hangar() -> void:
	var sheet := NHangarSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(_dismiss_sheet)
	_present(sheet, "hangar")


func _open_run() -> void:
	var sheet := NRunSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(_dismiss_sheet)
	sheet.open_tile.connect(func(q: int, r: int):
		_dismiss_sheet()
		_on_tile_tapped(q, r))
	sheet.new_run.connect(func():
		sheet.queue_free()
		_new_game()
		_show_lobby())
	_present(sheet, "cc")


func _open_advisors() -> void:
	var sheet := NAdvisorSheet.new()
	sheet.setup(colony)
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(_dismiss_sheet)
	_present(sheet, "advisors")


func _open_techtree() -> void:
	var sheet := NTechtreeSheet.new()
	sheet.setup(colony)
	sheet.open_tile.connect(func(q: int, r: int):
		_dismiss_sheet()
		_on_tile_tapped(q, r))
	sheet.open_build.connect(func():
		_dismiss_sheet()
		_say(NConfig.text("colony.build_mode_hint")))
	sheet.changed.connect(func():
		_save()
		_refresh())
	sheet.closed.connect(_dismiss_sheet)
	_present(sheet, "techtree")


# ── view refresh ──────────────────────────────────────────────────────────────

func _refresh() -> void:
	_map.set_colony(colony)
	_map.selected = _selected
	_map.targets = _compute_targets()
	_sol_label.text = "SOL  %d" % colony.tick
	_trust_label.text = NTrust.chip_text(colony)
	_ap_ring.set_values(colony.ap_left, colony.ap_total())
	_rebuild_rail()
	_rebuild_panel()
	_nav.locked = {"cantina": colony.level_of(NBar.BAR) < 1, "hangar": colony.level_of(NHangar.HANGAR) < 1}
	var unread := NCommLog.unread(colony)
	_nav.badges = {"archive": unread, "log": unread}
	_nav.rebuild()
	_supply_banner.visible = colony.free_supply() <= 0
	_render_hint()
	_show_completions()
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


## ResourceRail: an overlay, so folding it never moves the map. Folded = only the handle.
func _set_rail_open(open: bool) -> void:
	_rail_chips.visible = open
	_rail_handle.text = "‹" if open else "›"


func _rebuild_rail() -> void:
	for ch in _rail_chips.get_children():
		ch.queue_free()
	var ov := colony.colonists_overview()
	_rail_chips.add_child(_chip("res_credits", "CR", NConfig.text("resources.res_credits"), str(colony.credits), NTheme.RES_CREDITS_BG))
	_rail_chips.add_child(_chip("res_colonists", "KOL", NConfig.text("resources.res_supply"), "%d/%d" % [ov["employed"], ov["colonists"]], NTheme.RES_SUPPLY_BG))
	var sep := ColorRect.new()
	sep.color = NTheme.BORDER_STRONG
	sep.custom_minimum_size = Vector2(0, 2)
	_rail_chips.add_child(sep)
	_rail_chips.add_child(_chip("res_regolith", "RG", NConfig.text("resources.res_regolith"), str(colony.resources[3]), NTheme.RES_REGOLITH_BG))
	_rail_chips.add_child(_chip("res_organics", "OR", NConfig.text("resources.res_organika"), str(colony.resources[5]), NTheme.RES_ORGANICS_BG))
	_rail_chips.add_child(_chip("res_compounds", "CO", NConfig.text("resources.res_werkstoffe"), str(colony.resources[4]), NTheme.RES_COMPOUNDS_BG))


## A tap (release inside) on a resource number opens what it is made of.
func _tappable(node: Control, key: String) -> void:
	node.mouse_filter = Control.MOUSE_FILTER_STOP
	node.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT and not e.pressed:
			_open_info(key))


func _close_info() -> void:
	if _info != null:
		_info.queue_free()
		_info = null


func _open_info(key: String) -> void:
	_close_info()
	var data := NResInfo.info(colony, key)
	_info = Control.new()
	_info.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_info)
	var scrim := ColorRect.new()
	scrim.color = Color(0.055, 0.055, 0.1, 0.35)
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	scrim.gui_input.connect(func(e): if e is InputEventMouseButton and not e.pressed: _close_info())
	_info.add_child(scrim)
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER_STRONG, 1.5, 12, Vector4(20, 16, 20, 16), true))
	pc.anchor_left = 0.05
	pc.anchor_right = 0.95
	pc.offset_top = 170
	_info.add_child(pc)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	pc.add_child(col)
	col.add_child(_label(data["title"], 28))
	col.add_child(_label(data["desc"], 19, NTheme.TEXT_2))
	if data.has("lead"):
		col.add_child(_label(data["lead"], 23))
	for group in data["groups"]:
		var line := ColorRect.new()
		line.color = NTheme.BORDER
		line.custom_minimum_size = Vector2(0, 2)
		col.add_child(line)
		for row in group:
			var h := HBoxContainer.new()
			var name := _label(row[0], 21)
			name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			h.add_child(name)
			if str(row[1]) != "":
				var value := Label.new()
				value.text = str(row[1])
				value.add_theme_font_override("font", NTheme.bold_font())
				value.add_theme_font_size_override("font_size", 21)
				h.add_child(value)
			col.add_child(h)
	NFx.fade_in(_info)


func _chip(icon: String, abbr: String, tip: String, value: String, _bg: Color) -> Control:
	var pc := NTheme.resource_chip(icon, abbr, value)
	_tappable(pc, {"res_credits": "credits", "res_colonists": "colonists", "res_regolith": "regolith", "res_organics": "organics", "res_compounds": "compounds"}[icon])
	pc.tooltip_text = tip
	if _chip_prev.get(icon, value) != value:
		NFx.flash.call_deferred(pc)
	_chip_prev[icon] = value
	return pc


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


## Tile action (.tile-action-btn--main): full width, touch height, costs as chips on the right edge.
func _action_button(text: String, ap: int, primary: bool, cb: Callable, kind: String = "build", rg: int = 0) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(0, 76)
	if primary:
		b.theme_type_variation = "Primary"
	var chips := []
	if rg > 0:
		chips.append(NTheme.chip("RG %d" % rg, NTheme.RES_REGOLITH_BG, Color("#7a4a14"), colony.resources[NColony.REGOLITH] < rg))
	if ap > 0:
		chips.append(NTheme.ap_chip(ap, kind, colony.ap_left < ap))
	var reason := _short_reason(ap, rg)
	b.disabled = reason != ""
	NTheme.chip_button(b, text if reason == "" else text + "\n" + reason, chips)
	if reason != "":
		b.custom_minimum_size.y = 100
	b.pressed.connect(cb)
	return b


func _short_reason(ap: int, rg: int) -> String:
	if colony.ap_left < ap:
		return NConfig.text("colony.reason_ap")
	if int(colony.resources[NColony.REGOLITH]) < rg:
		return NConfig.text("colony.reason_regolith")
	return ""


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
	_panel.visible = _move_mode or not colony.tile(_selected.x, _selected.y).is_empty()
	_update_finds()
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


## Status chips of a tile (tile-terrain.blade.php): where it stands for building and for finds.
func _tile_chips(t: Dictionary, soon: bool) -> Control:
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation", 6)
	var keys: Array[String] = []
	var signal_open: bool = t["is_explored"] and str(t.get("event_type", "")) != "" and not t.get("is_deep_scanned", false)
	if not t["is_explored"]:
		keys.append("chip_unexplored" if t["is_colony_zone"] else ("" if soon else "chip_locked"))
	elif not signal_open and not t.get("is_deep_scanned", false):
		keys.append("chip_explored")
	if signal_open:
		keys.append("chip_signal")
	if t.get("is_deep_scanned", false):
		keys.append("chip_scanned")
	for k in keys:
		if k != "":
			row.add_child(NTheme.chip(NConfig.text("colony." + k), NTheme.SURFACE, NTheme.TEXT_2))
	return row


func _tile_panel(t: Dictionary) -> void:
	var soon := colony.next_zone_keys().has(NMapGen.key(t["q"], t["r"]))
	_panel_body.add_child(_label(_tile_title(t), 28))
	_panel_body.add_child(_tile_chips(t, soon))
	var zone := "zone_buildable" if t["is_colony_zone"] else ("zone_soon" if soon else ("zone_outside" if t["is_explored"] else "zone_unexplored"))
	_panel_body.add_child(_label("%s  ·  Ring %d" % [NConfig.text("colony." + zone), t["ring"]], 20, NTheme.TEXT_2))
	if t["is_explored"]:
		if t["tile_type"].begins_with("regolith_"):
			_panel_body.add_child(_label(NConfig.text("colony.hint_regolith_target"), 20, NTheme.TEXT_2))
		elif t["tile_type"] == "terrain_impassable":
			_panel_body.add_child(_label(NConfig.text("colony.hint_impassable"), 20, NTheme.TEXT_2))
	if t["is_explored"] and t["resource_max"] > 0:
		_deposit_bar(NConfig.text("colony.resource_regolith"), int(t["resource_amount"]), int(t["resource_max"]))
	if not t["is_explored"]:
		var cost := colony.explore_cost(t["q"], t["r"])
		_panel_body.add_child(_action_button(NConfig.text("colony.explore"), cost, false, func(): _do(colony.explore(t["q"], t["r"]), "Erkundet."), "nav"))
	if t["is_explored"] and str(t.get("event_type", "")) != "":
		_find_block(t)
	if t["is_colony_zone"] and t["tile_type"].begins_with("terrain_") and t["tile_type"] != "terrain_impassable":
		_panel_body.add_child(_action_button(NConfig.text("colony.build"), 0, true, _open_sheet))
	elif t["tile_type"] == "terrain_hazard" and t["is_explored"]:
		_panel_body.add_child(_label(NConfig.text("colony.hint_hazard"), 20, NTheme.TEXT_2))


func _deposit_bar(label: String, amount: int, full: int) -> void:
	_panel_body.add_child(_label("%s  %d / %d" % [label, amount, full], 20))
	var bar := ProgressBar.new()
	bar.max_value = maxi(1, full)
	bar.value = amount
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(0, 14)
	_panel_body.add_child(bar)


## Deep scan, then announce what was found (discovery dialog).
func _do_deep_scan(q: int, r: int) -> void:
	var blocker := colony.deep_scan(q, r)
	_do(blocker, "")
	var ev := str(colony.tile(q, r).get("event_type", ""))
	if blocker != "" or ev == "":
		return
	var text := NConfig.text("colony." + ev + "_desc") if ev != "find_false" else NConfig.text("colony.find_false_notice")
	add_child(_info_card(NConfig.text("colony.discovery_title"), NConfig.text("colony." + ev) + "\n" + text))


func _find_block(t: Dictionary) -> void:
	var q: int = t["q"]
	var r: int = t["r"]
	var a := colony.find_action(q, r)
	if a["reason"] == "unscanned":
		_panel_body.add_child(_label(NConfig.text("colony.find_reason_unscanned"), 20, NTheme.TEXT_2))
		_panel_body.add_child(_action_button(NConfig.text("colony.deep_scan"), colony.scan_cost(), false, func(): _do_deep_scan(q, r), "nav"))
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
	if id == NColony.HARVESTER and int(t.get("resource_max", 0)) > 0:
		_deposit_bar(NConfig.text("colony.harvester_regolith_remaining_label"), int(t["resource_amount"]), int(t["resource_max"]))
		var sols := colony.harvester_sols_remaining()
		if sols >= 0:
			_panel_body.add_child(_label("%s %s" % [NConfig.text("colony.harvester_sols_remaining_label"), NConfig.text("colony.sols_remaining", {"n": sols})], 20, NTheme.DANGER if sols <= 3 else NTheme.TEXT_2))
	if colony.in_transit(b):
		_panel_body.add_child(_label(NConfig.text("colony.harvester_in_transit"), 20, NTheme.TEXT_2))
	_storm_block(b)
	var maxed: bool = max_level != null and level >= int(max_level)
	if not maxed:
		var need := colony.levelup_threshold(b)
		var due := colony.cycle_regolith_due(b)
		var chips := []
		if due > 0:
			chips.append(NTheme.chip("RG %d" % due, NTheme.RES_REGOLITH_BG, Color("#7a4a14"), int(colony.resources[NColony.REGOLITH]) < due))
		chips.append(NTheme.ap_chip(1, "build", colony.ap_left < 1))
		var cap: Variant = colony.ap_cap_per_sol()
		var row := {"ap_spend": int(b["ap_spend"]), "ap_for_levelup": need}
		if cap != null:
			var left := colony.ap_cap_remaining(b)
			row["ap_cap"] = {"cap": int(cap), "spent": int(cap) - left, "remaining": left}
		var reason := NConfig.text("colony.ap_cap_tooltip") if NApBar.reached(row) else _short_reason(1, due)
		match colony.level_gate(b):
			"building_cc_gate": reason = NConfig.text("colony.error_building_cc_gate", {"level": colony.cc_level_needed(b)})
			"supply_limit": reason = NConfig.text("colony.error_supply_limit")
		var label := NConfig.text("colony.levelup_start", {"level": level + 1, "ap": need}) if int(b["ap_spend"]) == 0 else "%s %d/%d" % [NConfig.text("colony.invest_ap"), int(b["ap_spend"]), need]
		var up := NApButton.make(label, row, chips, reason)
		up.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		up.pressed.connect(func(): _do_invest(id, b["instance_id"]))
		_panel_body.add_child(up)
	if level > 0:
		var step := colony.repair_step(id, b["status"])
		var full: bool = float(b["status"]) >= float(cfg.get("max_status_points", 20))
		var rep_label := NConfig.text("colony.repair") + "  +%d" % int(ceil(step["sp"]))
		var rep := _action_button(rep_label, 1, false, func(): _do(colony.repair(id, b["instance_id"]), "Repariert."), "build", int(step["rg"]))
		if full:
			rep.text = NConfig.text("colony.repair")  # chips stay: the cost is still the cost
			rep.disabled = true
			rep.tooltip_text = NConfig.text("colony.repair_full_tooltip")
		_panel_body.add_child(rep)
	if id == NColony.HARVESTER and level > 0 and not colony.in_transit(b):
		var move := _action_button(NConfig.text("colony.harvester_move"), 0, false, func(): _move_mode = true; _refresh())
		NTheme.chip_button(move, move.text, [NTheme.chip(NConfig.text("colony.ap_per_tile", {"n": int(NConfig.game("harvester.relocate_ap_per_hex", 2))}), NTheme.SURFACE, NTheme.TEXT_2)])
		if colony.ap_left < 1:
			move.disabled = true
			move.text += "\n" + NConfig.text("colony.reason_ap")
			move.custom_minimum_size.y = 100
		_panel_body.add_child(move)
	if colony.leveldown_blocker(id, b["instance_id"]) == "":
		var ld_label := NConfig.text("colony.leveldown_cancel_construction") if level == 0 else NConfig.text("colony.leveldown")
		var ld := _action_button(ld_label, 0, false, func(): _ask_leveldown(id, b["instance_id"]))
		ld.theme_type_variation = "Danger"  # .tile-leveldown__btn: danger outline
		_panel_body.add_child(ld)
	_building_details(b)


## Below the actions: what the building is, needs and opens (tile-panel-body).
func _building_details(b: Dictionary) -> void:
	var id: int = b["building_id"]
	var level: int = b["level"]
	var cfg := NConfig.building(id)
	var max_level: Variant = cfg.get("max_level", null)
	_panel_body.add_child(_building_intro(NConfig.building_key(id)))
	var crew := maxi(1, level) * int(cfg.get("supply_cost", 0))
	if crew > 0:
		_panel_body.add_child(_label("%s %d" % [NConfig.text("colony.tile_colonists"), crew], 20, NTheme.TEXT_2))
	if max_level != null and level >= int(max_level):
		return
	var price := NBuildingCost.levelup_regolith(id, level + 1) if level > 0 else 0
	if price > 0:
		_panel_body.add_child(_label("%s %d RG %s" % [NConfig.text("colony.levelup_cost_label"), price, NConfig.text("colony.levelup_cost_already_paid" if int(b["ap_spend"]) > 0 else "colony.levelup_cost_suffix")], 20, NTheme.TEXT_2))
	var opens := colony.unlocks_at(id, level + 1)
	if not opens.is_empty():
		_panel_body.add_child(_label("%s: %s" % [NConfig.text("techtree.detail_unlocks_next_level"), ", ".join(opens)], 20, NTheme.TEXT_2))
	if level == 0:
		_panel_body.add_child(_label(NConfig.text("colony.first_level_prepaid"), 20, NTheme.TEXT_2))


func _building_slug(key: String) -> String:
	return "cantina" if key == "bar" else NHexMap._kebab(key)


## Picture and description of a building (tile panel).
func _building_intro(key: String) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	var path := "res://assets/img/buildings/%s.webp" % _building_slug(key)
	if ResourceLoader.exists(path):
		var img := TextureRect.new()
		img.texture = load(path)
		img.custom_minimum_size = Vector2(96, 96)
		img.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		img.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		row.add_child(img)
	var text := _label(NConfig.text("buildings." + key + "_desc"), 19, NTheme.TEXT_2)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(text)
	return row


## Invest one AP; a finished level is announced.
func _do_invest(id: int, instance_id: int) -> void:
	var before := int(colony.building(id, instance_id).get("level", 0))
	var blocker := colony.invest(id, instance_id)
	var done: bool = blocker == "" and int(colony.building(id, instance_id)["level"]) > before
	_do(blocker, "%s %s" % [NConfig.text("colony.levelup_built"), NConfig.text("techtree.building_" + NConfig.building_key(id))] if done else "AP investiert.")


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
		_panel_body.add_child(_action_button(NConfig.text("colony.harvester_move_here"), colony.move_cost(q, r), true, func(): _do_move(q, r)))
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
	panel.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, Color.TRANSPARENT, 0, 0, Vector4(0, 0, 0, 0)))
	_sheet.add_child(panel)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	panel.add_child(vb)
	# MobileSheet head: semibold sans title, close cross, 2px accent line underneath
	var head := MarginContainer.new()
	head.add_theme_constant_override("margin_left", 24)
	head.add_theme_constant_override("margin_right", 8)
	vb.add_child(head)
	var title_row := HBoxContainer.new()
	head.add_child(title_row)
	var title := _label(NConfig.text("colony.build_mode_title"), 24)
	title.add_theme_font_override("font", NTheme.bold_font())
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	title_row.add_child(title)
	var close := NTheme.close_cross(NConfig.text("techtree.detail_close"))
	close.custom_minimum_size = Vector2(80, 80)
	close.pressed.connect(_close_sheet)
	title_row.add_child(close)
	var line := ColorRect.new()
	line.color = NTheme.ACCENT
	line.custom_minimum_size = Vector2(0, 3)
	vb.add_child(line)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vb.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 10)
	var lm := MarginContainer.new()
	lm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for side in ["margin_left", "margin_right"]:
		lm.add_theme_constant_override(side, 16)
	lm.add_child(list)
	scroll.add_child(lm)
	for id in NConfig.building_ids():
		if id == NColony.CC or colony.place_blocker(id, q, r) == "max_instances":
			continue  # the build menu only lists what can still be erected
		list.add_child(_sheet_row(id, q, r))
	var sites := colony.buildings.filter(func(x): return x["placed"] and int(x["level"]) == 0)
	if not sites.is_empty():
		var box := VBoxContainer.new()
		box.add_child(_label(NConfig.text("colony.inprogress_label"), 22))
		for x in sites:
			box.add_child(_label("%s  %d / %d AP" % [NConfig.text("techtree.building_" + NConfig.building_key(x["building_id"])), int(x["ap_spend"]), colony.levelup_threshold(x)], 20))
		box.add_child(_label(NConfig.text("colony.inprogress_hint"), 19, NTheme.TEXT_2))
		list.add_child(box)
		list.move_child(box, 0)


func _sheet_row(id: int, q: int, r: int) -> Control:
	var key := NConfig.building_key(id)
	var cfg := NConfig.building(id)
	var ref := NConfig.ref_building(id)
	var blocker := colony.place_blocker(id, q, r)
	var hard_locked := blocker in ["locked", "max_instances", "agrardom_required", "path_building_gate"]
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.box(NTheme.LOCKED if hard_locked else Color("#fafafa"), NTheme.BORDER, 1, 8, Vector4(14, 10, 14, 10)))  # .building-list-item
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	pc.add_child(row)
	var slug := _building_slug(key)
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
	if id in NColony.PATH_BUILDINGS:
		col.add_child(_label(NConfig.text("colony.focus_building_" + key), 18, NTheme.ACCENT))
	if id == NHangar.HANGAR:
		col.add_child(_label(NConfig.text("colony.hangar_build_notice"), 17, NTheme.TEXT_2))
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
	elif blocker == "no_ap":
		col.add_child(_label(NConfig.text("colony.reason_ap"), 19, NTheme.DANGER))
	elif blocker == "not_enough_resources":
		var short := int(colony.resources[NColony.REGOLITH]) < int(cost.get(NColony.REGOLITH, 0))
		col.add_child(_label(NConfig.text("colony.reason_regolith" if short else "colony.reason_werkstoffe"), 19, NTheme.DANGER))
	elif blocker != "":
		col.add_child(_label(_error_text(blocker), 19, NTheme.DANGER))
	var btn := Button.new()
	btn.text = NConfig.text("colony.build")
	btn.theme_type_variation = "Primary"
	btn.custom_minimum_size = Vector2(130, 64)
	btn.disabled = hard_locked or blocker in ["no_ap", "not_enough_resources", "tile_occupied", "tile_outside_colony", "tile_not_buildable", "tile_not_found", "supply_limit"]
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
	var txt := NConfig.text(key, {"cap": colony.ap_cap_per_sol(), "level": colony.path_gate_level() if blocker == "path_building_gate" else 1})
	return blocker if txt == key else txt


## Phone HintBar: two lines, the chevron opens the rest.
func _set_hint_open(open: bool) -> void:
	_hint_open = open
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_hint.max_lines_visible = -1 if open else 2
	_hint.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING if open else TextServer.OVERRUN_TRIM_ELLIPSIS
	_hint_more.text = "⌃" if open else "⌄"


func _say(text: String, error: bool = false) -> void:
	_set_hint_open(false)
	_flash = text
	_flash_error = error
	_flash_no += 1
	_render_hint()
	if text != "" and not _move_mode and is_inside_tree():
		var no := _flash_no
		get_tree().create_timer(FLASH_SECONDS).timeout.connect(func():
			if no == _flash_no:
				_flash = ""
				_render_hint())


func _storm_text() -> String:
	var o := NEncounter.outlook(colony)
	return "" if o.is_empty() or _storm_closed == colony.tick else _storm_lead(o)


## One bar, three layers: the last action's message, else a pending storm, else the onboarding hint.
func _render_hint() -> void:
	var text := _flash
	var error := _flash_error
	if text == "":
		text = _storm_text()
		error = text != ""
	if text == "":
		text = NHint.active(colony).get("text", "")
	if _hint.text != text:
		_set_hint_open(false)
	_hint.text = text
	_hint_panel.visible = text != ""
	_hint.add_theme_color_override("font_color", NTheme.ACCENT if error else Color("#7a4a00"))


func _close_hint() -> void:
	if _flash != "":
		_say("")
		return
	if _storm_text() != "":
		_storm_closed = colony.tick
		_render_hint()
		return
	var h := NHint.active(colony)
	if not h.is_empty():
		NHint.dismiss(colony, h["key"])
		_save()
		_render_hint()


func _follow_hint() -> void:
	if _flash != "" or _storm_text() != "":
		return
	match NHint.active(colony).get("target", ""):
		"advisors": _open_advisors()
		"techtree": _open_techtree()
		"cantina": _open_cantina()
		"hangar": _open_hangar()
		"colony": _dismiss_sheet()


## "Labor / Hangar / Cantina / Uplink finished": what is possible now, once each.
func _show_completions() -> void:
	for id in NHint.MILESTONES:
		if colony.level_of(id) >= 1:
			var info := NHint.completion(colony, id)
			if not info.is_empty():
				_map_wrap.add_child(_info_card(info["title"], info["text"]))  # header stays visible
				_save()
				return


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
		var tip := ""
		if not "tip_harvester_move" in colony.hints_dismissed:
			NHint.dismiss(colony, "tip_harvester_move")
			tip = "\n" + NConfig.text("colony.onboarding_trigger_harvester_move")
		_say("Harvester ist unterwegs — erst im nächsten Sol wieder produktiv." + tip)
	else:
		_say(_error_text(blocker), true)
	_save()
	_refresh()


func _on_tile_tapped(q: int, r: int) -> void:
	if not _rail_auto_done:  # phones: the first tile tap folds the rail in, once
		_rail_auto_done = true
		_set_rail_open(false)
	_selected = Vector2i(q, r)
	_refresh()
	NFx.fade_in(_panel_body, 0.15)


## "Sol beenden": asks first while AP are left (like the original), then shows the Sol report.
func _on_end_sol() -> void:
	if colony.ap_left > 0 and is_inside_tree():
		_sol_confirm.dialog_text = "%s\n%s" % [NConfig.text("colony.sol_confirm_body", {"ap": colony.ap_left}), NConfig.text("colony.sol_confirm_expire")]
		_sol_confirm.popup_centered()
		return
	_do_end_sol()


func _do_end_sol() -> void:
	var before := NSolReport.snapshot(colony)
	colony.end_sol()
	colony.last_deltas = NSolReport.deltas(colony, before)
	_move_mode = false
	if (colony.run_status == "completed" or colony.run_status == "failed") and not colony.history_recorded:
		NHistory.record(colony)
		colony.history_recorded = true
	_save()
	_refresh()
	if _current_sheet is NAdvisorSheet:
		_current_sheet.rebuild()  # the new Sol shows behind the report
	if not is_inside_tree():
		return
	var view := NSolReportView.new()
	view.setup(NSolReport.build(colony, before))
	view.done.connect(func(): view.queue_free())
	view.open_result.connect(func():
		view.queue_free()
		_open_run())
	add_child(view)
	NFx.fade_in(view)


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


func _set_hints(on: bool) -> void:
	colony.hints_off = not on
	_save()
	_render_hint()


func _new_game() -> void:
	var hints_off := colony != null and colony.hints_off
	colony = NColony.create(randi())
	colony.hints_off = hints_off
	_selected = Vector2i(999, 999)
	_move_mode = false
	_save()
	_refresh()


func _run_active() -> bool:
	return colony.run_started and colony.run_status != "completed" and colony.run_status != "failed"


## Mission Control: continue the running run or start the waiting one.
func _show_lobby() -> void:
	if _lobby != null:
		return
	_lobby = NLobbyView.new()
	_lobby.setup(colony, _run_active())
	_lobby.start.connect(func():
		if colony.run_status == "completed" or colony.run_status == "failed":
			_new_game()
		colony.run_started = true
		_save()
		_close_lobby()
		if colony.tick == 0:
			_show_intro())
	_lobby.resume.connect(_close_lobby)
	_lobby.hints_toggled.connect(_set_hints)
	_lobby.colony_renamed.connect(func(_n):
		NCommLog.add(colony, "colony.renamed")
		_save())
	_lobby.abandon.connect(func():
		colony.run_status = "failed"
		colony.fail_reason = "abandoned"
		colony.run_score = 0
		NHistory.record(colony)
		colony.history_recorded = true
		_new_game()
		_lobby.queue_free()
		_lobby = null
		_show_lobby())
	add_child(_lobby)
	NFx.fade_in(_lobby)


func _show_intro() -> void:
	NCommLog.mark_read(colony)
	_save()
	_refresh()
	var view := NSolReportView.new()
	view.setup(NSolReport.intro(colony))
	view.done.connect(view.queue_free)
	add_child(view)
	NFx.fade_in(view)


func _close_lobby() -> void:
	if _lobby != null:
		_lobby.queue_free()
		_lobby = null
	_refresh()


## "Signale: n · gescannt: n · offen: n RG" (colony page's find counters).
func _update_finds() -> void:
	var signals := 0
	var scanned := 0
	var open := 0
	for k in colony.tiles:
		var t: Dictionary = colony.tiles[k]
		var ev: String = t.get("event_type", "")
		if ev.begins_with("find_"):
			signals += 1
			if t.get("is_deep_scanned", false):
				scanned += 1
				open += int(NConfig.game("finds.types." + ev + ".rg", 0))
	_finds_label.text = NConfig.text("colony.find_header", {"signals": signals, "scanned": scanned, "open": open})


func _show_legend() -> void:
	if _legend == null:
		_legend = NDialog.new()
		_legend.setup(NConfig.text("colony.legend_title"), "", NConfig.text("techtree.detail_close"))
		add_child(_legend)
	var total := 0
	for n in NConfig.game("finds.start_pool", {}).values():
		total += int(n)
	var lines := []
	for k in ["buildable", "soon_buildable", "zone_fog", "explore_fog", "regolith", "cc", "hazard", "impassable", "event"]:
		lines.append("• " + NConfig.text("colony.legend_" + k))
	_legend.dialog_text = "\n".join(lines) + "\n\n" + NConfig.text("colony.find_help", {"total": total})
	_legend.popup_centered()
