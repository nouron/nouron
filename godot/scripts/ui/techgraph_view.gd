# Techtree canvas of the original (techtree-canvas.js): banded 4-column grid of notched nodes with
# orthogonal arrows. Lives in a ScrollContainer (touch pan); zoom changes the drawn scale.
class_name NTechGraphView
extends Control

signal selected(key: String)

const NW := 210.0
const NH := 78.0
const PX := 236.0
const PY := 124.0
const BAND_H := 56.0
const LEFT := 22.0
const LAB := 31
const CUT := 18.0
const STRIPE := 10.0

const CAT := {
	"building": [Color("#5599dd"), Color("#1e40af"), Color("#dbeafe")],
	"research": [Color("#27ae60"), Color("#166534"), Color("#dcfce7")],
	"ship": [Color("#d4a017"), Color("#7a5500"), Color("#fef3c7")],
	"personell": [Color("#7c65cc"), Color("#5b21b6"), Color("#ede9fe")],
}

var colony: NColony
const TAP_SLOP := 16.0
var _press_at := Vector2.ZERO
const COLUMNS := 4
const FOCUS := 0.64  # share of the width a node takes in the one-column view; the rest shows the neighbours
var zoom := 2.2
var left := LEFT  # side padding of the content, in graph units
var band_x := 0.0  # scrolled-away width, keeps the band marks on screen
var _vw := 720.0
var preview := false
var selected_key := ""
var _nodes: Array = []
var _edges: Array = []
var _by_key := {}


func setup(c: NColony) -> void:
	mouse_filter = Control.MOUSE_FILTER_PASS  # lets the ScrollContainer see drags that start on a node
	colony = c
	refresh()


func refresh() -> void:
	preview = colony.level_of(LAB) < 1
	_nodes = NTechGraph.nodes(colony)
	_edges = NTechGraph.edges(colony)
	_by_key = {}
	for n in _nodes:
		_by_key[n["key"]] = n
	left = side_pad(_vw, zoom) if column_mode() else maxf(LEFT, (_vw / zoom - (PX * 3 + NW)) / 2.0)
	custom_minimum_size = Vector2(left * 2 + PX * 3 + NW, _content_height()) * zoom
	queue_redraw()


static func focus_zoom(vw: float) -> float:
	return vw * FOCUS / NW


## Padding that lets the first and last column sit in the middle of the view.
static func side_pad(vw: float, z: float) -> float:
	return maxf(LEFT, (vw / z - NW) / 2.0)


## Column to settle on after a horizontal drag of dx pixels; pitch = column distance in pixels.
static func snap_column(start: int, dx: float, pitch: float) -> int:
	var col := roundi(start - dx / pitch)
	if col == start and absf(dx) > 60.0:
		col -= int(signf(dx))
	return clampi(col, 0, COLUMNS - 1)


## Largest zoom at which content (graph units) fits the area.
static func fit_zoom(area: Vector2, content: Vector2) -> float:
	return minf(area.x / content.x, area.y / content.y)


func set_overview(area: Vector2) -> void:
	_vw = area.x
	set_zoom(fit_zoom(area, Vector2(LEFT * 2 + PX * 3 + NW, _content_height())))


## Height of the tree in graph units.
func _content_height() -> float:
	var rows := 0
	for n in _nodes:
		rows = maxi(rows, int(n["grid_row"]) + 1)
	return rows * PY + 6 * BAND_H + 80


## One column fills the view (swipe moves by columns); false in the zoomed-out overview.
func column_mode() -> bool:
	return zoom >= focus_zoom(_vw) * 0.8


func set_view_width(vw: float) -> void:
	_vw = vw
	set_zoom(focus_zoom(vw))


func root_column() -> int:
	for n in _nodes:
		if int(n["band"]) == 0:
			return int(n["grid_col"])
	return 0


func set_zoom(z: float) -> void:
	zoom = clampf(z, 0.35, 3.0)
	refresh()


func _pos(n: Dictionary) -> Vector2:
	return Vector2(left + int(n["grid_col"]) * PX, 20.0 + int(n["grid_row"]) * PY + (int(n["band"]) + 1) * BAND_H)


func node_center(key: String) -> Vector2:
	var n: Dictionary = _by_key.get(key, {})
	return Vector2.ZERO if n.is_empty() else (_pos(n) + Vector2(NW, NH) / 2.0) * zoom


