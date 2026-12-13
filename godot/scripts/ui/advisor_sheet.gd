# Advisors screen (Berater): four slots, hire / promote / fire. Logic lives in NAdvisor; this only draws.
# Original: frontend/src/routes/(game)/advisors.
class_name NAdvisorSheet
extends Control

signal changed
signal closed

var colony: NColony
var _body: VBoxContainer
var _message: Label
var _confirm: NDialog
var _fire_key := ""
var _index := 0  # carousel position (one slot per page)
var _swipe := NSwipe.new()
var _card: Control
var _area: Control
var _track: Control
var _credits: Control
var _busy := false  # a button is showing its confirmation; nothing else reacts meanwhile
var _typed := {}  # card index -> info has been typed in already
var _reveal := false  # the next rebuild slides the new button in
var _sol := -1  # messages do not outlive their Sol
const HOLD := 1.0  # seconds the confirmation stays on the button
const DRAWER := 64.0
var _tween: Tween
var _dots: HBoxContainer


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
	root.add_child(NTheme.top_gap())
	_message = _label("", 20, NTheme.DANGER)
	_message.visible = false
	root.add_child(_margin(_message))
	_area = Control.new()
	_area.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_area.clip_contents = true
	root.add_child(_area)
	_track = Control.new()
	_track.set_anchors_preset(Control.PRESET_FULL_RECT)
	_track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_area.add_child(_track)
	_area.resized.connect(func(): _track.position.x = -_index * _area.size.x)
	_dots = HBoxContainer.new()
	_dots.alignment = BoxContainer.ALIGNMENT_CENTER
	_dots.add_theme_constant_override("separation", 14)
	root.add_child(_dots)
	_confirm = NDialog.new()
	_confirm.ok_variation = "Danger"  # firing loses the advisor: danger, never the accent face
	_confirm.setup("", "", NConfig.text("advisors.dialog_fire"), NConfig.text("advisors.dialog_cancel"))
	_confirm.confirmed.connect(_do_fire)
	add_child(_confirm)
	rebuild()


## All cards sit side by side in one strip, so paging moves it without building anything.
func rebuild() -> void:
	for box in [_track, _dots]:
		for ch in box.get_children():
			box.remove_child(ch)
			ch.queue_free()
	if _credits != null:
		_area.remove_child(_credits)
		_credits.queue_free()
	if _sol != colony.tick:
		_sol = colony.tick
		_message.visible = false
		_typed.clear()
	var slots := NAdvisor.slots(colony)
	_index = clampi(_index, 0, maxi(0, slots.size() - 1))
	for i in slots.size():
		var card := _slot_card(slots[i])
		card.anchor_left = i
		card.anchor_right = i + 1
		card.anchor_bottom = 1.0
		_track.add_child(card)
		if is_inside_tree() and not _typed.has(i):
			_hide_info(card)
	# credits as in the colony's resource rail, over the portrait
	_show_credits()
	_track.position.x = -_index * _area.size.x
	_show_current()
	_type_current()
	if _reveal:
		_reveal = false
		_slide_drawer()


## Credits as in the colony's resource rail, over the portrait.
func _show_credits() -> void:
	if _credits != null and is_instance_valid(_credits) and _credits.get_parent() != null:
		_area.remove_child(_credits)
		_credits.queue_free()
	_credits = NTheme.resource_chip("res_credits", "CR", str(colony.credits))
	_credits.position = Vector2(10, 10)
	_area.add_child(_credits)


func _ready() -> void:
	for card in _track.get_children():
		_hide_info(card)
	_type_current()


## The text labels of a card's info panel, top to bottom.
func _info_labels(n: Node) -> Array:
	var out := []
	if n is Label and n.has_meta("info"):
		out.append(n)
	for ch in n.get_children():
		out.append_array(_info_labels(ch))
	return out


func _hide_info(card: Node) -> void:
	for l in _info_labels(card):
		l.visible_characters_behavior = TextServer.VC_CHARS_AFTER_SHAPING  # no re-layout while typing
		l.visible_ratio = 0.0


