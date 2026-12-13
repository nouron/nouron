# The one upgrade button with the segmented AP bar (ApUpgradeButton.svelte): colony "Ausbauen",
# knowledge level-up and hangar training. 1 segment = 1 AP, marker = how far this Sol reaches.
class_name NApButton
extends Button

const SEG_H := 7.0
const GAP := 3.0
const INSET := 16.0

var row := {}


## reason: why it is locked ("" = usable). chips: cost chips (NTheme.chip).
static func make(label: String, ap_row: Dictionary, chips: Array, reason: String = "", primary: bool = true) -> NApButton:
	var b := NApButton.new()
	b.row = ap_row
	if primary:
		b.theme_type_variation = "Primary"
	b.disabled = reason != ""
	NTheme.chip_button(b, label if reason == "" else label + "\n" + reason, chips)
	var lines: int = NApBar.layout(ap_row)["rows"]
	var bar := lines * (SEG_H + GAP)
	b.custom_minimum_size = Vector2(0, (100 if reason != "" else 76) + bar)
	for st in ["normal", "hover", "pressed", "hover_pressed", "disabled"]:
		var sb: StyleBox = b.get_theme_stylebox(st).duplicate() if b.has_theme_stylebox_override(st) else NTheme.build().get_stylebox(st, "Primary" if primary else "Button").duplicate()
		sb.content_margin_bottom += bar
		b.add_theme_stylebox_override(st, sb)
	if b.has_meta("chips"):
		(b.get_meta("chips") as Control).offset_bottom = -bar
	return b


func _color(state: String) -> Color:
	var light := theme_type_variation == "Primary" and not disabled  # white bar on the red button
	match state:
		"filled": return Color.WHITE if light else Color("#27ae60")
		"today": return Color("#c8f7d4") if light else Color("#1e8449")
		"free": return Color(1, 1, 1, 0.55) if light else Color(0, 0, 0, 0.3)
		"locked": return Color(1, 1, 1, 0.12) if light else Color(0, 0, 0, 0.06)
	return Color(1, 1, 1, 0.3) if light else Color(0, 0, 0, 0.14)


func _draw() -> void:
	var grid := NApBar.layout(row)
	var cols: int = grid["cols"]
	var top := size.y - int(grid["rows"]) * (SEG_H + GAP) - 5.0
	var width := size.x - 2 * INSET
	var seg := (width - (cols - 1) * GAP) / cols
	for i in range(1, int(row["ap_for_levelup"]) + 1):
		var at := Vector2(INSET + ((i - 1) % cols) * (seg + GAP), top + int((i - 1) / cols) * (SEG_H + GAP))
		draw_rect(Rect2(at, Vector2(seg, SEG_H)), _color(NApBar.segment(row, i)))
	var mark := NApBar.limit_place(row)
	if not mark.is_empty():
		var x := INSET + float(mark["left"]) * width
		var y := top + int(mark["row"]) * (SEG_H + GAP) - 4.0
		var light := theme_type_variation == "Primary" and not disabled
		draw_rect(Rect2(x - 2, y, 5, SEG_H + 8), Color(0, 0, 0, 0.65) if light else Color.WHITE)
		draw_rect(Rect2(x - 1, y + 1, 3, SEG_H + 6), Color.WHITE if light else Color("#1a1a1a"))
