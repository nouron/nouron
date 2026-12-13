# Cantina screen (guests and their trade offers). Logic lives in NBar; this only draws.
# Original: frontend/src/routes/(game)/cantina. Encounters / characters follow in a later block.
class_name NCantinaSheet
extends Control

signal changed
signal closed

const ICONS := {1: "res_credits", 3: "res_regolith", 4: "res_compounds", 5: "res_organics"}
const NAMES := {1: "res_credits", 3: "res_regolith", 4: "res_werkstoffe", 5: "res_organika"}

var colony: NColony
var _body: VBoxContainer
var _message: Label
var _vp: Control  # the scene viewport (clips the 4-screen-wide picture)
var _wrap: Control  # the picture, 4 screens wide
var _figure_buttons := {}
var _modal: PanelContainer
var _modal_title: Label
var _modal_role: Label
var _modal_thumb: TextureRect
var _modal_key := ""
var _dots: HBoxContainer
var _strip: Label
var _index := 0
var _arrows: Array = []
var _drag_from := -1.0
var _drag_dx := 0.0
var _tween: Tween
const CARD_W := 220.0  # the original's 140 px on a 450 px phone, in the 720 px design width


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
	_vp = Control.new()
	_vp.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_vp.clip_contents = true
	_vp.resized.connect(_layout)
	root.add_child(_vp)
	_wrap = Control.new()
	_vp.add_child(_wrap)
	var pic := TextureRect.new()
	pic.texture = load("res://assets/img/cantina/cantina-interior.webp")
	pic.set_anchors_preset(Control.PRESET_FULL_RECT)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_SCALE
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_wrap.add_child(pic)
	for side in [-1, 1]:
		var arrow := Button.new()
		arrow.text = "‹" if side < 0 else "›"
		arrow.custom_minimum_size = Vector2(52, 52)
		arrow.add_theme_font_size_override("font_size", 32)
		arrow.set_anchors_preset(Control.PRESET_CENTER_LEFT if side < 0 else Control.PRESET_CENTER_RIGHT)
		arrow.grow_horizontal = Control.GROW_DIRECTION_END if side < 0 else Control.GROW_DIRECTION_BEGIN
		arrow.offset_left = 8 if side < 0 else -60
		arrow.offset_right = 60 if side < 0 else -8
		var dir: int = side
		_arrows.append(arrow)
		arrow.pressed.connect(func(): go_to(_index + dir))
		_vp.add_child(arrow)
	_dots = HBoxContainer.new()
	_dots.alignment = BoxContainer.ALIGNMENT_CENTER
	_dots.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_dots.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_dots.add_theme_constant_override("separation", 14)
	_vp.add_child(_dots)
	# dialog drawer over the lower part of the scene
	_modal = PanelContainer.new()
	_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_modal.anchor_top = 0.22
	_modal.add_theme_stylebox_override("panel", NTheme.dialog_frame(Vector4(0, 12, 0, 8)))
	_modal.visible = false
	_vp.add_child(_modal)
	var mv := VBoxContainer.new()
	_modal.add_child(mv)
	var mh := HBoxContainer.new()
	mh.add_theme_constant_override("separation", 8)
	mv.add_child(_margin(mh))
	_modal_thumb = TextureRect.new()
	_modal_thumb.custom_minimum_size = Vector2(110, 110)
	_modal_thumb.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_modal_thumb.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	mh.add_child(_modal_thumb)
	var names := VBoxContainer.new()
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	names.alignment = BoxContainer.ALIGNMENT_CENTER
	_modal_title = _label("", 30, NTheme.TEXT, false)
	_modal_role = _label("", 22, NTheme.TEXT_2, false)
	names.add_child(_modal_title)
	names.add_child(_modal_role)
	mh.add_child(names)
	var mc := NTheme.close_cross(NConfig.text("techtree.detail_close"))
	mc.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	mc.pressed.connect(close_figure)
	mh.add_child(mc)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	mv.add_child(scroll)
	_body = VBoxContainer.new()  # the open dialog's content; the blocks below draw into it
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 12)
	scroll.add_child(_body)
	# strip under the scene: trade advantage + relationships
	_strip = _label("", 18, NTheme.TEXT_2, false)
	root.add_child(_margin(_strip))
	rebuild()


func rebuild() -> void:
	_rebuild_scene()
	for ch in _body.get_children():
		_body.remove_child(ch)
		ch.queue_free()
	if _modal_key == "":
		_modal.visible = false
		return
	_modal.visible = true
	_fill_modal()


func _fill_modal() -> void:
	var k := _modal_key
	if k == "bartender":
		_bartender_block()
	elif k == "merchant":
		_merchant_block()
	elif k.begins_with("offer_"):
		var id := int(k.trim_prefix("offer_"))
		for o in NBar.active_offers(colony):
			if int(o["id"]) == id:
				_body.add_child(_margin(_offer_card(o)))
	elif k.begins_with("encounter_"):
		_encounter_block()
	elif k.begins_with("concern_"):
		_concern_block()
	elif k.begins_with("information_"):
		_info_block()
	elif k.begins_with("story_"):
		_story_block()
	if _body.get_child_count() == 0:
		_body.add_child(_margin(_label(NConfig.text("colony.bar_no_offers"), 22, NTheme.TEXT_2)))
	# the guest's relationship is part of their own dialog
	var slug := _slug_of(k)
	for r in NPathDepth.relationships(colony):
		if r["key"] == slug:
			_body.add_child(_margin(_relation_card(r)))


