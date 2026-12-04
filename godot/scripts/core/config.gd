# Loads the JSON exported from the Laravel config (php godot/tools/export_config.php).
# config/*.php stays the source of truth; never edit data/*.json by hand.
class_name NConfig
extends RefCounted

static var _game: Dictionary = {}
static var _buildings: Dictionary = {}
static var _ref: Array = []


static func ensure_loaded() -> void:
	if not _game.is_empty():
		return
	_game = _read("res://data/game.json")
	_buildings = _read("res://data/buildings.json")
	_ref = _read("res://data/ref_buildings.json")


static func _read(path: String) -> Variant:
	var f := FileAccess.open(path, FileAccess.READ)
	assert(f != null, "missing config export: " + path)
	return JSON.parse_string(f.get_as_text())


## Dotted lookup in config/game.php, e.g. NConfig.game("build.ap_cap_per_sol.base", 0).
static func game(path: String, default: Variant = null) -> Variant:
	ensure_loaded()
	var cur: Variant = _game
	for part in path.split("."):
		if cur is Dictionary and cur.has(part):
			cur = cur[part]
		else:
			return default
	return cur


## config/buildings.php entry by building id ({} if unknown).
static func building(id: int) -> Dictionary:
	ensure_loaded()
	for key in _buildings:
		if int(_buildings[key].get("id", -1)) == id:
			return _buildings[key]
	return {}


## Seeder reference row (ap_for_levelup, required_building_id, is_instanced, ...).
static func ref_building(id: int) -> Dictionary:
	ensure_loaded()
	for row in _ref:
		if int(row["id"]) == id:
			return row
	return {}


## Sums the marginal curve yields 1..level (GameTick::cumulativeCurveYield).
static func cumulative(curve: Dictionary, level: int) -> int:
	var top := 0
	for k in curve:
		top = maxi(top, int(k))
	var total := 0
	for i in range(1, mini(level, top) + 1):
		total += int(curve.get(str(i), 0))
	return total
