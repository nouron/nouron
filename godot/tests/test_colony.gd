# Port of the colony rules: placement on hex tiles, explore, harvester move, AP invest + per-Sol
# cap, supply/colonists, Sol end. Mirrors ColonyController::placeBuilding, ColonyTileService,
# BuildingService::invest, GameTick.
extends "res://tests/test_base.gd"

const CC := 25
const HARVESTER := 27
const HOUSING := 28
const BIO := 41


func _colony() -> NColony:
	var c := NColony.create(11)
	c.run_status = "off"
	for k in c.tiles:  # finds are tested in test_finds.gd; keep them off the tiles these tests use
		c.tiles[k].erase("event_type")
		c.tiles[k].erase("is_deep_scanned")
	return c


# a free colony-zone tile next to the CC (ring 1, not (1,0)/(0,1) which hold the start buildings)
const FREE := Vector2i(-1, 1)


func _explored_regolith(c: NColony) -> Vector2i:
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if t["tile_type"].begins_with("regolith_") and t["is_explored"]:
			return Vector2i(t["q"], t["r"])
	return Vector2i(99, 99)


func test_start_state_matches_onboarding_seed() -> void:
	var c := _colony()
	eq(c.tick, 0, "run starts at current_tick 0")
	eq(c.resources[3], 300, "start_regolith")
	eq(c.resources[5], 10, "organika start 10")
	eq(c.ap_left, 4, "game.ap.base")
	eq(c.level_of(CC), 1)
	eq(c.level_of(HARVESTER), 1)
	eq(c.level_of(HOUSING), 1)
	eq(c.building(CC, 1)["status"], 16.0, "start buildings at 16/20")
	eq(c.building(HARVESTER, 1)["tile_x"], 1)
	eq(c.building(HOUSING, 1)["tile_y"], 1)
	eq(c.supply_cap(), 18, "CC 10 + housing lv1 * 8")


func test_colony_zone_cc_level_1_is_ring_1() -> void:
	var c := _colony()
	var zone := 0
	for k in c.tiles:
		if c.tiles[k]["is_colony_zone"]:
			zone += 1
	eq(zone, 1 + 6, "CC tile + 6 (colony_zone_expansion[0])")
	ok(c.tile(0, 0)["is_colony_zone"])
	ok(c.tile(1, 0)["is_colony_zone"])
	ok(not c.tile(2, 0)["is_colony_zone"])


func test_colony_zone_grows_with_cc_level_and_skips_impassable_regolith() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2
	c.assign_zone()
	var zone := 0
	for k in c.tiles:
		if c.tiles[k]["is_colony_zone"]:
			zone += 1
	eq(zone, 1 + 6 + 3, "expansion 6 + 3 at CC level 2")
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if t["is_colony_zone"]:
			ok(t["tile_type"] != "terrain_impassable" and not t["tile_type"].begins_with("regolith_"))


func test_place_costs_one_ap_prepays_and_invests_first_ap() -> void:
	var c := _colony()
	eq(c.place(HOUSING, FREE.x, FREE.y), "")
	eq(c.ap_left, 3, "placement costs 1 AP")
	eq(c.resources[3], 300 - 65, "erect + first level regolith")
	var row := c.building(HOUSING, 2)
	eq(row["level"], 0)
	eq(row["ap_spend"], 1, "placement counts as the first invested AP")
	eq(row["tile_x"], FREE.x)
	ok(c.building_at(FREE.x, FREE.y) != {}, "tile is occupied")


func test_place_reveals_fogged_colony_zone_tile() -> void:
	var c := _colony()
	c.tile(FREE.x, FREE.y)["is_explored"] = false
	c.place(HOUSING, FREE.x, FREE.y)
	ok(c.tile(FREE.x, FREE.y)["is_explored"], "settle -> see")


