# Converts the OS safe area (pixels) into content insets (viewport units): left, top, right, bottom.
class_name NSafeArea
extends RefCounted


static func insets(safe: Rect2i, screen: Vector2i, scale: float) -> Vector4:
	if scale <= 0.0 or safe.size.x <= 0 or safe.size.y <= 0:
		return Vector4.ZERO
	return Vector4(
		safe.position.x / scale, safe.position.y / scale,
		(screen.x - safe.end.x) / scale, (screen.y - safe.end.y) / scale)
