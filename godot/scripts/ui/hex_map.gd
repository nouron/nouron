# Hex colony map, drawn with _draw(). Port of frontend/src/lib/js/colony-hexgrid.js
# (pointy-top axial coords, tile scenes tinted by state colour, building art, badges, construction wedge).
class_name NHexMap
extends Control

signal tile_tapped(q: int, r: int)

const SQ3 := 1.7320508
const TILE_TEXTURES := {
	"terrain_empty": ["terrain_empty_2", "terrain_empty_3", "terrain_empty_4", "terrain_empty_2", "terrain_empty_3", "terrain_empty_4", "terrain_empty"],
	"terrain_hazard": ["terrain_hazard", "terrain_hazard_2"],
	"terrain_impassable": ["terrain_impassable", "terrain_impassable_2"],
	"regolith_rich": ["regolith_rich", "regolith_rich_2"],
	"regolith_normal": ["regolith_normal", "regolith_normal_2"],
	"regolith_poor": ["regolith_poor", "regolith_poor_2"],
	"fog": ["fog", "fog_2"],
}
const REGOLITH_BY_YIELD := {1: "regolith_poor", 2: "regolith_normal", 3: "regolith_rich"}
const FILL := {
	"terrain_empty": Color("#c8cdd6"), "terrain_hazard": Color("#e8b87a"), "terrain_impassable": Color("#7a7f8a"),
	"regolith_poor": Color("#a8cfe6"), "regolith_normal": Color("#7fb5dc"), "regolith_rich": Color("#5a9fd4"),
}
const CC_FILL := Color("#7ec87e")
const BUILDABLE_FILL := Color("#eaedf5")
const FOG_FILL := Color("#a9b2c4")
const LOCKED_FILL := Color("#9aa4b8")
const BUILD_TARGET := Color("#b8e8b8")
const HARVESTER_TARGET := Color("#b0d8f8")
const ABBR := {
	"commandCenter": "CC", "harvester": "HV", "housingComplex": "WH", "depot": "LH", "sciencelab": "AL",
	"temple": "RS", "bioFacility": "AD", "hangar": "HG", "infirmary": "KS", "monument": "KD", "bar": "CA",
	"securityHub": "HUB", "uplinkStation": "UP", "tradingPost": "HP",
}

var colony: NColony
var selected := Vector2i(999, 999)
## "q,r" -> Color: tiles highlighted as valid targets (build / harvester move).
var targets: Dictionary = {}

var _tex_cache: Dictionary = {}


func set_colony(c: NColony) -> void:
	colony = c
	queue_redraw()


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		queue_redraw()


func hex_size() -> float:
	return minf(size.x / 12.4, size.y / 11.4)


func center_of(q: int, r: int) -> Vector2:
	var s := hex_size()
	return size / 2.0 + Vector2(s * SQ3 * (q + r / 2.0), s * 1.5 * r)


func _tex(path: String) -> Texture2D:
	if not _tex_cache.has(path):
		_tex_cache[path] = load(path)
	return _tex_cache[path]


static func _hash(q: int, r: int) -> int:
	return ((q * 73856093) ^ (r * 19349663)) & 0xFFFFFFFF


func _corners(c: Vector2, s: float) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in 6:
		var a := deg_to_rad(60.0 * i - 30.0)
		pts.append(c + Vector2(cos(a), sin(a)) * s)
	return pts


func _texture_for(t: Dictionary) -> Dictionary:
	var key := "fog"
	if t["is_explored"]:
		var tt: String = t["tile_type"]
		key = REGOLITH_BY_YIELD.get(NMapGen.combo_tiers(tt).x, tt) if tt.begins_with("regolith_") else tt
	var variants: Array = TILE_TEXTURES.get(key, [])
	if variants.is_empty():
		return {}
	var h := _hash(t["q"], t["r"])
	return {"path": "res://assets/img/tiles/%s.webp" % variants[h % variants.size()], "mirror": ((h >> 8) % 2) == 1}


func _fill_for(t: Dictionary) -> Color:
	if not t["is_explored"]:
		return FOG_FILL if t["is_colony_zone"] else LOCKED_FILL
	if t["q"] == 0 and t["r"] == 0:
		return CC_FILL
	var tt: String = t["tile_type"]
	if tt.begins_with("regolith_"):
		return FILL[REGOLITH_BY_YIELD[NMapGen.combo_tiers(tt).x]]
	if t["is_colony_zone"] and tt == "terrain_empty":
		return BUILDABLE_FILL
	return FILL.get(tt, Color("#c8cdd6"))


const ACCENT_SIGNAL := Color("#c07a10")


