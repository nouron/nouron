# Sol report overlay of the original (SolButton.svelte): groups fade in with counting numbers, then the
# phase screens (success, Zielvereinbarungen), then "SOL n startet". A finale replaces all of it.
class_name NSolReportView
extends Control

signal done  # "Mission fortsetzen" / finale button: back to the colony
signal open_result  # finale: show the run result

const MAX_WIDTH := 720.0  # wider screens (tablets) keep a phone-wide column
const TONE := {"good": Color("#2e7d32"), "warning": Color("#7a5500"), "danger": Color("#8c2030"), "neutral": Color("#6b6b7a")}

var report: Dictionary = {}
var screen := "report"  # report | success | goals | launch
var instant := false  # tests and "tap to skip"
var _card: PanelContainer
var _veil: ColorRect
var _tween: Tween
var _groups: Array = []
var _next_btn: Button


func setup(r: Dictionary) -> void:
	report = r
	set_anchors_preset(Control.PRESET_FULL_RECT)
	_veil = ColorRect.new()
	_veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_veil)
	_card = PanelContainer.new()  # the whole screen, no frame
	_card.set_anchors_preset(Control.PRESET_FULL_RECT)
	_card.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	add_child(_card)
	resized.connect(_fit)
	screen = "briefing" if r.get("intro", false) else "report"
	_build()


func _fit() -> void:
	var gap := maxf(0.0, (size.x - MAX_WIDTH) / 2.0)
	var sb: StyleBoxEmpty = _card.get_theme_stylebox("panel")
	sb.content_margin_left = gap
	sb.content_margin_right = gap


func _title(txt: String) -> Label:
	var l := Label.new()
	l.text = txt.to_upper()
	l.add_theme_font_override("font", NTheme.display_font(4))
	l.add_theme_font_size_override("font_size", 26)
	l.add_theme_color_override("font_color", NTheme.TEXT)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


func _lbl(txt: String, size: int, color: Color, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	return l


func _pad(c: Control, l: int = 28, t: int = 18, r: int = 28, b: int = 18) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", l)
	m.add_theme_constant_override("margin_top", t)
	m.add_theme_constant_override("margin_right", r)
	m.add_theme_constant_override("margin_bottom", b)
	m.add_child(c)
	return m


func _build() -> void:
	if _tween != null:
		_tween.kill()
	for ch in _card.get_children():
		ch.queue_free()
	_groups = []
	# report and goals are pages of their own; "Sol n startet" floats on a dark veil (as in the original)
	_veil.color = Color(0.1, 0.1, 0.12, 0.78) if screen == "launch" and report["finale"] == null else NTheme.BG
	if report["finale"] != null:
		_finale()
		return
	match screen:
		"briefing":
			var named: String = "" if report["colony"] == "Kolonie" else report["colony"]  # not "Kolonie Kolonie"
			_phase_screen(NConfig.text("colony.onboarding_nexus_briefing_title", {"colony": named}).strip_edges(),
				NConfig.text("colony.onboarding_nexus_briefing_body") + "\n\n" + NConfig.text("colony.intro_nexus_where"), [])
		"report":
			_report()
		"success":
			_phase_screen(NConfig.text("colony.sol_report_phase_success_title"), NConfig.text("colony.sol_report_phase_success_body"), _success_rows())
		"goals":
			var pp: Dictionary = report["phase_progress"]
			var sub := NConfig.text("colony.sol_report_phase1_title" if pp["phase"] == 1 else "colony.sol_report_phase2_title")
			if report.get("intro", false):
				sub += "\n" + NConfig.text("colony.intro_goals_where")
			_phase_screen(NConfig.text("colony.sol_report_screen2_title"), sub, _goal_rows())
		"launch":
			_launch()


func _report() -> void:
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 0)
	_card.add_child(col)
	col.add_child(NTheme.top_gap(24))
	col.add_child(_pad(_title(NConfig.text("colony.sol_report_title", {"sol": report["completed_sol"]})), 28, 22, 28, 12))
	col.add_child(_rule())
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.scroll_deadzone = 16
	col.add_child(scroll)
	var body := VBoxContainer.new()
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(body)
	var counters := []
	for g in report["groups"]:
		var box := VBoxContainer.new()
		box.add_theme_constant_override("separation", 6)
		var head := HBoxContainer.new()
		head.add_theme_constant_override("separation", 10)
		head.add_child(NIcon.label(g["icon"], 22, NTheme.ACCENT))
		head.add_child(_lbl(String(g["title"]).to_upper(), 19, NTheme.TEXT_2, false))
		box.add_child(head)
		for ln in g["lines"]:
			box.add_child(_line(ln, counters))
		body.add_child(_pad(box, 28, 14, 28, 10))
		body.add_child(_rule())
		box.modulate.a = 0.0 if not instant else 1.0
		_groups.append(box)
	_next_btn = Button.new()
	_next_btn.theme_type_variation = "Primary"
	_next_btn.text = NConfig.text("colony.sol_report_next_screen")
	_next_btn.custom_minimum_size = Vector2(0, 68)
	_next_btn.pressed.connect(func():
		screen = "success" if report["phase_transition"] != null else "goals"
		_build())
	_next_btn.modulate.a = 0.0 if not instant else 1.0
	col.add_child(_pad(_next_btn, 28, 14, 28, 18))
	if instant:
		for c in counters:
			c["label"].text = str(c["to"])
		return
	_tween = create_tween()
	for i in _groups.size():
		var box: Control = _groups[i]
		_tween.tween_property(box, "modulate:a", 1.0, 0.25)
		for c in counters.filter(func(c): return c["group"] == i):
			var lb: Label = c["label"]
			var from: int = c["from"]
			var to: int = c["to"]
			_tween.parallel().tween_method(func(v: float): lb.text = str(int(roundf(v))), float(from), float(to), 0.7).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
		_tween.tween_interval(0.25)
	_tween.tween_property(_next_btn, "modulate:a", 1.0, 0.2)


