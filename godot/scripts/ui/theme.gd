# Design tokens from docs/design-system/tokens/*.css as Godot colors + a Theme built in code.
# Shape rules follow the original's game-UI layer (frontend/src/lib/styles/controls.css):
# - every border-radius is a straight 45° cut (`corner-shape: bevel`), never rounded -> box() / card()
# - boxed buttons: cut top right + bottom left (--bevel-md) -> NBevelBox with `both`
# - tabs (.comm-tab), nav tiles, close crosses and link buttons are never cut
# - dialogs: one frame, large cut top right + bottom left, anthracite hairline, accent bar -> dialog_frame()
# Sizes: the design viewport is 720 wide, the original was measured on a 450 px phone -> CSS px * PX.
class_name NTheme
extends RefCounted

const PX := 1.6

const BG := Color("#ffffff")
const SURFACE := Color("#f7f7f5")
const TEXT := Color("#1a1a1e")
const TEXT_2 := Color("#6b6b7a")
const BORDER := Color("#e8e8ec")
const BORDER_STRONG := Color("#d0d0dc")
const ANTHRACITE := Color("#333333")
const ACCENT := Color("#8c2030")
const ACCENT_HOVER := Color("#731a27")
const ACCENT_WASH := Color("#fff0ee")
const ACCENT_TINT := Color(0.549, 0.125, 0.188, 0.08)
const DANGER := Color("#c0392b")
const DANGER_BG := Color("#fdf0f2")
const SUCCESS := Color("#27ae60")
const SCRIM := Color(0.055, 0.055, 0.1, 0.65)
const LOCKED := Color("#eeeeee")
const LOCKED_FG := Color("#999999")
const AP_BUILD_BG := Color("#dcfce7")
const AP_BUILD_FG := Color("#166534")
const AP_NAV_BG := Color("#dbeafe")
const AP_NAV_FG := Color("#1e40af")
const RES_REGOLITH_BG := Color("#fdf0e0")
const RES_ORGANICS_BG := Color("#e8f5e0")
const RES_COMPOUNDS_BG := Color("#dceeff")
const RES_SUPPLY_BG := Color("#f0f0f0")
const RES_CREDITS_BG := Color("#fff6d6")
const RES_TRUST_BG := Color("#fbe9ec")

## --bevel-sm / --bevel-md / --bevel-lg (tokens/effects.css) in design units.
const BEVEL_SM := 8.0
const BEVEL_MD := 14.0
const BEVEL_LG := 32.0
## Card radius (cc-card 8px, hangar-pending-card 8px): cut on all four corners.
const CARD_CUT := 12
## Disabled controls: the face fades (Button.svelte `opacity: .45`), nothing turns grey.
const DISABLED_ALPHA := 0.45
## Page title (.screen-heading on phones): serif 1.1rem, uppercase, 0.45em tracking.
const HEADING_SIZE := 28
const HEADING_TRACKING := 12

const _BTN_PAD := Vector4(18, 10, 18, 10)


## Flat box; any radius becomes a straight cut like `corner-shape: bevel` in the original.
static func box(bg: Color, border: Color = Color.TRANSPARENT, border_w: int = 0, radius: int = 4, pad: Vector4 = Vector4(14, 8, 14, 8)) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.corner_detail = 1
	sb.content_margin_left = pad.x
	sb.content_margin_top = pad.y
	sb.content_margin_right = pad.z
	sb.content_margin_bottom = pad.w
	return sb


## True circles and round badges (`corner-shape: round` next to a 50% radius in the original).
static func round_box(bg: Color, pad: Vector4 = Vector4(8, 0, 8, 0), radius: int = 999) -> StyleBoxFlat:
	var sb := box(bg, Color.TRANSPARENT, 0, radius, pad)
	sb.corner_detail = 12
	return sb


