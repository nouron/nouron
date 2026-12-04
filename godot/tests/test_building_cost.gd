# Port of BuildingCostService expectations (config/buildings.php + config/game.php).
extends "res://tests/test_base.gd"

const CC := 25
const HARVESTER := 27
const HOUSING := 28
const BIO := 41


func test_erect_cost_comes_from_config() -> void:
	eq(NBuildingCost.erect_cost(HOUSING), {3: 40}, "housing")
	eq(NBuildingCost.erect_cost(BIO), {3: 70}, "bioFacility")
	eq(NBuildingCost.erect_cost(CC), {}, "CC has none")
	eq(NBuildingCost.erect_cost(HARVESTER), {}, "harvester has none")


func test_levelup_regolith_cc_scales_with_target_level() -> void:
	eq(NBuildingCost.levelup_regolith(CC, 2), 60)
	eq(NBuildingCost.levelup_regolith(CC, 3), 90)


func test_levelup_regolith_harvester_free_others_flat() -> void:
	eq(NBuildingCost.levelup_regolith(HARVESTER, 1), 0)
	eq(NBuildingCost.levelup_regolith(HOUSING, 2), 25)
	eq(NBuildingCost.levelup_regolith(BIO, 3), 25)


func test_levelup_ap_cc_curve_others_base() -> void:
	eq(NBuildingCost.levelup_ap(CC, 2, 4), 8)
	eq(NBuildingCost.levelup_ap(CC, 5, 4), 32)
	eq(NBuildingCost.levelup_ap(CC, 1, 4), 4, "level without curve entry keeps base")
	eq(NBuildingCost.levelup_ap(HOUSING, 2, 4), 4)


func test_placement_cost_is_erect_plus_first_level_regolith() -> void:
	eq(NBuildingCost.placement_cost(HOUSING), {3: 65}, "40 + 25")
	eq(NBuildingCost.placement_cost(BIO), {3: 95}, "70 + 25")
	eq(NBuildingCost.placement_cost(HARVESTER), {}, "harvester placed free")
