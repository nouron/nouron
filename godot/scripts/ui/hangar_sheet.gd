# Hangar screen: bays, ordering ships, repair, mission dispatch. Logic lives in NHangar; this only draws.
# Original: frontend/src/routes/(game)/hangar.
class_name NHangarSheet
extends Control

signal changed
signal closed

var colony: NColony
var _body: VBoxContainer
var _message: Label
var _open_bay := -1  # bay whose mission list is expanded
var _order_open := false
var _nexus_credit := false
var _consul_ap := 0
var _sweep_target := 0
var _tab := "bays"
var _index := 0  # carousel: apron (0) + bays
var _cards_built := 0
var _pilot_chip: Label
var _bays_label: Label
var _swipe := NSwipe.new()
var _card: Control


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
	var status := HBoxContainer.new()
	status.alignment = BoxContainer.ALIGNMENT_END
	status.add_theme_constant_override("separation", 10)
	_pilot_chip = _nw(_label(NConfig.text("colony.hangar_pilot_ready").to_upper(), 16, NTheme.SUCCESS))
	_pilot_chip.add_theme_stylebox_override("normal", NTheme.box(Color("#eaf6ec"), NTheme.SUCCESS, 1, 10, Vector4(10, 2, 10, 2)))
	_bays_label = _nw(_label("", 20, NTheme.TEXT_2))
	status.add_child(_pilot_chip)
	status.add_child(_bays_label)
	root.add_child(_margin(status))
	_message = _label("", 20, NTheme.DANGER)
	_message.visible = false
	root.add_child(_margin(_message))
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 12)
	scroll.add_child(_body)
	rebuild()


func rebuild() -> void:
	_card = null
	for ch in _body.get_children():
		ch.queue_free()
	var lvl := NHangar.level(colony)
	var has_pilot := not NAdvisor.get_advisor(colony, "pilot").is_empty()
	_pilot_chip.visible = has_pilot and lvl >= 1
	_bays_label.visible = lvl >= 1
	if lvl < 1:
		_body.add_child(_margin(_label(NConfig.text("colony.hangar_none_built"), 22, NTheme.TEXT_2)))
		return
	_body.add_child(_tabs())
	if _tab == "training":
		_training(lvl)
		return
	var total := NHangar.MAX_BAY
	var free := 0
	for b in range(1, total + 1):
		if NHangar.bay_open(b, lvl) and NHangar.ship_in_bay(colony, b).is_empty():
			free += 1
	_bays_label.text = NConfig.text("colony.hangar_bays_free", {"free": free, "total": mini(lvl, total)})
	_index = clampi(_index, 0, total)
	_cards_built = 1
	_card = _margin(_bay_card(_index, lvl))
	_body.add_child(_card)
	_swipe.entered(self, _card)
	_body.add_child(_dots(total + 1))
	var pend := colony.ships.filter(func(s): return s["state"] == "pending")
	if not pend.is_empty():
		_body.add_child(_margin(_label(NConfig.text("colony.hangar_pending_section"), 24, NTheme.TEXT)))
		for s in pend:
			_body.add_child(_margin(_pending_card(s, lvl)))


func go_to(i: int) -> void:
	_index = clampi(i, 0, NHangar.MAX_BAY)
	_open_bay = -1
	rebuild()


func _dots(n: int) -> Control:
	var dots := HBoxContainer.new()
	dots.alignment = BoxContainer.ALIGNMENT_CENTER
	dots.add_theme_constant_override("separation", 14)
	for i in n:
		var d := Button.new()
		d.flat = true
		d.custom_minimum_size = Vector2(40, 40)
		var ic := NIcon.label("circle-fill", 16 if i == _index else 12, NTheme.ACCENT if i == _index else NTheme.BORDER_STRONG)
		ic.set_anchors_preset(Control.PRESET_FULL_RECT)
		ic.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		d.add_child(ic)
		var idx := i
		d.pressed.connect(func(): go_to(idx))
		dots.add_child(d)
	return dots


func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or _tab != "bays" or _card == null or not is_instance_valid(_card):
		return
	_swipe.input(e, self, _card, _index, NHangar.MAX_BAY + 1, go_to)