## Content card (.cc-card, .hangar-pending-card): white, 1px hairline, small cuts on all corners, 1.5rem padding.
static func card(bg: Color = BG, border: Color = BORDER, pad: Vector4 = Vector4(24, 18, 24, 18)) -> StyleBoxFlat:
	return box(bg, border, 1, CARD_CUT, pad)


static func bevel(bg: Color, border: Color = Color.TRANSPARENT, border_w: float = 1.0, cut: float = 14.0, pad: Vector4 = Vector4(14, 8, 14, 8), both: bool = false) -> NBevelBox:
	return NBevelBox.make(bg, border, border_w, cut, pad, both)


## The one dialog frame (controls.css): white, anthracite hairline, --bevel-lg cut top right + bottom left, accent bar.
static func dialog_frame(pad: Vector4 = Vector4(40, 40, 40, 32)) -> NBevelBox:
	var f := NBevelBox.make(BG, ANTHRACITE, 1.5, BEVEL_LG, pad, true)
	f.bar = true
	return f


## Serif display face of the original (Libre Baskerville, OFL, assets/fonts) with wide letter spacing.
static func display_font(spacing: int = 4) -> Font:
	var fv := FontVariation.new()
	fv.base_font = load("res://assets/fonts/LibreBaskerville.ttf")
	fv.spacing_glyph = spacing
	return fv


## Page title label: serif, uppercase, 0.45em tracking (app.css h2, controls.css .screen-heading).
static func heading(text: String, size: int = HEADING_SIZE) -> Label:
	var l := Label.new()
	l.text = text.to_upper()
	l.add_theme_font_override("font", display_font(int(round(size * 0.45))))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", TEXT)
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.clip_text = true
	return l


## Screen heading of a content screen: title, optional close cross, 1px hairline underneath (.screen-heading).
## The last child is the hairline. Returns the box; the title label is meta "title".
static func screen_header(title: String, on_close: Callable = Callable()) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", 20)
	m.add_theme_constant_override("margin_right", 12)
	m.add_theme_constant_override("margin_top", 14)
	m.add_theme_constant_override("margin_bottom", 10)
	v.add_child(m)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	m.add_child(row)
	var t := heading(title)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(t)
	v.set_meta("title", t)
	if on_close.is_valid():
		var x := close_cross(NConfig.text("techtree.detail_close"))
		x.pressed.connect(on_close)
		row.add_child(x)
	var line := ColorRect.new()
	line.color = BORDER
	line.custom_minimum_size = Vector2(0, 1)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(line)
	return v


## Close cross (controls.css): a drawn hairline ×, no box, accent on hover; thumb-sized target.
static func close_cross(tip: String = "") -> Button:
	var b := Button.new()
	b.flat = true
	b.tooltip_text = tip
	b.custom_minimum_size = Vector2(64, 64)
	b.set_meta("close", true)
	var empty := StyleBoxEmpty.new()
	for st in ["normal", "hover", "pressed", "focus", "disabled"]:
		b.add_theme_stylebox_override(st, empty)
	var ic := NIcon.label("x-lg", 28, TEXT_2)
	ic.set_anchors_preset(Control.PRESET_FULL_RECT)
	ic.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	b.add_child(ic)
	b.mouse_entered.connect(func(): ic.add_theme_color_override("font_color", ACCENT))
	b.mouse_exited.connect(func(): ic.add_theme_color_override("font_color", TEXT_2))
	return b


