# Techtree screen (Kenntnisse only for now): full-screen sheet with node cards, tap for the detail.
# Original: frontend/src/routes/(game)/techtree. Logic lives in NKnowledge; this only draws.
class_name NTechtreeSheet
extends Control

signal changed  # state changed (save + refresh the colony screen)
signal closed

const KIND_FILL := Color("#dcfce7")
const KIND_STRIPE := Color("#27ae60")
const KIND_FG := Color("#166534")

var colony: NColony
var _body: VBoxContainer
var _message: Label
var _selected := -1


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
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.ACCENT, 0, 0, Vector4(18, 12, 18, 12)))
	root.add_child(head)
	var row := HBoxContainer.new()
	head.add_child(row)
	var title := _label("TECHTREE", 30, NTheme.TEXT, false)
	title.add_theme_font_override("font", NTheme.display_font(4))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(title)
	var close := Button.new()
	close.text = NConfig.text("techtree.detail_close")
	close.pressed.connect(_on_close)
	row.add_child(close)
	root.add_child(_stripe_line())
	_message = _label("", 20, NTheme.DANGER)
	_message.visible = false
	root.add_child(_margin(_message))
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 12)
	scroll.add_child(_body)
	root.add_child(_legend())
	rebuild()


func rebuild() -> void:
	for ch in _body.get_children():
		ch.queue_free()
	if _selected >= 0:
		_build_detail(_selected)
	else:
		_build_list()


# ── list ──────────────────────────────────────────────────────────────────────

func _build_list() -> void:
	_body.add_child(_margin(_label(NConfig.text("techtree.type_research"), 22, NTheme.TEXT_2)))
	var ids := NConfig.knowledge_ids()
	# open cards first, locked ones last
	ids.sort_custom(func(a, b): return (NKnowledge.status(colony, a) == "locked") < (NKnowledge.status(colony, b) == "locked"))
	for id in ids:
		_body.add_child(_margin(_card(id)))


func _card(id: int) -> Control:
	var state := NKnowledge.status(colony, id)
	var card := NNodeCard.new()
	if state == "locked":
		card.tint(NTheme.LOCKED, NTheme.LOCKED_FG)
	else:
		card.tint(KIND_FILL, KIND_STRIPE)
	card.tapped.connect(func(): _open(id))
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(col)
	col.add_child(_ignore(_label(_name(id), 28)))
	var lv := NKnowledge.level(colony, id)
	col.add_child(_ignore(_label("%s %d/%d" % [NConfig.text("techtree.detail_level"), lv, NKnowledge.max_level(id)], 22, KIND_FG if state != "locked" else NTheme.LOCKED_FG)))
	var info := _state_text(id, state)
	if info != "":
		col.add_child(_ignore(_label(info, 19, NTheme.TEXT_2)))
	return card


func _state_text(id: int, state: String) -> String:
	match state:
		"max":
			return NConfig.text("techtree.error_max_level")
		"locked":
			return _needs_text(id)
		"gate":
			return NConfig.text("techtree.error_knowledge_cc_gate")
		"cap":
			return NConfig.text("techtree.knowledge_ap_cap_today", {"spent": int(NKnowledge.cap()), "cap": int(NKnowledge.cap())})
	return "AP %d/%d" % [NKnowledge.ap_spend(colony, id), NKnowledge.cost(colony, id)]


func _needs_text(id: int) -> String:
	var ref := NConfig.ref_research(id)
	var need := int(ref.get("required_building_id", 0))
	return "Braucht %s Stufe %d" % [NConfig.text("techtree.building_" + NConfig.building_key(need)), int(ref.get("required_building_level", 1))]


# ── detail ────────────────────────────────────────────────────────────────────

func _open(id: int) -> void:
	_selected = id
	_message.visible = false
	rebuild()


func _build_detail(id: int) -> void:
	var state := NKnowledge.status(colony, id)
	var key := NConfig.knowledge_key(id)
	var chip := PanelContainer.new()
	chip.add_theme_stylebox_override("panel", NTheme.box(KIND_FILL, KIND_STRIPE, 2, 6, Vector4(14, 4, 14, 4)))
	chip.add_child(_label("KENNTNIS", 20, KIND_FG, false))
	chip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_body.add_child(_margin(_label(_name(id).to_upper(), 34)))
	_body.add_child(_margin(chip))
	_body.add_child(_margin(_label("%s %d / %d" % [NConfig.text("techtree.detail_level").to_upper(), NKnowledge.level(colony, id), NKnowledge.max_level(id)], 24)))
	_body.add_child(_margin(_label(NConfig.text("knowledge." + key + "_desc"), 22, NTheme.TEXT_2)))
	if state == "locked":
		_body.add_child(_margin(_label(_needs_text(id), 22, NTheme.DANGER)))
	elif state != "max":
		var cost := NKnowledge.cost(colony, id)
		_body.add_child(_margin(_label("AP %d/%d" % [NKnowledge.ap_spend(colony, id), cost], 24)))
		var b := Button.new()
		b.text = "%s   1 AP" % NConfig.text("techtree.detail_ap_invest")
		b.theme_type_variation = "Primary"
		b.custom_minimum_size = Vector2(0, 76)
		b.disabled = NKnowledge.invest_blocker(colony, id) != ""
		b.pressed.connect(func(): _invest(id))
		_body.add_child(_margin(b))
		if state == "gate":
			_body.add_child(_margin(_label(NConfig.text("techtree.error_knowledge_cc_gate"), 20, NTheme.DANGER)))
		elif state == "cap":
			_body.add_child(_margin(_label(NKnowledge.error_text("knowledge_ap_cap"), 20, NTheme.TEXT_2)))
		elif colony.ap_left < 1:
			_body.add_child(_margin(_label(NKnowledge.error_text("no_ap"), 20, NTheme.TEXT_2)))
	var back := Button.new()
	back.text = "← " + NConfig.text("techtree.type_research")
	back.custom_minimum_size = Vector2(0, 64)
	back.pressed.connect(func():
		_selected = -1
		rebuild())
	_body.add_child(_margin(back))


func _invest(id: int) -> void:
	var before := NKnowledge.level(colony, id)
	var blocker := NKnowledge.invest(colony, id)
	if blocker != "":
		_message.text = NKnowledge.error_text(blocker)
		_message.visible = true
	else:
		_message.visible = false
		if NKnowledge.level(colony, id) > before:
			_message.text = NConfig.text("techtree.toast_level_reached", {"name": _name(id), "level": NKnowledge.level(colony, id)})
			_message.add_theme_color_override("font_color", KIND_FG)
			_message.visible = true
	changed.emit()
	rebuild()


# ── helpers ───────────────────────────────────────────────────────────────────

func _name(id: int) -> String:
	return NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(id))


func _on_close() -> void:
	if _selected >= 0:
		_selected = -1
		rebuild()
	else:
		closed.emit()


func _legend() -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	var sw := ColorRect.new()
	sw.color = KIND_STRIPE
	sw.custom_minimum_size = Vector2(20, 20)
	row.add_child(sw)
	row.add_child(_label(NConfig.text("techtree.legend_research"), 19, NTheme.TEXT_2, false))
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(18, 10, 18, 10)))
	pc.add_child(row)
	return pc


func _stripe_line() -> Control:
	var c := ColorRect.new()
	c.color = KIND_STRIPE
	c.custom_minimum_size = Vector2(0, 5)
	return c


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
