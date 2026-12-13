# Port of OnboardingHintService: the first active, not dismissed hint of a ranked list, plus the
# "building finished" texts. Dismissals live in the colony (the original stores them per user).
class_name NHint
extends RefCounted

const SUFFIX := {31: "analytik", 44: "hangar", 52: "cantina"}
const ADVISOR_OF := {31: "scientist", 44: "pilot", 52: "trader"}
const MILESTONES := {31: "sciencelab", 44: "hangar", 52: "bar", 54: "uplink"}


static func _cfg(key: String, fallback: int) -> int:
	return int(NConfig.game("onboarding." + key, fallback))


static func dismiss(c: NColony, key: String) -> void:
	if not key in c.hints_dismissed:
		c.hints_dismissed.append(key)


## {title, text} for the first completion of a milestone building, else {}.
static func completion(c: NColony, building_id: int) -> Dictionary:
	var stem: String = MILESTONES.get(building_id, "")
	if c.hints_off or stem == "" or ("built_" + stem) in c.hints_dismissed:
		return {}
	dismiss(c, "built_" + stem)
	return {"title": NConfig.text("colony.built_popup_%s_title" % stem), "text": NConfig.text("colony.built_popup_%s_text" % stem)}


## {key, text, target} of the hint to show, else {}. target: colony, advisors, techtree, cantina, hangar.
static func active(c: NColony) -> Dictionary:
	if c.hints_off:
		return {}
	# rank order is the original's; each entry: key, condition, then text and target only if it fires
	var list := [
		["hint_1", func(): return _no_engineer(c), "onboarding_hint_1", "advisors"],
		["hint_repair_urgent", func(): return _urgent(c), "onboarding_hint_repair_urgent", "colony"],
		["hint_2", func(): return _harvester_in_zone(c), "onboarding_hint_2", "colony"],
		["hint_agrardome", func(): return _agrardome(c), "onboarding_hint_agrardome", "colony"],
		["hint_repair", func(): return _damaged(c), "onboarding_hint_repair", "colony"],
		["hint_invest_site", func(): return _invest_site(c), "onboarding_hint_invest_site", "colony"],
		["hint_advisor_slot2", func(): return c.level_of(NColony.CC) >= 2 and int(NAdvisor.slot_info(c)["free"]) >= 1 and _slot2_building(c) != 0, "onboarding_hint_advisor_slot2", "advisors"],
		["hint_build_priority", func(): return _build_priority(c), "onboarding_hint_build_priority", "colony"],
		["hint_6", func(): return _cantina_ready(c) and not c.is_placed(52) and _affordable(c, 52), "onboarding_hint_6", "colony"],
		["hint_analytik", func(): return _path_ready(c, "analytik") and not c.is_placed(31) and _affordable(c, 31), "onboarding_hint_analytik", "colony"],
		["hint_hangar_path", func(): return _path_ready(c, "hangar") and not c.is_placed(44) and _affordable(c, 44), "onboarding_hint_hangar_path", "colony"],
		["hint_3", func(): return _cc_upgrade(c), "onboarding_hint_3", "colony"],
		["hint_explore", func(): return _explore(c), "onboarding_hint_explore", "colony"],
		["hint_4", func(): return c.tick >= _cfg("hint_no_knowledge_after_tick", 8) and not c.knowledge.values().any(func(k): return int(k.get("level", 0)) > 0), "onboarding_hint_4", "techtree"],
		["hint_5", func(): return c.tick >= _cfg("hint_trust_min_ticks", 5) and c.trust < _cfg("hint_trust_threshold", 40), "onboarding_hint_5", "colony"],
		["hint_spend_remaining_ap", func(): return _ap_pool(c) != "", "onboarding_hint_spend_ap_construction", "colony"],
		["hint_end_sol", func(): return _ap_pool(c) == "", "onboarding_end_sol", "colony"],
		["hint_encounter", func(): return c.last_encounter_tick >= 0, "onboarding_hint_encounter", "colony"],
		["hint_harvester_low_regolith", func(): return _low_regolith(c), "onboarding_hint_harvester_low_regolith", "colony"],
		["hint_find_flight", func(): return c.level_of(44) >= 1, "onboarding_hint_find_flight", "hangar"],
	]
	for h in list:
		var key: String = h[0]
		if key in c.hints_dismissed or not h[1].call():
			continue
		var text_key: String = h[2]
		var target: String = h[3]
		var params := {}
		match key:
			"hint_repair":
				params = {"building": _most_damaged(c)}
			"hint_advisor_slot2":
				text_key += "_" + SUFFIX[_slot2_building(c)]
			"hint_explore":
				params = {"ring2": _ring_cost(2), "ring3": _ring_cost(3)}
			"hint_spend_remaining_ap":
				var pool := _ap_pool(c)
				text_key = "onboarding_hint_spend_ap_" + pool
				target = {"research": "techtree", "economy": "cantina", "hangar": "hangar"}.get(pool, "colony")
		return {"key": key, "text": NConfig.text("colony." + text_key, params), "target": target}
	return {}