## Underlined tab (comm_log.css .comm-tab): no box and no cut; active = accent text + 2px accent underline.
static func tab(text: String, icon: String, active: bool, count: String = "") -> Button:
	var b := Button.new()
	b.set_meta("tab", true)
	b.flat = false
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 72)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color.TRANSPARENT
	sb.border_color = ACCENT
	sb.border_width_bottom = 3 if active else 0
	sb.content_margin_left = 26
	sb.content_margin_right = 26
	for st in ["normal", "hover", "pressed", "focus", "hover_pressed"]:
		b.add_theme_stylebox_override(st, sb)
	var fg := ACCENT if active else TEXT_2
	b.add_theme_color_override("font_color", fg)
	b.add_theme_color_override("font_hover_color", ACCENT if active else TEXT)
	b.add_theme_color_override("font_pressed_color", fg)
	b.add_theme_color_override("font_focus_color", fg)
	b.add_theme_font_size_override("font_size", 22)
	if active:
		b.add_theme_font_override("font", bold_font())
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if icon != "":
		row.add_child(NIcon.label(icon, 22, fg))
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", 22)
	l.add_theme_color_override("font_color", fg)
	if active:
		l.add_theme_font_override("font", bold_font())
	row.add_child(l)
	if count != "":
		var c := Label.new()
		c.text = count
		c.add_theme_font_size_override("font_size", 18)
		c.add_theme_color_override("font_color", ACCENT)
		c.add_theme_font_override("font", bold_font())
		c.add_theme_stylebox_override("normal", box(ACCENT_TINT, Color.TRANSPARENT, 0, 8, Vector4(10, 1, 10, 1)))
		row.add_child(c)
	# the content row carries icon, text and count; the button is sized from the measured strings
	b.tooltip_text = text
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.set_anchors_preset(Control.PRESET_FULL_RECT)
	b.add_child(row)
	var f: Font = bold_font() if active else ThemeDB.fallback_font
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 22).x + 52
	if icon != "":
		w += 32
	if count != "":
		w += ThemeDB.fallback_font.get_string_size(count, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x + 30
	b.custom_minimum_size.x = ceilf(w)
	b.set_meta("label", l)
	return b


## Row of underlined tabs on a 1px hairline (.comm-tabs). items: [key, label, icon, count]; returns the container.
static func tab_bar(items: Array, active: String, on_select: Callable) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 0)
	v.add_child(h)
	for it in items:
		var key: String = it[0]
		var b := tab(it[1], it[2] if it.size() > 2 else "", key == active, it[3] if it.size() > 3 else "")
		b.pressed.connect(func(): on_select.call(key))
		h.add_child(b)
	var line := ColorRect.new()
	line.color = BORDER
	line.custom_minimum_size = Vector2(0, 1)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(line)
	return v


static var _bold: Font


## System sans in semibold (buttons, active tabs: weight 600).
static func bold_font() -> Font:
	if _bold == null:
		var fv := FontVariation.new()
		fv.base_font = ThemeDB.fallback_font
		fv.variation_embolden = 0.6
		_bold = fv
	return _bold


static func _btn(th: Theme, type: String, bg: Color, border: Color, fg: Color, hover_bg: Color, border_w: float = 1.5) -> void:
	th.set_stylebox("normal", type, bevel(bg, border, border_w, BEVEL_MD, _BTN_PAD, true))
	th.set_stylebox("hover", type, bevel(hover_bg, border, border_w, BEVEL_MD, _BTN_PAD, true))
	th.set_stylebox("pressed", type, bevel(hover_bg, border, border_w, BEVEL_MD, _BTN_PAD, true))
	th.set_stylebox("hover_pressed", type, bevel(hover_bg, border, border_w, BEVEL_MD, _BTN_PAD, true))
	th.set_stylebox("disabled", type, bevel(Color(bg, bg.a * DISABLED_ALPHA), Color(border, border.a * DISABLED_ALPHA), border_w, BEVEL_MD, _BTN_PAD, true))
	th.set_stylebox("focus", type, StyleBoxEmpty.new())
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		th.set_color(c, type, fg)
	th.set_color("font_disabled_color", type, Color(fg, DISABLED_ALPHA))


static var _shared: Theme


## One built theme for lookups (per-button overrides copy from it).
static func shared() -> Theme:
	if _shared == null:
		_shared = build()
	return _shared


