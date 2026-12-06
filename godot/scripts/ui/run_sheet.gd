# Run screen: phase 1 checklist or the goals of phase 2, Nexus panels (repay / deliver), Nexus messages,
# and the result block once the run is over. Logic lives in NRun.
class_name NRunSheet
extends Control

signal changed
signal closed
signal new_run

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
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.ACCENT, 0, 0, Vector4(18, 12, 18, 12)))
	root.add_child(head)
	var row := HBoxContainer.new()
	head.add_child(row)
	var title := _label(NConfig.text("command_center.nav_label").to_upper(), 30, NTheme.TEXT, false)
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
		_food_block()
		_stipend_block()
	_log_block()


func _card(border: Color = NTheme.BORDER) -> VBoxContainer:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, border, 1, 22, Vector4(18, 14, 26, 14)))
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	_body.add_child(_margin(card))
	return col


func _bar(value: int, target: int, done: bool) -> Control:
	var pb := ProgressBar.new()
	pb.max_value = maxi(1, target)
	pb.value = mini(value, target)
	pb.show_percentage = false
	pb.custom_minimum_size = Vector2(0, 14)
	pb.modulate = NTheme.SUCCESS if done else NTheme.ACCENT
	return pb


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


func _repay_panel(col: VBoxContainer) -> void:
	var st := NRun.repayment_status(colony)
	if st.is_empty():
		return
	col.add_child(_label("Schuld %d CR  →  nach Rate %d CR" % [st["debt"], st["debt_after"]], 18, NTheme.TEXT_2, false))
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.custom_minimum_size = Vector2(0, 64)
	b.text = "Rate zahlen   %d CR" % st["due"] if st["ready"] else "Nächste Rate in Sol %d" % st["next_tick"]
	b.disabled = not st["ready"]
	b.pressed.connect(func(): _act(NRun.repay(colony)))
	col.add_child(b)


func _delivery_panel(col: VBoxContainer) -> void:
	var st := NRun.delivery_status(colony)
	if st.is_empty():
		return
	var parts := []
	for g in st["goods"]:
		parts.append("%d %s" % [g["need"], NConfig.text("resources." + GOOD_NAMES[g["resource"]])])
	col.add_child(_label(", ".join(parts), 18, NTheme.TEXT_2))
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.custom_minimum_size = Vector2(0, 64)
	b.text = "Liefern" if st["ready"] else "Nächste Lieferung in Sol %d" % st["next_tick"]
	b.disabled = not st["ready"]
	b.pressed.connect(func(): _act(NRun.deliver(colony)))
	col.add_child(b)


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
