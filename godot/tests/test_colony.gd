# Port of the colony rules: placement, AP invest + per-Sol cap, supply/colonists, Sol end.
extends "res://tests/test_base.gd"

const CC := 25
const HARVESTER := 27
const HOUSING := 28
const BIO := 41


func _colony() -> NColony:
	return NColony.create()


func test_new_colony_start_state() -> void:
	var c := _colony()
	eq(c.tick, 1)
	eq(c.resources[3], 300, "start_regolith")
	eq(c.ap_left, 4, "game.ap.base")
	eq(c.level_of(CC), 1)
	eq(c.supply_cap(), 10, "CC flat cap")


func test_place_harvester_is_free_and_reserves_workplaces() -> void:
	var c := _colony()
	eq(c.place(HARVESTER), "")
	eq(c.resources[3], 300)
	eq(c.level_of(HARVESTER), 0)
	eq(c.workplaces()["total"], 2, "level-0 reserve")
	eq(c.workplaces()["reserved"], 2)


func test_place_charges_full_placement_cost() -> void:
	var c := _colony()
	eq(c.place(HOUSING), "")
	eq(c.resources[3], 300 - 65)


func test_place_blockers() -> void:
	var c := _colony()
	eq(c.place(999), "unknown_building")
	eq(c.place(BIO), "locked", "needs harvester lv1")
	c.place(HARVESTER)
	eq(c.place(HARVESTER), "max_instances")
	c.resources[3] = 10
	eq(c.place(HOUSING), "not_enough_resources")


func test_invest_requires_placed_building() -> void:
	var c := _colony()
	eq(c.invest(HOUSING, 1), "not_placed")


func test_invest_levels_up_after_threshold_and_respects_ap_cap() -> void:
	var c := _colony()
	c.place(HARVESTER)
	# threshold 4 AP, cap 1 AP per building and Sol
	eq(c.invest(HARVESTER, 1), "")
	eq(c.invest(HARVESTER, 1), "building_ap_cap")
	eq(c.ap_left, 3)
	for i in 3:
		c.end_sol()
		eq(c.invest(HARVESTER, 1), "", "sol %d" % (i + 2))
	eq(c.level_of(HARVESTER), 1, "4th AP completes the level")
	eq(c.building(HARVESTER, 1)["ap_spend"], 0)
	eq(c.building(HARVESTER, 1)["status"], 20.0)


func test_invest_blocked_without_ap() -> void:
	var c := _colony()
	c.place(HARVESTER)
	c.place(HOUSING)
	c.ap_left = 0
	eq(c.invest(HARVESTER, 1), "no_ap")


func test_levelup_cycle_regolith_paid_at_cycle_start_not_for_prepaid_first_level() -> void:
	var c := _colony()
	c.place(HOUSING)
	var after_place: int = c.resources[3]
	c.invest(HOUSING, 1)
	eq(c.resources[3], after_place, "0 -> 1 is prepaid on placement")
	_finish_level(c, HOUSING)
	eq(c.level_of(HOUSING), 1)
	c.end_sol()  # new Sol: the per-building AP cap is open again
	eq(c.invest(HOUSING, 1), "")
	eq(c.resources[3], after_place - 25, "1 -> 2 pays the flat 25 when the cycle starts")


func test_max_level_blocks_invest() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	eq(c.invest(HARVESTER, 1), "max_level", "harvester max_level 1")


func test_supply_cap_cc_plus_housing_levels() -> void:
	var c := _colony()
	c.place(HOUSING)
	eq(c.supply_cap(), 10, "level-0 housing adds nothing")
	_finish_level(c, HOUSING)
	eq(c.supply_cap(), 18, "10 + 1 * 8")


func test_staffing_share_and_food_need() -> void:
	var c := _colony()
	eq(c.food_need(), 0, "no workplaces, nobody to feed")
	c.place(HARVESTER)
	eq(c.food_need(), 2, "employed colonists eat 1 Organika each")
	eq(c.staffing_share(), 1.0)
	# more workplaces than the 10 colonists: 6 harvesters' worth is not possible, so force it
	c.buildings.append({"building_id": BIO, "instance_id": 1, "level": 3, "status": 20.0, "ap_spend": 0, "placed": true, "ap_cap_tick": -1, "ap_cap_spent": 0})
	eq(c.workplaces()["total"], 2 + 6)
	eq(c.staffing_share(), 1.0, "8 workplaces <= 10 colonists")


func test_end_sol_advances_tick_and_refills_ap() -> void:
	var c := _colony()
	c.place(HARVESTER)
	c.invest(HARVESTER, 1)
	eq(c.ap_left, 3)
	c.end_sol()
	eq(c.tick, 2)
	eq(c.ap_left, 4)


func test_end_sol_decay_reduces_status_and_levels_down() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	c.end_sol()
	eq(c.building(HARVESTER, 1)["status"], 20.0 - 0.8, "decay_rate 0.8")
	c.building(HARVESTER, 1)["status"] = 0.5
	c.end_sol()
	eq(c.level_of(HARVESTER), 0, "status hit 0 -> level down")
	eq(c.building(HARVESTER, 1)["status"], 20.0, "status reset to max")


func test_end_sol_harvester_produces_regolith_and_depletes_tile() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	var before: int = c.resources[3]
	c.end_sol()
	eq(c.resources[3], before + 18, "fresh_yield regolith_y1_d1")
	eq(c.tile_remaining, 240 - 18)


func test_end_sol_harvester_stops_when_tile_exhausted() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	c.tile_remaining = 0
	var before: int = c.resources[3]
	c.end_sol()
	eq(c.resources[3], before)


func test_end_sol_bio_facility_cumulative_curve() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	c.buildings.append({"building_id": BIO, "instance_id": 1, "level": 2, "status": 20.0, "ap_spend": 0, "placed": true, "ap_cap_tick": -1, "ap_cap_spent": 0})
	c.resources[5] = 0
	c.end_sol()
	# curve lv1 16 + lv2 20 = 36; consumption: employed = min(10, 2 + 4) = 6
	eq(c.resources[5], 36 - 6)


func test_end_sol_hunger_streak() -> void:
	var c := _colony()
	c.place(HARVESTER)
	_finish_level(c, HARVESTER)
	c.resources[5] = 0
	c.end_sol()
	eq(c.hunger_streak, 1)
	c.resources[5] = 50
	c.end_sol()
	eq(c.hunger_streak, 0)
	eq(c.resources[5], 48)


func test_save_roundtrip() -> void:
	var c := _colony()
	c.place(HARVESTER)
	c.place(HOUSING)
	c.invest(HARVESTER, 1)
	c.end_sol()
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.tick, c.tick)
	eq(d.resources, c.resources)
	eq(d.buildings, c.buildings)
	eq(d.tile_remaining, c.tile_remaining)


# helper: push a building through one full level-up cycle (ignoring the daily AP caps)
func _finish_level(c: NColony, id: int) -> void:
	var target := c.level_of(id) + 1
	var base: int = int(NConfig.ref_building(id)["ap_for_levelup"])
	var need: int = NBuildingCost.levelup_ap(id, target, base) - int(c.building(id, 1)["ap_spend"])
	for i in need:
		c.ap_left = 4
		c.building(id, 1)["ap_cap_tick"] = -1
		var r: String = c.invest(id, 1)
		if r != "":
			push_error("finish_level: " + r)
			return
