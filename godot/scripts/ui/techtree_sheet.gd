# Techtree screen: banded graph of buildings, knowledge, ships and advisors; tap a node for the detail.
# Original: frontend/src/routes/(game)/techtree. Graph data in NTechGraph, drawing in NTechGraphView.
class_name NTechtreeSheet
extends Control

signal changed  # state changed (save + refresh the colony screen)
signal closed
signal open_tile(q: int, r: int)  # "show this building on the map"
signal open_build  # "erect one in the colony"

const KIND_STRIPE := Color("#27ae60")

var colony: NColony
var _message: Label
var _selected := ""
var _view: NTechGraphView
var _graph_scroll: ScrollContainer
var _mode := "start"
var _dots: HBoxContainer
var _tween: Tween
var _width := 0.0
var _col := 0
var _press := Vector2.ZERO
var _start := Vector2.ZERO
var _speed := 0.0
var _fling: Tween
const FLING := 0.2  # seconds of coasting after a vertical swipe
var _pressed := false
var _axis := ""
var _detail_scroll: ScrollContainer
var _detail: VBoxContainer
var _controls: Control


func setup(c: NColony) -> void:
	colony = c
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = NTheme.BG
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var root := VBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)
	_message = _label("", 20, NTheme.DANGER)
	_message.visible = false
	root.add_child(_margin(_message))
	_controls = _controls_row()
	root.add_child(_controls)
	_graph_scroll = ScrollContainer.new()
	_graph_scroll.scroll_deadzone = 16  # lets a drag that starts on a node scroll (touch)
	_graph_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(_graph_scroll)
	_view = NTechGraphView.new()
	_view.setup(colony)
	_view.selected.connect(_on_select)
	_graph_scroll.add_child(_view)
	_graph_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_graph_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_graph_scroll.get_h_scroll_bar().value_changed.connect(_on_h_scroll)
	_graph_scroll.resized.connect(_on_graph_resized)
	_dots = HBoxContainer.new()
	_dots.alignment = BoxContainer.ALIGNMENT_CENTER
	_dots.add_theme_constant_override("separation", 14)
	root.add_child(_dots)
	_detail_scroll = ScrollContainer.new()
	_detail_scroll.scroll_deadzone = 16
	_detail_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_detail_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(_detail_scroll)
	_detail = VBoxContainer.new()
	_detail.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_detail.add_theme_constant_override("separation", 12)
	_detail_scroll.add_child(_detail)
	root.add_child(_legend())
	rebuild()


func rebuild() -> void:
	if _selected != "":
		_build_detail(_selected)
	else:
		_build_graph()


## The two views of the tree, as tabs; tapping "Start" again jumps back to the first column.
func _controls_row() -> Control:
	var box := VBoxContainer.new()
	var items := [["start", NConfig.text("techtree.view_start")], ["overview", NConfig.text("techtree.view_overview")]]
	box.add_child(NTheme.tab_bar(items, _mode, _set_mode))
	return box


func _set_mode(mode: String) -> void:
	_mode = mode
	for ch in _controls.get_children():
		_controls.remove_child(ch)
		ch.queue_free()
	var bar := _controls_row()
	for ch in bar.get_children():
		bar.remove_child(ch)
		_controls.add_child(ch)
	bar.free()
	_stop_tweens()
	if mode == "overview":
		_overview()
	else:
		_show_start()


# ── graph ─────────────────────────────────────────────────────────────────────

func _build_graph() -> void:
	_graph_scroll.visible = true
	_dots.visible = _mode == "start"
	_detail_scroll.visible = false
	_controls.visible = true
	_view.refresh()


func _on_select(key: String) -> void:
	_selected = key
	_message.visible = false
	rebuild()


## One column fills the width; the neighbours peek in at the edges.
func _on_graph_resized() -> void:
	var w := _graph_scroll.size.x
	if w > 1.0 and w != _width:
		_width = w
		if _mode == "overview":
			_overview()
		else:
			_show_start()


func _show_start() -> void:
	_view.set_view_width(_width)
	_dots.visible = true
	await get_tree().process_frame  # the scroll range follows the new content size
	_graph_scroll.scroll_vertical = 0
	_col = _view.root_column()
	_graph_scroll.scroll_horizontal = _col_scroll(_col)
	_rebuild_dots()


func _col_scroll(col: int) -> int:
	return roundi(col * NTechGraphView.PX * _view.zoom)


func _nearest_column() -> int:
	return clampi(roundi(_graph_scroll.scroll_horizontal / (NTechGraphView.PX * _view.zoom)), 0, NTechGraphView.COLUMNS - 1)


func _on_h_scroll(v: float) -> void:
	_view.band_x = v / _view.zoom
	_view.queue_redraw()


