# Look of the shared UI pieces against the original's game-UI layer (frontend/src/lib/styles/controls.css):
# corners are cut (never rounded), tabs are underlined and never bevelled, dialogs share one frame.
extends "res://tests/test_base.gd"


func test_box_cuts_corners_instead_of_rounding() -> void:
	var sb := NTheme.box(NTheme.BG, NTheme.BORDER, 1, 8)
	eq(sb.corner_detail, 1, "corner-shape: bevel -> one straight segment per corner")
	ok(NTheme.round_box(NTheme.ACCENT).corner_detail > 1, "true circles opt out (corner-shape: round)")


func test_card_has_a_hairline_and_small_cuts_on_all_corners() -> void:
	var sb := NTheme.card()
	eq(sb.border_width_top, 1)
	eq(sb.border_color, NTheme.BORDER)
	ok(sb.corner_radius_top_left > 0 and sb.corner_radius_bottom_right > 0, "all four corners cut")


func test_tab_is_underlined_not_bevelled() -> void:
	var on := NTheme.tab("Buchten", "rocket", true)
	var off := NTheme.tab("Training", "", false)
	for st in ["normal", "hover", "pressed", "focus"]:
		ok(not (on.get_theme_stylebox(st) is NBevelBox), "active tab %s has no bevel" % st)
		ok(not (off.get_theme_stylebox(st) is NBevelBox), "tab %s has no bevel" % st)
	var a: StyleBoxFlat = on.get_theme_stylebox("normal")
	ok(a.border_width_bottom >= 2 and a.border_color == NTheme.ACCENT, "active tab: accent underline")
	eq(a.border_width_top + a.border_width_left + a.border_width_right, 0, "only the bottom line")
	eq((off.get_theme_stylebox("normal") as StyleBoxFlat).border_width_bottom, 0, "inactive: no underline")
	eq(on.get_theme_color("font_color"), NTheme.ACCENT)
	eq(off.get_theme_color("font_color"), NTheme.TEXT_2)
	on.free()
	off.free()


func test_hangar_tabs_use_the_tab_look() -> void:
	var c := NColony.create(5)
	c.buildings.append(NColony._new_row(44, 1, 2, 0, 2))
	var sheet := NHangarSheet.new()
	sheet.setup(c)
	var tabs := _tabs_in(sheet)
	eq(tabs.size(), 2, "two tabs: bays, training")
	for t in tabs:
		ok(not (t.get_theme_stylebox("normal") is NBevelBox), "hangar tab without bevel")
	sheet.free()


func test_comm_log_tabs_use_the_tab_look() -> void:
	var sheet := NCommLogSheet.new()
	sheet.setup(NColony.create(5))
	eq(_tabs_in(sheet).size(), 2)
	sheet.free()


func test_dialog_frame_cuts_two_corners_and_draws_the_accent_bar() -> void:
	var f := NTheme.dialog_frame()
	ok(f is NBevelBox)
	ok(f.both, "top right + bottom left")
	ok(f.bar, "accent bar at the top left")
	eq(f.border, NTheme.ANTHRACITE)
	eq(f.cut, NTheme.BEVEL_LG)


func test_sol_confirm_and_leveldown_use_the_game_dialog() -> void:
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_style_save.json"
	node._ready()
	node.colony = NColony.create(5)
	ok(node._sol_confirm is NDialog, "Sol confirm is the game dialog, not Godot's window")
	ok(node._ld_confirm is NDialog, "Rückbau confirm too")
	var fired := []
	var d := NDialog.new()
	d.setup("Titel", "Text", "OK", "Abbrechen")
	d.confirmed.connect(func(): fired.append(1))
	d._ok.pressed.emit()
	eq(fired.size(), 1, "confirm button emits confirmed")
	ok(not d.visible, "and closes the dialog")
	d.free()
	DirAccess.remove_absolute(node.save_path)
	node.free()


func test_wordmark_is_anthracite_not_accent() -> void:
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_style_save.json"
	node._ready()
	eq(node._brand.get_theme_color("font_color"), NTheme.TEXT, "AppHeader .logo uses --color-text-primary")
	node.free()


func _tabs_in(n: Node) -> Array:
	var out := []
	if n is Button and n.has_meta("tab"):
		out.append(n)
	for ch in n.get_children():
		out.append_array(_tabs_in(ch))
	return out


func test_chip_button_keeps_its_face_and_pins_the_chip() -> void:
	var b := Button.new()
	b.theme_type_variation = "Primary"
	NTheme.chip_button(b, "Ausbauen", [NTheme.ap_chip(1)])
	var sb: NBevelBox = b.get_theme_stylebox("normal")
	eq(sb.bg, NTheme.ACCENT, "duplicated face keeps the accent fill")
	ok(sb.both, "and the button cut")
	ok(b.has_meta("chips"), "chip row inside the button")
	b.free()


func _closes_in(n: Node) -> int:
	var k := 1 if n is Button and n.has_meta("close") else 0
	for ch in n.get_children():
		k += _closes_in(ch)
	return k


## Original pages have no close button; leaving works through the bottom navigation.
func test_page_sheets_have_no_close_cross() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.buildings.append(NColony._new_row(44, 1, 3, 1, 2))
	for s in [NRunSheet.new(), NAdvisorSheet.new(), NTechtreeSheet.new(), NCantinaSheet.new(), NHangarSheet.new(), NCommLogSheet.new(), NArchiveSheet.new()]:
		s.setup(c)
		eq(_closes_in(s), 1 if s is NCantinaSheet else 0, "%s: no page close cross (Cantina keeps its dialog cross)" % s.get_class())
		s.free()


func test_nexus_db_filter_tabs_are_plain_tabs() -> void:
	var sheet := NArchiveSheet.new()
	sheet.setup(NColony.create(5))
	sheet._tab = "buildings"
	sheet.rebuild()
	var tabs := _tabs_in(sheet)
	eq(tabs.size(), 5, "five filter tabs")
	for t in tabs:
		ok(not (t.get_theme_stylebox("normal") is NBevelBox), "plain tab, no bevel/pill")
	sheet.free()


func _texts_in(n: Node) -> Array:
	var out := []
	if n is Label or n is Button:
		out.append(n.text)
	for ch in n.get_children():
		out.append_array(_texts_in(ch))
	return out


## The bottom navigation says where you are; a page heading only costs space.
func test_page_sheets_have_no_heading() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	var titles := ["Techtree", NConfig.text("command_center.nav_label"), NConfig.text("advisors.ui_title"), NConfig.text("colony.bar_title"), NConfig.text("colony.hangar_title"), NConfig.text("comm_log.page_title"), NConfig.text("colony.nav_nexusdb")]
	for s in [NRunSheet.new(), NAdvisorSheet.new(), NTechtreeSheet.new(), NCantinaSheet.new(), NHangarSheet.new(), NCommLogSheet.new(), NArchiveSheet.new()]:
		s.setup(c)
		for t in _texts_in(s):
			for title in titles:
				ok(t != String(title).to_upper(), "no heading '%s'" % t)
		s.free()


func test_techtree_has_two_view_tabs_and_no_zoom_buttons() -> void:
	var sheet := NTechtreeSheet.new()
	sheet.setup(NColony.create(5))
	var labels := _tabs_in(sheet).map(func(b): return b.get_meta("caption"))
	eq(labels, [NConfig.text("techtree.view_start"), NConfig.text("techtree.view_overview")])
	ok(not _texts_in(sheet).has("+") and not _texts_in(sheet).has("−"), "no zoom buttons")
	sheet.free()