func _draw() -> void:
	if colony == null:
		return
	var s := hex_size() - 2.0
	var font := ThemeDB.fallback_font
	for k in colony.tiles:
		var t: Dictionary = colony.tiles[k]
		var c := center_of(t["q"], t["r"])
		var pts := _corners(c, s)
		var explored: bool = t["is_explored"]
		var impassable: bool = explored and t["tile_type"] == "terrain_impassable"
		var fill := _fill_for(t)
		if targets.has(k):
			fill = targets[k]
		var tex_info := _texture_for(t)
		if not tex_info.is_empty():
			var uvs := PackedVector2Array()
			for p in pts:
				var u := (p.x - c.x) / (2.0 * s) + 0.5
				uvs.append(Vector2(1.0 - u if tex_info["mirror"] else u, (p.y - c.y) / (2.0 * s) + 0.5))
			draw_colored_polygon(pts, fill, uvs, _tex(tex_info["path"]))
		else:
			draw_colored_polygon(pts, fill)
		var stroke := Color("#a0a8b4")
		var sw := 1.5
		if not explored:
			stroke = Color("#7f8aa0") if t["is_colony_zone"] else Color("#6f7a90")
		elif t["q"] == 0 and t["r"] == 0:
			stroke = Color("#2e7d32")
			sw = 2.5
		elif impassable:
			sw = 0.0
		elif targets.has(k):
			stroke = Color("#3a7ab0")
		var closed := pts.duplicate()
		closed.append(pts[0])
		if sw > 0.0:
			draw_polyline(closed, stroke, sw, true)
		if impassable:
			continue
		if not explored:
			var glyph := "+" if t["is_colony_zone"] else "?"
			draw_string(font, c + Vector2(-6, 8), glyph, HORIZONTAL_ALIGNMENT_LEFT, -1, 26, Color(1, 1, 1, 0.85))
		if explored and str(t.get("event_type", "")) != "":
			var sig := "◆" if t.get("is_deep_scanned", false) and t["event_type"] != "find_false" else ("✕" if t.get("is_deep_scanned", false) else "!")
			draw_string(font, c + Vector2(-9, 9), sig, HORIZONTAL_ALIGNMENT_LEFT, -1, 28, ACCENT_SIGNAL)
		var b := colony.building_at(t["q"], t["r"])
		var is_cc: bool = t["q"] == 0 and t["r"] == 0
		if is_cc and b.is_empty():
			b = colony.building(NColony.CC, 1)
		if not b.is_empty() and explored:
			_draw_building(c, s, b, font)
		if explored and t["resource_max"] > 0:
			var ico := _tex("res://assets/img/icons/res_regolith.webp")
			var isz := s * 0.46
			draw_texture_rect(ico, Rect2(c + Vector2(s * 0.38 - isz / 2, -s * 0.38 - isz / 2), Vector2(isz, isz)), false)
		if Vector2i(t["q"], t["r"]) == selected:
			var sel := _corners(c, s + 2.0)
			sel.append(sel[0])
			draw_polyline(sel, NTheme.ACCENT, 4.0, true)


func _draw_building(c: Vector2, s: float, b: Dictionary, font: Font) -> void:
	var key := NConfig.building_key(b["building_id"])
	var slug := "cantina" if key == "bar" else _kebab(key)
	var path := "res://assets/img/buildings/%s.webp" % slug
	var level: int = b["level"]
	var transit: bool = colony.in_transit(b)
	if ResourceLoader.exists(path):
		var a := s * 1.4
		var alpha := 0.55 if (level < 1 or transit) else 1.0
		draw_texture_rect(_tex(path), Rect2(c - Vector2(a / 2, a / 2 + s * 0.1), Vector2(a, a)), false, Color(1, 1, 1, alpha))
	# construction wedge, clockwise from 12 o'clock
	if level == 0 and int(b["ap_spend"]) > 0:
		var total := maxi(1, colony.levelup_threshold(b))
		var frac := clampf(float(b["ap_spend"]) / float(total), 0.0, 1.0)
		var pie := PackedVector2Array([c])
		var steps := maxi(2, int(frac * 36))
		for i in steps + 1:
			var ang := -PI / 2.0 + 2.0 * PI * frac * float(i) / float(steps)
			pie.append(c + Vector2(cos(ang), sin(ang)) * s * 0.86)
		draw_colored_polygon(pie, Color(0.96, 0.62, 0.04, 0.45))
	var abbr: String = ABBR.get(key, "?")
	var txt := abbr + (" %d" % level if level > 0 else "")
	if transit:
		txt = abbr + " →"
	var bw := s * (0.95 if level > 0 else 0.7)
	var bh := s * 0.36
	var bpos := c + Vector2(-bw / 2, s * 0.28)
	var bg := Color(0.7, 0.33, 0.04, 0.85) if transit else (Color(0.12, 0.12, 0.12, 0.72) if level > 0 else Color(0.31, 0.31, 0.31, 0.55))
	draw_rect(Rect2(bpos, Vector2(bw, bh)), bg)
	var col := Color.WHITE
	if level > 0:
		var maxsp := float(NConfig.building(b["building_id"]).get("max_status_points", 20))
		var pct := float(b["status"]) / maxsp
		col = Color("#f87171") if pct < 0.4 else (Color("#facc15") if pct < 0.7 else Color.WHITE)
	draw_string(font, bpos + Vector2(0, bh * 0.78), txt, HORIZONTAL_ALIGNMENT_CENTER, bw, int(s * 0.3), col)


static func _kebab(key: String) -> String:
	var out := ""
	for ch in key:
		out += ("-" + ch.to_lower()) if ch != ch.to_lower() else ch
	return out


func _gui_input(event: InputEvent) -> void:
	if colony == null:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		var best := Vector2i(999, 999)
		var best_d := hex_size() * 0.95
		for k in colony.tiles:
			var t: Dictionary = colony.tiles[k]
			var d := center_of(t["q"], t["r"]).distance_to(event.position)
			if d < best_d:
				best_d = d
				best = Vector2i(t["q"], t["r"])
		if best.x != 999:
			tile_tapped.emit(best.x, best.y)