func go_to(col: int) -> void:
	_col = clampi(col, 0, NTechGraphView.COLUMNS - 1)
	_rebuild_dots()
	if _tween:
		_tween.kill()
	_tween = create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_tween.tween_property(_graph_scroll, "scroll_horizontal", _col_scroll(_col), 0.22)


func _rebuild_dots() -> void:
	for ch in _dots.get_children():
		_dots.remove_child(ch)
		ch.queue_free()
	for i in NTechGraphView.COLUMNS:
		var d := Button.new()
		d.flat = true
		d.custom_minimum_size = Vector2(40, 40)
		var ic := NIcon.label("circle-fill", 16 if i == _col else 12, NTheme.ACCENT if i == _col else NTheme.BORDER_STRONG)
		ic.set_anchors_preset(Control.PRESET_FULL_RECT)
		ic.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		d.add_child(ic)
		d.pressed.connect(go_to.bind(i))
		_dots.add_child(d)


## A gesture is either a column swipe (horizontal) or a scroll (vertical), as in the original.
## Both are driven here: the ScrollContainer's own touch drag would fight the column snap.
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or not _graph_scroll.visible or not _view.column_mode():
		return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			if _graph_scroll.get_global_rect().has_point(e.position):
				_stop_tweens()
				_press = e.position
				_start = Vector2(_graph_scroll.scroll_horizontal, _graph_scroll.scroll_vertical)
				_col = _nearest_column()
				_axis = ""
				_speed = 0.0
				_pressed = true
		elif _pressed:
			_pressed = false
			var dx: float = e.position.x - _press.x
			if _axis == "v":
				_fling = create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
				_fling.tween_property(_graph_scroll, "scroll_vertical", maxi(0, _graph_scroll.scroll_vertical - int(_speed * FLING)), 0.5)
			go_to(NTechGraphView.snap_column(_col, dx, NTechGraphView.PX * _view.zoom) if _axis == "h" else _col)
	elif e is InputEventMouseMotion and _pressed:
		var d: Vector2 = e.position - _press
		if _axis == "" and d.length() > NTechGraphView.TAP_SLOP:
			_axis = "h" if absf(d.x) > absf(d.y) else "v"
		if _axis == "h":
			_graph_scroll.scroll_horizontal = int(_start.x - d.x)
		elif _axis == "v":
			_speed = e.velocity.y
			_graph_scroll.scroll_vertical = int(_start.y - d.y)
		get_viewport().set_input_as_handled()


func _stop_tweens() -> void:
	for t in [_tween, _fling]:
		if t:
			t.kill()


func _focus(key: String) -> void:
	var c := _view.node_center(key)
	_graph_scroll.scroll_horizontal = int(maxf(0.0, c.x - _graph_scroll.size.x / 2.0))
	_graph_scroll.scroll_vertical = int(maxf(0.0, c.y - _graph_scroll.size.y / 2.0))


## The whole tree at once, as large as the free area allows.
func _overview() -> void:
	_dots.visible = false
	await get_tree().process_frame  # the area grows once the dots are gone
	_view.set_overview(_graph_scroll.size)
	_graph_scroll.scroll_horizontal = 0
	_graph_scroll.scroll_vertical = 0


# ── detail ────────────────────────────────────────────────────────────────────

func _build_detail(key: String) -> void:
	_dots.visible = false
	_graph_scroll.visible = false
	_controls.visible = false
	_detail_scroll.visible = true
	for ch in _detail.get_children():
		ch.queue_free()
	var n := _view.node(key)
	if n.is_empty():
		_selected = ""
		rebuild()
		return
	var type: String = n["type"]
	var pal: Array = NTechGraphView.CAT[type]
	var row := _ref_row(type, int(n["id"]))
	var chip := PanelContainer.new()
	chip.add_theme_stylebox_override("panel", NTheme.box(pal[2], pal[0], 2, 6, Vector4(14, 4, 14, 4)))
	chip.add_child(_label(NConfig.text("techtree.type_" + type).to_upper(), 20, pal[1], false))
	chip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_add(_label(String(n["name"]).to_upper(), 34))
	_add(chip)
	var hide_numbers: bool = _view.preview and type == "research"
	var max_level := _max_level(type, int(n["id"]))
	if (type == "building" and not _is_instanced(row) and n["level"] > 0) or (type == "research" and n["level"] > 0):
		_add(_label("%s %d%s" % [NConfig.text("techtree.detail_level").to_upper(), n["level"], (" / %d" % max_level) if max_level > 0 and not hide_numbers else ""], 24))
	else:
		_add(_label(_status_label(n), 22, pal[1]))
	var desc := NTechGraph.description(type, row)
	if desc != "":
		_add(_label(desc, 22, NTheme.TEXT_2))
	_effects(n, type, row, hide_numbers)
	match type:
		"research":
			_research_actions(n, hide_numbers)
		"building":
			_building_extras(n, row)
		"ship":
			if n["level"] > 0:
				_add(_label("%s: %d%s" % [NConfig.text("techtree.detail_count"), colony.ships.filter(func(s): return int(s["ship_id"]) == int(n["id"])).size(), (" / %d" % NHangar.MAX_BAY) if NHangar.level(colony) > 0 else ""], 22))
		"personell":
			var cfg := NConfig.advisor(str(row["name"]).trim_prefix("techs_"))
			if cfg.has("credits"):
				_add(_label("%s: %d" % [NConfig.text("techtree.detail_advisor_cost"), int(cfg["credits"])], 22))
			_add(_label(NConfig.text("techtree.detail_advisor_link"), 20, NTheme.ACCENT))
	var back := Button.new()
	back.text = NConfig.text("techtree.detail_close")
	back.custom_minimum_size = Vector2(0, 64)
	back.pressed.connect(func():
		_selected = ""
		_view.selected_key = ""
		rebuild())
	_add(back)