func _slug_of(key: String) -> String:
	for f in _figures():
		if f["key"] == key:
			return f["slug"]
	return ""


func open_figure(key: String) -> void:
	_modal_key = key
	var slug := _slug_of(key)
	_modal_title.text = _figure_name(key)
	var role: String = NConfig.text("characters.role_" + slug)
	_modal_role.text = "" if role == "characters.role_" + slug else role
	if ResourceLoader.exists("res://assets/img/characters/%s.webp" % slug):
		_modal_thumb.texture = load("res://assets/img/characters/%s.webp" % slug)
	_message.visible = false
	rebuild()


func close_figure() -> void:
	_modal_key = ""
	rebuild()


func go_to(i: int) -> void:
	_index = clampi(i, 0, NCantinaSeats.PAGES - 1)
	_layout()
	_rebuild_dots()


## Cast of the day as figures {key, slug, met}; the bartender is always there.
func _figures() -> Array:
	var out := [{"key": "bartender", "slug": "bartender", "met": true}]
	if colony.level_of(NBar.BAR) < 1:
		return out
	var figs := NPresence.figures(colony, colony.tick)
	for k in NPresence.cast(colony, colony.tick):
		var slug := "merchant" if k == "merchant" else "stranger"
		var s: Variant = figs.get(k, {}).get("slug", null)
		if s is String and ResourceLoader.exists("res://assets/img/characters/%s.webp" % s):
			slug = s
		var met: bool = k == "merchant" or NPathDepth.state(colony, NPathDepth.CHARACTER, slug)["met"]
		out.append({"key": k, "slug": slug, "met": met})
	return out


func _figure_name(key: String) -> String:
	if key == "merchant":
		return NConfig.text("colony.merchant_title")
	for f in _figures():
		if f["key"] == key:
			var ch: Dictionary = NConfig.characters().get(f["slug"], {})
			return str(ch.get("name", "???")) if ch.get("name", null) != null else "???"
	return ""


func _rebuild_scene() -> void:
	for k in _figure_buttons:
		_figure_buttons[k].queue_free()
	_figure_buttons.clear()
	var adv := NBar.advantage(colony)
	var sources := []
	for src in [["consul", "colony.trade_short_consul"], ["trading_post", "colony.trade_short_trading_post"], ["knowledge", "colony.trade_short_trade_knowledge"]]:
		if float(adv[src[0]]) > 0.0:
			sources.append("%s +%d" % [NConfig.text(src[1], {"rank": NBar.trader_rank(colony), "level": colony.knowledge_level(NBar.TRADE)}), int(roundf(float(adv[src[0]]) * 100))])
	_strip.text = NConfig.text("colony.trade_advantage_header", {"total": "+%d %%" % int(roundf(float(adv["total"]) * 100)), "sources": ", ".join(sources)}) if float(adv["total"]) > 0.0 else ""
	if colony.level_of(NBar.BAR) < 1:
		_strip.text = NConfig.text("colony.bar_no_building")
	var figs := _figures()
	var seats := NCantinaSeats.assign(figs)
	for f in figs:
		if not seats.has(f["key"]):
			continue
		var b := _figure_button(f)
		var key: String = f["key"]
		b.set_meta("seat", seats[key])
		b.pressed.connect(func(): open_figure(key))
		_wrap.add_child(b)
		_figure_buttons[key] = b
	_layout()
	_rebuild_dots()


func _figure_button(f: Dictionary) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(CARD_W, CARD_W * 11.0 / 8.0)
	b.size = b.custom_minimum_size
	b.clip_contents = true
	for st in ["normal", "hover", "pressed", "focus"]:
		b.add_theme_stylebox_override(st, NTheme.box(NTheme.SURFACE, NTheme.ACCENT, 3, 0, Vector4(0, 0, 0, 0)))
	var tr := TextureRect.new()
	tr.texture = load("res://assets/img/characters/%s.webp" % f["slug"])
	tr.set_anchors_preset(Control.PRESET_FULL_RECT)
	tr.offset_left = 3
	tr.offset_top = 3
	tr.offset_right = -3
	tr.offset_bottom = -3
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(tr)
	var badge := ""
	if f["slug"] == "merchant":
		badge = "exclamation-lg"
	elif f["slug"] == "bartender" and NBartender.advice_open(colony):
		badge = "lightbulb"
	if badge != "":
		var bl := NIcon.label(badge, 22, Color.WHITE)
		bl.set_anchors_preset(Control.PRESET_TOP_RIGHT)
		bl.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		bl.offset_top = 6
		bl.offset_right = -6
		bl.add_theme_stylebox_override("normal", NTheme.box(NTheme.ACCENT, Color.TRANSPARENT, 0, 14, Vector4(5, 2, 5, 2)))
		b.add_child(bl)
	return b