static func build() -> Theme:
	var th := Theme.new()
	th.default_font_size = 22
	th.set_color("font_color", "Label", TEXT)
	# :where(button) / Button.svelte "secondary": white face, hairline border, primary text
	_btn(th, "Button", BG, BORDER_STRONG, TEXT, SURFACE)
	th.set_font_size("font_size", "Button", 22)
	# primary action (accent): theme type variation "Primary"
	th.set_type_variation("Primary", "Button")
	_btn(th, "Primary", ACCENT, ACCENT, Color.WHITE, ACCENT_HOVER)
	# destructive (fire an advisor, abandon a run, tear down): danger outline, never the accent face
	th.set_type_variation("Danger", "Button")
	_btn(th, "Danger", BG, DANGER, DANGER, DANGER_BG)
	# filter pills (.nexusdb-tabs button): outline, accent fill when selected; buttons, so they keep the cut
	th.set_type_variation("Pill", "Button")
	var pad := Vector4(22, 8, 22, 8)
	th.set_stylebox("normal", "Pill", bevel(Color.TRANSPARENT, BORDER, 1.5, BEVEL_MD, pad, true))
	th.set_stylebox("hover", "Pill", bevel(SURFACE, BORDER, 1.5, BEVEL_MD, pad, true))
	th.set_stylebox("pressed", "Pill", bevel(ACCENT, ACCENT, 1.5, BEVEL_MD, pad, true))
	th.set_stylebox("hover_pressed", "Pill", bevel(ACCENT, ACCENT, 1.5, BEVEL_MD, pad, true))
	th.set_stylebox("focus", "Pill", StyleBoxEmpty.new())
	for c in ["font_color", "font_hover_color", "font_focus_color"]:
		th.set_color(c, "Pill", Color("#555555"))
	for c in ["font_pressed_color", "font_hover_pressed_color"]:
		th.set_color(c, "Pill", Color.WHITE)
	th.set_font_size("font_size", "Pill", 20)
	# inputs (app.css): input bg, border-strong hairline, small cut, accent border on focus
	th.set_stylebox("normal", "LineEdit", box(Color("#fafafa"), BORDER_STRONG, 1, 6, Vector4(18, 12, 18, 12)))
	th.set_stylebox("focus", "LineEdit", box(Color("#fafafa"), ACCENT, 1, 6, Vector4(18, 12, 18, 12)))
	th.set_color("font_color", "LineEdit", TEXT)
	th.set_color("caret_color", "LineEdit", ACCENT)
	th.set_stylebox("panel", "PanelContainer", box(BG, BORDER, 1, 0, Vector4(16, 12, 16, 12)))
	return th


## Thin progress track (.cc-nexus-debt-bar, .cantina-relation__bar): light track, flat fill, no Godot default look.
static func progress(value: float, max_value: float, fill: Color = ACCENT, height: int = 10) -> ProgressBar:
	var pb := ProgressBar.new()
	pb.max_value = maxf(1.0, max_value)
	pb.value = clampf(value, 0.0, pb.max_value)
	pb.show_percentage = false
	pb.custom_minimum_size = Vector2(0, height)
	pb.add_theme_stylebox_override("background", box(Color("#eceef2"), Color.TRANSPARENT, 0, 0, Vector4.ZERO))
	pb.add_theme_stylebox_override("fill", box(fill, Color.TRANSPARENT, 0, 0, Vector4.ZERO))
	return pb


## A whole card as tap target (.nexusdb-item summary, .cc-card-link): card face with all corners cut, not a boxed button.
static func card_button(b: Button, border: Color = BORDER) -> Button:
	var sb := card(BG, border, Vector4(28, 18, 56, 18))
	var hv := card(SURFACE, border, Vector4(28, 18, 56, 18))
	for st in ["normal", "focus", "disabled"]:
		b.add_theme_stylebox_override(st, sb)
	for st in ["hover", "pressed", "hover_pressed"]:
		b.add_theme_stylebox_override(st, hv)
	return b


## AP cost chip (resources.css .ap-chip--<kind>): small tag with cut corners, typed colour; red when short.
const AP_KINDS := {
	"nav": [Color("#dbeafe"), Color("#1e40af")], "build": [Color("#dcfce7"), Color("#166534")],
	"research": [Color("#ede9fe"), Color("#5b21b6")], "economy": [Color("#fef3c7"), Color("#92400e")],
	"neutral": [Color("#f3f4f6"), Color("#374151")],
}