func test_place_blockers() -> void:
	var c := _colony()
	eq(c.place(999, FREE.x, FREE.y), "unknown_building")
	eq(c.place(HOUSING, 50, 50), "tile_not_found")
	eq(c.place(HOUSING, 2, 0), "tile_outside_colony")
	eq(c.place(HOUSING, 1, 0), "tile_occupied", "harvester stands there")
	eq(c.place(HOUSING, 0, 0), "tile_occupied", "CC centre")
	eq(c.place(BIO, FREE.x, FREE.y), "", "bio needs harvester lv1 — it stands")
	eq(c.place(HARVESTER, -1, 0), "max_instances")
	c.tile(0, -1)["tile_type"] = "terrain_impassable"
	eq(c.place(HOUSING, 0, -1), "tile_not_buildable")
	c.resources[3] = 10
	eq(c.place(HOUSING, 1, -1), "not_enough_resources")
	c.resources[3] = 300
	c.ap_left = 0
	eq(c.place(HOUSING, 1, -1), "no_ap")


func test_place_supply_gate() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2  # unlocks hangar (needs CC 2)
	c.building(HOUSING, 1)["level"] = 0  # cap falls to 10
	c.buildings.append({"building_id": 31, "instance_id": 1, "level": 1, "status": 20.0, "ap_spend": 0, "placed": true, "tile_x": 5, "tile_y": 5, "pending_until_tick": -1, "ap_cap_tick": -1, "ap_cap_spent": 0})
	# used: harvester 2 + lab 6 = 8 of 10 -> 2 free
	eq(c.place(BIO, FREE.x, FREE.y), "", "supply_cost 2 fits exactly")
	c.building(CC, 1)["level"] = 3  # second path building
	eq(c.place(44, 1, -1), "supply_limit", "hangar needs 6, 0 free (the new site reserves its workplaces)")


func test_explore_cost_per_ring_and_blockers() -> void:
	var c := _colony()
	eq(c.explore(2, 0), "")
	eq(c.ap_left, 3, "ring 2 costs 1 AP")
	ok(c.tile(2, 0)["is_explored"])
	eq(c.explore(2, 0), "already_explored")
	eq(c.explore(99, 99), "tile_not_found")
	var ring3: Vector2i = Vector2i.ZERO
	for k in c.tiles:
		if c.tiles[k]["ring"] == 3 and not c.tiles[k]["is_explored"]:
			ring3 = Vector2i(c.tiles[k]["q"], c.tiles[k]["r"])
			break
	c.ap_left = 1
	eq(c.explore(ring3.x, ring3.y), "no_ap", "ring 3 costs 2 AP")
	c.ap_left = 2
	eq(c.explore(ring3.x, ring3.y), "")
	eq(c.ap_left, 0)


func test_move_harvester_cost_blockers_and_transit() -> void:
	var c := _colony()
	var target := _explored_regolith(c)
	ok(target != Vector2i(99, 99), "map seeds two explored regolith tiles")
	eq(c.move_harvester(0, 0), "tile_occupied", "CC centre")
	eq(c.move_harvester(2, 0), "not_explored")
	eq(c.move_harvester(0, 1), "harvester_needs_regolith")
	eq(c.move_harvester(-1, 0), "harvester_needs_regolith")
	var dist := NMapGen.distance(Vector2i(1, 0), target)
	c.ap_left = dist - 1
	eq(c.move_harvester(target.x, target.y), "no_ap")
	c.ap_left = 4
	eq(c.move_harvester(target.x, target.y), "")
	eq(c.ap_left, 4 - maxi(1, dist), "relocate_ap_per_hex * distance")
	eq(c.building(HARVESTER, 1)["tile_x"], target.x)
	eq(c.building(HARVESTER, 1)["pending_until_tick"], c.tick)
	eq(c.move_harvester(target.x, target.y), "harvester_in_transit")


func test_harvester_on_plain_ground_produces_nothing() -> void:
	var c := _colony()
	var before: int = c.resources[3]
	c.end_sol()
	eq(c.resources[3], before, "start harvester stands on terrain_empty")