## The picture is 4 screens wide at 16:9, bottom 8% hanging below the edge (as in the original's phone layout).
func _layout() -> void:
	var vw := _vp.size.x if _vp.size.x > 1.0 else 450.0
	var vh := _vp.size.y if _vp.size.y > 1.0 else 560.0
	var ww := vw * NCantinaSeats.PAGES
	var wh := ww * 9.0 / 16.0
	_wrap.size = Vector2(ww, wh)
	_wrap.position = Vector2(-_index * vw, vh - wh + 0.08 * wh)
	for k in _figure_buttons:
		var seat: Dictionary = _figure_buttons[k].get_meta("seat")
		var b: Button = _figure_buttons[k]
		b.position = Vector2(float(seat["x"]) / 100.0 * ww - CARD_W / 2.0, float(seat["y"]) / 100.0 * wh - CARD_W * 11.0 / 16.0)


func _rebuild_dots() -> void:
	if _arrows.size() == 2:
		_arrows[0].disabled = _index == 0
		_arrows[1].disabled = _index >= NCantinaSeats.PAGES - 1
	for ch in _dots.get_children():
		_dots.remove_child(ch)
		ch.queue_free()
	for i in NCantinaSeats.PAGES:
		var d := Button.new()
		d.flat = true
		d.custom_minimum_size = Vector2(40, 40)
		var ic := NIcon.label("circle-fill", 16 if i == _index else 12, NTheme.ACCENT if i == _index else Color.WHITE)
		ic.set_anchors_preset(Control.PRESET_FULL_RECT)
		ic.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		d.add_child(ic)
		var idx := i
		d.pressed.connect(func(): go_to(idx))
		_dots.add_child(d)


## Horizontal swipe: the picture follows the finger, on release it settles on a page.
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or _modal.visible:
		return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_drag_from = e.position.x
			_drag_dx = 0.0
		elif _drag_from >= 0.0:
			var dx: float = e.position.x - _drag_from
			_drag_from = -1.0
			_drag_dx = 0.0
			var target := _index + (0 if absf(dx) < 80.0 else (-1 if dx > 0 else 1))
			_settle(clampi(target, 0, NCantinaSeats.PAGES - 1))
	elif e is InputEventMouseMotion and _drag_from >= 0.0:
		_drag_dx = e.position.x - _drag_from
		if absf(_drag_dx) > NSwipe.SLOP:
			_wrap.propagate_notification(Control.NOTIFICATION_SCROLL_BEGIN)  # a swipe taps no figure
		var vw := _vp.size.x if _vp.size.x > 1.0 else 450.0
		var edge := (_index == 0 and _drag_dx > 0.0) or (_index == NCantinaSeats.PAGES - 1 and _drag_dx < 0.0)
		if edge:
			_drag_dx *= 0.25
		if _tween:
			_tween.kill()
		_wrap.position.x = -_index * vw + _drag_dx


## Slide the picture to page i, then fix the state.
func _settle(i: int) -> void:
	var vw := _vp.size.x if _vp.size.x > 1.0 else 450.0
	if _tween:
		_tween.kill()
	_tween = create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_tween.tween_property(_wrap, "position:x", -i * vw, 0.22)
	_tween.finished.connect(func(): go_to(i))


func _bartender_block() -> void:
	var lvl := NBartender.level(colony)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.BORDER_STRONG, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	_body.add_child(_margin(_label(NConfig.text("colony.bartender_dialog_intro"), 22, NTheme.TEXT)))
	var every := NBartender.advice_every(colony)
	if every > 0:
		col.add_child(_label(NConfig.text("pathdepth.bartender_advice_daily") if every <= 1 else NConfig.text("pathdepth.bartender_advice_every", {"n": every}), 18, NTheme.TEXT_2, false))
	if NBartender.talked_today(colony):
		var today: Dictionary = colony.bartender.get("today", {})
		col.add_child(_label(NConfig.text("colony.bartender_dialog_tier_%d" % mini(3, int(ceil(lvl / 2.0)))), 20, NTheme.TEXT_2))
		if not today.is_empty():
			col.add_child(_label("+%d AP · %s" % [today["ap_added"], NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(int(today["knowledge_id"])))], 20, NTheme.SUCCESS))
		col.add_child(_label(NConfig.text("colony.bartender_done_today"), 18, NTheme.TEXT_2))
	elif every < 0:
		col.add_child(_label(NConfig.text("colony.bartender_relationship_too_low"), 20, NTheme.TEXT_2))
		var talk := Button.new()
		talk.theme_type_variation = "Primary"
		talk.text = NConfig.text("colony.bartender_talk_button")
		talk.disabled = true
		talk.custom_minimum_size = Vector2(0, 60)
		col.add_child(talk)
	elif NBartender.advice_open(colony):
		col.add_child(_label(NConfig.text("colony.bartender_advice_open"), 20, NTheme.ACCENT))
		col.add_child(_label(NConfig.text("colony.bartender_knowledge_label"), 18, NTheme.TEXT_2))
		var ids := NBarConcern.knowledge_options(colony)
		if ids.is_empty():
			col.add_child(_label(NConfig.text("colony.bartender_no_selectable"), 18, NTheme.TEXT_2))
		for kid in ids:
			var b := Button.new()
			b.theme_type_variation = "Primary"
			b.custom_minimum_size = Vector2(0, 60)
			b.text = "%s  (+%d AP)" % [NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(kid)), NBartender.ap_bonus(colony)]
			var kid_c: int = kid
			b.pressed.connect(func(): _talk_bartender(kid_c))
			col.add_child(b)
	else:
		col.add_child(_label(NConfig.text("pathdepth.bartender_advice_next", {"n": maxi(1, NBartender.advice_in_sols(colony, colony.tick))}), 18, NTheme.TEXT_2))
	_body.add_child(_margin(card))