## Types the current card's facts in, once per card.
func _type_current() -> void:
	if not is_inside_tree() or _card == null or _typed.has(_index):
		return
	_typed[_index] = true
	var t := _card.create_tween()
	for l in _info_labels(_card):
		t.tween_property(l, "visible_ratio", 1.0, clampf(l.text.length() * 0.012, 0.04, 0.25))


func _slide_drawer() -> void:
	var drawer: Control = _card.get_meta("drawer", null) if _card != null else null
	if drawer == null or not is_inside_tree():
		return
	drawer.custom_minimum_size.y = 0.0
	drawer.create_tween().tween_property(drawer, "custom_minimum_size:y", DRAWER, 0.45).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)


## The pressed button says what happened, in green with a check mark.
func _show_done(b: Button, key: String) -> void:
	b.set_meta("held", true)
	b.text = ""
	for ch in b.get_children():
		b.remove_child(ch)
		ch.queue_free()
	var face := NTheme.box(NTheme.SUCCESS, NTheme.SUCCESS, 1, 10, Vector4(12, 8, 12, 8))
	for st in ["normal", "hover", "pressed", "focus", "disabled", "hover_pressed"]:
		b.add_theme_stylebox_override(st, face)
	var row := HBoxContainer.new()
	row.set_anchors_preset(Control.PRESET_FULL_RECT)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(NIcon.label("check-lg", 28, Color.WHITE))
	row.add_child(_label(NConfig.text(key), 24, Color.WHITE, false))
	b.add_child(row)


func go_to(i: int) -> void:
	if _busy:
		return
	_index = clampi(i, 0, maxi(0, _track.get_child_count() - 1))
	_show_current()
	_type_current()
	var x := -_index * _area.size.x
	if _tween:
		_tween.kill()
	if is_inside_tree():
		_tween = create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_tween.tween_property(_track, "position:x", x, 0.22)
	else:
		_track.position.x = x


## Dots and the handles to the current card's hire button.
func _show_current() -> void:
	for ch in _dots.get_children():
		_dots.remove_child(ch)
		ch.queue_free()
	_card = _track.get_child(_index) if _track.get_child_count() > 0 else null
	_hire_btn = _card.get_meta("hire", null) if _card != null else null
	_hire_cost = _card.get_meta("cost", null) if _card != null else null
	for i in _track.get_child_count():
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
		_dots.add_child(d)


func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or _card == null or not is_instance_valid(_card) or _confirm.visible or _busy:
		return
	if e is InputEventMouseButton and e.pressed and _tween:
		_tween.kill()
	_swipe.input(e, self, _track, _index, _track.get_child_count(), go_to, _area.size.x)


const PREREQ := {"scientist": ["sciencelab", "techtree.building_sciencelab"], "pilot": ["hangar", "techtree.building_hangar"], "trader": ["cantina", "techtree.building_bar"]}
var _hire_btn: Button
var _hire_cost: Label


