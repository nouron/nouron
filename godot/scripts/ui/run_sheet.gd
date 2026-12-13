# Run screen: phase 1 checklist or the goals of phase 2, Nexus panels (repay / deliver), Nexus messages,
# and the result block once the run is over. Logic lives in NRun.
class_name NRunSheet
extends Control

signal changed
signal closed
signal new_run
signal open_tile(q: int, r: int)

const GOOD_NAMES := {3: "res_regolith", 4: "res_werkstoffe", 5: "res_organika"}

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
	root.add_child(NTheme.top_gap())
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
	_body.add_theme_constant_override("separation", 20)
	scroll.add_child(_body)
	rebuild()


func task_label(key: String, target: int) -> String:
	return NRun.task_text(key, target)


func rebuild() -> void:
	for ch in _body.get_children():
		ch.queue_free()
	if colony.run_status == "completed" or colony.run_status == "failed":
		_result_block()
	elif colony.run_phase == 1:
		_phase1_block()
	else:
		_goals_block()
	if colony.run_status != "completed" and colony.run_status != "failed":
		_storm_block()
		_food_block()
		_stipend_block()
		_overview_blocks()
		_import_blocks()
	_log_block()


func _card(border: Color = NTheme.BORDER) -> VBoxContainer:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.card(NTheme.BG, border))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	_body.add_child(_margin(card))
	return col


func _bar(value: int, target: int, done: bool) -> Control:
	return NTheme.progress(value, target, NTheme.SUCCESS if done else NTheme.ACCENT)


func _result_block() -> void:
	var ok_run := colony.run_status == "completed"
	var col := _card(NTheme.SUCCESS if ok_run else NTheme.DANGER)
	col.add_child(_label(NConfig.text("run.result_title_" + colony.run_status), 28, NTheme.TEXT, false))
	if not ok_run:
		col.add_child(_label(NConfig.text("run.result_fail_" + {"trust_collapse": "trust", "nexus_debt": "nexus_debt", "phase1_deadline": "phase1_deadline"}.get(colony.fail_reason, "time")), 20, NTheme.TEXT_2))
	col.add_child(_label("%s: %d" % [NConfig.text("run.result_score_label"), colony.run_score], 24, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("run.result_ticks_label", {"current": colony.tick, "limit": NRun.tick_limit()}), 20, NTheme.TEXT_2))
	if not colony.objectives.is_empty():
		col.add_child(_label(NConfig.text("run.result_objectives_title"), 22, NTheme.TEXT, false))
		for o in colony.objectives:
			var done: bool = int(o["done_at"]) >= 0
			col.add_child(_label("%s  —  %s" % [task_label(o["key"], int(o["target"])), NConfig.text("run.result_objective_fulfilled" if done else "run.result_objective_open")], 18, NTheme.SUCCESS if done else NTheme.TEXT_2))
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.custom_minimum_size = Vector2(0, 64)
	b.text = NConfig.text("run.result_btn_new_run")
	b.pressed.connect(func(): new_run.emit())
	col.add_child(b)


func _phase1_block() -> void:
	var col := _card()
	col.add_child(_label("%s — bis Sol %d" % [NConfig.text("colony.sol_report_phase1_title"), int(NConfig.game("run.phase1_deadline_sol", 20))], 24, NTheme.TEXT, false))
	for k in NRun.phase1_criteria(colony):
		var name_key := "colony.sol_report_phase1_" + str(k["key"])
		var txt := NConfig.text(name_key)
		col.add_child(_label("%s %s  %d/%d" % ["✓" if k["done"] else "○", str(k["key"]) if txt == name_key else txt, k["current"], k["target"]], 20, NTheme.SUCCESS if k["done"] else NTheme.TEXT, false))