func _rule() -> ColorRect:
	var r := ColorRect.new()
	r.color = NTheme.BORDER
	r.custom_minimum_size = Vector2(0, 1)
	return r


func _line(ln: Dictionary, counters: Array) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	var tone: Color = TONE.get(ln.get("tone", "neutral"), TONE["neutral"])
	var left := _lbl(str(ln["label"]) + ((" (%s)" % ln["reason"]) if str(ln.get("reason", "")) != "" else ""), 20, NTheme.TEXT)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.custom_minimum_size = Vector2(170, 0)
	row.add_child(left)
	var right := HBoxContainer.new()
	right.add_theme_constant_override("separation", 8)
	if ln.has("from") and ln.has("to"):
		var cl := _lbl(str(ln["from"]), 20, tone, false)
		cl.add_theme_font_override("font", ThemeDB.fallback_font)
		right.add_child(cl)
		counters.append({"label": cl, "from": int(ln["from"]), "to": int(ln["to"]), "group": _groups.size()})
	var detail := str(ln.get("detail", ""))
	if ln.get("key", "") == "trust" and not ln.has("from") and ln.has("band_from") and ln["band_from"] != ln["band_to"]:
		detail = "%s → %s" % [NConfig.text("trust.band_" + str(ln["band_from"])), NConfig.text("trust.band_" + str(ln["band_to"]))]
	if detail != "":
		var dl := _lbl(detail, 20, tone)
		dl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		dl.custom_minimum_size = Vector2(250 if detail.length() > 22 else 120, 0)
		right.add_child(dl)
	row.add_child(right)
	if ln.get("beat", false):
		var pc := PanelContainer.new()
		pc.add_theme_stylebox_override("panel", NTheme.box(Color("#f2faf3") if ln.get("tone", "") == "good" else Color("#fdf0ee"), Color.TRANSPARENT, 0, 5, Vector4(8, 6, 8, 6)))
		pc.add_child(row)
		return pc
	return row


func _phase_screen(title: String, subtitle: String, rows: Array) -> void:
	var col := VBoxContainer.new()
	_card.add_child(col)
	col.add_child(NTheme.top_gap(24))
	var head := VBoxContainer.new()
	head.add_child(_title(title))
	head.add_child(_lbl(subtitle, 20, NTheme.TEXT_2))
	col.add_child(_pad(head, 28, 22, 28, 12))
	col.add_child(_rule())
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 12)
	for r in rows:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		var done: bool = r["done"]
		row.add_child(NIcon.label("check-circle-fill" if done else ("question-circle" if not r.get("revealed", true) else "circle"), 26, NTheme.SUCCESS if done else NTheme.TEXT_2))
		var l := _lbl(r["label"], 20, NTheme.SUCCESS if done else (NTheme.LOCKED_FG if not r.get("revealed", true) else NTheme.TEXT))
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(l)
		if r.get("progress", "") != "":
			row.add_child(_lbl(r["progress"], 20, NTheme.TEXT_2, false))
		body.add_child(row)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.add_child(_pad(body, 28, 18, 28, 18))
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.get_child(0).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_child(scroll)
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.text = NConfig.text("colony.intro_start" if report.get("intro", false) and screen == "goals" else "colony.sol_report_next_screen")
	b.custom_minimum_size = Vector2(0, 68)
	b.pressed.connect(_next)
	col.add_child(_pad(b, 28, 6, 28, 22))


