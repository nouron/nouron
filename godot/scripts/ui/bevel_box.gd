# StyleBox with the cut corners of the original: top right only, or top right + bottom left (`both`,
# buttons and dialogs: controls.css). `bar` draws the dialog accent bar at the top left that breaks up
# towards the right into four ever shorter pieces (controls.css "Dialog frame").
class_name NBevelBox
extends StyleBox

## Accent-bar pieces of the dialog frame as [x, width] in CSS px (controls.css), scaled by NTheme.PX.
const BAR_PIECES := [[0, 64], [68, 12], [84, 7], [95, 4], [103, 2]]

@export var bg := Color.WHITE
@export var border := Color.TRANSPARENT
@export var border_w := 1.0
@export var cut := 14.0
@export var both := false
@export var bar := false


static func make(bg_c: Color, border_c: Color = Color.TRANSPARENT, border_width: float = 1.0, cut_size: float = 14.0, pad: Vector4 = Vector4(14, 8, 14, 8), cut_both: bool = false) -> NBevelBox:
	var b := NBevelBox.new()
	b.both = cut_both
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
	var pts := _outline(rect)
	if bg.a > 0.0:
		RenderingServer.canvas_item_add_polygon(canvas, pts, PackedColorArray([bg]))
	if border.a > 0.0 and border_w > 0.0:
		# The border lies inside the shape (like CSS borders); a hairline centred on the edge falls between
		# pixels once the 720-wide design is scaled down and vanishes. Segment by segment, antialiased.
		var inner := _outline(rect.grow(-border_w * 0.5))
		for i in inner.size():
			RenderingServer.canvas_item_add_line(canvas, inner[i], inner[(i + 1) % inner.size()], border, border_w, true)
	if bar:
		for p in BAR_PIECES:
			RenderingServer.canvas_item_add_rect(canvas, Rect2(rect.position + Vector2(p[0] * NTheme.PX, 0), Vector2(p[1] * NTheme.PX, 3 * NTheme.PX)), NTheme.ACCENT)


func _outline(rect: Rect2) -> PackedVector2Array:
	var c := minf(cut, minf(rect.size.x, rect.size.y) * 0.5)
	var o := rect.position
	var w := rect.size.x
	var h := rect.size.y
	if both:
		return PackedVector2Array([o, o + Vector2(w - c, 0), o + Vector2(w, c), o + Vector2(w, h), o + Vector2(c, h), o + Vector2(0, h - c)])
	return PackedVector2Array([o, o + Vector2(w - c, 0), o + Vector2(w, c), o + Vector2(w, h), o + Vector2(0, h)])
