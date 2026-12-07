# Advisors screen (Berater): four slots, hire / promote / fire. Logic lives in NAdvisor; this only draws.
# Original: frontend/src/routes/(game)/advisors.
class_name NAdvisorSheet
extends Control

signal changed
signal closed

var colony: NColony
var _body: VBoxContainer
var _message: Label
var _confirm: ConfirmationDialog
var _fire_key := ""
var _index := 0  # carousel position (one slot per page)
var _drag_from := -1.0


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
	var title := _label(NConfig.text("advisors.ui_title").to_upper(), 30, NTheme.TEXT, false)
	title.add_theme_font_override("font", NTheme.display_font(4))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(title)
	var close := Button.new()
	close.text = NConfig.text("techtree.detail_close")
	close.pressed.connect(func(): closed.emit())
	row.add_child(close)
	var line := ColorRect.new()
	line.color = NTheme.ACCENT
	line.custom_minimum_size = Vector2(0, 4)
	root.add_child(line)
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
	_confirm = ConfirmationDialog.new()
	_confirm.dialog_autowrap = true
	_confirm.min_size = Vector2i(620, 0)
	_confirm.ok_button_text = NConfig.text("advisors.dialog_fire")
	_confirm.cancel_button_text = NConfig.text("advisors.dialog_cancel")
	_confirm.confirmed.connect(_do_fire)
	add_child(_confirm)
	rebuild()


func rebuild() -> void:
	for ch in _body.get_children():
		ch.queue_free()
	var info := NAdvisor.slot_info(colony)
	_body.add_child(_margin(_label("%s %d / %d   ·   %s %d" % [NConfig.text("advisors.ui_slots"), info["used"], info["max"], NConfig.text("resources.res_credits"), colony.credits], 22, NTheme.TEXT_2, false)))
	var slots := NAdvisor.slots(colony)
	_index = clampi(_index, 0, maxi(0, slots.size() - 1))
	if not slots.is_empty():
		_body.add_child(_margin(_slot_card(slots[_index])))
	var dots := HBoxContainer.new()
	dots.alignment = BoxContainer.ALIGNMENT_CENTER
	dots.add_theme_constant_override("separation", 14)
	for i in slots.size():
		var d := Button.new()
		d.flat = true
		d.custom_minimum_size = Vector2(40, 40)
		d.add_child(NIcon.label("circle-fill", 16 if i == _index else 12, NTheme.ACCENT if i == _index else NTheme.BORDER_STRONG))
		d.get_child(0).set_anchors_preset(Control.PRESET_FULL_RECT)
		d.get_child(0).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		d.get_child(0).vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		d.get_child(0).mouse_filter = Control.MOUSE_FILTER_IGNORE
		var idx := i
		d.pressed.connect(func(): go_to(idx))
		dots.add_child(d)
	_body.add_child(dots)


func go_to(i: int) -> void:
	_index = i
	rebuild()


## Horizontal swipe flips the page.
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree():
		return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_drag_from = e.position.x
		elif _drag_from >= 0.0:
			var dx: float = e.position.x - _drag_from
			_drag_from = -1.0
			if absf(dx) > 120.0:
				go_to(clampi(_index + (-1 if dx > 0 else 1), 0, NAdvisor.slots(colony).size() - 1))


const PREREQ := {"scientist": ["sciencelab", "techtree.building_sciencelab"], "pilot": ["hangar", "techtree.building_hangar"], "trader": ["cantina", "techtree.building_bar"]}
var _hire_btn: Button
var _hire_cost: Label