func _talk_bartender(kid: int) -> void:
	var r := NBartender.talk(colony, kid)
	var err: String = r["error"]
	if err == "":
		_act("", "")
		return
	var key := "colony.bartender_error_cooldown" if err == "cooldown_active" else ("colony.bartender_relationship_too_low" if err == "relationship_too_low" else "")
	_act(err, "") if key == "" else _say_error(NConfig.text(key))


func _say_error(txt: String) -> void:
	_message.visible = true
	_message.text = txt
	_message.add_theme_color_override("font_color", NTheme.DANGER)
	changed.emit()
	rebuild()


func _relationships_block() -> void:
	var rels := NPathDepth.relationships(colony)
	if rels.is_empty():
		return
	_body.add_child(_margin(_label(NConfig.text("pathdepth.ui_relationship_title"), 26, NTheme.TEXT, false)))
	_body.add_child(_margin(_label(NConfig.text("pathdepth.ui_relationship_met_only"), 18, NTheme.TEXT_2)))
	_body.add_child(_margin(_label(NConfig.text("pathdepth.ui_relationship_run_hint"), 18, NTheme.TEXT_2)))
	for r in rels:
		_body.add_child(_margin(_relation_card(r)))


func _relation_card(r: Dictionary) -> Control:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER, 1, 0, Vector4(16, 12, 16, 12)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 6)
	card.add_child(col)
	var maxl := NPathDepth.max_level()
	var pips := "●".repeat(int(r["level"])) + "○".repeat(maxl - int(r["level"]))
	var head := HBoxContainer.new()
	var lvl_l := _label(NConfig.text("pathdepth.relationship_level_%d" % int(r["level"])), 22, NTheme.TEXT, false)
	lvl_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(lvl_l)
	head.add_child(_label(pips, 22, NTheme.ACCENT, false))
	col.add_child(head)
	if not r["present"]:
		return card
	var conv: Dictionary = r["conversation"]
	if int(r["ap_for_levelup"]) <= 0:
		col.add_child(_label(NConfig.text("pathdepth.ui_level_max"), 18, NTheme.TEXT_2))
		return card
	col.add_child(_label(NConfig.text("pathdepth.ui_invest_progress", {"spent": r["ap_spend"], "needed": r["ap_for_levelup"]}), 18, NTheme.TEXT_2))
	var bar := NTheme.progress(float(r["ap_spend"]), float(r["ap_for_levelup"]), NTheme.ACCENT, 8)
	col.add_child(bar)
	if conv["talked_today"]:
		col.add_child(_label(NConfig.text("pathdepth.conversation_done_today"), 18, NTheme.TEXT_2))
		return card
	col.add_child(_label(NConfig.text("pathdepth.ui_get_to_know"), 18, NTheme.TEXT_2))
	if conv["options"].any(func(o): return o["available"] and not o["capped"] and int(o["wasted"]) > 0):
		col.add_child(_label(NConfig.text("pathdepth.conversation_wasted_hint", {"n": conv["to_next_level"]}), 18, NTheme.DANGER))
	if conv["options"].any(func(o): return o["available"] and o["capped"]):
		col.add_child(_label(NConfig.text("pathdepth.ui_conversation_cap_tooltip"), 18, NTheme.TEXT_2))
	var slug: String = r["key"]
	var quote := ""
	var quote_lvl := 0
	for opt in conv["options"]:
		var b := Button.new()
		var wasted: bool = int(opt["wasted"]) > 0 and opt["available"]
		b.text = opt["name"]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(0, 60)
		b.theme_type_variation = "Primary" if opt["available"] and not opt["capped"] else ""
		b.disabled = not opt["available"] or opt["capped"]
		var chip_box := HBoxContainer.new()
		chip_box.set_anchors_preset(Control.PRESET_FULL_RECT)
		chip_box.alignment = BoxContainer.ALIGNMENT_END
		chip_box.offset_right = -14
		chip_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
		if wasted:
			var wl := _label(NConfig.text("pathdepth.conversation_wasted_chip", {"ap": opt["ap"], "n": opt["wasted"]}), 18, NTheme.TEXT, false)
			wl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			chip_box.add_child(wl)
		else:
			chip_box.add_child(_ap_chip(int(opt["ap"])))
		b.add_child(chip_box)
		var ap_c: int = opt["ap"]
		b.pressed.connect(func(): _converse(slug, ap_c))
		col.add_child(b)
		if not opt["available"] and opt["locked_line"] != "" and (quote.is_empty() or int(opt["requires_cantina_level"]) < quote_lvl):
			quote = opt["locked_line"]
			quote_lvl = int(opt["requires_cantina_level"])
	if quote != "":
		col.add_child(_label(quote, 18, NTheme.TEXT_2))
	return card


