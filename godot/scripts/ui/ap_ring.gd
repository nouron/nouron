# AP ring: one segment per AP of the Sol; spent segments grey, remaining accent red, number in the middle.
class_name NApRing
extends Control

var total := 4
var left := 4


func set_values(l: int, t: int) -> void:
	left = l
	total = t
	queue_redraw()


func _draw() -> void:
	var c := size / 2.0
	var radius := minf(size.x, size.y) / 2.0 - 5.0
	var gap := 0.18
	for i in total:
		var a0 := -PI / 2.0 + 2.0 * PI * i / total + gap
		var a1 := -PI / 2.0 + 2.0 * PI * (i + 1) / total - gap
		var col := NTheme.ACCENT if i < left else NTheme.BORDER_STRONG
		draw_arc(c, radius, a0, a1, 12, col, 6.0, true)
	var font := ThemeDB.fallback_font
	var txt := str(left)
	var w := font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 26).x
	draw_string(font, c + Vector2(-w / 2.0, 2), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 26, NTheme.TEXT)
	var uw := font.get_string_size("AP", HORIZONTAL_ALIGNMENT_LEFT, -1, 15).x
	draw_string(font, c + Vector2(-uw / 2.0, 22), "AP", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, NTheme.ACCENT)