## Phone layout of the original: portrait fills the card, the building prerequisite is a tag top right,
## name/effects/actions sit on a glass panel over the lower part.
func _slot_card(s: Dictionary) -> Control:
	var locked: bool = s["state"] == "locked"
	_hire_btn = null
	_hire_cost = null
	var card := Control.new()
	card.custom_minimum_size = Vector2(0, 760)
	card.clip_contents = true
	var base := PanelContainer.new()
	base.set_anchors_preset(Control.PRESET_FULL_RECT)
	base.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.LOCKED if locked else NTheme.SURFACE, NTheme.BORDER_STRONG if locked else NTheme.ACCENT, 2, 22, Vector4(0, 0, 0, 0)))
	card.add_child(base)
	var key: String = s["key"]
	var portrait: String = {"engineer": "construction_master_male", "scientist": "analyst_female", "pilot": "pilot_male", "trader": "trader_female"}.get(key, "")
	if portrait != "" and not s["path_open"]:
		var tr := TextureRect.new()
		tr.texture = load("res://assets/img/advisors/%s.webp" % portrait)
		tr.set_anchors_preset(Control.PRESET_FULL_RECT)
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tr.modulate = Color(1, 1, 1, 0.38) if locked else Color.WHITE
		card.add_child(tr)
	if not s["path_open"]:
		card.add_child(_prereq_tag(key, int(s["cc_required"])))
	var glass := PanelContainer.new()
	glass.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	glass.grow_vertical = Control.GROW_DIRECTION_BEGIN
	glass.add_theme_stylebox_override("panel", NTheme.box(Color(1, 1, 1, 0.94), Color.TRANSPARENT, 0, 0, Vector4(20, 16, 20, 40)))
	card.add_child(glass)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	glass.add_child(col)
	if s["path_open"]:
		col.add_child(_label(NConfig.text("advisors.ui_path_pending"), 26, NTheme.LOCKED_FG if locked else NTheme.TEXT))
		col.add_child(_label(NConfig.text("advisors.desc_path_open"), 20, NTheme.TEXT_2))
		if locked:
			col.add_child(_label(NConfig.text("advisors.ui_cc_required", {"level": s["cc_required"]}), 20, NTheme.LOCKED_FG))
		return card
	col.add_child(_label(NConfig.text("advisors." + key), 28, NTheme.LOCKED_FG if locked else NTheme.TEXT))
	col.add_child(_label(NConfig.text("advisors.effects_" + key), 20, NTheme.TEXT_2))
	if locked:
		col.add_child(_label(NConfig.text("advisors.ui_cc_required", {"level": s["cc_required"]}), 20, NTheme.LOCKED_FG))
		return card
	var a: Dictionary = s["advisor"]
	if a.is_empty():
		col.add_child(_label(NConfig.text("advisors." + key + "_desc"), 20, NTheme.TEXT_2))
		col.add_child(_label("%s: %d Cr %s   ·   +%d AP" % [NConfig.text("advisors.dialog_upkeep"), NAdvisor.upkeep(1), NConfig.text("advisors.ui_terms_per_sol"), NAdvisor.ap_per_rank(1)], 20, NTheme.TEXT_2))
		var cost := NAdvisor.hire_cost(key)
		var short := colony.credits < cost
		var hire := Button.new()
		hire.theme_type_variation = "Primary"
		hire.text = NConfig.text("advisors.dialog_hire")
		hire.alignment = HORIZONTAL_ALIGNMENT_LEFT
		hire.custom_minimum_size = Vector2(0, 64)
		hire.disabled = short
		hire.pressed.connect(func(): _act(NAdvisor.hire(colony, key), "advisors.hired"))
		var chip := _label("%d CR" % cost, 22, NTheme.DANGER if short else Color.WHITE, false)
		chip.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
		chip.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		chip.offset_right = -20
		chip.mouse_filter = Control.MOUSE_FILTER_IGNORE
		hire.add_child(chip)
		col.add_child(hire)
		_hire_btn = hire
		_hire_cost = chip
		return card
	var rank := int(a["rank"])
	var out := NAdvisor.is_unavailable(a, colony.tick)
	col.add_child(_label("%s · %s" % [NAdvisor.RANK_NAMES[rank], NConfig.text("advisors.ui_inactive_until", {"tick": int(a["unavailable_until"])}) if out else NConfig.text("advisors.ui_active")], 22, NTheme.DANGER if out else NTheme.SUCCESS))
	var next: Variant = NConfig.game("advisor.rank_thresholds." + str(rank), null)
	var prog := "%s: %d" % [NConfig.text("advisors.ui_ticks"), a["active_ticks"]]
	prog += (" / %d" % int(next)) if next != null else "  (%s)" % NConfig.text("advisors.ui_max")
	col.add_child(_label(prog, 20, NTheme.TEXT))
	col.add_child(_label("+%d AP   ·   %s %d Cr %s" % [NAdvisor.ap_per_rank(rank), NConfig.text("advisors.dialog_upkeep"), NAdvisor.upkeep(rank), NConfig.text("advisors.ui_terms_per_sol")], 20, NTheme.TEXT_2))
	if rank < 3:
		var cost := int(NConfig.game("advisor.promotion_costs." + str(rank + 1), 0))
		var pb := Button.new()
		pb.text = "%s   %d Cr" % [NConfig.text("advisors.ui_promote"), cost]
		pb.custom_minimum_size = Vector2(0, 64)
		pb.disabled = next == null or int(a["active_ticks"]) < int(next)
		pb.pressed.connect(func(): _act(NAdvisor.promote(colony, key), "advisors.promoted"))
		col.add_child(pb)
	var fb := Button.new()
	fb.text = NConfig.text("advisors.dialog_fire")
	fb.custom_minimum_size = Vector2(0, 64)
	fb.pressed.connect(func():
		_fire_key = key
		_confirm.title = NConfig.text("advisors.dialog_fire_title")
		_confirm.dialog_text = "%s %s" % [NConfig.text("advisors." + key), NConfig.text("advisors.dialog_fire_confirm")]
		_confirm.popup_centered())
	col.add_child(fb)
	return card