func test_harvester_transit_sol_then_yield_and_depletion() -> void:
	var c := _colony()
	var target := _explored_regolith(c)
	c.ap_left = 10
	c.move_harvester(target.x, target.y)
	var tile := c.tile(target.x, target.y)
	var fresh: int = int(NConfig.game("harvester.fresh_yield." + tile["tile_type"], 0))
	var before: int = c.resources[3]
	c.end_sol()
	eq(c.resources[3], before, "relocation Sol: no production")
	c.end_sol()
	eq(c.resources[3], before + fresh, "next Sol produces the tile's fresh yield")
	eq(tile["resource_amount"], tile["resource_max"] - fresh)


func test_harvester_stops_when_tile_exhausted() -> void:
	var c := _colony()
	var target := _explored_regolith(c)
	c.ap_left = 10
	c.move_harvester(target.x, target.y)
	c.end_sol()
	c.tile(target.x, target.y)["resource_amount"] = 0
	var before: int = c.resources[3]
	c.end_sol()
	eq(c.resources[3], before)


func test_invest_requires_placed_and_levels_up_with_cap() -> void:
	var c := _colony()
	eq(c.invest(BIO, 1), "not_placed")
	c.place(BIO, FREE.x, FREE.y)  # ap_spend 1 of 4
	eq(c.invest(BIO, 1), "", "first invest of the Sol is allowed (placement is not capped)")
	eq(c.invest(BIO, 1), "building_ap_cap", "cap 1 per building and Sol")
	for i in 2:
		c.end_sol()
		eq(c.invest(BIO, 1), "")
	eq(c.level_of(BIO), 1, "1 + 3 invested AP completes lv1")
	eq(c.building(BIO, 1)["ap_spend"], 0)
	eq(c.building(BIO, 1)["status"], 20.0)


func test_invest_blocked_without_ap() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2  # building level 2 needs CC 2
	c.ap_left = 0
	eq(c.invest(HOUSING, 1), "no_ap")


func test_levelup_cycle_regolith_paid_at_cycle_start() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2  # building level 2 needs CC 2
	var before: int = c.resources[3]
	eq(c.invest(HOUSING, 1), "", "lv1 -> lv2")
	eq(c.resources[3], before - 25, "flat 25 when the cycle starts")
	c.end_sol()
	var mid: int = c.resources[3]
	c.invest(HOUSING, 1)
	eq(c.resources[3], mid, "no second payment while the cycle runs")


func test_max_level_blocks_invest() -> void:
	var c := _colony()
	eq(c.invest(HARVESTER, 1), "max_level", "harvester max_level 1")


func test_supply_cap_and_staffing() -> void:
	var c := _colony()
	eq(c.supply_cap(), 18)
	eq(c.staffing_share(), 1.0)
	eq(c.food_need(), 2, "2 employed colonists eat 1 Organika each")
	c.building(HOUSING, 1)["level"] = 0
	eq(c.supply_cap(), 10)


func test_end_sol_advances_tick_and_refills_ap() -> void:
	var c := _colony()
	c.ap_left = 1
	c.end_sol()
	eq(c.tick, 1)
	eq(c.ap_left, 4)


func test_decay_floors_at_level_1() -> void:
	var c := _colony()
	c.end_sol()
	eq(c.building(HARVESTER, 1)["status"], 16.0 - 0.8, "decay_rate 0.8")
	c.building(HARVESTER, 1)["status"] = 0.5
	c.end_sol()
	eq(c.level_of(HARVESTER), 1, "a placed building never drops below level 1")
	eq(c.building(HARVESTER, 1)["status"], 20.0, "status reset to max")
	c.building(HOUSING, 1)["level"] = 2
	c.building(HOUSING, 1)["status"] = 0.1
	c.end_sol()
	eq(c.level_of(HOUSING), 1)


