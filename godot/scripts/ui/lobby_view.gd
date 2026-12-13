# Mission Control (lobby) of the original: running run, run ready to start, table of past runs.
# Original: frontend/src/routes/(infra)/lobby.
class_name NLobbyView
extends Control

signal start  # start the pending run
signal resume  # continue the active run
signal abandon
signal colony_renamed(new_name: String)
signal hints_toggled(on: bool)

var colony: NColony
var active := false  # colony has a running run
var _body: VBoxContainer
var _name_edit: LineEdit
var _confirm: NDialog


func setup(c: NColony, is_active: bool) -> void:
	colony = c
	active = is_active
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = NTheme.BG
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var root := VBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(28, 18, 28, 18)))
	var brand := Label.new()
	brand.text = "NOURON"
	brand.add_theme_font_override("font", NTheme.display_font(10))
	brand.add_theme_font_size_override("font_size", 24)
	brand.add_theme_color_override("font_color", NTheme.TEXT)
	head.add_child(brand)
	root.add_child(head)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.scroll_deadzone = 16
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 14)
	scroll.add_child(_body)
	_confirm = NDialog.new()
	_confirm.ok_variation = "Danger"  # abandoning a run is destructive (readme: two reds)
	_confirm.setup(NConfig.text("lobby.abandon_button"), NConfig.text("lobby.abandon_confirm"), NConfig.text("lobby.abandon_button"), NConfig.text("colony.cancel"))
	_confirm.confirmed.connect(func(): abandon.emit())
	add_child(_confirm)
	rebuild()


func _margin(c: Control) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 28)
	m.add_theme_constant_override("margin_right", 28)
	m.add_child(c)
	return m