func _draw() -> void:
	if colony == null:
		return
	draw_set_transform(Vector2.ZERO, 0.0, Vector2(zoom, zoom))
	var font := ThemeDB.fallback_font
	var seen := {}
	for n in _nodes:
		if not seen.has(n["band"]):
			var y: float = _pos(n).y - BAND_H * 0.62
			seen[n["band"]] = y
			draw_line(Vector2(LEFT, y + 8), Vector2(size.x / zoom - LEFT, y + 8), NTheme.BORDER_STRONG, 2.0)
	for e in _edges:
		_draw_edge(e)
	# band marks over the edges, pinned to the left edge of the view
	for band in seen:
		var label := (NConfig.text("techtree.band_start") if band == 0 else NConfig.text("techtree.band_cc", {"level": band})).to_upper()
		var at := Vector2(band_x + LEFT / 2.0, float(seen[band]) - 2.0)
		draw_rect(Rect2(at + Vector2(-4, -20), Vector2(font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 22).x + 8, 26)), NTheme.BG)
		draw_string(font, at, label, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, NTheme.TEXT_2)
	for n in _nodes:
		_draw_node(n, font)


func _draw_edge(e: Dictionary) -> void:
	var a: Dictionary = _by_key[e["from"]]
	var b: Dictionary = _by_key[e["to"]]
	var s := _pos(a) + Vector2(NW / 2.0, NH)
	var t := _pos(b) + Vector2(NW / 2.0, 0.0)
	var col: Color = (CAT[b["type"]][0] as Color) if e["met"] else NTheme.LOCKED_FG
	var mid := (s.y + t.y) / 2.0 if t.y > s.y else s.y + 24.0
	var pts := PackedVector2Array([s, Vector2(s.x, mid), Vector2(t.x, mid), t])
	if e["dashed"]:
		for i in pts.size() - 1:
			draw_dashed_line(pts[i], pts[i + 1], col, 5.0, 12.0)
	else:
		draw_polyline(pts, col, 5.0)
	draw_colored_polygon(PackedVector2Array([t, t + Vector2(-9, -16), t + Vector2(9, -16)]), col)


func _draw_node(n: Dictionary, font: Font) -> void:
	var p := _pos(n)
	var pal: Array = CAT[n["type"]]
	var locked: bool = n["status"] == "locked"
	var fill: Color = NTheme.LOCKED if locked else pal[2]
	var stripe: Color = NTheme.LOCKED_FG if locked else pal[0]
	var poly := PackedVector2Array([p, p + Vector2(NW - CUT, 0), p + Vector2(NW, CUT), p + Vector2(NW, NH), p + Vector2(0, NH)])
	draw_colored_polygon(poly, fill)
	draw_rect(Rect2(p, Vector2(STRIPE, NH)), stripe)
	var outline := poly.duplicate()
	outline.append(p)
	var sel: bool = n["key"] == selected_key
	draw_polyline(outline, NTheme.ACCENT if sel else stripe, 5.0 if sel else 2.5)
	var fg: Color = NTheme.LOCKED_FG if locked else pal[1]
	var hide_numbers: bool = preview and n["type"] == "research"
	var name_text: String = n["name"]
	var size_px := 24
	while size_px > 14 and font.get_string_size(name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px).x > NW - STRIPE - 22:
		size_px -= 1
	draw_string(font, p + Vector2(STRIPE + 10, 32), name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px, NTheme.TEXT if not locked else NTheme.LOCKED_FG)
	var sub := _sub_text(n, hide_numbers)
	if sub != "":
		draw_string(font, p + Vector2(STRIPE + 10, 62), sub, HORIZONTAL_ALIGNMENT_LEFT, int(NW - STRIPE - 22), 18, fg)


func _sub_text(n: Dictionary, hide_numbers: bool) -> String:
	if n["status"] == "locked":
		return NConfig.text("techtree.status_locked")
	match n["type"]:
		"building", "research":
			if n["level"] > 0:
				return "%s %d" % [NConfig.text("techtree.detail_level"), n["level"]]
			return NConfig.text("techtree.status_available")
		"ship":
			return NConfig.text("techtree.status_built") if n["level"] > 0 else NConfig.text("techtree.status_available")
	return NConfig.text("techtree.advisor_available")


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_press_at = e.global_position
			return
		# a drag (scrolling the tree) is not a tap
		if e.global_position.distance_to(_press_at) > TAP_SLOP:
			return
		var pos: Vector2 = e.position / zoom
		for n in _nodes:
			if Rect2(_pos(n), Vector2(NW, NH)).has_point(pos):
				selected_key = n["key"]
				queue_redraw()
				selected.emit(n["key"])
				return


func node(key: String) -> Dictionary:
	return _by_key.get(key, {})