func _prereq_tag(key: String, cc_level: int) -> Control:
	var tag := PanelContainer.new()
	tag.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tag.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tag.offset_top = 12
	tag.offset_right = -12
	tag.add_theme_stylebox_override("panel", NTheme.box(Color(1, 1, 1, 0.85), Color.TRANSPARENT, 0, 10, Vector4(8, 6, 8, 6)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	tag.add_child(row)
	row.add_child(_prereq_icon("command-center", "KZ %d" % cc_level))
	if PREREQ.has(key):
		row.add_child(_label("+", 20, NTheme.TEXT_2, false))
		row.add_child(_prereq_icon(PREREQ[key][0], NConfig.text(PREREQ[key][1])))
	return tag


func _prereq_icon(slug: String, caption: String) -> Control:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	var t := TextureRect.new()
	t.texture = load("res://assets/img/buildings/%s.webp" % slug)
	t.custom_minimum_size = Vector2(52, 52)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	v.add_child(t)
	var l := _label(caption, 14, NTheme.TEXT_2, false)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(l)
	return v


func _do_fire() -> void:
	NAdvisor.fire(colony, _fire_key)
	_act("", "advisors.fired")


func _act(blocker: String, ok_key: String) -> void:
	_message.visible = true
	if blocker == "":
		_message.text = NConfig.text(ok_key)
		_message.add_theme_color_override("font_color", NTheme.SUCCESS)
	else:
		var key := "advisors.error_" + blocker
		var txt := NConfig.text(key)
		if txt == key:
			txt = NConfig.text("advisors.error_promotion_" + blocker)
		if txt.begins_with("advisors."):
			txt = NConfig.text("advisors.error_generic")
		_message.text = txt
		_message.add_theme_color_override("font_color", NTheme.DANGER)
	changed.emit()
	rebuild()


func _margin(c: Control) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 16)
	m.add_theme_constant_override("margin_right", 16)
	m.add_theme_constant_override("margin_top", 4)
	m.add_child(c)
	return m


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l