func test_bio_facility_cumulative_curve_and_food() -> void:
	var c := _colony()
	c.buildings.append({"building_id": BIO, "instance_id": 1, "level": 2, "status": 20.0, "ap_spend": 0, "placed": true, "tile_x": -1, "tile_y": 1, "pending_until_tick": -1, "ap_cap_tick": -1, "ap_cap_spent": 0})
	c.resources[5] = 0
	c.end_sol()
	# curve lv1 16 + lv2 20 = 36; employed = min(18, harvester 2 + bio 2*2) = 6
	eq(c.resources[5], 36 - 6)


func test_hunger_streak() -> void:
	var c := _colony()
	c.resources[5] = 0
	c.end_sol()
	eq(c.hunger_streak, 1)
	c.resources[5] = 50
	c.end_sol()
	eq(c.hunger_streak, 0)
	eq(c.resources[5], 48)


func test_save_roundtrip() -> void:
	var c := _colony()
	c.place(HOUSING, FREE.x, FREE.y)
	c.explore(2, 0)
	c.end_sol()
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.tick, c.tick)
	eq(d.resources, c.resources)
	eq(d.buildings, c.buildings)
	eq(d.tiles, c.tiles)
	eq(d.hunger_streak, c.hunger_streak)


# ── Reparatur (ColonyController::repairBuilding / repairStep) ─────────────────

func test_repair_restores_sp_per_click_for_one_ap_and_regolith() -> void:
	var c := _colony()
	eq(c.repair(HOUSING, 1), "")
	eq(c.building(HOUSING, 1)["status"], 19.0, "16 + sp_per_click 3")
	eq(c.ap_left, 3, "1 AP per click")
	eq(c.resources[3], 300 - 3, "1 Regolith per restored point")


func test_repair_is_capped_at_max_and_pays_only_restored_points() -> void:
	var c := _colony()
	c.building(HOUSING, 1)["status"] = 19.5
	eq(c.repair(HOUSING, 1), "")
	eq(c.building(HOUSING, 1)["status"], 20.0)
	eq(c.resources[3], 300 - 1, "missing 0.5 -> ceil -> 1 Regolith")
	eq(c.repair(HOUSING, 1), "repair_full")


func test_repair_of_cc_and_harvester_costs_no_regolith() -> void:
	var c := _colony()
	eq(c.repair(CC, 1), "")
	eq(c.repair(HARVESTER, 1), "")
	eq(c.resources[3], 300)
	eq(c.ap_left, 2)


func test_repair_step_preview() -> void:
	var c := _colony()
	eq(c.repair_step(HOUSING, 16.0), {"sp": 3.0, "rg": 3})
	eq(c.repair_step(HOUSING, 19.0), {"sp": 1.0, "rg": 1})
	eq(c.repair_step(CC, 10.0), {"sp": 3.0, "rg": 0})


func test_repair_blockers() -> void:
	var c := _colony()
	eq(c.repair(BIO, 1), "building_not_found")
	c.place(BIO, FREE.x, FREE.y)
	eq(c.repair(BIO, 1), "repair_under_construction", "level 0 site")
	c.resources[3] = 2
	eq(c.repair(HOUSING, 1), "repair_no_regolith")
	c.resources[3] = 300
	c.ap_left = 0
	eq(c.repair(HOUSING, 1), "no_ap")


func test_repair_is_not_subject_to_the_per_building_ap_cap() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2  # building level 2 needs CC 2
	c.ap_left = 4
	eq(c.repair(HOUSING, 1), "")
	eq(c.repair(HOUSING, 1), "")
	eq(c.invest(HOUSING, 1), "", "invest cap is untouched by repair")


# ── Rückbau (BuildingService::leveldown) ──────────────────────────────────────

func test_leveldown_drops_one_level_resets_status_and_ap_without_cost() -> void:
	var c := _colony()
	c.building(HOUSING, 1)["level"] = 2
	c.building(HOUSING, 1)["ap_spend"] = 2
	var regolith: int = c.resources[3]
	eq(c.supply_cap(), 10 + 2 * 8)
	eq(c.leveldown(HOUSING, 1), "")
	eq(c.level_of(HOUSING), 1)
	eq(c.building(HOUSING, 1)["status"], 20.0)
	eq(c.building(HOUSING, 1)["ap_spend"], 0, "invested AP are forfeited")
	eq(c.resources[3], regolith, "no refund")
	eq(c.ap_left, 4, "Rückbau costs no AP")
	eq(c.supply_cap(), 18, "housing loss cuts the colonists at once")