func _next() -> void:
	if report.get("intro", false) and screen == "goals":
		done.emit()
		return
	screen = "goals" if screen in ["briefing", "success"] else "launch"
	_build()


func _success_rows() -> Array:
	var out := []
	for lab in report["phase_transition"]["criteria"]:
		out.append({"label": lab, "done": true, "progress": NConfig.text("colony.sol_report_phase_success_achieved")})
	return out


func _goal_rows() -> Array:
	var pp: Dictionary = report["phase_progress"]
	var out := []
	if pp["phase"] == 1:
		for k in pp["criteria"]:
			out.append({"label": k["label"], "done": k["done"], "progress": "%d / %d" % [k["current"], k["target"]]})
	else:
		for o in pp["objectives"]:
			out.append({"label": o["label"] if o["revealed"] else NConfig.text("colony.sol_report_phase2_objective_hidden"), "done": o["done"], "revealed": o["revealed"] or o["done"], "progress": ("%d / %d" % [o["current"], o["target"]]) if o["revealed"] else ""})
	return out


func _launch() -> void:
	var col := VBoxContainer.new()
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 30)
	_card.add_child(col)
	var sol := _lbl("SOL %d" % report["next_sol"], 72, Color.WHITE, false)
	sol.add_theme_font_override("font", NTheme.display_font(8))
	sol.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var starts := _lbl(NConfig.text("colony.sol_report_screen3_starts").to_upper(), 30, Color(1, 1, 1, 0.65), false)
	starts.add_theme_font_override("font", NTheme.display_font(8))
	starts.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var b := Button.new()
	b.text = NConfig.text("colony.sol_report_screen3_begin")
	b.custom_minimum_size = Vector2(0, 68)
	var ghost := NTheme.box(Color.TRANSPARENT, Color(1, 1, 1, 0.4), 2, 8, Vector4(24, 10, 24, 10))
	for st in ["normal", "hover", "pressed", "focus"]:
		b.add_theme_stylebox_override(st, ghost)
	b.add_theme_color_override("font_color", Color(1, 1, 1, 0.85))
	b.add_theme_color_override("font_hover_color", Color.WHITE)
	b.add_theme_color_override("font_pressed_color", Color.WHITE)
	b.pressed.connect(func(): done.emit())
	col.add_child(sol)
	col.add_child(starts)
	col.add_child(_pad(b, 60, 40, 60, 20))
	if not instant:
		for n in [sol, starts, b]:
			n.modulate.a = 0.0
		_tween = create_tween()
		_tween.tween_property(sol, "modulate:a", 1.0, 0.5).set_delay(0.15)
		_tween.tween_property(starts, "modulate:a", 1.0, 0.5).set_delay(0.3)
		_tween.tween_property(b, "modulate:a", 1.0, 0.4).set_delay(0.5)


func _finale() -> void:
	var f: Dictionary = report["finale"]
	var win: bool = f["outcome"] == "win"
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 14)
	_card.add_child(col)
	var g := NIcon.label("trophy-fill" if win else "x-octagon-fill", 96, NTheme.SUCCESS if win else NTheme.ACCENT)
	col.add_child(_pad(g, 28, 36, 28, 0))
	var t := _title(f["title"])
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_pad(t, 28, 6, 28, 0))
	var body := _lbl(f["body"], 21, NTheme.TEXT_2)
	body.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_pad(body, 36, 6, 36, 6))
	var b := Button.new()
	b.theme_type_variation = "Primary"
	b.text = NConfig.text("colony.sol_report_finale_win_cta" if win else "colony.sol_report_finale_lose_cta")
	b.custom_minimum_size = Vector2(0, 68)
	b.pressed.connect(func(): open_result.emit())
	col.add_child(_pad(b, 36, 14, 36, 32))
