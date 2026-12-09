# The one dialog of the original (controls.css "Dialog frame", SolButton.svelte .sol-dialog): blurred-out scrim,
# white frame with the large cut top right + bottom left, accent bar, serif title, body in secondary text,
# actions at the bottom edge (ghost cancel left, primary/danger confirm right). Replaces Godot's own windows.
class_name NDialog
extends Control

signal confirmed
signal canceled

var title := ""
var dialog_text := ""
var ok_button_text := "OK"
var cancel_button_text := ""
## "Primary" or "Danger" (a confirm that loses something, e.g. Rückbau).
var ok_variation := "Primary"
var _panel: PanelContainer
var _title: Label
var _body: Label
var _ok: Button
var _cancel: Button


func _init() -> void:
	visible = false
	top_level = true  # the scrim covers the whole screen, also when a sheet owns the dialog (portal in the original)
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	z_index = 40
	var scrim := ColorRect.new()
	scrim.color = NTheme.SCRIM
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	scrim.gui_input.connect(func(e): if e is InputEventMouseButton and not e.pressed: _close(false))
	add_child(scrim)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(center)
	_panel = PanelContainer.new()
	_panel.add_theme_stylebox_override("panel", NTheme.dialog_frame())
	_panel.custom_minimum_size = Vector2(640, 0)
	center.add_child(_panel)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 16)
	_panel.add_child(v)
	_title = Label.new()
	_title.add_theme_font_override("font", NTheme.display_font(5))
	_title.add_theme_font_size_override("font_size", 28)
	_title.add_theme_color_override("font_color", NTheme.TEXT)
	_title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(_title)
	_body = Label.new()
	_body.add_theme_font_size_override("font_size", 22)
	_body.add_theme_color_override("font_color", NTheme.TEXT_2)
	_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(_body)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	v.add_child(row)
	_cancel = Button.new()
	_cancel.custom_minimum_size = Vector2(0, 72)
	_cancel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_cancel.add_theme_color_override("font_color", NTheme.TEXT_2)
	_cancel.pressed.connect(func(): _close(false))
	row.add_child(_cancel)
	_ok = Button.new()
	_ok.custom_minimum_size = Vector2(0, 72)
	_ok.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_ok.pressed.connect(func(): _close(true))
	row.add_child(_ok)


func setup(t: String, body: String, ok_text: String, cancel_text: String = "") -> void:
	title = t
	dialog_text = body
	ok_button_text = ok_text
	cancel_button_text = cancel_text
	_apply()


func _apply() -> void:
	_title.text = title.to_upper()
	_title.visible = title != ""
	_body.text = dialog_text
	_ok.text = ok_button_text
	_ok.theme_type_variation = ok_variation
	_cancel.text = cancel_button_text
	_cancel.visible = cancel_button_text != ""


## Same name as Godot's windows so callers read the same.
func popup_centered() -> void:
	_apply()
	visible = true
	if is_inside_tree():
		move_to_front()
		# top_level: span the whole viewport, not just the owning sheet
		set_anchors_preset(Control.PRESET_TOP_LEFT)
		global_position = Vector2.ZERO
		size = get_viewport_rect().size
		NFx.fade_in(self, 0.2)


func _close(ok: bool) -> void:
	visible = false
	if ok:
		confirmed.emit()
	else:
		canceled.emit()


func _unhandled_input(e: InputEvent) -> void:
	if visible and e.is_action_pressed("ui_cancel"):
		_close(false)
		get_viewport().set_input_as_handled()
