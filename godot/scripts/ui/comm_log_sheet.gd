# Kolonieprotokoll: tabs Protokoll / Nexus-Funk. Original: frontend/src/routes/(game)/comm-log.
class_name NCommLogSheet
extends Control

signal closed
signal read
## kind "tile" (building id, instance id) or "nexusdb".
signal open_link(kind: String, building_id: int, instance_id: int)

var colony: NColony
var _tab := "log"
var _body: VBoxContainer
var _tabs: HBoxContainer
var _tip: PanelContainer
var _tip_link: Button
var _tip_title: Label
var _tip_rows: VBoxContainer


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
	var title := _label(NConfig.text("comm_log.page_title").to_upper(), 30, NTheme.TEXT, false)
	title.add_theme_font_override("font", NTheme.display_font(6))
	var tm := MarginContainer.new()
	tm.add_theme_constant_override("margin_left", 16)
	tm.add_theme_constant_override("margin_top", 14)
	tm.add_theme_constant_override("margin_bottom", 8)
	tm.add_child(title)
	root.add_child(tm)
	_tabs = HBoxContainer.new()
	root.add_child(_tabs)
	var scroll := ScrollContainer.new()
	scroll.scroll_deadzone = 16
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 8)
	scroll.add_child(_body)
	_tip = PanelContainer.new()
	_tip.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER_STRONG, 1, 10, Vector4(14, 10, 14, 10)))
	_tip.visible = false
	_tip.z_index = 10
	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", 4)
	_tip.add_child(tv)
	_tip_title = _label("", 20, NTheme.TEXT, false)
	tv.add_child(_tip_title)
	_tip_rows = VBoxContainer.new()
	tv.add_child(_tip_rows)
	_tip_link = Button.new()
	_tip_link.flat = true
	_tip_link.alignment = HORIZONTAL_ALIGNMENT_LEFT
	_tip_link.custom_minimum_size = Vector2(0, 56)  # thumb-sized target
	_tip_link.add_theme_font_size_override("font_size", 18)
	_tip_link.add_theme_color_override("font_color", NTheme.ACCENT)
	tv.add_child(_tip_link)
	add_child(_tip)
	rebuild()


func rebuild() -> void:
	_tip.visible = false
	for ch in _tabs.get_children():
		ch.queue_free()
	for ch in _body.get_children():
		ch.queue_free()
	var unread := NCommLog.unread(colony)
	for t in [["log", "journal-text", "comm_log.tab_log"], ["nexus", "broadcast-pin", "comm_log.tab_nexus"]]:
		var b := Button.new()
		b.flat = true
		var on: bool = _tab == t[0]
		b.text = "  " + NConfig.text(t[2]) + ("  (%d)" % unread if t[0] == "nexus" and unread > 0 and _tab != "nexus" else "")
		b.add_theme_font_size_override("font_size", 22)
		b.add_theme_color_override("font_color", NTheme.ACCENT if on else NTheme.TEXT_2)
		b.add_theme_color_override("font_hover_color", NTheme.ACCENT)
		b.add_theme_color_override("font_pressed_color", NTheme.ACCENT)
		b.custom_minimum_size = Vector2(0, 64)
		var key: String = t[0]
		b.pressed.connect(func(): _select(key))
		_tabs.add_child(b)
	var line := ColorRect.new()
	line.color = NTheme.BORDER
	line.custom_minimum_size = Vector2(0, 2)
	_body.add_child(line)
	if _tab == "nexus":
		_nexus_list()
	else:
		_log_list()


func _select(tab: String) -> void:
	_tab = tab
	if tab == "nexus":
		NCommLog.mark_read(colony)
		read.emit()
	rebuild()


func _sol_divider(sol: int) -> void:
	_body.add_child(_pad(_label(NConfig.text("comm_log.sol_label", {"sol": sol}), 18, NTheme.TEXT_2, false)))


func _log_list() -> void:
	var es := NCommLog.entries(colony)
	if es.is_empty():
		_body.add_child(_label(NConfig.text("comm_log.empty_log"), 22, NTheme.TEXT_2))
	var last := -1
	for e in es:
		if e["tick"] != last:
			_sol_divider(int(e["tick"]) + 1)
			last = e["tick"]
		var area := str(e["event"]).split(".")[0]
		var icon: String = str(NConfig.lang("comm_log.area_icons." + area)).trim_prefix("bi-") if NConfig.lang("comm_log.area_icons." + area) != null else "journal-text"
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		row.add_child(NIcon.label(icon, 26, NTheme.ACCENT))
		row.add_child(_line(NCommLog.segments(e)))
		if int(e["collapsed"]) > 1:
			row.add_child(_label("×%d" % e["collapsed"], 20, NTheme.TEXT_2, false))
		_body.add_child(_pad(row))