func _goals_block() -> void:
	var reveal: Array = NConfig.game("run.objective_reveal_by_sol", [0])
	for i in colony.objectives.size():
		var o: Dictionary = colony.objectives[i]
		var done: bool = int(o["done_at"]) >= 0
		var col := _card(NTheme.SUCCESS if done else NTheme.BORDER_STRONG)
		if colony.tick - colony.phase2_start < int(reveal[mini(i, reveal.size() - 1)]) and not done:
			col.add_child(_label(NConfig.text("colony.sol_report_phase2_objective_hidden"), 20, NTheme.TEXT_2))
			continue
		col.add_child(_label(task_label(o["key"], int(o["target"])), 20, NTheme.TEXT))
		col.add_child(_bar(int(o["current"]), int(o["target"]), done))
		col.add_child(_label("%d / %d" % [mini(int(o["current"]), int(o["target"])), int(o["target"])], 18, NTheme.TEXT_2, false))
		if o["key"] == "task_nexus_repayment" and not done:
			_repay_panel(col)
		if o["key"] == "task_nexus_delivery" and not done:
			_delivery_panel(col)


func _panel_line(col: VBoxContainer, key: String, params: Dictionary = {}, warn: bool = false) -> void:
	col.add_child(_label(NConfig.text("colony." + key, params), 19, NTheme.DANGER if warn else NTheme.TEXT_2))


func _panel_button(col: VBoxContainer, key: String, enabled: bool, cb: Callable) -> void:
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.custom_minimum_size = Vector2(0, 64)
	b.text = NConfig.text("colony." + key)
	b.disabled = not enabled
	b.pressed.connect(cb)
	col.add_child(b)


## Nexus loan instalment (command-center/+page.svelte, repayment card).
func _repay_panel(col: VBoxContainer) -> void:
	var st := NRun.repayment_status(colony)
	if st.is_empty():
		return
	_panel_line(col, "nexus_repayment_progress", {"done": st["done"], "target": st["target"]})
	_panel_line(col, "nexus_repayment_hint", {"interval": st["interval"]})
	if int(st["loan_part"]) >= int(st["rate"]):
		_panel_line(col, "nexus_repayment_purpose_loan")
	elif int(st["loan_part"]) == 0:
		_panel_line(col, "nexus_repayment_purpose_share")
	else:
		_panel_line(col, "nexus_repayment_purpose_mixed", {"loan": st["loan_part"], "share": int(st["rate"]) - int(st["loan_part"])})
	_panel_line(col, "nexus_repayment_debt", {"debt": st["debt"], "after": st["debt_after"]})
	if int(st["arrears"]) > 0:
		_panel_line(col, "nexus_repayment_arrears", {"due": st["due"], "arrears": st["arrears"]}, true)
	var payable: bool = st["ready"] and colony.credits >= int(st["due"])
	if payable and st["upkeep_risk"]:
		_panel_line(col, "nexus_repayment_upkeep_warning", {}, true)
	if not st["ready"]:
		_panel_line(col, "nexus_repayment_next", {"sol": st["next_tick"]})
	elif not payable:
		_panel_line(col, "nexus_repayment_no_credits", {}, true)
	_panel_button(col, "nexus_repayment_confirm", payable, func(): _act(NRun.repay(colony)))


func _delivery_panel(col: VBoxContainer) -> void:
	var st := NRun.delivery_status(colony)
	if st.is_empty():
		return
	_panel_line(col, "nexus_delivery_progress", {"done": st["done"], "target": st["target"]})
	_panel_line(col, "nexus_delivery_hint", {"interval": st["interval"]})
	var sendable: bool = st["ready"]
	for g in st["goods"]:
		var short: bool = int(g["have"]) < int(g["need"])
		sendable = sendable and not short
		col.add_child(_label("%s  %d / %d" % [NConfig.text("resources." + GOOD_NAMES[g["resource"]]), g["have"], g["need"]], 19, NTheme.DANGER if short else NTheme.TEXT_2))
	if sendable and st["hunger_risk"]:
		_panel_line(col, "nexus_delivery_hunger_warning", {}, true)
	if not st["ready"]:
		_panel_line(col, "nexus_delivery_next", {"sol": st["next_tick"]})
	_panel_button(col, "nexus_delivery_confirm", sendable, func(): _act(NRun.deliver(colony)))


