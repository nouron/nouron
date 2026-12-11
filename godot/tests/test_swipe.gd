extends "res://tests/test_base.gd"
# Card swipe shared by hangar and advisors: the card follows the finger, soft at the ends.


func _press(x: float) -> InputEventMouseButton:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = true
	e.position = Vector2(x, 100)
	return e


func _move(x: float) -> InputEventMouseMotion:
	var e := InputEventMouseMotion.new()
	e.position = Vector2(x, 100)
	return e


func test_card_follows_the_finger() -> void:
	var swipe := NSwipe.new()
	var owner := Control.new()
	var card := Control.new()
	swipe.input(_press(500), owner, card, 1, 4, func(_i): pass)
	swipe.input(_move(400), owner, card, 1, 4, func(_i): pass)
	eq(card.position.x, -100.0)
	card.free()
	owner.free()


func test_rubber_band_at_the_first_card() -> void:
	var swipe := NSwipe.new()
	var owner := Control.new()
	var card := Control.new()
	swipe.input(_press(100), owner, card, 0, 4, func(_i): pass)
	swipe.input(_move(300), owner, card, 0, 4, func(_i): pass)
	eq(card.position.x, 50.0)
	card.free()
	owner.free()


class Probe extends Control:
	var cancelled := false
	func _notification(what: int) -> void:
		if what == NOTIFICATION_SCROLL_BEGIN:  # BaseButton drops its press on this
			cancelled = true


func test_a_swipe_cancels_button_presses_on_the_card_but_a_tap_does_not() -> void:
	var swipe := NSwipe.new()
	var owner := Control.new()
	var card := Control.new()
	var button := Probe.new()
	card.add_child(button)
	swipe.input(_press(500), owner, card, 1, 4, func(_i): pass)
	swipe.input(_move(495), owner, card, 1, 4, func(_i): pass)
	ok(not button.cancelled, "finger jitter is still a tap")
	swipe.input(_move(440), owner, card, 1, 4, func(_i): pass)
	ok(button.cancelled, "a drag is no longer a tap")
	card.free()
	owner.free()