func _converse(slug: String, points: int) -> void:
	var present := NPresence.is_present(colony, slug, colony.tick)
	var r := NPathDepth.invest(colony, NPathDepth.CHARACTER, slug, points, present)
	if r["error"] != "":
		_say_error(NConfig.text("pathdepth.error_" + str(r["error"]), {"cap": r.get("cap", 0), "level": r.get("level", 0)}))
		return
	var txt := NConfig.text("pathdepth.conversation_wasted_result", {"n": r["wasted"]}) if int(r["wasted"]) > 0 else ""
	_act("", txt)


func _merchant_block() -> void:
	var visit := NMerchant.active_visit(colony)
	if not visit.is_empty() and not NPresence.in_cast(colony, "merchant"):
		visit = {}
	if visit.is_empty():
		var f := NMerchant.forecast(colony)
		if not f.is_empty():
			var txt := NConfig.text("colony.merchant_forecast_tomorrow") if int(f["sols"]) == 1 else NConfig.text("colony.merchant_forecast_in_sols", {"sols": f["sols"]})
			if not f["categories"].is_empty():
				var names := []
				for cat in f["categories"]:
					names.append(NConfig.text("colony.merchant_category_" + cat))
				txt += "  " + NConfig.text("colony.merchant_forecast_inventory", {"categories": ", ".join(names)})
			_body.add_child(_margin(_label(txt, 20, NTheme.TEXT_2)))
		return
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.ACCENT_WASH, NTheme.ACCENT, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_label("%s — %s %d" % [NConfig.text("colony.merchant_title"), NConfig.text("colony.merchant_until_sol"), int(visit["tick_end"])], 24, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("colony.merchant_section_wares"), 20, NTheme.TEXT_2, false))
	for it in visit["items"]:
		var id := int(it["id"])
		var b := Button.new()
		b.theme_type_variation = "Primary"
		b.disabled = it["sold"]
		b.custom_minimum_size = Vector2(0, 64)
		b.text = "%s   %d CR" % [it["label"], NMerchant.item_price(colony, int(it["cost"]))] if not it["sold"] else NConfig.text("colony.merchant_sold")
		b.pressed.connect(func(): _buy(id))
		col.add_child(b)
	var lots := NBar.active_offers(colony).filter(func(o): return int(o["visit"]) == int(visit["id"]))
	if not lots.is_empty():
		col.add_child(_label(NConfig.text("colony.merchant_section_trades"), 20, NTheme.TEXT_2, false))
		for o in lots:
			col.add_child(_offer_card(o))
	_body.add_child(_margin(card))


func _encounter_block() -> void:
	var e := colony.bar_encounter
	if e.is_empty() or e["accepted"] or int(e["expires_tick"]) <= colony.tick or not NPresence.in_cast(colony, "encounter_%d" % int(e["id"])):
		return
	var type: String = e["type"]
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.ACCENT, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_label(NConfig.text("colony.bar_encounter_%s_heading" % type), 24, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("colony.bar_encounter_%s_body" % type), 20, NTheme.TEXT_2))
	if int(e["give_resource"]) >= 0:
		col.add_child(_res_row(int(e["give_resource"]), int(e["give_amount"]), NConfig.text("colony.bar_offer_give")))
	col.add_child(_res_row(1, int(e["credits"]), NConfig.text("colony.bar_offer_get")))
	var id: int = e["id"]
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.custom_minimum_size = Vector2(0, 64)
	var acc_ap := int(NConfig.game("bar.encounter.ap_cost_accept", 0))
	NTheme.chip_button(b, NConfig.text("colony.bar_encounter_accept"), [_ap_chip(acc_ap, colony.ap_left < acc_ap)] if acc_ap > 0 else [])
	b.pressed.connect(func():
		var err := NBarEncounter.accept(colony, id)
		var done := colony.bar_encounter
		var msg := ""
		if err == "":
			if type == "wager":
				msg = NConfig.text("colony.bar_encounter_wager_won" if done["won"] else "colony.bar_encounter_wager_lost")
			_act("", msg, type == "wager" and not done["won"])
		else:
			_act(err, ""))
	col.add_child(b)
	_body.add_child(_margin(card))