func _food_block() -> void:
	var o := NStipend.food_outlook(colony)
	if o["status"] == "ok":
		return
	var col := _card()
	col.add_child(_label(NConfig.text("colony.food_outlook_title"), 24, NTheme.TEXT, false))
	if o["status"] == "draining":
		var n := int(o["sols_left"])
		col.add_child(_label(NConfig.text("colony.food_outlook_draining_one" if n == 1 else "colony.food_outlook_draining", {"sols": n}), 20, NTheme.TEXT_2))
	else:
		col.add_child(_label(NConfig.text("colony.food_outlook_short", {"unfed": o["unfed"], "need": o["need"]}), 20, NTheme.DANGER))
		var cost := NConfig.text("colony.food_outlook_penalty", {"penalty": o["penalty"]}) if NTrust.numbers_visible(colony) else NConfig.text("colony.food_outlook_penalty_unknown")
		col.add_child(_label(cost, 20, NTheme.DANGER))
	col.add_child(_label(NConfig.text("colony.food_outlook_hint"), 20, NTheme.TEXT_2))


func _stipend_block() -> void:
	var col := _card()
	col.add_child(_label(NConfig.text("colony.stipend_dialog_title"), 24, NTheme.TEXT, false))
	col.add_child(_label(NConfig.text("colony.stipend_dialog_hint"), 20, NTheme.TEXT_2))
	for t in NStipend.tiers():
		var b := Button.new()
		b.custom_minimum_size = Vector2(0, 60)
		b.text = "%s   %d CR   +%d %s" % [NConfig.text("colony.stipend_tier_" + t["key"]), t["cost"], t["trust"], NConfig.text("resources.res_trust")]
		var key: String = t["key"]
		b.pressed.connect(func(): _act(NStipend.buy(colony, key)))
		col.add_child(b)


func _t(k: String, p: Dictionary = {}) -> String:
	return NConfig.text("command_center." + k, p)


func _signed(n: int) -> String:
	return ("+" if n > 0 else "") + str(n)


