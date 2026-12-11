# A faint scan line wandering down over a portrait: a bright edge with a fading trail above it.
class_name NScanline
extends Control

const TRAIL := 90.0
const SWEEP := 4.5  # seconds top to bottom
const PAUSE := 1.5

var _at := -1.0  # 0..1 of the height; -1 = between sweeps


func _init() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _ready() -> void:
	var t := create_tween().set_loops()
	t.tween_method(_move, 0.0, 1.0, SWEEP)
	t.tween_callback(_move.bind(-1.0))
	t.tween_interval(PAUSE)


func _move(at: float) -> void:
	_at = at
	queue_redraw()


func _draw() -> void:
	if _at < 0.0:
		return
	var y := _at * (size.y + TRAIL)
	var clear := Color(NTheme.ACCENT, 0.0)
	var glow := Color(NTheme.ACCENT, 0.22)
	draw_polygon(PackedVector2Array([Vector2(0, y - TRAIL), Vector2(size.x, y - TRAIL), Vector2(size.x, y), Vector2(0, y)]),
		PackedColorArray([clear, clear, glow, glow]))
	draw_line(Vector2(0, y), Vector2(size.x, y), Color(NTheme.ACCENT, 0.55), 2.0)