## Phone layout of the original: portrait fills the card, the building prerequisite is a tag top right,
## name/effects/actions sit on a glass panel over the lower part.
func _slot_card(s: Dictionary) -> Control:
	var locked: bool = s["state"] == "locked"
	var card := Control.new()
	card.clip_contents = true
	var base := PanelContainer.new()
	base.set_anchors_preset(Control.PRESET_FULL_RECT)
	base.add_theme_stylebox_override("panel", NTheme.box(NTheme.LOCKED if locked else NTheme.SURFACE, Color.TRANSPARENT, 0, 0, Vector4(0, 0, 0, 0)))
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
		var scan := NScanline.new()
		card.add_child(scan)
		card.set_meta("scan", scan)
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
		else:
			col.add_child(_label(NConfig.text("advisors.ui_path_guidance"), 20, NTheme.ACCENT))
		_mark_info(col)
		return card
	# .advisor-name: display serif 1.05rem, uppercase, 0.16em tracking (action card title = what it is)
	var name_l := _label(NConfig.text("advisors." + key).to_upper(), 27, NTheme.LOCKED_FG if locked else NTheme.TEXT)
	name_l.add_theme_font_override("font", NTheme.display_font(4))
	col.add_child(name_l)
	col.add_child(_label(NConfig.text("advisors.ui_card_name_pending"), 20, NTheme.TEXT_2))
	var a: Dictionary = {} if locked else s["advisor"]
	var rank := int(a.get("rank", 1))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 24)
	grid.add_theme_constant_override("v_separation", 14)
	col.add_child(grid)

	var needs := _block(grid, NConfig.text("advisors.ui_card_requires"))
	needs.add_child(_label("%s %d" % [NConfig.text("command_center.nav_label"), int(s["cc_required"])], 20, NTheme.DANGER if locked else NTheme.TEXT))
	if PREREQ.has(key):
		needs.add_child(_label(NConfig.text(PREREQ[key][1]), 20, NTheme.TEXT))

	var standing := _block(grid, NConfig.text("advisors.ui_card_rank"))
	standing.add_child(_label(NAdvisor.RANK_NAMES[rank], 20, NTheme.TEXT))
	var next: Variant = NConfig.game("advisor.rank_thresholds." + str(rank), null)
	if not a.is_empty():
		var served := "%s: %d" % [NConfig.text("advisors.ui_ticks"), a["active_ticks"]]
		standing.add_child(_label(served + (" / %d" % int(next) if next != null else ""), 20, NTheme.TEXT))
		if NAdvisor.is_unavailable(a, colony.tick):
			standing.add_child(_label(NConfig.text("advisors.ui_inactive_until", {"tick": int(a["unavailable_until"])}), 20, NTheme.DANGER))
	standing.add_child(_label("%s: %s" % [NConfig.text("advisors.ui_card_next_rank"), NAdvisor.RANK_NAMES[rank + 1] if rank < 3 else NConfig.text("advisors.ui_max")], 20, NTheme.TEXT_2))

	# vacant: the hire; hired: what the next rank brings and costs
	var promotable := not a.is_empty() and rank < 3
	var shown := rank + 1 if promotable else rank
	var unlocks := _block(grid, NConfig.text("advisors.ui_card_unlocks_as", {"rank": NAdvisor.RANK_NAMES[shown]}) if promotable else NConfig.text("advisors.ui_card_unlocks"))
	unlocks.add_child(_label("+%d AP" % NAdvisor.ap_per_rank(shown), 20, NTheme.TEXT))
	if key != "trader":  # the Konsul has no field cap
		unlocks.add_child(_label(NConfig.text("advisors.ui_card_cap", {"n": int(NConfig.game("advisor.cap_bonus_per_rank." + str(shown)))}), 20, NTheme.TEXT))
	unlocks.add_child(_label(NConfig.text("advisors.unlock_" + key), 20, NTheme.TEXT))

	var costs := _block(grid, NConfig.text("advisors.ui_card_costs_promotion" if promotable else "advisors.ui_card_costs"))
	var cost_l: Label = null
	if a.is_empty() or promotable:
		var price := int(NConfig.game("advisor.promotion_costs." + str(shown))) if promotable else NAdvisor.hire_cost(key)
		cost_l = _label("%d CR" % price, 20, NTheme.DANGER if not locked and colony.credits < price else NTheme.TEXT)
		costs.add_child(cost_l)
		costs.add_child(_label(NConfig.text("advisors.ui_card_once"), 16, NTheme.TEXT_2))
	costs.add_child(_label("%d CR" % NAdvisor.upkeep(shown), 20, NTheme.TEXT))
	costs.add_child(_label(NConfig.text("advisors.ui_card_per_sol"), 16, NTheme.TEXT_2))
	if locked:
		_mark_info(col)
		return card

	if a.is_empty():
		var hire := Button.new()
		hire.theme_type_variation = "Primary"
		hire.text = NConfig.text("advisors.dialog_hire")
		hire.custom_minimum_size = Vector2(0, 64)
		hire.disabled = colony.credits < NAdvisor.hire_cost(key)
		hire.pressed.connect(func():
			if not _busy:
				_act(NAdvisor.hire(colony, key), "advisors.hired", hire, "advisors.ui_done_hired"))
		col.add_child(hire)
		card.set_meta("hire", hire)
		card.set_meta("cost", cost_l)
		_mark_info(col)
		return card
	if rank < 3:
		var pb := Button.new()
		pb.text = NConfig.text("advisors.ui_promote")
		pb.custom_minimum_size = Vector2(0, 64)
		pb.disabled = next == null or int(a["active_ticks"]) < int(next)
		pb.pressed.connect(func():
			if not _busy:
				_act(NAdvisor.promote(colony, key), "advisors.promoted", pb, "advisors.ui_done_promoted"))
		col.add_child(pb)
	var fb := Button.new()
	fb.text = NConfig.text("advisors.dialog_fire")
	fb.theme_type_variation = "Danger"
	fb.custom_minimum_size = Vector2(0, DRAWER)
	fb.pressed.connect(func():
		if _busy:
			return
		_fire_key = key
		_confirm.title = NConfig.text("advisors.dialog_fire_title")
		_confirm.dialog_text = "%s %s" % [NConfig.text("advisors." + key), NConfig.text("advisors.dialog_fire_confirm")]
		_confirm.popup_centered())
	var drawer := Control.new()
	drawer.clip_contents = true
	drawer.custom_minimum_size = Vector2(0, DRAWER)
	fb.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)  # travels up as the drawer opens
	fb.offset_top = -DRAWER
	drawer.add_child(fb)
	col.add_child(drawer)
	card.set_meta("drawer", drawer)
	_mark_info(col)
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