## Kommandozentrale cards: colonists, run progress, maintenance, net balance, advisors, trust events.
func _overview_blocks() -> void:
	var ov := colony.colonists_overview()
	var col := _card()
	col.add_child(_label(_t("widget_colonists_title"), 24, NTheme.TEXT, false))
	col.add_child(_label(_t("widget_colonists_line", {"colonists": ov["colonists"], "employed": ov["employed"]}), 22))
	var free_txt := _t("widget_colonists_free", {"free": ov["free"]})
	if int(ov.get("unfilled", 0)) > 0:
		free_txt += " · " + _t("widget_colonists_unfilled", {"count": ov["unfilled"]})
	col.add_child(_label(free_txt, 20, NTheme.TEXT_2))

	col = _card()
	var limit := NRun.tick_limit()
	var max_debt := int(NConfig.game("run.nexus_debt_fail_threshold", 12000))
	col.add_child(_label(_t("widget_run_title"), 24, NTheme.TEXT, false))
	col.add_child(_label(_t("widget_run_sol", {"current": colony.tick + 1, "limit": limit}), 22))
	col.add_child(_label(_t("widget_run_remaining", {"count": maxi(0, limit - colony.tick - 1)}), 20, NTheme.TEXT_2))
	col.add_child(_label("%s   %d / %d CR" % [_t("widget_run_nexus_debt"), colony.nexus_debt, max_debt], 20))
	var pct := float(colony.nexus_debt) / max_debt * 100.0 if max_debt > 0 else 0.0
	var bar := _bar(colony.nexus_debt, max_debt, false)
	bar.modulate = NTheme.DANGER if pct >= 95 else (Color("#e08a00") if pct >= 80 else NTheme.ACCENT)
	col.add_child(bar)

	col = _card()
	col.add_child(_label(_t("widget_maintenance_title"), 24, NTheme.TEXT, false))
	var urgent := int(NConfig.game("onboarding.hint_repair_urgent_sp", 3))
	var damaged := []
	var total := 0
	for row in colony.buildings:
		if int(row["level"]) < 1:
			continue
		total += 1
		if float(row["status"]) <= urgent:
			damaged.append(row)
	if damaged.is_empty():
		col.add_child(_label(_t("widget_maintenance_none"), 20, NTheme.TEXT_2))
	else:
		col.add_child(_label(_t("widget_maintenance_count", {"count": damaged.size(), "total": total}), 22))
		for row in damaged:
			var id := int(row["building_id"])
			var line := HBoxContainer.new()
			line.add_theme_constant_override("separation", 8)
			var q := int(row["tile_x"])
			var rr := int(row["tile_y"])
			line.add_child(_building_chip(id, func(): open_tile.emit(q, rr)))
			line.add_child(_label("(%s, %s)   %s" % [q, rr, _t("widget_maintenance_status", {"sp": int(row["status"]), "max": int(NConfig.building(id).get("max_status_points", 20))})], 20, NTheme.DANGER, false))
			col.add_child(line)

	col = _card()
	col.add_child(_label(_t("widget_balance_title"), 24, NTheme.TEXT, false))
	if colony.last_deltas.is_empty():
		col.add_child(_label(_t("widget_balance_none"), 20, NTheme.TEXT_2))
	else:
		col.add_child(_label(_t("widget_balance_intro"), 20, NTheme.TEXT_2))
		for k in [["regolith", "res_regolith"], ["werkstoffe", "res_werkstoffe"], ["organika", "res_organika"], ["credits", "res_credits"], ["trust", "res_trust"]]:
			if k[0] == "trust" and not NTrust.numbers_visible(colony):
				continue
			var d := int(colony.last_deltas.get(k[0], 0))
			col.add_child(_label("%s   %s" % [NConfig.text("resources." + k[1]), _signed(d)], 20, NTheme.SUCCESS if d > 0 else (NTheme.DANGER if d < 0 else NTheme.TEXT)))

	col = _card()
	col.add_child(_label(_t("widget_advisors_title"), 24, NTheme.TEXT, false))
	if colony.advisors.is_empty():
		col.add_child(_label(_t("widget_advisors_none"), 20, NTheme.TEXT_2))
	else:
		col.add_child(_label(_t("widget_advisors_count", {"count": colony.advisors.size()}), 22))
		for a in colony.advisors:
			var line := HBoxContainer.new()
			line.add_theme_constant_override("separation", 8)
			line.add_child(NEntityChip.make(NConfig.text("advisors." + str(a["key"])), NConfig.text("advisors.%s_desc" % a["key"]), -1, "", Callable(), "advisor"))
			line.add_child(_label("(%s)   +%d AP" % [["Junior", "Senior", "Experte"][clampi(int(a["rank"]) - 1, 0, 2)], NAdvisor.ap_per_rank(int(a["rank"]))], 20, NTheme.TEXT, false))
			col.add_child(line)

	col = _card()
	col.add_child(_label(_t("widget_trust_events_title"), 24, NTheme.TEXT, false))
	var lines := NTrust.event_lines(colony, colony.tick + 1).filter(func(l): return l["value"] != 0 or not l["following"].is_empty())
	lines.sort_custom(func(a, b): return a["tick"] > b["tick"])
	var numbers := NTrust.numbers_visible(colony)
	if lines.is_empty():
		col.add_child(_label(_t("widget_trust_events_none"), 20, NTheme.TEXT_2))
	else:
		var sum := 0
		for l in lines:
			sum += int(l["value"])
			var txt := "%s — %s" % [_t("widget_trust_events_sol", {"sol": int(l["tick"]) + 1}), NConfig.text("trust.event_" + str(l["type"]))]
			if numbers:
				txt += "   " + _signed(int(l["value"]))
				if not l["following"].is_empty():
					txt += "  (" + _t("widget_trust_events_following", {"values": ", ".join(l["following"].map(func(v): return _signed(int(v))))}) + ")"
			col.add_child(_label(txt, 20))
		if numbers:
			var cap: Variant = NConfig.game("trust.event_cap", null)
			var tot := "%s   %s" % [_t("widget_trust_events_sum"), _signed(sum)]
			if cap != null and absi(sum) >= int(cap):
				tot += "  " + _t("widget_trust_events_capped", {"cap": cap})
			col.add_child(_label(tot, 20))
		else:
			col.add_child(_label(NConfig.text("resources.popup_trust_numbers_locked"), 18, NTheme.TEXT_2))