static func _no_engineer(c: NColony) -> bool:
	return NAdvisor.get_advisor(c, "engineer").is_empty()


static func _urgent(c: NColony) -> bool:
	var limit := _cfg("hint_repair_urgent_sp", 3)
	return c.buildings.any(func(b): return int(b["level"]) >= 1 and float(b["status"]) <= limit)


static func _max_status(b: Dictionary) -> float:
	return float(NConfig.building(b["building_id"]).get("max_status_points", 20))


static func _damaged(c: NColony) -> bool:
	var share := float(NConfig.game("repair.display_threshold", 0.7))
	return c.buildings.any(func(b): return int(b["level"]) >= 1 and float(b["status"]) < _max_status(b) * share)


static func _most_damaged(c: NColony) -> String:
	var worst := {}
	for b in c.buildings:
		if int(b["level"]) >= 1 and (worst.is_empty() or b["status"] / _max_status(b) < worst["status"] / _max_status(worst)):
			worst = b
	return NConfig.text("techtree.building_" + NConfig.building_key(worst["building_id"]))


static func _harvester_tile(c: NColony) -> Dictionary:
	var hv := c.building(NColony.HARVESTER, 1)
	return c.tile(hv["tile_x"], hv["tile_y"]) if not hv.is_empty() and hv["placed"] else {}


static func _harvester_in_zone(c: NColony) -> bool:
	return bool(_harvester_tile(c).get("is_colony_zone", false))


static func _low_regolith(c: NColony) -> bool:
	var t := _harvester_tile(c)
	var full := float(t.get("resource_max", 0))
	return full > 0 and float(t["resource_amount"]) / full < float(NConfig.game("harvester.low_regolith_warning_pct", 0.3))


## Placing costs 1 AP plus resources and workplaces (BuildingCostService::placementCost).
static func _affordable(c: NColony, id: int) -> bool:
	var supply := int(NConfig.building(id).get("supply_cost", 0))
	return c.ap_left >= 1 and c.can_afford(NBuildingCost.placement_cost(id)) and (supply <= 0 or c.free_supply() >= supply)


static func _agrardome(c: NColony) -> bool:
	return c.tick >= _cfg("hint_no_agrardome_after_tick", 0) and c.level_of(NColony.HARVESTER) >= 1 and not c.is_placed(NColony.BIO) and _affordable(c, NColony.BIO)


static func _invest_site(c: NColony) -> bool:
	if _no_engineer(c) or _harvester_in_zone(c) or _urgent(c) or c.ap_left <= 0:
		return false
	return c.buildings.any(func(b): return ((b["placed"] and int(b["level"]) == 0) or int(b["ap_spend"]) > 0) and c.ap_cap_remaining(b) != 0)


static func _has_arrived_ship(c: NColony) -> bool:
	return c.ships.any(func(s): return s["state"] in ["docked", "dispatched"])