func _concern_block() -> void:
	var k := colony.bar_concern
	if not NBarConcern.is_open(k, colony.tick) or not NPresence.in_cast(colony, "concern_%d" % int(k["id"])):
		return
	var slug: String = k["slug"]
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.ACCENT, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_label(NConfig.text("colony.bar_concern_heading"), 24, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("colony.bar_concern_%s_intro" % slug), 20, NTheme.TEXT_2))
	var id: int = k["id"]
	var ap := int(NConfig.game("bar.concern.ap_cost." + slug, 0))
	if slug == "mechanic":
		for kid in NBarConcern.knowledge_options(colony):
			var kb := Button.new()
			kb.theme_type_variation = "Primary"
			kb.custom_minimum_size = Vector2(0, 64)
			NTheme.chip_button(kb, NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(kid)), [_ap_chip(ap, colony.ap_left < ap)] if ap > 0 else [])
			var kid_c: int = kid
			kb.pressed.connect(func(): _resolve_concern(id, kid_c))
			col.add_child(kb)
	else:
		var b := Button.new()
		b.theme_type_variation = "Primary"
		b.custom_minimum_size = Vector2(0, 64)
		NTheme.chip_button(b, NConfig.text("colony.bar_concern_resolve"), [_ap_chip(ap, colony.ap_left < ap)] if ap > 0 else [])
		b.pressed.connect(func(): _resolve_concern(id, -1))
		col.add_child(b)
	_body.add_child(_margin(card))


func _info_block() -> void:
	var e := colony.bar_info
	if not NBarInfo.is_open(e, colony.tick) or not NPresence.in_cast(colony, "information_%d" % int(e["id"])):
		return
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.ACCENT, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_label(NConfig.text("colony.bar_information_heading"), 24, NTheme.TEXT, false))
	var line_key := "colony.bar_information_%s_%s" % [e["slug"], e["outcome_key"]]
	col.add_child(_label(NConfig.text(line_key), 20, NTheme.TEXT_2))
	var id: int = e["id"]
	if e["outcome_key"] == "knowledge_boost" and e["slug"] == "veteran":
		col.add_child(_label(NConfig.text("colony.bar_information_knowledge_label"), 20, NTheme.TEXT_2, false))
		for kid in NBarInfo.deva_choices():
			var kb := Button.new()
			kb.theme_type_variation = "Primary"
			kb.custom_minimum_size = Vector2(0, 64)
			kb.text = NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(kid))
			var kid_c: int = kid
			kb.pressed.connect(func(): _resolve_info(id, kid_c))
			col.add_child(kb)
	else:
		var b := Button.new()
		b.theme_type_variation = "Primary"
		b.custom_minimum_size = Vector2(0, 64)
		b.text = NConfig.text("colony.bar_information_resolve")
		b.pressed.connect(func(): _resolve_info(id, -1))
		col.add_child(b)
	_body.add_child(_margin(card))


func _resolve_info(id: int, choice: int) -> void:
	var err := NBarInfo.resolve(colony, id, choice)
	_act(err, "" if err != "" else NConfig.text("colony.bar_information_done") if NConfig.text("colony.bar_information_done") != "colony.bar_information_done" else "✓")


func _story_block() -> void:
	var slug := NBarInfo.story(colony, colony.tick)
	if slug == "" or not NPresence.in_cast(colony, "story_" + slug):
		return
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.BORDER_STRONG, 2, 22, Vector4(18, 14, 26, 14)))
	card.add_child(_label(NConfig.text("colony.story_encounter_" + slug), 20, NTheme.TEXT_2))
	_body.add_child(_margin(card))


func _resolve_concern(id: int, knowledge_id: int) -> void:
	var slug: String = colony.bar_concern.get("slug", "")
	var err := NBarConcern.resolve(colony, id, knowledge_id)
	if err != "":
		_act(err, "")
		return
	var ok_run: bool = colony.bar_concern["success"]
	var key := "colony.bar_concern_%s_%s" % [slug, "success" if ok_run else "failure"]
	var txt := NConfig.text(key)
	if txt == key:
		txt = NConfig.text("colony.bar_concern_%s_success" % slug)
	_act("", txt, not ok_run)


func _buy(id: int) -> void:
	var err := NMerchant.buy(colony, id)
	_act(err, NConfig.text("colony.merchant_buy_success"))


func _res_row(res: int, amount: int, caption: String) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.add_child(_label(caption, 20, NTheme.TEXT_2, false))
	var tr := TextureRect.new()
	tr.texture = load("res://assets/img/icons/%s.webp" % ICONS[res])
	tr.custom_minimum_size = Vector2(30, 30)
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(tr)
	row.add_child(_label("%d %s" % [amount, NConfig.text("resources." + NAMES[res])], 24, NTheme.TEXT, false))
	return row


func _chip(res: int, amount: int, short: bool = false) -> Control:
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", NTheme.box(Color("#fdf3f3") if short else NTheme.SURFACE, NTheme.DANGER if short else NTheme.BORDER_STRONG, 1, 10, Vector4(8, 2, 8, 2)))
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 6)
	var tr := TextureRect.new()
	tr.texture = load("res://assets/img/icons/%s.webp" % ICONS[res])
	tr.custom_minimum_size = Vector2(28, 28)
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	h.add_child(tr)
	h.add_child(_label("%d" % amount, 20, NTheme.DANGER if short else NTheme.TEXT, false))
	pc.add_child(h)
	return pc


## AP cost chip like everywhere else (NTheme.ap_chip, .ap-chip--build); red when the AP are short.
func _ap_chip(ap: int, short: bool = false) -> Control:
	var c := NTheme.ap_chip(ap, "build", short)
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return c


func _terms_row(caption: String, value: Control, bold: bool = false) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var cl := _label(caption, 20, NTheme.TEXT if bold else NTheme.TEXT_2, false)
	cl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(cl)
	row.add_child(value)
	return row


