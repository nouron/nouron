# Design tokens from docs/design-system/tokens/*.css as Godot colors + a Theme built in code.
# Cut corners come from NBevelBox (buttons); panels stay flat.
class_name NTheme
extends RefCounted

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
const DANGER := Color("#c0392b")
const SUCCESS := Color("#27ae60")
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


static func box(bg: Color, border: Color = Color.TRANSPARENT, border_w: int = 0, radius: int = 4, pad: Vector4 = Vector4(14, 8, 14, 8)) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.content_margin_left = pad.x
	sb.content_margin_top = pad.y
	sb.content_margin_right = pad.z
	sb.content_margin_bottom = pad.w
	return sb


static func bevel(bg: Color, border: Color = Color.TRANSPARENT, border_w: float = 1.0, cut: float = 14.0, pad: Vector4 = Vector4(14, 8, 14, 8), both: bool = false) -> NBevelBox:
	return NBevelBox.make(bg, border, border_w, cut, pad, both)


## Serif display face of the original (Libre Baskerville, OFL, assets/fonts) with wide letter spacing.
static func display_font(spacing: int = 4) -> Font:
	var fv := FontVariation.new()
	fv.base_font = load("res://assets/fonts/LibreBaskerville.ttf")
	fv.spacing_glyph = spacing
	return fv


static func build() -> Theme:
	var th := Theme.new()
	th.default_font_size = 22
	th.set_color("font_color", "Label", TEXT)
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		pass
	th.set_stylebox("normal", "Button", bevel(BG, ANTHRACITE, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("hover", "Button", bevel(SURFACE, ANTHRACITE, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("pressed", "Button", bevel(BORDER, ANTHRACITE, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("disabled", "Button", bevel(LOCKED, BORDER, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("focus", "Button", bevel(Color.TRANSPARENT, ACCENT, 3, 12.0, Vector4(14, 8, 14, 8), true))
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		th.set_color(c, "Button", TEXT)
	th.set_color("font_disabled_color", "Button", LOCKED_FG)
	th.set_font_size("font_size", "Button", 22)
	# primary action (accent): used through theme type variation "Primary"
	th.set_type_variation("Primary", "Button")
	th.set_stylebox("normal", "Primary", bevel(ACCENT, ACCENT, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("hover", "Primary", bevel(ACCENT_HOVER, ACCENT_HOVER, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("pressed", "Primary", bevel(ACCENT_HOVER, ACCENT_HOVER, 2, 12.0, Vector4(14, 8, 14, 8), true))
	th.set_stylebox("disabled", "Primary", bevel(LOCKED, BORDER, 2, 12.0, Vector4(14, 8, 14, 8), true))
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		th.set_color(c, "Primary", Color.WHITE)
	# tab pill (NexusDB / Protokoll tabs): outline, accent when selected
	th.set_type_variation("Pill", "Button")
	th.set_stylebox("normal", "Pill", bevel(Color.TRANSPARENT, BORDER_STRONG, 1, 10.0, Vector4(16, 6, 16, 6)))
	th.set_stylebox("hover", "Pill", bevel(SURFACE, BORDER_STRONG, 1, 10.0, Vector4(16, 6, 16, 6)))
	th.set_stylebox("pressed", "Pill", bevel(ACCENT, ACCENT, 1, 10.0, Vector4(16, 6, 16, 6)))
	th.set_stylebox("hover_pressed", "Pill", bevel(ACCENT, ACCENT, 1, 10.0, Vector4(16, 6, 16, 6)))
	for c in ["font_color", "font_hover_color", "font_focus_color"]:
		th.set_color(c, "Pill", TEXT_2)
	for c in ["font_pressed_color", "font_hover_pressed_color"]:
		th.set_color(c, "Pill", Color.WHITE)
	th.set_font_size("font_size", "Pill", 20)
	th.set_stylebox("normal", "LineEdit", bevel(Color("#fafafa"), BORDER_STRONG, 2, 10.0, Vector4(16, 10, 16, 10), true))
	th.set_stylebox("focus", "LineEdit", bevel(Color("#fafafa"), ACCENT, 2, 10.0, Vector4(16, 10, 16, 10), true))
	th.set_color("font_color", "LineEdit", TEXT)
	th.set_color("caret_color", "LineEdit", ACCENT)
	th.set_stylebox("panel", "PanelContainer", box(BG, BORDER, 1, 0, Vector4(16, 12, 16, 12)))
	return th
