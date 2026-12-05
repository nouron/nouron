# Port of the Sol-1 map seeding (OnboardingService::seedStartingTiles, ColonyTileService).
extends "res://tests/test_base.gd"


func test_ring_coords_match_laravel_order() -> void:
	eq(NMapGen.ring_coords(0), [Vector2i(0, 0)])
	eq(NMapGen.ring_coords(1), [Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 1), Vector2i(-1, 0), Vector2i(0, -1), Vector2i(1, -1)])
	eq(NMapGen.ring_coords(2).size(), 12)
	eq(NMapGen.ring_coords(3).size(), 18)
	eq(NMapGen.ring_coords(2)[0], Vector2i(2, 0), "first coord of a ring starts at (ring, 0)")


func test_hex_distance() -> void:
	eq(NMapGen.distance(Vector2i(0, 0), Vector2i(1, 0)), 1)
	eq(NMapGen.distance(Vector2i(1, 0), Vector2i(-1, 1)), 2)
	eq(NMapGen.distance(Vector2i(0, 0), Vector2i(3, -3)), 3)


func test_generate_shape_and_inner_rings() -> void:
	var tiles := NMapGen.generate(7)
	eq(tiles.size(), 1 + 6 + 12 + 9, "ring0 + ring1 + ring2 + 9 ring-3 frontier tiles")
	for c in NMapGen.ring_coords(1):
		var t: Dictionary = tiles["%d,%d" % [c.x, c.y]]
		eq(t["tile_type"], "terrain_empty", "ring 1 is always empty ground")
		ok(t["is_explored"], "ring 1 starts explored")
	ok(tiles["0,0"]["is_explored"])


func test_ring2_never_regolith_or_impassable() -> void:
	for seed in 40:
		var tiles := NMapGen.generate(seed)
		for c in NMapGen.ring_coords(2):
			var tt: String = tiles["%d,%d" % [c.x, c.y]]["tile_type"]
			ok(tt == "terrain_empty" or tt == "terrain_hazard", "ring 2 type %s (seed %d)" % [tt, seed])
			ok(not tiles["%d,%d" % [c.x, c.y]]["is_explored"], "ring 2 starts in fog")


func test_two_explored_contrast_regolith_tiles_in_ring3() -> void:
	for seed in 40:
		var tiles := NMapGen.generate(seed)
		var found: Array = []
		for k in tiles:
			var t: Dictionary = tiles[k]
			if t["ring"] == 3 and t["is_explored"]:
				found.append(t)
		eq(found.size(), 2, "exactly two pre-explored ring-3 tiles (seed %d)" % seed)
		if found.size() == 2:
			var a := NMapGen.combo_tiers(found[0]["tile_type"])
			var b := NMapGen.combo_tiers(found[1]["tile_type"])
			ok(a != Vector2i.ZERO and b != Vector2i.ZERO, "both regolith")
			ok(sign(a.x - b.x) != 0 and sign(a.y - b.y) != 0 and sign(a.x - b.x) != sign(a.y - b.y), "Pareto contrast (seed %d)" % seed)


func test_regolith_tiles_carry_deposit_from_config() -> void:
	var tiles := NMapGen.generate(3)
	for k in tiles:
		var t: Dictionary = tiles[k]
		if t["tile_type"].begins_with("regolith_"):
			ok(t["resource_max"] > 0 and t["resource_amount"] == t["resource_max"], t["tile_type"])
		else:
			eq(t["resource_max"], 0)


func test_same_seed_same_map_different_seed_differs() -> void:
	eq(NMapGen.generate(5), NMapGen.generate(5))
	ok(NMapGen.generate(5) != NMapGen.generate(6))