## Underlined tabs like the log (hangar/+page.svelte uses .comm-tab).
func _tabs() -> Control:
	var open := 0
	for f in NPathDepth.families():
		var st := NPathDepth.state(colony, NPathDepth.FAMILY, f)
		if int(st["locked_until"]) < 0 and int(st["ap_for_levelup"]) > 0 and not (not st["ap_cap"].is_empty() and int(st["ap_cap"]["remaining"]) <= 0):
			open += 1
	var items := [["bays", NConfig.text("colony.hangar_tab_bays"), "rocket-takeoff"],
		["training", NConfig.text("pathdepth.ui_training_title"), "mortarboard", NConfig.text("colony.hangar_tab_open", {"n": open}) if open > 0 else ""]]
	return NTheme.tab_bar(items, _tab, func(key: String):
		_tab = key
		rebuild())


func _training(lvl: int) -> void:
	var pct := int(roundf(float(NConfig.path_depth("yield_per_level", 0.0)) * 100))
	_body.add_child(_margin(_label("%s · %s" % [NConfig.text("pathdepth.ui_experience_label"), NConfig.text("pathdepth.ui_training_effect", {"pct": pct})], 20, NTheme.TEXT_2)))
	for f in NPathDepth.families():
		_body.add_child(_margin(_family_card(f, pct)))


func _family_card(f: String, pct: int) -> Control:
	var st := NPathDepth.state(colony, NPathDepth.FAMILY, f)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.card())
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	card.add_child(v)
	var maxl := NPathDepth.max_level()
	v.add_child(_label("%s — %s" % [NConfig.text("pathdepth.family_" + f), NConfig.text("pathdepth.ui_level", {"level": st["level"], "max": maxl})], 22, NTheme.TEXT))
	var now := int(st["level"]) * pct
	var nxt := (int(st["level"]) + 1) * pct
	var eff := NConfig.text("pathdepth.ui_training_effect_max", {"now": now}) if int(st["level"]) >= maxl else (NConfig.text("pathdepth.ui_training_effect_current", {"now": now}) if int(st["level"]) >= int(st["level_cap"]) else NConfig.text("pathdepth.ui_training_effect_now", {"now": now, "next": nxt}))
	v.add_child(_label(eff, 18, NTheme.TEXT_2))
	var names: Array[String] = []
	for mk in NConfig.path_depth("families." + f, []):
		names.append(NConfig.text("missions." + mk + "_name"))
	v.add_child(_label(" · ".join(names), 18, NTheme.TEXT_2))
	if int(st["locked_until"]) >= 0:
		v.add_child(_label(NConfig.text("pathdepth.ui_locked_building", {"building": NConfig.text("techtree.building_hangar"), "level": st["locked_until"]}), 18, NTheme.DANGER))
	elif int(st["level"]) >= maxl:
		v.add_child(_label(NConfig.text("pathdepth.ui_level_max"), 18, NTheme.TEXT_2))
	else:
		v.add_child(_label(NConfig.text("pathdepth.ui_invest_progress", {"spent": st["ap_spend"], "needed": st["ap_for_levelup"]}), 18, NTheme.TEXT_2))
		var row := {"ap_spend": int(st["ap_spend"]), "ap_for_levelup": int(st["ap_for_levelup"]), "ap_cap": st["ap_cap"]}
		var reason := ""
		if NApBar.reached(row):
			reason = NConfig.text("pathdepth.ui_training_ap_cap_tooltip")
		elif colony.ap_left < 1:
			reason = NConfig.text("colony.reason_ap")
		var b := NApButton.make(NConfig.text("pathdepth.ui_train"), row, [NTheme.ap_chip(1, "build", colony.ap_left < 1)], reason)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.pressed.connect(func(): _train(f))
		v.add_child(b)
		if int(st["level"]) >= int(st["level_cap"]):
			var req: Variant = NConfig.path_depth("building_gate." + str(int(st["level"]) + 1), null)
			if req != null:
				v.add_child(_label(NConfig.text("pathdepth.ui_locked_building", {"building": NConfig.text("techtree.building_hangar"), "level": req}), 18, NTheme.DANGER))
		if not st["ap_cap"].is_empty():
			v.add_child(_label(NConfig.text("pathdepth.ui_training_ap_today_short", {"spent": st["ap_cap"]["spent"], "cap": st["ap_cap"]["cap"]}), 18, NTheme.TEXT_2))
	return card