func _nexus_list() -> void:
	var es := NCommLog.nexus(colony)
	var last := -1
	for e in es:
		if e["tick"] != last:
			_sol_divider(int(e["tick"]) + 1)
			last = e["tick"]
		var base := "comm_log.nexus_events." + str(e["event"])
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", NTheme.bevel(NTheme.BG, NTheme.BORDER, 1, 18, Vector4(16, 12, 20, 12)))
		var col := VBoxContainer.new()
		col.add_theme_constant_override("separation", 6)
		card.add_child(col)
		var head := HBoxContainer.new()
		head.add_theme_constant_override("separation", 10)
		head.add_child(NIcon.label("broadcast-pin", 24, NTheme.ACCENT))
		var t := _label(NConfig.text(base + ".title"), 24, NTheme.TEXT)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		head.add_child(t)
		var badge := NConfig.text(base + ".badge")
		if badge != base + ".badge":
			head.add_child(_label(badge, 17, NTheme.ACCENT, false))
		col.add_child(head)
		var body := NConfig.text(base + ".body")
		if body != base + ".body":
			col.add_child(_label(body, 20, NTheme.TEXT_2))
		_body.add_child(_pad(card))


## Text segments flow; entity chips are small pills with an icon (building / knowledge).
func _line(segs: Array) -> Control:
	if segs.size() == 1:
		var l := _label(segs[0]["text"], 21)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		return l
	var flow := HFlowContainer.new()
	flow.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	flow.add_theme_constant_override("h_separation", 0)
	for sg in segs:
		if sg["type"] == "text":
			for w in str(sg["text"]).split(" ", false):
				flow.add_child(_label(w + " ", 21, NTheme.TEXT, false))
		else:
			var pill := Button.new()
			pill.set_meta("chip", true)
			pill.text = str(sg["text"])
			pill.add_theme_font_size_override("font_size", 20)
			pill.add_theme_color_override("font_color", NTheme.TEXT)
			var sb := NTheme.box(NTheme.SURFACE, NTheme.BORDER_STRONG, 1, 12, Vector4(8, 1, 8, 1))
			for st in ["normal", "hover", "pressed", "focus"]:
				pill.add_theme_stylebox_override(st, sb)
			var sgc: Dictionary = sg
			pill.pressed.connect(func(): _show_tip(pill, sgc))
			flow.add_child(pill)
			flow.add_child(_label(" ", 21, NTheme.TEXT, false))
	return flow


## Tap anywhere outside the tooltip closes it (no hover on phones).
func _input(event: InputEvent) -> void:
	if _tip != null and _tip.visible and event is InputEventMouseButton and event.pressed and not _tip.get_global_rect().has_point(event.position):
		_tip.visible = false


func _show_tip(pill: Control, sg: Dictionary) -> void:
	var tt: Dictionary = sg.get("tooltip", {})
	_tip_title.text = sg["text"]
	for ch in _tip_rows.get_children():
		_tip_rows.remove_child(ch)
		ch.queue_free()
	if int(tt.get("level", -1)) >= 0:
		_tip_rows.add_child(_label("%s  %d" % [NConfig.text("entity_chip.label_level"), tt["level"]], 18, NTheme.TEXT_2, false))
	var tile: bool = tt.get("link", "") == "tile"
	_tip_link.text = "→ " + NConfig.text("entity_chip.label_tile_link" if tile else "entity_chip.label_open_link")
	for c in _tip_link.pressed.get_connections():
		_tip_link.pressed.disconnect(c["callable"])
	_tip_link.pressed.connect(func():
		_tip.visible = false
		open_link.emit(str(tt.get("link", "nexusdb")), int(tt.get("building_id", 0)), int(tt.get("instance_id", 0))))
	_tip.visible = true
	if pill.is_inside_tree():
		await get_tree().process_frame  # layout must have settled before measuring the pill
		var r := pill.get_global_rect()
		_tip.position = Vector2(clampf(r.position.x, 8, maxf(8, size.x - 320)), r.end.y + 4) - global_position


func _pad(c: Control) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 16)
	m.add_theme_constant_override("margin_right", 16)
	m.add_child(c)
	return m


func _label(text: String, size: int = 22, color: Color = NTheme.TEXT, wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l