func test_leveldown_to_zero_releases_tile_and_removes_instanced_row() -> void:
	var c := _colony()
	eq(c.leveldown(HOUSING, 1), "")
	ok(c.building(HOUSING, 1).is_empty(), "instanced building is gone")
	ok(c.building_at(0, 1).is_empty(), "tile is free again")
	eq(c.place(HOUSING, 0, 1), "", "a rebuild is a fresh placement at full cost")
	eq(c.resources[3], 300 - 65)


func test_leveldown_to_zero_keeps_unplaced_row_of_single_buildings_and_replace_reuses_it() -> void:
	var c := _colony()
	c.place(BIO, FREE.x, FREE.y)
	c.building(BIO, 1)["level"] = 1
	eq(c.leveldown(BIO, 1), "")
	var row := c.building(BIO, 1)
	ok(not row.is_empty() and not row["placed"], "row stays, tile released")
	eq(c.workplaces()["total"], 2, "no longer reserves workplaces")
	c.ap_left = 4
	eq(c.place(BIO, -1, 0), "")
	eq(c.instances_of(BIO).size(), 1, "re-placement reuses the row")
	eq(c.building(BIO, 1)["tile_x"], -1)
	eq(c.building(BIO, 1)["ap_spend"], 1)


func test_cancel_construction_site() -> void:
	var c := _colony()
	c.place(HOUSING, FREE.x, FREE.y)
	var regolith: int = c.resources[3]
	eq(c.leveldown(HOUSING, 2), "", "level 0 site may be cancelled")
	ok(c.building(HOUSING, 2).is_empty())
	ok(c.building_at(FREE.x, FREE.y).is_empty())
	eq(c.resources[3], regolith, "erect cost is lost")


func test_leveldown_blockers() -> void:
	var c := _colony()
	eq(c.leveldown(HOUSING, 9), "instance_not_found")
	eq(c.leveldown(CC, 1), "min_level", "CC never below level 1")
	c.leveldown(BIO, 1)
	c.place(BIO, FREE.x, FREE.y)
	c.leveldown(BIO, 1)
	eq(c.leveldown(BIO, 1), "not_placed", "unplaced row has nothing to remove")


func test_leveldown_cc_shrinks_colony_zone() -> void:
	var c := _colony()
	c.building(CC, 1)["level"] = 2
	c.assign_zone()
	c.leveldown(CC, 1)
	var zone := 0
	for k in c.tiles:
		if c.tiles[k]["is_colony_zone"]:
			zone += 1
	eq(zone, 7, "back to CC + ring 1")


func test_leveldown_harvester_clears_tile_and_transit_then_can_be_placed_on_regolith() -> void:
	var c := _colony()
	c.leveldown(HARVESTER, 1)
	ok(not c.building(HARVESTER, 1)["placed"])
	eq(c.workplaces()["total"], 0)
	var target := _explored_regolith(c)
	eq(c.place(HARVESTER, 1, 0), "harvester_needs_regolith")
	eq(c.place(HARVESTER, 2, 0), "not_explored")
	eq(c.place(HARVESTER, target.x, target.y), "")
	eq(c.ap_left, 3, "placement costs 1 AP")
	eq(c.resources[3], 300, "harvester is placed free of charge")
	eq(c.building(HARVESTER, 1)["tile_x"], target.x)
	eq(c.building(HARVESTER, 1)["level"], 0)


