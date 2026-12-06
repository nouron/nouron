# Bootstrap Icons (MIT, assets/fonts) as a font: NIcon.label("hexagon", 28, color) -> Label with the glyph.
class_name NIcon
extends RefCounted

static var _map: Dictionary = {}
static var _font: Font


static func glyph(name: String) -> String:
	if _map.is_empty():
		_map = JSON.parse_string(FileAccess.get_file_as_string("res://assets/fonts/bootstrap-icons.json"))
	return char(int(_map.get(name, 0))) if _map.has(name) else "?"


static func font() -> Font:
	if _font == null:
		_font = load("res://assets/fonts/bootstrap-icons.woff2")
	return _font


static func label(name: String, size: int = 24, color: Color = NTheme.TEXT) -> Label:
	var l := Label.new()
	l.text = glyph(name)
	l.add_theme_font_override("font", font())
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l