## The finished path building to credit for slot 2 (first placed, its advisor not yet hired), else 0.
static func _slot2_building(c: NColony) -> int:
	var best := 0
	var best_at := 0
	for id in SUFFIX:  # fixed priority on ties
		if c.level_of(id) < 1 or (id == 44 and not _has_arrived_ship(c)) or not NAdvisor.get_advisor(c, ADVISOR_OF[id]).is_empty():
			continue
		var at := int(c.instances_of(id)[0].get("placed_at_tick", 0))
		if best == 0 or at < best_at:
			best = id
			best_at = at
	return best


## Path buildings are on offer: Agrardom placed and the CC high enough for the next one.
static func _path_choice_open(c: NColony) -> bool:
	if not c.is_placed(NColony.BIO):
		return false
	var lowest := 99
	for id in NColony.PATH_BUILDINGS:
		lowest = mini(lowest, int(NConfig.ref_building(id).get("required_building_level", 1)))
	return c.level_of(NColony.CC) >= maxi(1, lowest) and c.level_of(NColony.CC) >= c.path_gate_level()


static func _path_ready(c: NColony, which: String) -> bool:
	return c.tick >= _cfg("hint_no_%s_after_tick" % which, 1) and _path_choice_open(c)


static func _cantina_ready(c: NColony) -> bool:
	return _path_ready(c, "cantina") and c.level_of(NColony.HOUSING) >= 1


static func _build_priority(c: NColony) -> bool:
	if NColony.PATH_BUILDINGS.any(c.is_placed):
		return false
	return int(_cantina_ready(c)) + int(_path_ready(c, "hangar")) + int(_path_ready(c, "analytik")) >= 2


static func _cc_upgrade(c: NColony) -> bool:
	var cc := c.building(NColony.CC, 1)
	return c.tick >= _cfg("hint_cc_upgrade_after_tick", 2) and int(cc["level"]) < 2 and int(cc["ap_spend"]) == 0 and c.level_of(NColony.BIO) >= 1


static func _ring_cost(ring: int) -> int:
	return int(NConfig.game("colony.explore_cost_per_ring", {}).get(str(ring), NConfig.game("colony.explore_cost_default", 1)))


static func _cheapest_fog_ring(c: NColony) -> int:
	var ring := -1
	for t in c.tiles.values():
		if not t["is_explored"] and (ring < 0 or int(t["ring"]) < ring):
			ring = int(t["ring"])
	return ring


static func _can_afford_fog(c: NColony) -> bool:
	var ring := _cheapest_fog_ring(c)
	return ring >= 0 and c.ap_left >= _ring_cost(ring)


static func _explore(c: NColony) -> bool:
	if c.tick > _cfg("hint_explore_until_tick", 0) or not _can_afford_fog(c):
		return false
	var seen: int = c.tiles.values().filter(func(t): return t["is_explored"] and int(t["ring"]) > 1).size()
	return seen < _cfg("hint_explore_max_explored_tiles", 6)


## Where this Sol's remaining AP can actually go ("" = no AP left).
static func _ap_pool(c: NColony) -> String:
	if c.ap_left < 1:
		return ""
	if c.level_of(31) >= 1:
		return "research"
	if _can_afford_fog(c):
		return "navigation"
	if c.level_of(52) >= 1:
		return "economy"
	if _construction_available(c):
		return "construction"
	return "hangar" if c.level_of(44) >= 1 else "blocked"


static func _construction_available(c: NColony) -> bool:
	var cc := c.level_of(NColony.CC)
	var offset := int(NConfig.game("building_cc_level_offset", 0))
	for b in c.buildings:
		var id: int = b["building_id"]
		var max_level: Variant = NConfig.building(id).get("max_level", null)
		if not (b["placed"] or id == NColony.CC) or (max_level != null and int(b["level"]) >= int(max_level)):
			continue
		if c.ap_cap_remaining(b) == 0 or (id != NColony.CC and cc < int(b["level"]) + 1 - offset):
			continue
		if int(b["ap_spend"]) > 0 or c.cycle_regolith_due(b) <= int(c.resources[NColony.REGOLITH]):
			return true
	return false