func test_leveldown_preview_reports_consequences_without_changing_state() -> void:
	var c := _colony()
	c.place(BIO, FREE.x, FREE.y)  # reserves 2 workplaces: employed 4
	var before := c.to_dict().duplicate(true)
	var p := c.leveldown_preview(HOUSING, 1)
	eq(p["current_level"], 1)
	eq(p["new_level"], 0)
	eq(p["colonists_lost"], 8)
	ok(p["tile_released"])
	eq(p["unfilled_after"], 0)
	eq(c.to_dict(), before, "state untouched")
	var q := c.leveldown_preview(BIO, 1)
	ok(q["construction_cancelled"])
	eq(q["ap_forfeited"], 1)
	eq(q["freed_workplaces"], 2)
	eq(c.leveldown_preview(CC, 1), {}, "blocked -> empty")


func _rich_cc2() -> NColony:
	var c := _colony()
	c.building(CC, 1)["level"] = 2
	c.assign_zone()
	c.resources[3] = 5000
	c.resources[4] = 5000
	c.ap_left = 40
	c.buildings.append(NColony._new_row(HOUSING, 2, 6, 3, 3))  # plenty of colonists
	return c


func test_path_buildings_need_the_agrardom_first() -> void:
	var c := _rich_cc2()
	eq(c.place_blocker(31, -1, 1), "agrardom_required")
	c.buildings.append(NColony._new_row(BIO, 1, 1, -1, 0))
	eq(c.place_blocker(31, -1, 1), "")


func test_command_center_level_2_needs_the_agrardom() -> void:
	var c := _colony()
	eq(c.invest(CC, 1), "agrardom_required")
	c.buildings.append(NColony._new_row(BIO, 1, 0, -1, 0))  # placed counts, finished or not
	eq(c.invest(CC, 1), "")


func test_each_further_path_building_waits_for_the_next_cc_level() -> void:
	var c := _rich_cc2()
	c.buildings.append(NColony._new_row(BIO, 1, 1, -1, 0))
	c.buildings.append(NColony._new_row(31, 1, 1, 0, -1))
	eq(c.place_blocker(52, -1, 1), "path_building_gate")
	eq(c.path_gate_level(), 3)
	c.building(CC, 1)["level"] = 3
	eq(c.place_blocker(52, -1, 1), "")


func test_next_cc_level_names_its_tiles() -> void:
	var c := _colony()
	var soon: Dictionary = c.next_zone_keys()
	eq(soon.size(), int(NConfig.game("colony_zone_expansion")[1]))
	ok(soon.keys().all(func(k): return not c.tiles[k]["is_colony_zone"]))
	c.building(CC, 1)["level"] = 2
	c.assign_zone()
	ok(soon.keys().all(func(k): return c.tiles[k]["is_colony_zone"]), "exactly those are claimed")


func test_harvester_deposit_lasts_a_number_of_sols() -> void:
	var c := _colony()
	eq(c.harvester_sols_remaining(), -1, "not on regolith")
	var t := c.tile(1, 0)
	t["tile_type"] = "regolith_y2_d2"
	t["resource_amount"] = 100
	var rate := int(NConfig.game("harvester.fresh_yield.regolith_y2_d2"))
	eq(c.harvester_sols_remaining(), ceili(100.0 / rate))


func test_building_level_needs_the_same_command_center_level() -> void:
	var c := _rich_cc2()
	c.buildings.append(NColony._new_row(BIO, 1, 2, -1, 0))
	eq(c.invest(BIO, 1), "building_cc_gate", "level 3 needs CC 3")
	c.building(CC, 1)["level"] = 3
	eq(c.invest(BIO, 1), "")


func test_level_up_needs_free_colonists() -> void:
	var c := _rich_cc2()
	c.buildings.append(NColony._new_row(31, 1, 1, -1, 1))  # lab, workplaces
	c.buildings = c.buildings.filter(func(b): return not (b["building_id"] == HOUSING and b["instance_id"] == 2))
	c.building(HOUSING, 1)["level"] = 0  # cap falls to the CC's 10
	ok(c.free_supply() < int(NConfig.building(31)["supply_cost"]), str(c.free_supply()))
	eq(c.invest(31, 1), "supply_limit")
	eq(c.invest(HOUSING, 1), "", "housing leads out of the shortage")