func _log_block() -> void:
	if colony.run_log.is_empty():
		return
	var col := _card()
	for i in range(colony.run_log.size() - 1, maxi(-1, colony.run_log.size() - 6), -1):
		var e: Dictionary = colony.run_log[i]
		col.add_child(_label("Sol %d: %s" % [e["tick"], NConfig.text("run." + str(e["event"]).trim_prefix("run."))], 18, NTheme.TEXT_2))


func _act(blocker: String) -> void:
	_message.visible = blocker != ""
	if blocker != "":
		var key := "colony.error_" + blocker
		if blocker == "uplink_required" or blocker == "credit_limit":
			key = "colony.nexus_import_" + ("uplink_required" if blocker == "uplink_required" else "no_credits")
		_message.text = NConfig.text(key) if NConfig.text(key) != key else blocker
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


func _storm_block() -> void:
	var o := NEncounter.outlook(colony)
	if o.is_empty():
		return
	var col := _card(NTheme.DANGER)
	col.add_child(_label(NConfig.text("colony.storm_front_title"), 24, NTheme.TEXT, false))
	var n := int(o["sols_left"])
	col.add_child(_label(NConfig.text("colony.storm_front_lead_one" if n == 1 else "colony.storm_front_lead", {"sols": n}), 20, NTheme.DANGER))
	col.add_child(_label(NConfig.text("colony.storm_front_cap", {"left": o["cap_left"]}), 20, NTheme.TEXT_2))
	for b in o["buildings"]:
		var id := int(b["building_id"])
		var inst := int(b["instance_id"])
		var name := NConfig.text("techtree.building_" + NConfig.building_key(id))
		if b["secured"]:
			col.add_child(_label("%s   ✓ %s" % [name, NConfig.text("colony.storm_front_secured")], 20, NTheme.SUCCESS, false))
			continue
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(0, 60)
		btn.text = "%s   %s   %d AP" % [NConfig.text("colony.storm_front_secure"), name, o["secure_cost"]]
		btn.disabled = int(o["cap_left"]) < 1
		btn.pressed.connect(func(): _secure(id, inst))
		col.add_child(btn)


func _building_chip(id: int, on_link: Callable) -> NEntityChip:
	var key := NConfig.building_key(id)
	return NEntityChip.make(NConfig.text("techtree.building_" + key), NConfig.text("buildings.%s_desc" % key.trim_prefix("building_")), -1, NConfig.text("entity_chip.label_tile_link"), on_link)


func _secure(id: int, inst: int) -> void:
	_act(colony.secure_building(id, inst))


var _imp_now := 10
var _imp_later := 10
var _imp_res := NColony.REGOLITH


