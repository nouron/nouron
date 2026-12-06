# Finds: placement at map seed, deep scan, self-salvage, salvage flights.
extends "res://tests/test_base.gd"


func _colony(hangar: int = 0) -> NColony:
	var c := NColony.create(21)
	c.run_status = "off"
	c.ap_left = 4
	c.tick = 5
	c.resources[NColony.ORGANIKA] = 50
	if hangar > 0:
		c.buildings.append(NColony._new_row(44, 1, hangar, 0, 2))
		NHangar.ensure_gift_drone(c)
	return c


func _find(c: NColony, type: String, scanned: bool = false) -> Dictionary:
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if t["ring"] == 2 and t["tile_type"] == "terrain_empty" and t.get("event_type", "") == "":
			t["event_type"] = type
			t["is_deep_scanned"] = scanned
			t["is_explored"] = true
			return t
	return {}


func test_start_pool_is_placed_on_empty_outer_tiles() -> void:
	for seed_value in 8:
		var c := NColony.create(seed_value)
		var counts := {}
		for k in c.tiles:
			var t: Dictionary = c.tiles[k]
			var e: String = t.get("event_type", "")
			if e != "":
				counts[e] = int(counts.get(e, 0)) + 1
				ok(t["tile_type"] == "terrain_empty" and (t["ring"] == 2 or t["ring"] == 3), "only empty ring 2/3 tiles")
		var total := 0
		for v in counts.values():
			total += v
		ok(total <= 7 and total >= 1, "pool of 7 (fewer if tiles are short): %d" % total)
		ok(int(counts.get("find_small", 0)) <= 3 and int(counts.get("find_large", 0)) <= 1)


func test_deep_scan_rules_and_cost() -> void:
	var c := _colony()
	var t := _find(c, "find_small")
	t["is_explored"] = false
	eq(c.deep_scan(t["q"], t["r"]), "not_explored")
	t["is_explored"] = true
	eq(c.deep_scan(0, 0), "no_signal")
	c.ap_left = 0
	eq(c.deep_scan(t["q"], t["r"]), "no_ap")
	c.ap_left = 3
	eq(c.deep_scan(t["q"], t["r"]), "")
	eq([c.ap_left, t["is_deep_scanned"]], [2, true])
	eq(c.deep_scan(t["q"], t["r"]), "already_scanned")


func test_first_scan_of_a_sol_is_free_with_uplink_level_two() -> void:
	var c := _colony()
	c.buildings.append(NColony._new_row(54, 1, 2, 0, 3))
	var a := _find(c, "find_small")
	var b := _find(c, "find_small")
	eq(c.scan_cost(), 0)
	c.deep_scan(a["q"], a["r"])
	eq(c.ap_left, 4)
	eq(c.scan_cost(), 1)
	c.deep_scan(b["q"], b["r"])
	eq(c.ap_left, 3)


func test_self_salvage_without_hangar() -> void:
	var c := _colony()
	var t := _find(c, "find_medium")
	eq(c.salvage_find(t["q"], t["r"]), "not_scanned")
	t["is_deep_scanned"] = true
	var rg: int = c.resources[NColony.REGOLITH]
	eq(c.salvage_find(t["q"], t["r"]), "")
	eq([c.resources[NColony.REGOLITH], c.ap_left, t.get("event_type", "")], [rg + 10, 2, ""])
	eq(c.salvage_find(t["q"], t["r"]), "not_scanned")


func test_false_alarm_and_hangar_block_self_salvage() -> void:
	var c := _colony()
	var f := _find(c, "find_false", true)
	eq(c.salvage_find(f["q"], f["r"]), "find_false")
	var h := _colony(1)
	var t := _find(h, "find_small", true)
	eq(h.salvage_find(t["q"], t["r"]), "salvage_by_flight")


func test_find_blocks_building_unless_scanned_false_alarm() -> void:
	var c := _colony()
	var t := _find(c, "find_small", true)
	t["is_colony_zone"] = true
	eq(c.place_blocker(31, t["q"], t["r"]), "tile_has_find")
	t["event_type"] = "find_false"
	ok(c.place_blocker(31, t["q"], t["r"]) != "tile_has_find")


func test_salvage_flight_pays_regolith_and_frees_the_tile() -> void:
	var c := _colony(1)
	var t := _find(c, "find_small", true)
	c.ap_left = 4
	var target := {"q": t["q"], "r": t["r"]}
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", target, "normal"), "")
	var dist := 1 if t["ring"] == 2 else 2
	eq(c.ap_left, 3)
	eq(c.resources[NColony.ORGANIKA], 50 - dist)
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", target, "normal"), "ship_not_docked")
	eq(c.salvage_find(t["q"], t["r"]), "find_in_flight")
	var rg: int = c.resources[NColony.REGOLITH]
	for s in range(6, 6 + 2 * dist):
		NHangar.process_missions(c, s)
	eq(c.missions[0]["succeeded"], true)
	eq([c.resources[NColony.REGOLITH], t.get("event_type", "")], [rg + 4, ""])


func test_flight_checks() -> void:
	var c := _colony(1)
	var t := _find(c, "find_small", false)
	var target := {"q": t["q"], "r": t["r"]}
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", target, "normal"), "find_not_scanned")
	t["is_deep_scanned"] = true
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", {"q": 0, "r": 0}, "normal"), "invalid_target")
	t["event_type"] = "find_large"
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", target, "normal"), "find_too_large")
	t["event_type"] = "find_false"
	eq(NHangar.dispatch(c, 0, "mission_find_salvage", target, "normal"), "invalid_target")


func test_flight_without_tile_is_a_failure() -> void:
	var c := _colony(1)
	var t := _find(c, "find_small", true)
	NHangar.dispatch(c, 0, "mission_find_salvage", {"q": t["q"], "r": t["r"]}, "normal")
	t["event_type"] = ""
	for s in range(6, 12):
		NHangar.process_missions(c, s)
	eq(c.missions[0]["succeeded"], false)
	eq(c.ships[0]["state"], "docked")
