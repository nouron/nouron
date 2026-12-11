extends "res://tests/test_base.gd"
# Phone view of the tech tree: one column in focus, neighbours peek in, a swipe moves by columns.


func test_focus_zoom_shows_one_column_with_neighbours_peeking() -> void:
	var z := NTechGraphView.focus_zoom(720.0)
	var node := NTechGraphView.NW * z
	var side := (720.0 - node) / 2.0
	var peek := side - (NTechGraphView.PX - NTechGraphView.NW) * z
	ok(node > 720.0 * 0.6, "node fills most of the width")
	ok(peek > 40.0 and peek < node * 0.25, "a slice of the neighbour column is visible, got %s" % peek)


func test_side_pad_lets_outer_columns_center() -> void:
	var z := NTechGraphView.focus_zoom(720.0)
	var pad := NTechGraphView.side_pad(720.0, z)
	ok(absf((pad + NTechGraphView.NW / 2.0) * z - 360.0) < 0.5, "column 0 centers at scroll 0")


func test_snap_column() -> void:
	eq(NTechGraphView.snap_column(1, -20.0, 500.0), 1, "tiny drag stays")
	eq(NTechGraphView.snap_column(1, -80.0, 500.0), 2, "swipe left goes one column right")
	eq(NTechGraphView.snap_column(1, 80.0, 500.0), 0, "swipe right goes one column left")
	eq(NTechGraphView.snap_column(0, -1100.0, 500.0), 2, "long drag may skip")
	eq(NTechGraphView.snap_column(0, 200.0, 500.0), 0, "clamped left")
	eq(NTechGraphView.snap_column(3, -200.0, 500.0), 3, "clamped right")


func test_overview_zoom_fits_the_whole_tree_into_the_area() -> void:
	eq(NTechGraphView.fit_zoom(Vector2(720, 1400), Vector2(960, 1600)), 0.75, "width limits")
	eq(NTechGraphView.fit_zoom(Vector2(720, 1000), Vector2(960, 2000)), 0.5, "height limits")


func test_overview_fills_the_area_in_one_direction() -> void:
	var view := NTechGraphView.new()
	view.setup(NColony.create(5))
	var area := Vector2(720, 1270)
	view.set_overview(area)
	var size := view.custom_minimum_size
	ok(size.x <= area.x + 1.0 and size.y <= area.y + 1.0, "all visible, got %s" % size)
	ok(size.x > area.x - 2.0 or size.y > area.y - 2.0, "one side fills the area, got %s" % size)
	var natural := Vector2(NTechGraphView.LEFT * 2 + NTechGraphView.PX * 3 + NTechGraphView.NW, size.y / view.zoom)
	ok(absf(view.zoom - NTechGraphView.fit_zoom(area, natural)) < 0.001, "zoomed to the tree itself, got %s" % view.zoom)
	view.free()