func _import_blocks() -> void:
	var locked := colony.level_of(NNexusImport.UPLINK) < 1
	var adv := NNexusImport.advantage(colony)
	var now := _card()
	now.add_child(_label(NConfig.text("colony.nexus_import_title"), 24, NTheme.TEXT, false))
	now.add_child(_label(NConfig.text("colony.nexus_import_hint"), 20, NTheme.TEXT_2))
	if locked:
		now.add_child(_label(NConfig.text("colony.nexus_import_uplink_required"), 20, NTheme.DANGER))
	now.add_child(_label(NConfig.text("colony.nexus_import_price_each", {"price": NNexusImport.unit_price(colony, NColony.COMPOUNDS)}), 22, NTheme.TEXT, false))
	if float(adv["total"]) > 0.0:
		now.add_child(_label(NConfig.text("colony.nexus_import_price_sources", {"sources": "%d %%" % int(roundf(float(adv["total"]) * 100))}), 18, NTheme.TEXT_2))
	var amount := _amount_row(now, NConfig.text("colony.nexus_import_amount"), _imp_now, func(v): _imp_now = int(v))
	var go := Button.new()
	go.theme_type_variation = "Primary"
	go.custom_minimum_size = Vector2(0, 60)
	go.text = "%s   %d CR" % [NConfig.text("colony.nexus_import_confirm"), int(amount.value) * NNexusImport.unit_price(colony, NColony.COMPOUNDS)]
	go.disabled = locked
	go.pressed.connect(func(): _import_now(int(amount.value)))
	now.add_child(go)
	amount.value_changed.connect(func(v): go.text = "%s   %d CR" % [NConfig.text("colony.nexus_import_confirm"), int(v) * NNexusImport.unit_price(colony, NColony.COMPOUNDS)])

	var later := _card()
	later.add_child(_label(NConfig.text("colony.nexus_import_delayed_title"), 24, NTheme.TEXT, false))
	later.add_child(_label(NConfig.text("colony.nexus_import_delayed_hint"), 20, NTheme.TEXT_2))
	if locked:
		later.add_child(_label(NConfig.text("colony.nexus_import_uplink_required"), 20, NTheme.DANGER))
	for i in colony.nexus_imports:
		later.add_child(_label("%d %s — Sol %d" % [i["amount"], NConfig.text("resources." + GOOD_NAMES[int(i["resource_id"])]), i["deliver_at_tick"]], 18, NTheme.TEXT_2, false))
	var opt := OptionButton.new()
	for r in [NColony.REGOLITH, NColony.ORGANIKA]:
		opt.add_item("%s   %s" % [NConfig.text("resources." + GOOD_NAMES[r]), NConfig.text("colony.nexus_import_price_each", {"price": NNexusImport.unit_price(colony, r)})], r)
	opt.select(opt.get_item_index(_imp_res))
	later.add_child(opt)
	var amt2 := _amount_row(later, NConfig.text("colony.nexus_import_delayed_amount"), _imp_later, func(v): _imp_later = int(v))
	var go2 := Button.new()
	go2.theme_type_variation = "Primary"
	go2.custom_minimum_size = Vector2(0, 60)
	go2.text = NConfig.text("colony.nexus_import_delayed_confirm")
	go2.disabled = locked
	go2.pressed.connect(func(): _import_later(opt.get_selected_id(), int(amt2.value)))
	opt.item_selected.connect(func(i): _imp_res = opt.get_item_id(i))
	later.add_child(go2)


func _amount_row(col: VBoxContainer, caption: String, start: int, on_change: Callable) -> SpinBox:
	var row := HBoxContainer.new()
	row.add_child(_label(caption, 20, NTheme.TEXT_2, false))
	var sp := SpinBox.new()
	sp.min_value = 1
	sp.max_value = 9999
	sp.value = start
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sp.value_changed.connect(on_change)
	row.add_child(sp)
	col.add_child(row)
	return sp


func _import_now(amount: int) -> void:
	var before := colony.credits
	var err := NNexusImport.import_compounds(colony, amount)
	_act(err)
	if err == "":
		_message.visible = true
		_message.text = NConfig.text("colony.nexus_import_success", {"amount": amount, "cost": before - colony.credits})


func _import_later(res: int, amount: int) -> void:
	var before := colony.credits
	var err := NNexusImport.import_resource(colony, res, amount)
	_act(err)
	if err == "":
		_message.visible = true
		_message.text = NConfig.text("colony.nexus_import_delayed_success", {"amount": amount, "ticks": NNexusImport.delivery_sols(colony), "cost": before - colony.credits})
