# Inline pill with tap tooltip (name, optional level, description, optional link). Original: EntityChip.svelte.
class_name NEntityChip
extends Button

var tip: PanelContainer
var tip_link: Button
var _desc: String
var _level: int
var _link_label: String
var _on_link: Callable


static func make(label: String, description: String = "", level: int = -1, link_label: String = "", on_link: Callable = Callable()) -> NEntityChip:
	var c := NEntityChip.new()
	c.text = label
	c._desc = description
	c._level = level
	c._link_label = link_label
	c._on_link = on_link
	c.set_meta("chip", true)
	c.add_theme_font_size_override("font_size", 20)
	c.add_theme_color_override("font_color", NTheme.TEXT)
	var sb := NTheme.box(NTheme.SURFACE, NTheme.BORDER_STRONG, 1, 12, Vector4(8, 1, 8, 1))
	for st in ["normal", "hover", "pressed", "focus"]:
		c.add_theme_stylebox_override(st, sb)
	c.pressed.connect(c._toggle)
	return c


func _toggle() -> void:
	if tip != null and is_instance_valid(tip) and tip.visible:
		_close()
		return
	tip = PanelContainer.new()
	tip.add_theme_stylebox_override("panel", NTheme.box(NTheme.SURFACE, NTheme.BORDER_STRONG, 1, 10, Vector4(14, 10, 14, 10)))
	tip.z_index = 50
	tip.custom_minimum_size = Vector2(300, 0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 4)
	tip.add_child(v)
	v.add_child(_lbl(text, 20, NTheme.TEXT))
	if _level >= 0:
		v.add_child(_lbl("%s  %d" % [NConfig.text("entity_chip.label_level"), _level], 18, NTheme.TEXT_2))
	if _desc != "":
		v.add_child(_lbl(_desc, 18, NTheme.TEXT_2))
	if _on_link.is_valid():
		tip_link = Button.new()
		tip_link.flat = true
		tip_link.alignment = HORIZONTAL_ALIGNMENT_LEFT
		tip_link.custom_minimum_size = Vector2(0, 56)
		tip_link.text = "→ " + (_link_label if _link_label != "" else NConfig.text("entity_chip.label_open_link"))
		tip_link.add_theme_font_size_override("font_size", 18)
		tip_link.add_theme_color_override("font_color", NTheme.ACCENT)
		tip_link.pressed.connect(func():
			_close()
			_on_link.call())
		v.add_child(tip_link)
	var host: Node = get_tree().root if is_inside_tree() else self
	host.add_child(tip)
	if is_inside_tree():
		await get_tree().process_frame
		var r := get_global_rect()
		tip.position = Vector2(clampf(r.position.x, 8, maxf(8, get_viewport_rect().size.x - 316)), r.end.y + 4)


func _close() -> void:
	if tip != null and is_instance_valid(tip):
		tip.visible = false
		tip.queue_free()
	tip = null


func _input(event: InputEvent) -> void:
	if tip != null and is_instance_valid(tip) and event is InputEventMouseButton and event.pressed and not tip.get_global_rect().has_point(event.position):
		_close()


func _exit_tree() -> void:
	_close()


func _lbl(t: String, size: int, color: Color) -> Label:
	var l := Label.new()
	l.text = t
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l
