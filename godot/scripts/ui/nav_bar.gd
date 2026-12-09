# Bottom navigation of the original (BottomNav.svelte): icon over label, red line on top of the active tile,
# group tiles (Kolonie, Datenarchiv) open a sub-navigation row above the bar.
class_name NNavBar
extends VBoxContainer

signal chosen(key: String)

const GROUPS := [
	{"key": "colony", "icon": "hexagon", "label": "colony.nav_group_colony", "children": [
		{"key": "cc", "icon": "diagram-2", "label": "command_center.nav_label"},
		{"key": "map", "icon": "map", "label": "colony.nav_map"},
		{"key": "advisors", "icon": "people", "label": "colony.nav_advisors"}]},
	{"key": "techtree", "icon": "diagram-3", "label": "colony.nav_techtree"},
	{"key": "cantina", "icon": "cup-hot", "label": "colony.nav_cantina", "locked": "colony.nav_cantina_locked"},
	{"key": "hangar", "icon": "rocket", "label": "colony.nav_hangar", "locked": "colony.nav_hangar_locked"},
	{"key": "archive", "icon": "archive", "label": "colony.nav_group_archive", "children": [
		{"key": "log", "icon": "journal-text", "label": "colony.nav_log"},
		{"key": "nexusdb", "icon": "database", "label": "colony.nav_nexusdb"},
		{"key": "codex", "icon": "journal-bookmark", "label": "colony.nav_codex"}]},
]

signal layout_changed

var active := "map"  # key of the screen shown (highlights its tile or its group)
var badges := {}  # key -> unread count shown as a red badge
var locked := {}  # key -> true while the building is missing
var _open := ""
var _sub: HBoxContainer
var _row: HBoxContainer


func _init() -> void:
	add_theme_constant_override("separation", 0)
	_sub = HBoxContainer.new()
	_sub.add_theme_constant_override("separation", 0)
	add_child(_sub)
	var bar := PanelContainer.new()
	bar.add_theme_stylebox_override("panel", NTheme.box(NTheme.BG, NTheme.BORDER, 1, 0, Vector4(4, 6, 4, 6)))
	add_child(bar)
	_row = HBoxContainer.new()
	_row.add_theme_constant_override("separation", 0)
	bar.add_child(_row)


func rebuild() -> void:
	for ch in _row.get_children():
		ch.queue_free()
	for ch in _sub.get_children():
		ch.queue_free()
	_sub.visible = _open != ""
	for g in GROUPS:
		var is_open: bool = _open == g["key"]
		var in_group := false
		for c in g.get("children", []):
			in_group = in_group or c["key"] == active
		var key: String = g["key"]
		var on: bool = in_group or active == key or is_open
		var is_locked: bool = locked.get(key, false)
		_row.add_child(_tile(g, on, is_locked, g.has("children"), is_open, func(): _tap(g)))
		if is_open:
			for c in g["children"]:
				var ch: Dictionary = c
				var sub := _tile(ch, active == ch["key"], false, false, false, func(): _pick(ch["key"]))
				_sub.add_child(sub)
	if is_inside_tree():
		await get_tree().process_frame  # the bar has its new height one frame later
		layout_changed.emit()


func _tap(g: Dictionary) -> void:
	if g.has("children"):
		_open = "" if _open == g["key"] else g["key"]
		rebuild()
	else:
		_open = ""
		rebuild()
		chosen.emit(g["key"])


func _pick(key: String) -> void:
	_open = ""
	rebuild()
	chosen.emit(key)


func _tile(item: Dictionary, on: bool, is_locked: bool, caret: bool, flipped: bool, cb: Callable) -> Button:
	var b := Button.new()
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, 92)
	b.disabled = is_locked
	b.toggle_mode = false
	var flat := StyleBoxFlat.new()
	flat.bg_color = NTheme.ACCENT_WASH if on else Color.TRANSPARENT
	flat.border_width_top = 5 if on else 0
	flat.border_color = NTheme.ACCENT
	flat.set_corner_radius_all(6)
	flat.corner_detail = 1  # BottomNav tile: 6px radius, cut like every corner
	for st in ["normal", "hover", "pressed", "disabled", "focus"]:
		b.add_theme_stylebox_override(st, flat)
	if is_locked:
		b.tooltip_text = NConfig.text(item.get("locked", ""))
	var col := VBoxContainer.new()
	col.set_anchors_preset(Control.PRESET_FULL_RECT)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 2)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(col)
	var tint := NTheme.ACCENT if on else Color("#4a4a58")
	col.add_child(NIcon.label(item["icon"], 34, tint))
	var line := HBoxContainer.new()
	line.alignment = BoxContainer.ALIGNMENT_CENTER
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := Label.new()
	l.text = NConfig.text(item["label"])
	l.add_theme_font_size_override("font_size", 17)
	l.add_theme_color_override("font_color", tint)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	line.add_child(l)
	if caret:
		var c := NIcon.label("caret-down-fill" if flipped else "caret-up-fill", 14, Color(tint, 0.45))
		line.add_child(c)
	col.add_child(line)
	if is_locked:
		col.modulate = Color(1, 1, 1, 0.45)
	var n := int(badges.get(item["key"], 0))
	if n > 0:
		var bl := Label.new()
		bl.text = str(n)
		bl.add_theme_font_size_override("font_size", 16)
		bl.add_theme_color_override("font_color", Color.WHITE)
		bl.add_theme_stylebox_override("normal", NTheme.round_box(NTheme.DANGER, Vector4(8, 0, 8, 0)))
		bl.set_anchors_preset(Control.PRESET_CENTER_TOP)
		bl.position = Vector2(26, 6)
		bl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(bl)
	b.pressed.connect(cb)
	return b