func _label(txt: String, size: int = 22, color: Color = NTheme.TEXT, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = txt
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


func _serif(txt: String, size: int, spacing: int) -> Label:
	var l := _label(txt.to_upper(), size, NTheme.TEXT)
	l.add_theme_font_override("font", NTheme.display_font(spacing))
	return l


func _section(txt: String) -> Control:
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	col.add_child(_serif(txt, 30, 13))
	var r := ColorRect.new()
	r.color = NTheme.BORDER
	r.custom_minimum_size = Vector2(0, 1)
	col.add_child(r)
	return _margin(col)


func rebuild() -> void:
	for ch in _body.get_children():
		ch.queue_free()
	var top := VBoxContainer.new()
	top.add_theme_constant_override("separation", 6)
	top.add_child(_serif(NConfig.text("lobby.page_title"), 38, 13))
	top.add_child(_label(NConfig.text("lobby.page_subtitle"), 22, NTheme.TEXT_2))
	_body.add_child(_pad_top(_margin(top), 40))
	if active:
		_body.add_child(_pad_top(_section(NConfig.text("lobby.active_runs")), 36))
		_body.add_child(_margin(_active_card()))
	else:
		_body.add_child(_pad_top(_section(NConfig.text("lobby.pending_runs")), 36))
		_body.add_child(_margin(_pending_card()))
	var hints := CheckButton.new()
	hints.text = NConfig.text("settings.onboarding_label")
	hints.button_pressed = not colony.hints_off
	hints.custom_minimum_size = Vector2(0, 64)
	hints.toggled.connect(func(on: bool): hints_toggled.emit(on))
	_body.add_child(_pad_top(_section(NConfig.text("settings.onboarding_title")), 36))
	_body.add_child(_margin(hints))
	_body.add_child(_pad_top(_section(NConfig.text("lobby.highscore_title")), 36))
	_history()


func _pad_top(c: Control, px: int = 14) -> Control:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_top", px)
	m.add_child(c)
	return m


func _card(accent: bool = true) -> VBoxContainer:
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.ACCENT, 2.5, 26, Vector4(38, 32, 38, 32)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	pc.add_child(col)
	_slot = pc
	return col


var _slot: PanelContainer


func _active_card() -> Control:
	var col := _card()
	col.add_child(_label(colony.colony_name, 28, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("lobby.sol_progress", {"current": colony.tick, "limit": NRun.tick_limit()}), 20, NTheme.TEXT_2))
	var pb := NTheme.progress(colony.tick, NRun.tick_limit())
	pb.custom_minimum_size = Vector2(250, 10)
	pb.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	col.add_child(pb)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var go := Button.new()
	go.theme_type_variation = "Primary"
	go.text = NConfig.text("lobby.continue_button")
	go.custom_minimum_size = Vector2(0, 68)
	go.pressed.connect(func(): resume.emit())
	row.add_child(go)
	var ab := Button.new()
	ab.text = NConfig.text("lobby.abandon_button")
	ab.custom_minimum_size = Vector2(0, 68)
	ab.theme_type_variation = "Danger"
	ab.pressed.connect(func(): _confirm.popup_centered())
	row.add_child(ab)
	col.add_child(row)
	return _slot


func _pending_card() -> Control:
	var col := _card()
	col.add_child(_label(colony.colony_name, 28, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("lobby.colony_ready"), 20, NTheme.TEXT_2))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	_name_edit = LineEdit.new()
	_name_edit.text = colony.colony_name
	_name_edit.max_length = 50
	_name_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_name_edit.custom_minimum_size = Vector2(0, 64)
	_name_edit.add_theme_font_size_override("font_size", 24)
	row.add_child(_name_edit)
	var rn := Button.new()
	rn.text = NConfig.text("lobby.rename_button")
	rn.custom_minimum_size = Vector2(0, 64)
	rn.add_theme_color_override("font_color", NTheme.ACCENT)
	rn.add_theme_color_override("font_hover_color", NTheme.ACCENT)
	rn.pressed.connect(_rename)
	row.add_child(rn)
	col.add_child(row)
	var meta := HBoxContainer.new()
	meta.add_theme_constant_override("separation", 26)
	meta.add_child(_label("%s: %d" % [NConfig.text("lobby.tick_limit"), NRun.tick_limit()], 20, NTheme.TEXT_2, false))
	meta.add_child(_label("%s: %d" % [NConfig.text("lobby.supply_cap"), int(NConfig.game("supply.cap_max", 200))], 20, NTheme.TEXT_2, false))
	col.add_child(meta)
	var go := Button.new()
	go.theme_type_variation = "Primary"
	go.text = NConfig.text("lobby.start_button")
	go.custom_minimum_size = Vector2(0, 72)
	go.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	go.pressed.connect(func(): start.emit())
	col.add_child(go)
	return _slot


func _rename() -> void:
	var n := _name_edit.text.strip_edges()
	if n.length() < 2:
		return
	colony.colony_name = n
	colony_renamed.emit(n)
	rebuild()


func _history() -> void:
	var runs := NHistory.list()
	if runs.is_empty():
		_body.add_child(_margin(_label(NConfig.text("lobby.highscore_no_runs"), 20, NTheme.TEXT_2)))
		return
	for r in runs:
		var pc := PanelContainer.new()
		pc.add_theme_stylebox_override("panel", NTheme.card(NTheme.BG, NTheme.BORDER, Vector4(22, 14, 22, 14)))
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		var left := VBoxContainer.new()
		left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		left.add_child(_label(NConfig.text("lobby.run_number", {"id": r["id"]}), 22, NTheme.TEXT, false))
		left.add_child(_label(NConfig.text("lobby.highscore_ended", {"date": r["ended"]}), 17, NTheme.TEXT_2, false))
		left.add_child(_label("%s %d / %d   ·   %s %d / %d" % [NConfig.text("lobby.highscore_col_sol"), r["sol"], r["limit"], NConfig.text("lobby.highscore_col_tasks"), r["done"], r["total"]], 18, NTheme.TEXT_2, false))
		row.add_child(left)
		var win: bool = r["status"] == "completed"
		var right := VBoxContainer.new()
		right.add_child(_label(NConfig.text("lobby.status_completed" if win else "lobby.status_failed"), 18, NTheme.SUCCESS if win else NTheme.ACCENT, false))
		var sc := _label(str(r["score"]), 26, NTheme.TEXT, false)
		sc.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		right.add_child(sc)
		row.add_child(right)
		pc.add_child(row)
		_body.add_child(_margin(pc))
