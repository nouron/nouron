# Port of App\Services\BuildingCostService. Costs are {resource_id: amount}.
class_name NBuildingCost
extends RefCounted

const REGOLITH := 3
const CC := 25
const HARVESTER := 27


static func erect_cost(building_id: int) -> Dictionary:
	var out := {}
	var bc: Dictionary = NConfig.building(building_id).get("build_cost", {})
	for k in bc:
		out[int(k)] = int(bc[k])
	return out


static func levelup_regolith(building_id: int, target_level: int) -> int:
	if building_id == HARVESTER:
		return 0
	if building_id == CC:
		var per: int = int(NConfig.building(CC).get("cc_upgrade_regolith_per_level", 30))
		return target_level * per
	return int(NConfig.game("build.levelup_regolith_flat", 25))


static func levelup_ap(building_id: int, target_level: int, base_ap: int) -> int:
	if building_id != CC:
		return base_ap
	var curve: Dictionary = NConfig.building(CC).get("cc_upgrade_ap_by_level", {})
	return int(curve.get(str(target_level), base_ap))


static func placement_cost(building_id: int) -> Dictionary:
	if building_id == HARVESTER:
		return {}
	var cost := erect_cost(building_id)
	var first := levelup_regolith(building_id, 1)
	if first > 0:
		cost[REGOLITH] = int(cost.get(REGOLITH, 0)) + first
	var out := {}
	for k in cost:
		if cost[k] > 0:
			out[k] = cost[k]
	return out