func _txt(text: String, size: int = 20, color: Color = NTheme.TEXT) -> Label:
	return _label(text, size, color, false)


## BarOfferDialogPresenter: base offer, trade advantage with its sources, what you receive, hints.
func _offer_terms(o: Dictionary, t: Dictionary) -> Control:
	var box := PanelContainer.new()
	box.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.BORDER, 1, 14, Vector4(16, 10, 16, 10)))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	box.add_child(v)
	var give := int(o["give_resource"])
	var get := int(o["get_resource"])
	var gname := NConfig.text("resources." + NAMES[give])
	var tname := NConfig.text("resources." + NAMES[get])
	if t["fixed_price"]:
		var swap := HBoxContainer.new()
		swap.add_theme_constant_override("separation", 10)
		swap.add_child(_chip(give, int(t["give_amount"])))
		swap.add_child(_txt("→", 22, NTheme.TEXT_2))
		swap.add_child(_chip(get, int(t["get_amount"])))
		v.add_child(swap)
		v.add_child(_label(NConfig.text("colony.bar_offer_fixed_price_note", {"amount": t["give_amount"], "resource": gname, "credits": t["get_amount"]}), 18, NTheme.TEXT_2))
		return box
	var credits_give := give == NBar.CREDITS
	var base_text := NConfig.text("colony.bar_offer_base_credits", {"amount": t["base_get_amount"], "resource": tname, "price": t["give_amount"]}) if credits_give else "%d %s → %d %s" % [t["give_amount"], gname, t["base_get_amount"], tname]
	v.add_child(_terms_row(NConfig.text("colony.bar_offer_base_label_credits" if credits_give else "colony.bar_offer_base_label"), _txt(base_text, 20, NTheme.TEXT), true))
	var adv: Dictionary = t["advantage"]
	if float(adv["total"]) != 0.0:
		v.add_child(_terms_row(NConfig.text("colony.bar_offer_advantage_label"), _txt("+%d %%" % int(roundf(float(adv["total"]) * 100)), 20, NTheme.SUCCESS)))
		for src in [["consul", "colony.trade_source_consul"], ["trading_post", "colony.trade_source_trading_post"], ["knowledge", "colony.trade_source_trade_knowledge"]]:
			if float(adv[src[0]]) > 0.0:
				v.add_child(_terms_row(NConfig.text(src[1]), _txt("+%d %%" % int(roundf(float(adv[src[0]]) * 100)), 18, NTheme.TEXT_2)))
	var shown: int = int(t["get_amount"])
	var plus := shown - int(t["base_get_amount"])
	var recv := HBoxContainer.new()
	recv.add_theme_constant_override("separation", 10)
	recv.add_child(_chip(get, shown))
	if plus > 0:
		recv.add_child(_txt(NConfig.text("colony.bar_offer_plus_vs_base", {"plus": "+%d" % plus}), 18, NTheme.TEXT_2))
	v.add_child(_terms_row(NConfig.text("colony.bar_offer_receive_label"), recv, true))
	if credits_give:
		v.add_child(_label(NConfig.text("colony.bar_offer_price_stays", {"price": t["give_amount"]}), 18, NTheme.TEXT_2))
	if NBar.trader_rank(colony) == 0:
		v.add_child(_label(NConfig.text("colony.trade_hint_no_consul", {"rank": NConfig.text("advisors.dialog_rank_junior"), "percent": int(roundf(float((NBar._cfg("trader_discount", []) as Array)[1]) * 100))}), 18, NTheme.TEXT_2))
	if float(adv["trading_post"]) <= 0.0:
		var cc := int(NConfig.building(NBar.TRADING_POST).get("required_building_level", 0))
		if cc > 0:
			v.add_child(_label(NConfig.text("colony.trade_hint_trading_post_bar", {"cc": cc, "percent": int(roundf(float(NConfig.building(NBar.TRADING_POST).get("merchant_price_bonus", 0.0)) * 100))}), 18, NTheme.TEXT_2))
	return box


