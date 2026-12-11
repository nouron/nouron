# Micro-interactions: press squash on buttons, fade-in for panels/sheets, flash for changed values.
class_name NFx
extends RefCounted


## Hooks every Button that enters the tree below `host` (press squash + release spring).
static func hook_buttons(host: Node) -> void:
	if not host.is_inside_tree():
		return
	host.get_tree().node_added.connect(func(n: Node):
		if n is Button and host.is_ancestor_of(n):
			press_feel(n))


static func press_feel(b: Button) -> void:
	b.button_down.connect(func():
		b.pivot_offset = b.size / 2.0
		b.create_tween().tween_property(b, "scale", Vector2(0.95, 0.95), 0.07))
	b.button_up.connect(func():
		if b.get_meta("held", false):
			return
		b.create_tween().tween_property(b, "scale", Vector2.ONE, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT))


static func fade_in(c: Control, dur: float = 0.18) -> void:
	if not c.is_inside_tree():
		return
	c.modulate.a = 0.0
	c.create_tween().tween_property(c, "modulate:a", 1.0, dur)


static func flash(c) -> void:
	if not is_instance_valid(c) or not c.is_inside_tree():
		return
	c.modulate = Color(1.7, 1.5, 0.9)
	c.create_tween().tween_property(c, "modulate", Color.WHITE, 0.5)
