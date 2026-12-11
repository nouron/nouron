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