func _train(f: String) -> void:
	var r := NPathDepth.invest(colony, NPathDepth.FAMILY, f, 1)
	var err: String = r["error"]
	_message.visible = true
	if err == "":
		_message.text = ""
		_message.visible = false
	else:
		_message.text = NConfig.text("pathdepth.error_" + err, {"cap": r.get("cap", 0), "level": r.get("level", 0)})
		_message.add_theme_color_override("font_color", NTheme.DANGER)
	changed.emit()
	rebuild()


func _ship_name(ship_id: int) -> String:
	return NConfig.text("colony.hangar_ship_" + NConfig.ship_key(ship_id))


func _bay_card(bay: int, lvl: int) -> Control:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER, 1, 14, Vector4(0, 0, 0, 14)))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	card.add_child(v)
	var s := NHangar.ship_in_bay(colony, bay) if (bay == 0 or NHangar.bay_open(bay, lvl)) else {}
	var name := NConfig.text("colony.hangar_apron") if bay == 0 else NConfig.text("colony.hangar_bay", {"n": bay})
	var art := Control.new()
	art.custom_minimum_size = Vector2(0, 260)
	v.add_child(art)
	var key := NConfig.ship_key(int(s["ship_id"])) if not s.is_empty() else ""
	if key != "" and ResourceLoader.exists("res://assets/img/ships/%s.webp" % key):
		var tr := TextureRect.new()
		tr.texture = load("res://assets/img/ships/%s.webp" % key)
		tr.set_anchors_preset(Control.PRESET_FULL_RECT)
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		art.add_child(tr)
	var tag := _nw(_label(name.to_upper(), 16, NTheme.TEXT_2))
	tag.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tag.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tag.offset_top = 10
	tag.offset_right = -14
	art.add_child(tag)
	var info := VBoxContainer.new()
	info.add_theme_constant_override("separation", 8)
	v.add_child(_margin(info))
	if bay > 0 and not NHangar.bay_open(bay, lvl):
		info.add_child(_label(NConfig.text("colony.hangar_bay_locked", {"level": bay}), 20, NTheme.LOCKED_FG))
		return card
	if s.is_empty():
		info.add_child(_label("—", 26, NTheme.TEXT))
		info.add_child(_label(NConfig.text("colony.hangar_empty"), 20, NTheme.TEXT_2))
		if bay == 0:
			info.add_child(_label(NConfig.text("colony.hangar_apron_reserved"), 20, NTheme.TEXT_2))
		else:
			info.add_child(_order_block(lvl))  # as in the original: request a ship from the empty bay
		return card
	var sid := int(s["ship_id"])
	info.add_child(_label(_ship_name(sid).to_upper(), 26, NTheme.TEXT))
	if NHangar.inactive(sid, lvl, bay):
		info.add_child(_label(NConfig.text("colony.hangar_ship_inactive", {"level": maxi(NHangar.required_level(sid), bay)}), 18, NTheme.DANGER))
	match s["state"]:
		"building":
			info.add_child(_label("%s · %s" % [NConfig.text("colony.hangar_in_construction"), NConfig.text("colony.hangar_arrival", {"tick": s["deliver_at"]})], 20, NTheme.TEXT_2))
		"dispatched":
			var m := _active_mission(bay)
			if not m.is_empty():
				info.add_child(_label("%s\n%s" % [NConfig.text("missions." + m["key"] + "_name"), NConfig.text("missions.return_label", {"sol": int(m["dispatch_tick"]) + 2 * int(m["sol_distance"])})], 20, NTheme.TEXT))
			info.add_child(_label(NConfig.text("colony.hangar_in_transit"), 20, NTheme.TEXT_2))
			var rb := Button.new()
			rb.text = NConfig.text("colony.hangar_recall")
			rb.custom_minimum_size = Vector2(0, 60)
			rb.pressed.connect(func(): _act(NHangar.recall(colony, bay), ""))
			info.add_child(rb)
		"docked":
			var sp := float(s["sp"])
			var mx := NHangar.max_status()
			var track := ColorRect.new()
			track.color = NTheme.BORDER
			track.custom_minimum_size = Vector2(0, 8)
			var fill := ColorRect.new()
			fill.color = NTheme.ACCENT
			fill.set_anchors_preset(Control.PRESET_LEFT_WIDE)
			fill.anchor_right = clampf(sp / mx, 0.0, 1.0)
			track.add_child(fill)
			info.add_child(track)
			var cond := HBoxContainer.new()
			var cl := _nw(_label(NConfig.text("colony.condition_label"), 18, NTheme.TEXT_2))
			cl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			cond.add_child(cl)
			cond.add_child(_nw(_label("%d/%d" % [int(sp), int(mx)], 18, NTheme.TEXT)))
			info.add_child(cond)
			var rep := Button.new()
			rep.custom_minimum_size = Vector2(0, 68)
			rep.disabled = sp >= mx
			rep.pressed.connect(func(): _act(NHangar.repair(colony, bay), ""))
			NTheme.chip_button(rep, NConfig.text("colony.hangar_repair"), [NTheme.ap_chip(1, "build", colony.ap_left < 1)])
			info.add_child(rep)
			if not NHangar.inactive(sid, lvl, bay):
				var d := Button.new()
				d.theme_type_variation = "Primary"
				d.text = NConfig.text("colony.hangar_dispatch")
				d.alignment = HORIZONTAL_ALIGNMENT_LEFT
				d.custom_minimum_size = Vector2(0, 64)
				d.pressed.connect(func():
					_open_bay = -1 if _open_bay == bay else bay
					rebuild())
				info.add_child(d)
				if _open_bay == bay:
					_mission_list(info, bay, s)
	return card


