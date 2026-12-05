# Safe-area insets (notch, status/navigation bar) in viewport units.
extends "res://tests/test_base.gd"


func test_no_cutout_gives_zero_insets() -> void:
	var v := NSafeArea.insets(Rect2i(0, 0, 1080, 2400), Vector2i(1080, 2400), 1.5)
	eq(v, Vector4(0, 0, 0, 0))


func test_notch_and_gesture_bar_scale_to_viewport_units() -> void:
	# 1080 px wide screen shown at 720 viewport units -> scale 1.5
	var v := NSafeArea.insets(Rect2i(0, 90, 1080, 2160), Vector2i(1080, 2400), 1.5)
	eq(v, Vector4(0, 60, 0, 100), "left, top, right, bottom")  # 90/1.5 top, (2400-2250)/1.5 bottom


func test_empty_or_invalid_safe_area_is_ignored() -> void:
	eq(NSafeArea.insets(Rect2i(), Vector2i(1080, 2400), 1.5), Vector4(0, 0, 0, 0))
	eq(NSafeArea.insets(Rect2i(0, 0, 1080, 2400), Vector2i(1080, 2400), 0.0), Vector4(0, 0, 0, 0))