func _link(key: String, cb: Callable) -> void:
	var b := Button.new()
	b.text = NConfig.text(key) + " →"
	b.custom_minimum_size = Vector2(0, 56)
	b.pressed.connect(cb)
	_add(b)


func _effects(n: Dictionary, type: String, row: Dictionary, hide_numbers: bool) -> void:
	var req: Array = n["required"]
	if not req.is_empty():
		_add(_label(NConfig.text("techtree.detail_required") + ": " + ", ".join(req), 20, NTheme.TEXT_2))
	var cur: Array = []
	var nxt: Array = []
	if type == "building":
		cur = NTechGraph.unlocks_at(colony, int(n["id"]), int(n["level"]))
		nxt = NTechGraph.unlocks_at(colony, int(n["id"]), int(n["level"]) + 1)
	elif type == "research":
		var kk := str(row["name"]).trim_prefix("knowledge_")
		cur = NTechGraph.knowledge_effects(kk, int(n["level"]))
		nxt = [] if hide_numbers else NTechGraph.knowledge_effects(kk, int(n["level"]) + 1)
	if not cur.is_empty():
		_add(_label(NConfig.text("techtree.detail_effects_current_level") + ": " + ", ".join(cur), 20))
	if not nxt.is_empty():
		_add(_label(NConfig.text("techtree.detail_effects_next_level") + ": " + ", ".join(nxt), 20))


func _building_extras(n: Dictionary, row: Dictionary) -> void:
	var insts := colony.instances_of(int(n["id"]))
	var max_i: Variant = NConfig.building(int(n["id"])).get("max_instances", null)
	if _is_instanced(row) and not insts.is_empty():
		_add(_label("%s: %d%s" % [NConfig.text("techtree.detail_instances"), insts.size(), (" / %d" % int(max_i)) if max_i != null else ""], 22))
	if not insts.is_empty():
		_add(_label(NConfig.text("techtree.detail_instance_list"), 20, NTheme.TEXT_2))
		var cfg_max: Variant = NConfig.building(int(n["id"])).get("max_level", null)
		for b in insts:
			var t := NConfig.text("techtree.detail_instance_construction") if int(b["level"]) == 0 else (NConfig.text("techtree.detail_instance_level", {"level": b["level"], "max": int(cfg_max)}) if cfg_max != null else NConfig.text("techtree.detail_instance_level_uncapped", {"level": b["level"]}))
			if int(b["level"]) > 0:
				t += " · " + NConfig.text("techtree.detail_instance_condition", {"sp": int(roundf(b["status"])), "max": int(NConfig.building(int(n["id"])).get("max_status_points", 20))})
			_add(_label(t, 20))
			if b["placed"]:
				var q: int = b["tile_x"]
				var r: int = b["tile_y"]
				_link("techtree.detail_instance_tile_link", func(): open_tile.emit(q, r))
	var cap_i := int(max_i) if max_i != null else (99 if _is_instanced(row) else 1)
	if n["status"] != "locked" and insts.size() < cap_i:
		_link("techtree.detail_colony_link", func(): open_build.emit())
	if int(n["id"]) == NColony.HARVESTER:
		_add(_label(NConfig.text("techtree.detail_harvester_acquire_hint"), 20, NTheme.TEXT_2))