func _offer_card(o: Dictionary) -> Control:
	var t := NBar.effective_terms(o, colony)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.box(Color.TRANSPARENT, Color.TRANSPARENT, 0, 0, Vector4(0, 0, 0, 0)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_offer_terms(o, t))
	if o["negotiated"]:
		col.add_child(_label(NConfig.text("colony.bar_offer_negotiated_label").trim_suffix(":"), 20, NTheme.SUCCESS))
		var pct := int(roundf(float(t.get("negotiation_bonus_offered", 0.0)) * 100))
		if pct > 0:
			col.add_child(_label("%s +%d %%" % [NConfig.text("colony.bar_offer_negotiation_label"), pct], 18, NTheme.SUCCESS))
	col.add_child(_label("%s %d" % [NConfig.text("colony.bar_offer_expires"), o["expires_tick"]], 20, NTheme.TEXT_2, false))
	var id: int = o["id"]
	var accept := Button.new()
	accept.theme_type_variation = "Primary"
	var ap := 0 if o["negotiated"] else int(NConfig.game("bar.ap_cost_accept", 1))
	accept.text = NConfig.text("colony.bar_offer_accept")
	accept.alignment = HORIZONTAL_ALIGNMENT_LEFT
	accept.custom_minimum_size = Vector2(0, 64)
	var give_short: bool = int(colony.credits if int(t["give_resource"]) == NBar.CREDITS else colony.resources.get(int(t["give_resource"]), 0)) < int(t["give_amount"])
	var ap_short := colony.ap_left < ap
	accept.disabled = give_short or ap_short
	var costs := HBoxContainer.new()
	costs.add_theme_constant_override("separation", 6)
	costs.set_anchors_preset(Control.PRESET_FULL_RECT)
	costs.alignment = BoxContainer.ALIGNMENT_END
	costs.offset_right = -14
	costs.mouse_filter = Control.MOUSE_FILTER_IGNORE
	costs.add_child(_chip(int(t["give_resource"]), int(t["give_amount"]), give_short))
	costs.add_child(_ap_chip(ap, ap_short))
	accept.add_child(costs)
	accept.pressed.connect(func(): _act(NBar.accept(colony, id), ""))
	col.add_child(accept)
	var tname := NConfig.text("resources." + NAMES[int(t["get_resource"])])
	var gname := NConfig.text("resources." + NAMES[int(t["give_resource"])])
	var safe_amt := int(t["get_amount"])
	var plus_safe := safe_amt - int(t["base_get_amount"])
	if not t["fixed_price"] and not o["negotiated"] and plus_safe > 0:
		col.add_child(_label(NConfig.text("colony.bar_offer_accept_safe", {"amount": safe_amt, "resource": tname, "plus": "+%d" % plus_safe}), 18, NTheme.TEXT_2))
	if not o["negotiated"] and not t["fixed_price"] and NBar.trader_rank(colony) >= 1:
		var ch := NBar.negotiate_chance(colony)
		var neg := Button.new()
		var neg_ap := int(NConfig.game("bar.ap_cost_negotiate", 2))
		neg.text = NConfig.text("colony.bar_offer_negotiate")
		neg.alignment = HORIZONTAL_ALIGNMENT_LEFT
		neg.custom_minimum_size = Vector2(0, 64)
		var neg_costs := HBoxContainer.new()
		neg_costs.set_anchors_preset(Control.PRESET_FULL_RECT)
		neg_costs.alignment = BoxContainer.ALIGNMENT_END
		neg_costs.offset_right = -14
		neg_costs.mouse_filter = Control.MOUSE_FILTER_IGNORE
		neg_costs.add_child(_ap_chip(neg_ap, colony.ap_left < neg_ap))
		neg.add_child(neg_costs)
		neg.pressed.connect(func():
			var give_res := int(o["give_resource"])
			var r := NBar.negotiate(colony, id)
			if r["error"] == "":
				if r["success"]:
					_act("", "")
				else:
					_act("", NConfig.text("colony.bar_offer_negotiate_failed", {"name": NConfig.text("colony.bar_title"), "resource": NConfig.text("resources." + NAMES[give_res]), "ap": NConfig.game("bar.ap_cost_negotiate", 2)}), true)
			else:
				_act(r["error"], ""))
		col.add_child(neg)
		var bonus_amt := int(t["get_amount_if_negotiated"])
		col.add_child(_label(NConfig.text("colony.bar_offer_negotiate_win", {"chance": ch["total_percent"], "amount": bonus_amt, "resource": tname, "plus": "+%d" % (bonus_amt - int(t["base_get_amount"]))}), 18, NTheme.SUCCESS))
		if int(ch["total_percent"]) < 100:
			col.add_child(_label(NConfig.text("colony.bar_offer_negotiate_lose", {"chance": 100 - int(ch["total_percent"]), "resource": gname, "ap": neg_ap}), 18, NTheme.DANGER))
		var bkey := "colony.bar_offer_chance_total_only" if ch["capped"] else ("colony.bar_offer_chance_breakdown" if int(ch["knowledge_percent"]) > 0 else "colony.bar_offer_chance_base_only")
		col.add_child(_label(NConfig.text(bkey, {"total": ch["total_percent"], "rank": ch["rank"], "base": ch["base_percent"], "bonus": ch["knowledge_percent"]}), 16, NTheme.TEXT_2))
		var pct := int(roundf(float(t["negotiation_bonus_offered"]) * 100))
		col.add_child(_label(NConfig.text("colony.bar_offer_negotiation_sum", {"percent": pct, "base": t["base_get_amount"], "advantage": safe_amt - int(t["base_get_amount"]), "bonus": bonus_amt - safe_amt, "total": bonus_amt, "resource": tname}), 16, NTheme.TEXT_2))
	return card


func _act(blocker: String, text: String, bad: bool = false) -> void:
	_message.visible = true
	if blocker == "":
		_message.text = text
		_message.add_theme_color_override("font_color", NTheme.DANGER if bad else NTheme.SUCCESS)
	else:
		var txt := blocker
		for key in ["colony." + blocker, "colony.merchant_error_" + blocker.trim_prefix("merchant_"), "colony.error_" + blocker]:
			if NConfig.text(key) != key:
				txt = NConfig.text(key)
				break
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