static func ap_chip(ap: int, kind: String = "build", short: bool = false) -> Label:
	return chip("%d AP" % ap, AP_KINDS.get(kind, AP_KINDS["neutral"])[0], AP_KINDS.get(kind, AP_KINDS["neutral"])[1], short)


## Small cut-corner tag (.chip-btn: --bevel-sm top right + bottom left); `short` = cost-chip--short (danger).
static func chip(text: String, bg: Color, fg: Color, short: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", 18)
	l.add_theme_font_override("font", bold_font())
	l.add_theme_color_override("font_color", Color("#8c2030") if short else fg)
	l.add_theme_stylebox_override("normal", bevel(DANGER_BG if short else bg, DANGER if short else Color.TRANSPARENT, 1.0, BEVEL_SM, Vector4(10, 3, 10, 3), true))
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


## Puts cost chips inside a button, pinned to its right edge (readme "Action cards": a one-off cost is a chip
## inside the button). The text stays left; the button's right padding grows by the chips' width.
static func chip_button(b: Button, text: String, chips: Array) -> Button:
	b.text = text
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	if chips.is_empty():
		return b
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	row.alignment = BoxContainer.ALIGNMENT_END
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.set_anchors_preset(Control.PRESET_FULL_RECT)
	row.offset_right = -14
	var w := 14.0
	for c in chips:
		(c as Control).size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(c)
		w += ThemeDB.fallback_font.get_string_size((c as Label).text if c is Label else "", HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x + 26
	b.add_child(row)
	b.set_meta("chips", row)
	var variation: String = String(b.theme_type_variation) if b.theme_type_variation != "" else "Button"
	var base := shared()
	for st in ["normal", "hover", "pressed", "hover_pressed", "disabled"]:
		var sb: StyleBox = base.get_stylebox(st, variation).duplicate()
		sb.content_margin_right += w
		b.add_theme_stylebox_override(st, sb)
	return b


## Entity chip look (entity-chips.css): type colour at 8 % fill / 30 % border, small cut corners, type icon in front.
const ENTITY := {
	"building": [Color("#4a4a58"), "hexagon"], "knowledge": [Color("#3a5a7a"), "book"],
	"resource": [Color("#5a5a3a"), "layers"], "ship": [Color("#1e3a5f"), "rocket-takeoff"],
	"advisor": [Color("#5a4a3a"), "person-badge"], "research": [Color("#2a5a3a"), "diagram-3"],
}
static var _icon_text_font: Font


## System sans with the icon font as fallback, so one Button text can carry a Bootstrap glyph.
static func icon_text_font() -> Font:
	if _icon_text_font == null:
		var fv := FontVariation.new()
		fv.base_font = ThemeDB.fallback_font
		fv.fallbacks = [NIcon.font()]
		_icon_text_font = fv
	return _icon_text_font


static func style_entity_chip(b: Button, label: String, kind: String = "building") -> Button:
	var e: Array = ENTITY.get(kind, ENTITY["building"])
	var c: Color = e[0]
	b.text = NIcon.glyph(e[1]) + " " + label
	b.add_theme_font_override("font", icon_text_font())
	b.add_theme_font_size_override("font_size", 19)
	for st in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(st, c)
	var sb := box(Color(c, 0.08), Color(c, 0.3), 1, 6, Vector4(8, 1, 8, 1))
	var hv := box(Color(c, 0.16), Color(c, 0.45), 1, 6, Vector4(8, 1, 8, 1))
	for st in ["normal", "focus"]:
		b.add_theme_stylebox_override(st, sb)
	for st in ["hover", "pressed", "hover_pressed"]:
		b.add_theme_stylebox_override(st, hv)
	b.focus_mode = Control.FOCUS_NONE
	return b