func _research_actions(n: Dictionary, preview: bool) -> void:
	var id := int(n["id"])
	var state := NKnowledge.status(colony, id)
	if preview:
		var rough := _rough(id)
		if rough != "" and n["status"] != "built":
			_add(_label(NConfig.text("techtree.preview_bonus_label") + ": " + rough, 22))
		if n["status"] == "locked":
			_add(_label(NConfig.text("techtree.preview_reason_label") + ": " + ", ".join(n["required"]), 20, NTheme.DANGER))
			return
		if state == "max":
			return
		var b := _invest_button(id)
		_add(b)
		_add(_label(NConfig.text("techtree.preview_lab_adds"), 20, NTheme.TEXT_2))
		var lab := Button.new()
		lab.text = NConfig.text("techtree.preview_to_lab") + " →"
		lab.pressed.connect(func():
			_selected = ""
			rebuild()
			_focus("building-31")
			_view.selected_key = "building-31")
		_add(lab)
		return
	if state == "locked":
		return
	if state != "max":
		_add(_label("AP %d/%d" % [NKnowledge.ap_spend(colony, id), NKnowledge.cost(colony, id)], 24))
		var b := _invest_button(id)
		_add(b)


func _invest_button(id: int) -> Button:
	var row := {"ap_spend": NKnowledge.ap_spend(colony, id), "ap_for_levelup": NKnowledge.cost(colony, id), "cap_at_start": true}
	var cap: Variant = NKnowledge.cap_for(colony)
	if cap != null:
		var left := NKnowledge.cap_remaining(colony, id)
		row["ap_cap"] = {"cap": int(cap), "spent": int(cap) - left, "remaining": left}
	var blocker := NKnowledge.invest_blocker(colony, id)
	var reason := "" if blocker == "" else (NConfig.text("colony.reason_ap") if blocker == "no_ap" else NKnowledge.error_text(blocker))
	var b := NApButton.make(NConfig.text("techtree.detail_ap_invest"), row, [NTheme.ap_chip(1, "research", colony.ap_left < 1)], reason)
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.pressed.connect(func(): _invest(id))
	return b


func _rough(id: int) -> String:
	var spend := NKnowledge.ap_spend(colony, id)
	var threshold := NKnowledge.cost(colony, id)
	if spend <= 0 or threshold <= 0:
		return ""
	var frac := float(spend) / threshold
	var band := 1
	for upper in NConfig.game("knowledge_rough_progress_bands", []):
		if frac < float(upper):
			break
		band += 1
	return NConfig.text("knowledge.rough_progress_%d" % band)


func _invest(id: int) -> void:
	var before := NKnowledge.level(colony, id)
	var blocker := NKnowledge.invest(colony, id)
	if blocker != "":
		_message.text = NKnowledge.error_text(blocker)
		_message.add_theme_color_override("font_color", NTheme.DANGER)
		_message.visible = true
	else:
		_message.visible = false
		if NKnowledge.level(colony, id) > before:
			_message.text = NConfig.text("techtree.toast_level_reached", {"name": NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(id)), "level": NKnowledge.level(colony, id)})
			_message.add_theme_color_override("font_color", NTheme.SUCCESS)
			_message.visible = true
	changed.emit()
	_view.refresh()
	rebuild()


func _status_label(n: Dictionary) -> String:
	if n["type"] == "personell":
		return NConfig.text("techtree.advisor_" + ("hired" if n["status"] == "built" else n["status"]))
	return NConfig.text("techtree.status_" + n["status"])


func _ref_row(type: String, id: int) -> Dictionary:
	for r in NConfig.ref_rows(type):
		if int(r["id"]) == id:
			return r
	return {}


func _is_instanced(row: Dictionary) -> bool:
	return int(row.get("is_instanced", 0)) == 1


func _max_level(type: String, id: int) -> int:
	if type == "research":
		return NKnowledge.max_level(id)
	var m: Variant = _ref_row(type, id).get("max_level", null)
	return 0 if m == null else int(m)


# ── helpers ───────────────────────────────────────────────────────────────────

func _add(c: Control) -> void:
	_detail.add_child(_margin(c))


func _on_close() -> void:
	if _selected != "":
		_selected = ""
		_view.selected_key = ""
		rebuild()
	else:
		closed.emit()


func _legend() -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	for item in [["building", "legend_building"], ["research", "legend_research"], ["ship", "legend_ship"], ["personell", "legend_advisor"]]:
		var sw := ColorRect.new()
		sw.color = NTechGraphView.CAT[item[0]][0]
		sw.custom_minimum_size = Vector2(18, 18)
		row.add_child(sw)
		row.add_child(_label(NConfig.text("techtree." + item[1]), 17, NTheme.TEXT_2, false))
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(14, 8, 14, 8)))
	pc.add_child(row)
	return pc


func _margin(child: Control) -> Control:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 18)
	m.add_theme_constant_override("margin_right", 18)
	m.add_child(child)
	return m


func _ignore(c: Control) -> Control:
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	# Wrapping labels collapse to one character inside shrink-wrapped containers (chips, legend).
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l
