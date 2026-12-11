# Swipe between cards (hangar, advisors): the card follows the finger; past the threshold it slides
# out and the next one slides in. The owner rebuilds the card in go() and calls entered() on the new one.
# With page > 0, card is a strip of prebuilt cards (page apart): go() animates it from where the finger left it.
class_name NSwipe
extends RefCounted

const THRESHOLD := 120.0
const SLOP := 16.0  # below this the gesture is still a tap

var _from := -1.0
var _enter := 0.0


func input(e: InputEvent, owner: Control, card: Control, index: int, count: int, go: Callable, page: float = 0.0) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_from = e.position.x
		elif _from >= 0.0:
			var dx: float = e.position.x - _from
			_from = -1.0
			var dir := 0 if absf(dx) < THRESHOLD else (-1 if dx > 0 else 1)
			var target := clampi(index + dir, 0, count - 1)
			if page > 0.0:
				go.call(target)
				return
			if target == index:
				if card.position.x != 0.0:
					_tween(owner, card, 0.0, 0.15)
				return
			var w := owner.size.x
			_tween(owner, card, -dir * w, 0.18).finished.connect(func():
				_enter = dir * w
				go.call(target))
	elif e is InputEventMouseMotion and _from >= 0.0:
		var dx: float = e.position.x - _from
		if (index == 0 and dx > 0.0) or (index == count - 1 and dx < 0.0):
			dx *= 0.25
		if absf(e.position.x - _from) > SLOP:
			# the card moves with the finger, so a button stays under it: drop its press
			card.propagate_notification(Control.NOTIFICATION_SCROLL_BEGIN)
		card.position.x = dx - index * page


## Call after building the new card; slides it in if a swipe led here.
func entered(owner: Control, card: Control) -> void:
	if _enter != 0.0:
		_slide_in.call_deferred(owner, card, _enter)
		_enter = 0.0


func _slide_in(owner: Control, card: Control, from: float) -> void:
	await owner.get_tree().process_frame  # containers have placed the card by now
	if is_instance_valid(card):
		card.position.x = from
		_tween(owner, card, 0.0, 0.2)


func _tween(owner: Control, card: Control, to: float, secs: float) -> Tween:
	var t := owner.create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	t.tween_property(card, "position:x", to, secs)
	return t
