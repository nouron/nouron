# Techtree screen: banded graph of buildings, knowledge, ships and advisors; tap a node for the detail.
# Original: frontend/src/routes/(game)/techtree. Graph data in NTechGraph, drawing in NTechGraphView.
class_name NTechtreeSheet
extends Control

signal changed  # state changed (save + refresh the colony screen)
signal closed

const KIND_STRIPE := Color("#27ae60")

var colony: NColony
var _message: Label
var _selected := ""
var _view: NTechGraphView
var _graph_scroll: ScrollContainer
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
	var head := NTheme.screen_header("Techtree")
	root.add_child(head)
	_message = _label("", 20, NTheme.DANGER)
	_message.visible = false
	root.add_child(_margin(_message))
	_controls = _controls_row()
	root.add_child(_controls)
	_graph_scroll = ScrollContainer.new()
	_graph_scroll.scroll_deadzone = 16  # lets a drag that starts on a node scroll (touch)
	_graph_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(_graph_scroll)
	_graph_scroll.scroll_ended.connect(_snap_column)
	_view = NTechGraphView.new()
	_view.setup(colony)
	_view.selected.connect(_on_select)
	_graph_scroll.add_child(_view)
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


func _controls_row() -> Control:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 6)
	for item in [["+", func(): _view.set_zoom(_view.zoom * 1.25)], ["−", func(): _view.set_zoom(_view.zoom / 1.25)], [NConfig.text("techtree.view_start"), func():
			_view.set_zoom(0.8)
			_graph_scroll.scroll_horizontal = 0
			_graph_scroll.scroll_vertical = 0], [NConfig.text("techtree.view_overview"), _overview]]:
		var b := Button.new()
		b.text = item[0]
		b.pressed.connect(item[1])
		h.add_child(b)
	return _margin(h)


# ── graph ─────────────────────────────────────────────────────────────────────

func _build_graph() -> void:
	_graph_scroll.visible = true
	_detail_scroll.visible = false
	_controls.visible = true
	_view.refresh()


func _on_select(key: String) -> void:
	_selected = key
	_message.visible = false
	rebuild()


## Phone behaviour of the original: after a swipe settle on the nearest of the four columns.
func _snap_column() -> void:
	if not _graph_scroll.visible:
		return
	var z: float = _view.zoom
	var f := ((_graph_scroll.scroll_horizontal + _graph_scroll.size.x / 2.0) / z - NTechGraphView.LEFT - NTechGraphView.NW / 2.0) / NTechGraphView.PX
	var col := clampi(roundi(f), 0, 3)
	var tx := int(maxf(0.0, (NTechGraphView.LEFT + col * NTechGraphView.PX + NTechGraphView.NW / 2.0) * z - _graph_scroll.size.x / 2.0))
	create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT).tween_property(_graph_scroll, "scroll_horizontal", tx, 0.22)


func _focus(key: String) -> void:
	var c := _view.node_center(key)
	_graph_scroll.scroll_horizontal = int(maxf(0.0, c.x - _graph_scroll.size.x / 2.0))
	_graph_scroll.scroll_vertical = int(maxf(0.0, c.y - _graph_scroll.size.y / 2.0))


func _overview() -> void:
	_view.set_zoom(0.4)
	_graph_scroll.scroll_horizontal = 0
	_graph_scroll.scroll_vertical = 0


# ── detail ────────────────────────────────────────────────────────────────────

func _build_detail(key: String) -> void:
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
		b.disabled = colony.ap_left < 1 or state == "cap"
		_add(b)
		if state == "cap":
			_add(_label(NConfig.text("techtree.preview_cap_reached"), 20, NTheme.TEXT_2))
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
		b.disabled = NKnowledge.invest_blocker(colony, id) != ""
		_add(b)
		if state == "gate":
			_add(_label(NConfig.text("techtree.error_knowledge_cc_gate"), 20, NTheme.DANGER))
		elif state == "cap":
			_add(_label(NKnowledge.error_text("knowledge_ap_cap"), 20, NTheme.TEXT_2))
		elif colony.ap_left < 1:
			_add(_label(NKnowledge.error_text("no_ap"), 20, NTheme.TEXT_2))


func _invest_button(id: int) -> Button:
	var b := Button.new()
	b.theme_type_variation = "Primary"
	NTheme.chip_button(b, NConfig.text("techtree.detail_ap_invest"), [NTheme.ap_chip(1, "research", colony.ap_left < 1)])
	b.custom_minimum_size = Vector2(0, 76)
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
