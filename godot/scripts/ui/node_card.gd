# Techtree node look of the original (techtree-canvas.js): tinted fill, thick stripe on the left,
# top-right corner cut off. Content goes in as children; the card sizes itself around them.
class_name NNodeCard
extends PanelContainer

signal tapped

const CUT := 26.0
const STRIPE := 14.0

var fill := NTheme.LOCKED
var stripe := NTheme.LOCKED_FG
var edge := NTheme.BORDER_STRONG


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	add_theme_stylebox_override("panel", NTheme.box(Color.TRANSPARENT, Color.TRANSPARENT, 0, 0, Vector4(STRIPE + 16, 14, CUT, 14)))


func tint(fill_c: Color, stripe_c: Color) -> void:
	fill = fill_c
	stripe = stripe_c
	edge = stripe_c
	queue_redraw()


func _draw() -> void:
	var w := size.x
	var h := size.y
	var poly := PackedVector2Array([Vector2(0, 0), Vector2(w - CUT, 0), Vector2(w, CUT), Vector2(w, h), Vector2(0, h)])
	draw_colored_polygon(poly, fill)
	draw_rect(Rect2(0, 0, STRIPE, h), stripe)
	poly.append(Vector2(0, 0))
	draw_polyline(poly, edge, 3.0)


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT and not e.pressed:
		tapped.emit()
