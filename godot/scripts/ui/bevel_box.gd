# StyleBox with the cut top-right corner of the original (clip-path polygon). Works as theme stylebox.
class_name NBevelBox
extends StyleBox

var bg := Color.WHITE
var border := Color.TRANSPARENT
var border_w := 1.0
var cut := 14.0


static func make(bg_c: Color, border_c: Color = Color.TRANSPARENT, border_width: float = 1.0, cut_size: float = 14.0, pad: Vector4 = Vector4(14, 8, 14, 8)) -> NBevelBox:
	var b := NBevelBox.new()
	b.bg = bg_c
	b.border = border_c
	b.border_w = border_width
	b.cut = cut_size
	b.content_margin_left = pad.x
	b.content_margin_top = pad.y
	b.content_margin_right = pad.z
	b.content_margin_bottom = pad.w
	return b


func _draw(canvas: RID, rect: Rect2) -> void:
	var c := minf(cut, minf(rect.size.x, rect.size.y) * 0.5)
	var o := rect.position
	var w := rect.size.x
	var h := rect.size.y
	var pts := PackedVector2Array([o, o + Vector2(w - c, 0), o + Vector2(w, c), o + Vector2(w, h), o + Vector2(0, h)])
	if bg.a > 0.0:
		RenderingServer.canvas_item_add_polygon(canvas, pts, PackedColorArray([bg]))
	if border.a > 0.0 and border_w > 0.0:
		pts.append(o)
		RenderingServer.canvas_item_add_polyline(canvas, pts, PackedColorArray([border]), border_w)
