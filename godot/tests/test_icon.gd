extends "res://tests/test_base.gd"


func test_icon_glyphs_resolve() -> void:
	eq(NIcon.glyph("hexagon").unicode_at(0), 62493)
	eq(NIcon.glyph("archive").unicode_at(0), 61709)
	eq(NIcon.glyph("nope"), "?")
	ok(NIcon.font() != null)
	var l := NIcon.label("rocket", 20)
	eq(l.text.length(), 1)
	l.free()
