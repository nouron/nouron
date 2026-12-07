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
var _modal_key := ""
var _dots: HBoxContainer
var _strip: Label
var _index := 0
var _arrows: Array = []
var _drag_from := -1.0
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
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.ACCENT, 0, 0, Vector4(18, 12, 18, 12)))
	root.add_child(head)
	var row := HBoxContainer.new()
	head.add_child(row)
	var title := _label(NConfig.text("colony.bar_title").to_upper(), 30, NTheme.TEXT, false)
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
	_modal.add_theme_stylebox_override("panel", NTheme.bevel(Color(1, 1, 1, 0.97), NTheme.ACCENT, 2, 22, Vector4(0, 8, 0, 8)))
	_modal.visible = false
	_vp.add_child(_modal)
	var mv := VBoxContainer.new()
	_modal.add_child(mv)
	var mh := HBoxContainer.new()
	mh.add_theme_constant_override("separation", 8)
	mv.add_child(_margin(mh))
	_modal_title = _label("", 26, NTheme.TEXT, false)
	_modal_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mh.add_child(_modal_title)
	var mc := Button.new()
	mc.text = "×"
	mc.custom_minimum_size = Vector2(56, 52)
	mc.add_theme_font_size_override("font_size", 30)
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
	var strip_row := HBoxContainer.new()
	strip_row.add_theme_constant_override("separation", 12)
	_strip = _label("", 18, NTheme.TEXT_2, false)
	_strip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	strip_row.add_child(_strip)
	var rel := Button.new()
	rel.text = NConfig.text("pathdepth.ui_relationship_title")
	rel.pressed.connect(func(): open_figure("relationships"))
	strip_row.add_child(rel)
	root.add_child(_margin(strip_row))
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
	elif k == "relationships":
		_relationships_block()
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


func open_figure(key: String) -> void:
	_modal_key = key
	_modal_title.text = _figure_name(key)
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
	if key == "relationships":
		return NConfig.text("pathdepth.ui_relationship_title")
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
	_strip.text = "%s: +%d %%" % [NConfig.text("colony.bar_offer_advantage_label"), int(roundf(float(adv["total"]) * 100))] if float(adv["total"]) > 0.0 else ""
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


## Horizontal swipe pages through the picture.
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or _modal.visible:
		return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_drag_from = e.position.x
		elif _drag_from >= 0.0:
			var dx: float = e.position.x - _drag_from
			_drag_from = -1.0
			if absf(dx) > 80.0:
				go_to(_index + (-1 if dx > 0 else 1))


func _bartender_block() -> void:
	var lvl := NBartender.level(colony)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.BORDER_STRONG, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_label("%s — %s" % [NConfig.characters()["bartender"]["name"], NConfig.text("colony.bartender_counter_role")], 24, NTheme.TEXT, false))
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
	col.add_child(_label("%s — %s  %s" % [r["name"], NConfig.text("pathdepth.relationship_level_%d" % int(r["level"])), pips], 22, NTheme.TEXT))
	if not r["present"]:
		return card
	var conv: Dictionary = r["conversation"]
	if int(r["ap_for_levelup"]) <= 0:
		col.add_child(_label(NConfig.text("pathdepth.ui_level_max"), 18, NTheme.TEXT_2))
		return card
	col.add_child(_label(NConfig.text("pathdepth.ui_invest_progress", {"spent": r["ap_spend"], "needed": r["ap_for_levelup"]}), 18, NTheme.TEXT_2))
	if conv["talked_today"]:
		col.add_child(_label(NConfig.text("pathdepth.conversation_done_today"), 18, NTheme.TEXT_2))
		return card
	col.add_child(_label(NConfig.text("pathdepth.ui_get_to_know"), 18, NTheme.TEXT_2))
	var slug: String = r["key"]
	for opt in conv["options"]:
		var b := Button.new()
		var wasted: bool = int(opt["wasted"]) > 0 and opt["available"]
		b.text = ("%s   %s" % [opt["name"], NConfig.text("pathdepth.conversation_wasted_chip", {"ap": opt["ap"], "n": opt["wasted"]}) if wasted else "%d AP" % int(opt["ap"])])
		b.disabled = not opt["available"] or opt["capped"]
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var ap_c: int = opt["ap"]
		b.pressed.connect(func(): _converse(slug, ap_c))
		col.add_child(b)
		if not opt["available"]:
			col.add_child(_label(opt["locked_line"], 18, NTheme.TEXT_2))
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
	b.text = "%s   %d AP" % [NConfig.text("colony.bar_encounter_accept"), int(NConfig.game("bar.encounter.ap_cost_accept", 0))]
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
			kb.text = "%s   %d AP" % [NConfig.text("techtree.knowledge_" + NConfig.knowledge_key(kid)), ap]
			var kid_c: int = kid
			kb.pressed.connect(func(): _resolve_concern(id, kid_c))
			col.add_child(kb)
	else:
		var b := Button.new()
		b.theme_type_variation = "Primary"
		b.custom_minimum_size = Vector2(0, 64)
		b.text = "%s   %d AP" % [NConfig.text("colony.bar_concern_resolve"), ap]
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


func _offer_card(o: Dictionary) -> Control:
	var t := NBar.effective_terms(o, colony)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.SURFACE, NTheme.ACCENT if o["negotiated"] else NTheme.BORDER_STRONG, 2, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	col.add_child(_res_row(t["give_resource"], t["give_amount"], NConfig.text("colony.bar_offer_give")))
	col.add_child(_res_row(t["get_resource"], t["get_amount"], NConfig.text("colony.bar_offer_get")))
	if o["negotiated"]:
		col.add_child(_label(NConfig.text("colony.bar_offer_negotiated_label").trim_suffix(":"), 20, NTheme.SUCCESS))
	col.add_child(_label("%s %d" % [NConfig.text("colony.bar_offer_expires"), o["expires_tick"]], 20, NTheme.TEXT_2, false))
	var id: int = o["id"]
	var accept := Button.new()
	accept.theme_type_variation = "Primary"
	var ap := 0 if o["negotiated"] else int(NConfig.game("bar.ap_cost_accept", 1))
	accept.text = NConfig.text("colony.bar_offer_accept") + (("   %d AP" % ap) if ap > 0 else "")
	accept.custom_minimum_size = Vector2(0, 64)
	accept.pressed.connect(func(): _act(NBar.accept(colony, id), ""))
	col.add_child(accept)
	if not o["negotiated"] and not t["fixed_price"] and NBar.trader_rank(colony) >= 1:
		var ch := NBar.negotiate_chance(colony)
		var neg := Button.new()
		neg.text = "%s  (%d %%)   %d AP" % [NConfig.text("colony.bar_offer_negotiate"), ch["total_percent"], int(NConfig.game("bar.ap_cost_negotiate", 2))]
		neg.custom_minimum_size = Vector2(0, 64)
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
