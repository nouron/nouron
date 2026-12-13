# Port of public/js/ap-bar.js: segment layout, day-limit marker and segment states of the AP button.
extends "res://tests/test_base.gd"


func _row(spend: int, need: int, cap: int = -1, spent: int = 0, at_start: bool = false) -> Dictionary:
	var row := {"ap_spend": spend, "ap_for_levelup": need, "cap_at_start": at_start}
	if cap >= 0:
		row["ap_cap"] = {"cap": cap, "spent": spent, "remaining": cap - spent}
	return row


func test_long_costs_wrap_into_balanced_rows() -> void:
	eq(NApBar.layout(_row(0, 8)), {"rows": 1, "cols": 8})
	eq(NApBar.layout(_row(0, 11)), {"rows": 2, "cols": 6})


func test_no_cap_means_no_marker_and_plain_segments() -> void:
	var row := _row(2, 8)
	ok(not NApBar.reached(row))
	eq(NApBar.limit_place(row), {})
	eq([NApBar.segment(row, 2), NApBar.segment(row, 3)], ["filled", "empty"])


func test_marker_and_states_after_the_first_ap() -> void:
	var row := _row(3, 8, 2, 1)  # 2 from earlier Sols, 1 today, 1 more allowed
	eq(NApBar.limit_place(row), {"left": 0.5, "row": 0})
	eq(range(1, 6).map(func(i): return NApBar.segment(row, i)), ["filled", "filled", "today", "free", "locked"])


func test_level_start_is_plain_unless_the_cap_shows_at_start() -> void:
	eq(NApBar.limit_place(_row(0, 8, 2)), {})
	eq(NApBar.segment(_row(0, 8, 2), 1), "empty")
	eq(NApBar.limit_place(_row(0, 8, 2, 0, true)), {"left": 0.25, "row": 0})


func test_reached_and_boundary_at_a_row_end() -> void:
	ok(NApBar.reached(_row(4, 8, 2, 2)))
	eq(NApBar.limit_place(_row(4, 12, 2, 0)), {"left": 1.0, "row": 0}, "drawn at the end of the upper row")
	eq(NApBar.limit_place(_row(7, 8, 2, 1)), {}, "boundary at the bar end")
