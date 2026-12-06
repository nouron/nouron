# Loads the JSON exported from the Laravel config (php godot/tools/export_config.php).
# config/*.php stays the source of truth; never edit data/*.json by hand.
class_name NConfig
extends RefCounted

static var _game: Dictionary = {}
static var _buildings: Dictionary = {}
static var _ref: Array = []
static var _lang: Dictionary = {}
static var _knowledge: Dictionary = {}
static var _ref_res: Array = []
static var _advisors: Dictionary = {}
static var _ref_ships: Array = []
static var _path_depth: Dictionary = {}
static var _characters: Dictionary = {}
static var _hotspots: Dictionary = {}
static var _ref_personell: Array = []
static var _missions: Dictionary = {}
static var _ships: Dictionary = {}


static func ensure_loaded() -> void:
	if not _game.is_empty():
		return
	_game = _read("res://data/game.json")
	_buildings = _read("res://data/buildings.json")
	_ref = _read("res://data/ref_buildings.json")
	_lang = _read("res://data/lang_de.json")
	_knowledge = _read("res://data/knowledge.json")
	_ref_res = _read("res://data/ref_researches.json")
	_advisors = _read("res://data/advisors.json")
	_ref_ships = _read("res://data/ref_ships.json")
	_path_depth = _read("res://data/path_depth.json")
	_characters = _read("res://data/characters.json")
	_hotspots = _read("res://data/cantina_hotspots.json")
	_ref_personell = _read("res://data/ref_personell.json")
	_missions = _read("res://data/missions.json")
	_ships = _read("res://data/ships.json")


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


## config/buildings.php key of a building id ("housingComplex"), "" if unknown.
static func building_key(id: int) -> String:
	ensure_loaded()
	for key in _buildings:
		if int(_buildings[key].get("id", -1)) == id:
			return key
	return ""


## All building ids of config/buildings.php, in file order.
static func building_ids() -> Array:
	ensure_loaded()
	var ids: Array = []
	for key in _buildings:
		ids.append(int(_buildings[key]["id"]))
	return ids


## German UI string from lang/de ("colony.build"), with :placeholders replaced. Falls back to the key.
static func text(path: String, params: Dictionary = {}) -> String:
	ensure_loaded()
	var cur: Variant = _lang
	for part in path.split("."):
		if cur is Dictionary and cur.has(part):
			cur = cur[part]
		else:
			return path
	if not cur is String:
		return path
	var out: String = cur
	for k in params:
		out = out.replace(":" + str(k), str(params[k]))
	return out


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


## config/advisors.php entry by key ("engineer"), {} if unknown.
static func advisor(key: String) -> Dictionary:
	ensure_loaded()
	return _advisors.get(key, {})


## config/knowledge.php entry by knowledge id ({} if unknown).
static func knowledge(id: int) -> Dictionary:
	ensure_loaded()
	for key in _knowledge:
		if int(_knowledge[key].get("id", -1)) == id:
			return _knowledge[key]
	return {}


## All knowledge ids, ascending.
static func knowledge_ids() -> Array:
	ensure_loaded()
	var ids: Array = []
	for key in _knowledge:
		ids.append(int(_knowledge[key]["id"]))
	ids.sort()
	return ids


## Seeder reference row of a knowledge (required_building_id, ...).
static func ref_research(id: int) -> Dictionary:
	ensure_loaded()
	for row in _ref_res:
		if int(row["id"]) == id:
			return row
	return {}


## config/knowledge.php key of a knowledge id ("construction"), "" if unknown.
static func knowledge_key(id: int) -> String:
	ensure_loaded()
	for key in _knowledge:
		if int(_knowledge[key].get("id", -1)) == id:
			return key
	return ""


## config/missions.php (ap_by_distance, organika costs, catalog).
static func missions() -> Dictionary:
	ensure_loaded()
	return _missions


## config/ships.php entry by key ("drone"), {} if unknown.
static func ship(key: String) -> Dictionary:
	ensure_loaded()
	return _ships.get(key, {})


## config/ships.php key of a ship id (85 -> "drone"), "" if unknown.
static func ship_key(ship_id: int) -> String:
	ensure_loaded()
	for k in _ships:
		if int(_ships[k]["id"]) == ship_id:
			return k
	return ""


## Reference rows (database/seeders/data) of the techtree entities, active ones only.
static func ref_rows(type: String) -> Array:
	ensure_loaded()
	var src: Array = {"building": _ref, "research": _ref_res, "ship": _ref_ships, "personell": _ref_personell}[type]
	return src.filter(func(r): return int(r.get("is_active", 1)) == 1)


static func knowledge_all() -> Dictionary:
	ensure_loaded()
	return _knowledge


## config/path_depth.php lookup by dotted path.
static func path_depth(path: String, default: Variant = null) -> Variant:
	ensure_loaded()
	var cur: Variant = _path_depth
	for part in path.split("."):
		if cur is Dictionary and cur.has(part):
			cur = cur[part]
		else:
			return default
	return cur


## config/characters.php.
static func characters() -> Dictionary:
	ensure_loaded()
	return _characters


static func hotspots() -> Dictionary:
	ensure_loaded()
	return _hotspots


## Raw lang node (String, Array or Dictionary) at a dotted path, null if missing.
static func lang(path: String) -> Variant:
	ensure_loaded()
	var cur: Variant = _lang
	for part in path.split("."):
		if cur is Dictionary and cur.has(part):
			cur = cur[part]
		else:
			return null
	return cur
