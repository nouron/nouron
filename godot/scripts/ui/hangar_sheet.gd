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
	var title := _label(NConfig.text("colony.hangar_title").to_upper(), 30, NTheme.TEXT)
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
	for ch in _body.get_children():
		ch.queue_free()
	var lvl := NHangar.level(colony)
	if lvl < 1:
		_body.add_child(_margin(_label(NConfig.text("colony.hangar_none_built"), 22, NTheme.TEXT_2)))
		return
	var total := NHangar.MAX_BAY
	var free := 0
	for b in range(1, total + 1):
		if NHangar.bay_open(b, lvl) and NHangar.ship_in_bay(colony, b).is_empty():
			free += 1
	_body.add_child(_margin(_label(NConfig.text("colony.hangar_bays_free", {"free": free, "total": mini(lvl, total)}), 20, NTheme.TEXT_2)))
	for b in range(0, total + 1):
		_body.add_child(_margin(_bay_card(b, lvl)))
	var pend := colony.ships.filter(func(s): return s["state"] == "pending")
	if not pend.is_empty():
		_body.add_child(_margin(_label(NConfig.text("colony.hangar_pending_section"), 24, NTheme.TEXT)))
		for s in pend:
			_body.add_child(_margin(_pending_card(s, lvl)))
	_body.add_child(_margin(_order_block(lvl)))


func _ship_name(ship_id: int) -> String:
	return NConfig.text("colony.hangar_ship_" + NConfig.ship_key(ship_id))


func _bay_card(bay: int, lvl: int) -> Control:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER, 1, 0, Vector4(16, 12, 16, 12)))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	card.add_child(v)
	var name := NConfig.text("colony.hangar_apron") if bay == 0 else NConfig.text("colony.hangar_bay", {"n": bay})
	v.add_child(_label(name, 22, NTheme.TEXT))
	if bay > 0 and not NHangar.bay_open(bay, lvl):
		v.add_child(_label(NConfig.text("colony.hangar_bay_locked", {"level": bay}), 20, NTheme.LOCKED_FG))
		return card
	var s := NHangar.ship_in_bay(colony, bay)
	if s.is_empty():
		v.add_child(_label(NConfig.text("colony.hangar_empty"), 20, NTheme.TEXT_2))
		return card
	var sid := int(s["ship_id"])
	v.add_child(_label("%s — %s %.0f/%.0f" % [_ship_name(sid), NConfig.text("colony.hangar_status"), float(s["sp"]), NHangar.max_status()], 20, NTheme.TEXT))
	if NHangar.inactive(sid, lvl, bay):
		v.add_child(_label(NConfig.text("colony.hangar_ship_inactive", {"level": maxi(NHangar.required_level(sid), bay)}), 18, NTheme.DANGER))
	match s["state"]:
		"building":
			v.add_child(_label("%s · %s" % [NConfig.text("colony.hangar_in_construction"), NConfig.text("colony.hangar_arrival", {"tick": s["deliver_at"]})], 20, NTheme.TEXT_2))
		"dispatched":
			var m := _active_mission(bay)
			if not m.is_empty():
				v.add_child(_label("%s: %s · %s" % [NConfig.text("colony.hangar_in_transit"), NConfig.text("missions." + m["key"] + "_name"), NConfig.text("missions.return_label", {"sol": int(m["dispatch_tick"]) + 2 * int(m["sol_distance"])})], 20, NTheme.TEXT_2))
			var rb := Button.new()
			rb.text = NConfig.text("colony.hangar_recall")
			rb.pressed.connect(func(): _act(NHangar.recall(colony, bay), ""))
			v.add_child(rb)
		"docked":
			var h := HBoxContainer.new()
			v.add_child(h)
			if float(s["sp"]) < NHangar.max_status():
				var rep := Button.new()
				rep.text = NConfig.text("colony.hangar_repair") + "  · 1 AP"
				rep.pressed.connect(func(): _act(NHangar.repair(colony, bay), ""))
				h.add_child(rep)
			if not NHangar.inactive(sid, lvl, bay):
				var d := Button.new()
				d.text = NConfig.text("colony.hangar_dispatch")
				d.pressed.connect(func():
					_open_bay = -1 if _open_bay == bay else bay
					rebuild())
				h.add_child(d)
				if _open_bay == bay:
					_mission_list(v, bay, s)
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
	p.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER_STRONG, 1, 0, Vector4(12, 8, 12, 8)))
	var v := VBoxContainer.new()
	p.add_child(v)
	if m.get("target_type", "") == "find_tile":
		return _find_card(bay, key, m, s, p, v)
	var dist := int(m["sol_distance"])
	var rolled := NHangar.rolls(m)
	v.add_child(_label(NConfig.text("missions." + key + "_name"), 22, NTheme.TEXT))
	v.add_child(_label(NConfig.text("missions." + key + "_desc"), 18, NTheme.TEXT_2))
	v.add_child(_label("%s: %s" % [NConfig.text("missions.reward_label"), NHangar.reward_label(m["reward"])], 18, NTheme.TEXT))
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
	var h := HBoxContainer.new()
	v.add_child(h)
	for dkey in m["difficulties"]:
		var b := Button.new()
		var chance := int(roundf(NHangar.success_chance(colony, m, dkey) * 100)) if rolled else 100
		b.text = "%s · %d%%" % [NConfig.text("missions.difficulty_" + dkey), chance]
		var bay_i := bay
		b.pressed.connect(func(): _dispatch(bay_i, key, _target_now(m, target), dkey))
		h.add_child(b)
	return p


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
		b.disabled = not carry
		var tq: int = t["q"]
		var tr: int = t["r"]
		b.pressed.connect(func(): _dispatch(bay, key, {"q": tq, "r": tr}, "normal"))
		v.add_child(b)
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
	p.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER, 1, 0, Vector4(16, 12, 16, 12)))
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


func _label(text: String, size: int, color: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l
