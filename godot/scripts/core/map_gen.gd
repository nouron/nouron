# Port of the Sol-1 map seeding: OnboardingService::seedStartingTiles() and
# ColonyTileService::{randomizeOuterRingRows, resolveTileType, pickH2Pair, ringCoords}.
# Same rules and distributions as Laravel; the random stream is Godot's (a given seed does not
# reproduce the PHP map — only the same seed reproduces the same map here).
class_name NMapGen
extends RefCounted

const RING3_FRONTIER_COUNT := 9
const COMBOS := [
	"regolith_y1_d1", "regolith_y1_d2", "regolith_y1_d3",
	"regolith_y2_d1", "regolith_y2_d2", "regolith_y2_d3",
	"regolith_y3_d1", "regolith_y3_d2",
]


static func key(q: int, r: int) -> String:
	return "%d,%d" % [q, r]


## ColonyTileService::ringCoords — same walk order, so zone assignment matches.
static func ring_coords(ring: int) -> Array:
	if ring == 0:
		return [Vector2i(0, 0)]
	var coords: Array = []
	var dirs := [Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 1), Vector2i(-1, 0), Vector2i(0, -1), Vector2i(1, -1)]
	var cur := Vector2i(ring, 0)
	for side in 6:
		for step in ring:
			coords.append(cur)
			cur += dirs[(side + 2) % 6]
	return coords


static func distance(a: Vector2i, b: Vector2i) -> int:
	var dq := a.x - b.x
	var dr := a.y - b.y
	return maxi(maxi(absi(dq), absi(dr)), absi(dq + dr))


## [yield tier, deposit tier] of "regolith_y{n}_d{n}", Vector2i.ZERO for anything else.
static func combo_tiers(tile_type: String) -> Vector2i:
	if not tile_type.begins_with("regolith_y"):
		return Vector2i.ZERO
	return Vector2i(int(tile_type.substr(10, 1)), int(tile_type.substr(13, 1)))


static func _resource_max(tile_type: String) -> int:
	return int(NConfig.game("harvester.resource_max." + tile_type, 0))


static func _tile(q: int, r: int, ring: int, tile_type: String, explored: bool) -> Dictionary:
	var rmax := _resource_max(tile_type)
	return {
		"q": q, "r": r, "ring": ring, "tile_type": tile_type, "is_explored": explored,
		"is_colony_zone": false, "resource_amount": rmax, "resource_max": rmax,
	}


## ColonyTileService::resolveTileType for ring >= 2.
static func resolve_type(ring: int, roll: int, combo_roll: int) -> String:
	if ring <= 1:
		return "terrain_empty"
	if ring == 2:
		return "terrain_hazard" if roll < 10 else "terrain_empty"
	if roll < 5:
		return "terrain_impassable"
	if roll < 15:
		return "terrain_hazard"
	if roll < 65:
		return COMBOS[clampi(combo_roll, 0, 99) * COMBOS.size() / 100]
	return "terrain_empty"


static func _is_contrast(a: String, b: String) -> bool:
	var ta := combo_tiers(a)
	var tb := combo_tiers(b)
	var yc := signi(ta.x - tb.x)
	var dc := signi(ta.y - tb.y)
	return yc != 0 and dc != 0 and yc != dc


static func generate(seed_value: int) -> Dictionary:
	NConfig.ensure_loaded()
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	var tiles := {}
	# Ring 0 + 1: fixed every run, explored, no hazards.
	for ring in 2:
		for c in ring_coords(ring):
			tiles[key(c.x, c.y)] = _tile(c.x, c.y, ring, "terrain_empty", true)
	# Ring 2: seeded, fogged, never regolith.
	for c in ring_coords(2):
		var roll := rng.randi_range(0, 99)
		var combo_roll := rng.randi_range(0, 99)  # drawn and discarded, keeps the order of draws stable
		tiles[key(c.x, c.y)] = _tile(c.x, c.y, 2, resolve_type(2, roll, combo_roll), false)
	# Ring 3: 9 of the 18 coordinates exist (seeded Fisher-Yates).
	var coords := ring_coords(3)
	for i in range(coords.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = coords[i]
		coords[i] = coords[j]
		coords[j] = tmp
	coords = coords.slice(0, RING3_FRONTIER_COUNT)
	var rows: Array = []
	for c in coords:
		var roll := rng.randi_range(0, 99)
		var combo_roll := rng.randi_range(0, 99)
		rows.append({"c": c, "type": resolve_type(3, roll, combo_roll)})
	# Two distinct frontier tiles are overwritten with a contrasting regolith pair and pre-explored.
	var idx1 := rng.randi_range(0, rows.size() - 1)
	var idx2 := rng.randi_range(0, rows.size() - 2)
	if idx2 >= idx1:
		idx2 += 1
	var a := ""
	var b := ""
	while true:
		a = COMBOS[rng.randi_range(0, COMBOS.size() - 1)]
		b = COMBOS[rng.randi_range(0, COMBOS.size() - 1)]
		if a != b and _is_contrast(a, b):
			break
	rows[idx1]["type"] = a
	rows[idx2]["type"] = b
	for i in rows.size():
		var c: Vector2i = rows[i]["c"]
		tiles[key(c.x, c.y)] = _tile(c.x, c.y, 3, rows[i]["type"], i == idx1 or i == idx2)
	_assign_finds(tiles, rng)
	return tiles


## FindPoolService::assign — the start pool lands on empty ring 2/3 tiles, at least one on ring 3.
static func _assign_finds(tiles: Dictionary, rng: RandomNumberGenerator) -> void:
	var types: Array = []
	var pool: Dictionary = NConfig.game("finds.start_pool", {})
	for type in ["find_large", "find_medium", "find_small", "find_false"]:
		for i in int(pool.get(type, 0)):
			types.append(type)
	var cand: Array = []
	for k in tiles:
		var t: Dictionary = tiles[k]
		if t["tile_type"] == "terrain_empty" and (t["ring"] == 2 or t["ring"] == 3):
			cand.append(k)
	cand.sort()
	for i in range(cand.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = cand[i]
		cand[i] = cand[j]
		cand[j] = tmp
	for pos in cand.size():
		if tiles[cand[pos]]["ring"] == 3:
			var k = cand[pos]
			cand.remove_at(pos)
			cand.push_front(k)
			break
	for i in mini(types.size(), cand.size()):
		tiles[cand[i]]["event_type"] = types[i]
		tiles[cand[i]]["is_deep_scanned"] = false