func _active_mission(bay: int) -> Dictionary:
	for m in colony.missions:
		if int(m["bay"]) == bay and m["state"] == "active":
			return m
	return {}


func _mission_list(v: VBoxContainer, bay: int, s: Dictionary) -> void:
	var key_ship := NConfig.ship_key(int(s["ship_id"]))
	var any := false
	for key in NHangar.catalog_keys():
		var m := NHangar.mission(key)
		if not m["ships"].has(key_ship):
			continue
		any = true
		v.add_child(_mission_card(bay, key, m, s))
	if not any:
		v.add_child(_label(NConfig.text("missions.dialog_no_missions"), 20, NTheme.TEXT_2))


func _mission_card(bay: int, key: String, m: Dictionary, s: Dictionary) -> Control:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", NTheme.card(NTheme.BG, Color("#dde0ee"), Vector4(18, 12, 18, 12)))
	var v := VBoxContainer.new()
	p.add_child(v)
	if m.get("target_type", "") == "find_tile":
		return _find_card(bay, key, m, s, p, v)
	var dist := int(m["sol_distance"])
	var rolled := NHangar.rolls(m)
	v.add_child(_label(NConfig.text("missions." + key + "_name"), 22, NTheme.TEXT))
	v.add_child(_label(NConfig.text("missions." + key + "_desc"), 18, NTheme.TEXT_2))
	var fam := NPathDepth.family_of(key)
	if fam != "":
		v.add_child(_label("%s · %s" % [NConfig.text("pathdepth.family_" + fam), NConfig.text("pathdepth.ui_level", {"level": NPathDepth.state(colony, NPathDepth.FAMILY, fam)["level"], "max": NPathDepth.max_level()})], 18, NTheme.TEXT_2))
	v.add_child(_label("%s: %s" % [NConfig.text("missions.reward_label"), NHangar.reward_label(m["reward"], NPathDepth.yield_factor(colony, key))], 18, NTheme.TEXT))
	var ap := NHangar.mission_ap(colony, dist)
	var org := NHangar.organika_cost(colony, m, dist)
	v.add_child(_label("%s · %d AP · %d Organika · %s" % [NConfig.text("missions.chip_duration", {"sols": 2 * dist}), ap, org, NConfig.text("missions.return_label", {"sol": colony.tick + 2 * dist})], 18, NTheme.TEXT_2))
	var gate := NHangar._gate(m)
	if not gate.is_empty() and colony.knowledge_level(gate[0]) < gate[1]:
		var kname := NConfig.text("techtree.knowledge_" + _kkey(gate[0]))
		v.add_child(_label(NConfig.text("missions.gate_knowledge_hint", {"name": kname, "level": gate[1]}), 18, NTheme.LOCKED_FG))
		return p
	var target := {}
	if m.get("target_type", "") == "knowledge":
		var opt := OptionButton.new()
		var ids := []
		for kk in ["cartography", "geology", "agronomy", "health", "construction", "defense", "trade"]:
			var kid := NBarInfo.knowledge_id(kk)
			if kid > 0:
				ids.append(kid)
				opt.add_item(NConfig.text("techtree.knowledge_" + kk))
		opt.item_selected.connect(func(i): _sweep_target = ids[i])
		_sweep_target = ids[0] if not ids.has(_sweep_target) else _sweep_target
		opt.select(ids.find(_sweep_target))
		v.add_child(opt)
		target = {"research_id": _sweep_target}
	var lock := _wear_and_shortfall(v, s, dist, ap, org)
	var h := HBoxContainer.new()
	v.add_child(h)
	for dkey in m["difficulties"]:
		var b := Button.new()
		var chance := int(roundf(NHangar.success_chance(colony, m, dkey) * 100)) if rolled else 100
		b.text = "%s · %d%%" % [NConfig.text("missions.difficulty_" + dkey), chance]
		var bay_i := bay
		b.disabled = lock
		b.pressed.connect(func(): _dispatch(bay_i, key, _target_now(m, target), dkey))
		h.add_child(b)
	return p


