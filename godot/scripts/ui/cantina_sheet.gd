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
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16  # lets a drag that starts on a button scroll (touch)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 12)
	scroll.add_child(_body)
	rebuild()


func rebuild() -> void:
	for ch in _body.get_children():
		ch.queue_free()
	var adv := NBar.advantage(colony)
	if float(adv["total"]) > 0.0:
		_body.add_child(_margin(_label("%s: +%d %%" % [NConfig.text("colony.bar_offer_advantage_label"), int(roundf(float(adv["total"]) * 100))], 20, NTheme.TEXT_2, false)))
	_body.add_child(_margin(_label(NConfig.text("colony.bar_offer_heading"), 26, NTheme.TEXT, false)))
	_bartender_block()
	_merchant_block()
	_encounter_block()
	_concern_block()
	_info_block()
	_story_block()
	var offers := NBar.active_offers(colony).filter(func(o): return int(o["visit"]) < 0 and NPresence.in_cast(colony, "offer_%d" % int(o["id"])))
	if offers.is_empty():
		_body.add_child(_margin(_label(NConfig.text("colony.bar_no_offers"), 22, NTheme.TEXT_2)))
	for o in offers:
		_body.add_child(_margin(_offer_card(o)))
	_relationships_block()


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