## Marks the fact labels of the info panel for the typing effect (buttons keep their captions).
func _mark_info(n: Node) -> void:
	if n is Label:
		n.set_meta("info", true)
	if not (n is Button):
		for ch in n.get_children():
			_mark_info(ch)


## One cell of the fact grid: small caption, then its lines.
func _block(grid: GridContainer, caption: String) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 2)
	v.add_child(_label(caption.to_upper(), 16, NTheme.TEXT_2))
	grid.add_child(v)
	return v


func _do_fire() -> void:
	NAdvisor.fire(colony, _fire_key)
	var drawer: Control = _card.get_meta("drawer", null) if _card != null else null
	_act("", "advisors.fired", drawer.get_child(0) if drawer != null else null, "advisors.ui_done_fired")


## Applies a result: errors as a line above the card; success on the pressed button, then the card reloads.
func _act(blocker: String, ok_key: String, button: Button = null, done_key: String = "") -> void:
	if blocker == "":
		_message.visible = button == null
		_message.text = NConfig.text(ok_key)
		_message.add_theme_color_override("font_color", NTheme.SUCCESS)
	else:
		var key := "advisors.error_" + blocker
		var txt := NConfig.text(key)
		if txt == key:
			txt = NConfig.text("advisors.error_promotion_" + blocker)
		if txt.begins_with("advisors."):
			txt = NConfig.text("advisors.error_generic")
		_message.visible = true
		_message.text = txt
		_message.add_theme_color_override("font_color", NTheme.DANGER)
	changed.emit()
	if blocker != "" or button == null or not is_inside_tree():
		rebuild()
		return
	_busy = true
	_show_done(button, done_key)
	_show_credits()
	button.pivot_offset = button.size / 2.0
	var t := create_tween()
	t.tween_property(button, "scale", Vector2(0.96, 0.96), 0.1)
	t.tween_property(button, "scale", Vector2(0.96, 0.96), HOLD - 0.1)  # held in; outlasts the release spring
	var drawer: Control = _card.get_meta("drawer", null)
	if done_key == "advisors.ui_done_fired" and drawer != null:
		t.tween_property(drawer, "custom_minimum_size:y", 0.0, 0.3).set_trans(Tween.TRANS_CUBIC)
	t.tween_callback(func():
		_busy = false
		_typed.erase(_index)  # new rank, new numbers: type them in again
		_reveal = done_key == "advisors.ui_done_hired"
		rebuild())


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