## Wear preview of this flight and, if it cannot start, why. Returns true when blocked.
func _wear_and_shortfall(v: VBoxContainer, s: Dictionary, dist: int, ap: int, organika: int) -> bool:
	var r := NHangar.readiness(int(s["ship_id"]), float(s["sp"]), dist)
	var sp := snappedf(float(s["sp"]), 0.1)
	if r["ready"]:
		v.add_child(_label(NConfig.text("missions.wear_line", {"wear": r["wear"], "from": sp, "to": r["sp_after"]}), 18, NTheme.TEXT_2))
	else:
		v.add_child(_label(NConfig.text("missions.too_worn_line", {"current": sp, "wear": r["wear"], "ap": r["repair_ap"]}), 18, NTheme.DANGER))
	var reason := ""
	if colony.ap_left < ap:
		reason = NConfig.text("colony.reason_ap")
	elif int(colony.resources.get(NColony.ORGANIKA, 0)) < organika:
		reason = NConfig.text("missions.gate_organika_hint", {"available": colony.resources[NColony.ORGANIKA], "required": organika})
	if reason != "":
		v.add_child(_label(reason, 18, NTheme.DANGER))
	return reason != "" or not r["ready"]


func _find_card(bay: int, key: String, m: Dictionary, s: Dictionary, p: PanelContainer, v: VBoxContainer) -> Control:
	v.add_child(_label(NConfig.text("missions." + key + "_name"), 22, NTheme.TEXT))
	v.add_child(_label(NConfig.text("missions." + key + "_desc"), 18, NTheme.TEXT_2))
	var ship_key := NConfig.ship_key(int(s["ship_id"]))
	var any := false
	for t in NHangar.find_targets(colony):
		any = true
		var c := NHangar.find_costs(int(t["ring"]))
		var carry := NHangar.can_carry(ship_key, t["event_type"])
		var rg := int(NConfig.game("finds.types." + t["event_type"] + ".rg", 0))
		var b := Button.new()
		b.text = "%s · %d RG · %d AP · %d OR · %s" % [NConfig.text("colony." + t["event_type"]), rg, c["ap_cost"], c["organika"], NConfig.text("missions.return_label", {"sol": colony.tick + c["duration"]})]
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		if not carry:
			b.text += " — " + NConfig.text("missions.target_too_large")
		var tq: int = t["q"]
		var tr: int = t["r"]
		b.pressed.connect(func(): _dispatch(bay, key, {"q": tq, "r": tr}, "normal"))
		v.add_child(b)
		b.disabled = _wear_and_shortfall(v, s, int(c["sol_distance"]), int(c["ap_cost"]), int(c["organika"])) or not carry
	if not any:
		v.add_child(_label(NConfig.text("missions.gate_target_hint"), 18, NTheme.LOCKED_FG))
	return p


func _target_now(m: Dictionary, target: Dictionary) -> Dictionary:
	return {"research_id": _sweep_target} if m.get("target_type", "") == "knowledge" else target


func _kkey(id: int) -> String:
	for kk in ["cartography", "geology", "agronomy", "health", "construction", "defense", "trade"]:
		if NBarInfo.knowledge_id(kk) == id:
			return kk
	return ""


func _dispatch(bay: int, key: String, target: Dictionary, difficulty: String) -> void:
	var s := NHangar.ship_in_bay(colony, bay)
	var blocker := NHangar.dispatch(colony, bay, key, target, difficulty)
	if blocker == "":
		_open_bay = -1
	var params := {}
	if blocker == "ship_too_worn" and not s.is_empty():
		var r := NHangar.readiness(int(s["ship_id"]), float(s["sp"]), int(NHangar.mission(key).get("sol_distance", 1)))
		params = {"current": s["sp"], "wear": r["wear"], "ap": r["repair_ap"]}
	_act(blocker, "", false, params)


func _pending_card(s: Dictionary, lvl: int) -> Control:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", NTheme.card(NTheme.BG, NTheme.BORDER, Vector4(18, 12, 18, 12)))
	var v := VBoxContainer.new()
	p.add_child(v)
	v.add_child(_label(_ship_name(int(s["ship_id"])), 22, NTheme.TEXT))
	var info := NConfig.text("colony.hangar_pending_expires", {"tick": s["pending_until"]})
	if s["deliver_at"] > colony.tick:
		info += " · " + NConfig.text("colony.hangar_arrival", {"tick": s["deliver_at"]})
	v.add_child(_label(info, 18, NTheme.TEXT_2))
	var h := HBoxContainer.new()
	v.add_child(h)
	for b in range(1, mini(lvl, NHangar.MAX_BAY) + 1):
		if NHangar.ship_in_bay(colony, b).is_empty():
			var ab := Button.new()
			ab.text = NConfig.text("colony.hangar_bay", {"n": b})
			var bi := b
			ab.pressed.connect(func(): _act(NHangar.assign(colony, int(s["id"]), bi), ""))
			h.add_child(ab)
	return p


func _order_block(lvl: int) -> Control:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	var toggle := Button.new()
	toggle.text = NConfig.text("colony.hangar_nexus_request_title")
	toggle.pressed.connect(func():
		_order_open = not _order_open
		rebuild())
	v.add_child(toggle)
	if not _order_open:
		return v
	var max_ap := NHangar.consul_ap_discount(colony)
	var nexus := CheckButton.new()
	nexus.text = NConfig.text("colony.hangar_nexus_credit") + " — " + NConfig.text("colony.hangar_nexus_credit_hint")
	nexus.button_pressed = _nexus_credit
	nexus.toggled.connect(func(on): _nexus_credit = on)
	v.add_child(nexus)
	if max_ap > 0:
		var sp := SpinBox.new()
		sp.min_value = 0
		sp.max_value = colony.ap_left
		sp.value = _consul_ap
		sp.prefix = NConfig.text("colony.hangar_consul_ap_title") + ": "
		sp.suffix = " AP"
		sp.value_changed.connect(func(x): _consul_ap = int(x))
		v.add_child(sp)
	else:
		v.add_child(_label(NConfig.text("colony.hangar_consul_required"), 18, NTheme.TEXT_2))
	for sid in NHangar.ORDERABLE:
		var cfg := NConfig.ship(NConfig.ship_key(sid))
		var b := Button.new()
		b.text = "%s · %d Cr · %s" % [_ship_name(sid), int(cfg.get("nexus_cost", 0)), NConfig.text("colony.hangar_request_min_level", {"level": NHangar.required_level(sid)})]
		b.disabled = lvl < NHangar.required_level(sid)
		var si: int = sid
		b.pressed.connect(func():
			var blocker := NHangar.request_ship(colony, si, _nexus_credit, _consul_ap)
			_act(blocker, NConfig.text("colony.hangar_request_ordered"), false, {"requested": _consul_ap, "available": colony.ap_left, "need": NConfig.ship(NConfig.ship_key(si)).get("nexus_cost", 0), "have": colony.credits, "level": NConfig.game("hangar.nexus_credit_min_cc_level", 2), "current": colony.level_of(NColony.CC)}))
		v.add_child(b)
	return v


func _act(blocker: String, ok_text: String, bad: bool = false, params: Dictionary = {}) -> void:
	_message.visible = true
	if blocker == "":
		_message.text = ok_text
		_message.visible = ok_text != ""
		_message.add_theme_color_override("font_color", NTheme.SUCCESS)
	else:
		var txt := blocker
		for key in ["colony.hangar_error_" + blocker, "colony.hangar_dispatch_" + blocker, "colony.hangar_request_" + blocker, "missions.error_" + blocker, "colony.error_" + blocker]:
			if NConfig.text(key) != key:
				txt = NConfig.text(key, params)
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


func _nw(l: Label) -> Label:
	l.autowrap_mode = TextServer.AUTOWRAP_OFF
	return l


func _label(text: String, size: int, color: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l
