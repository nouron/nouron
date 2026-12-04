# Colony state + player actions (place, invest) and the supply model.
# Port of ResourcesService / BuildingService / BuildingApCapService (MVP slice).
# State lives in plain Dictionaries so it saves as JSON without ceremony.
class_name NColony
extends RefCounted

const CC := 25
const HARVESTER := 27
const HOUSING := 28
const BIO := 41
const REGOLITH := 3
const COMPOUNDS := 4
const ORGANIKA := 5

var tick := 1
var resources: Dictionary = {REGOLITH: 0, COMPOUNDS: 0, ORGANIKA: 0}
var ap_left := 0
var buildings: Array = []
var tile_remaining := 0  # regolith left on the (single) harvester tile — MVP: one fixed tile
var hunger_streak := 0


static func create() -> NColony:
	NConfig.ensure_loaded()
	var c := NColony.new()
	c.resources[REGOLITH] = int(NConfig.game("onboarding.start_regolith", 300))
	# ASSUMPTION (not in config): a small Organika start stock so Sol 1-2 are not an instant famine.
	c.resources[ORGANIKA] = 20
	c.ap_left = c.ap_base()
	c.tile_remaining = int(NConfig.game("harvester.resource_max.regolith_y1_d1", 240))
	c.buildings.append(_new_row(CC, 1, 1, true))
	return c


static func _new_row(building_id: int, instance_id: int, level: int, placed: bool) -> Dictionary:
	return {
		"building_id": building_id, "instance_id": instance_id, "level": level,
		"status": float(NConfig.building(building_id).get("max_status_points", 20)),
		"ap_spend": 0, "placed": placed, "ap_cap_tick": -1, "ap_cap_spent": 0,
	}


func ap_base() -> int:
	return int(NConfig.game("ap.base", 4))


# ── queries ───────────────────────────────────────────────────────────────────

func building(building_id: int, instance_id: int) -> Dictionary:
	for b in buildings:
		if b["building_id"] == building_id and b["instance_id"] == instance_id:
			return b
	return {}


func instances_of(building_id: int) -> Array:
	return buildings.filter(func(b): return b["building_id"] == building_id)


func level_of(building_id: int) -> int:
	var total := 0
	for b in instances_of(building_id):
		total = maxi(total, int(b["level"]))
	return total


func level_sum(building_id: int) -> int:
	var total := 0
	for b in instances_of(building_id):
		total += int(b["level"])
	return total


## ResourcesService::calculateSupplyCap — CC flat once built + housing levels, clamped.
func supply_cap() -> int:
	if level_of(CC) <= 0:
		return 0
	var cap := int(NConfig.building(CC).get("supply_cap", 10)) + level_sum(HOUSING) * int(NConfig.building(HOUSING).get("supply_cap", 8))
	return mini(cap, int(NConfig.game("supply.cap_max", 200)))


## ResourcesService::buildingWorkplaces — built levels plus the level-0 reserve of placed sites.
func workplaces() -> Dictionary:
	var built := 0
	var reserved := 0
	for b in buildings:
		var cost := int(NConfig.building(b["building_id"]).get("supply_cost", 0))
		if int(b["level"]) > 0:
			built += int(b["level"]) * cost
		elif b["placed"]:
			reserved += cost
	return {"total": built + reserved, "reserved": reserved}


func colonists_overview() -> Dictionary:
	var colonists := maxi(0, supply_cap())
	var wp: int = workplaces()["total"]
	var employed := mini(colonists, wp)
	return {"colonists": colonists, "employed": employed, "free": colonists - employed, "unfilled": maxi(0, wp - colonists)}


## Share of workplaces that are staffed; scales raw-material production.
func staffing_share() -> float:
	var wp: int = workplaces()["total"]
	if wp == 0:
		return 1.0
	return minf(1.0, float(maxi(0, supply_cap())) / float(wp))


func food_need() -> int:
	var per_eater := maxi(1, int(NConfig.game("food.supply_per_eater", 1)))
	return int(colonists_overview()["employed"]) / per_eater


func ap_cap_per_sol() -> Variant:
	return NConfig.game("build.ap_cap_per_sol.base", null)


## Resource costs due when the next invest of this row starts a level-up cycle.
func cycle_regolith_due(row: Dictionary) -> int:
	if int(row["ap_spend"]) > 0:
		return 0  # cycle already running
	if int(row["level"]) == 0 and row["placed"]:
		return 0  # 0 -> 1 was prepaid on placement
	return NBuildingCost.levelup_regolith(row["building_id"], int(row["level"]) + 1)


func levelup_threshold(row: Dictionary) -> int:
	var base := int(NConfig.ref_building(row["building_id"]).get("ap_for_levelup", 4))
	return NBuildingCost.levelup_ap(row["building_id"], int(row["level"]) + 1, base)


# ── actions (return "" on success, otherwise the blocker key) ─────────────────

func can_afford(cost: Dictionary) -> bool:
	for rid in cost:
		if int(resources.get(rid, 0)) < int(cost[rid]):
			return false
	return true


func _pay(cost: Dictionary) -> void:
	for rid in cost:
		resources[rid] = int(resources[rid]) - int(cost[rid])


func place(building_id: int) -> String:
	var cfg := NConfig.building(building_id)
	if cfg.is_empty() or building_id == CC:
		return "unknown_building"
	var ref := NConfig.ref_building(building_id)
	var req := int(ref.get("required_building_id", 0))
	if req > 0 and level_of(req) < int(ref.get("required_building_level", 1)):
		return "locked"
	var count := instances_of(building_id).size()
	var max_inst: Variant = cfg.get("max_instances", null)
	var instanced := int(ref.get("is_instanced", 0)) == 1
	if (max_inst != null and count >= int(max_inst)) or (max_inst == null and not instanced and count >= 1):
		return "max_instances"
	var cost := NBuildingCost.placement_cost(building_id)
	if not can_afford(cost):
		return "not_enough_resources"
	_pay(cost)
	buildings.append(_new_row(building_id, count + 1, 0, true))
	return ""


## Invest 1 AP into the level-up of one instance; completes the level when the threshold is met.
func invest(building_id: int, instance_id: int) -> String:
	var row := building(building_id, instance_id)
	if row.is_empty() or not row["placed"]:
		return "not_placed"
	var max_level: Variant = NConfig.building(building_id).get("max_level", null)
	if max_level != null and int(row["level"]) >= int(max_level):
		return "max_level"
	if ap_left < 1:
		return "no_ap"
	var cap: Variant = ap_cap_per_sol()
	if cap != null:
		var spent := int(row["ap_cap_spent"]) if int(row["ap_cap_tick"]) == tick else 0
		if int(cap) - spent < 1:
			return "building_ap_cap"
	var due := cycle_regolith_due(row)
	if due > 0:
		if int(resources[REGOLITH]) < due:
			return "not_enough_resources"
		resources[REGOLITH] = int(resources[REGOLITH]) - due
	ap_left -= 1
	row["ap_spend"] = int(row["ap_spend"]) + 1
	row["ap_cap_spent"] = (int(row["ap_cap_spent"]) if int(row["ap_cap_tick"]) == tick else 0) + 1
	row["ap_cap_tick"] = tick
	if int(row["ap_spend"]) >= levelup_threshold(row):
		row["level"] = int(row["level"]) + 1
		row["status"] = float(NConfig.building(building_id).get("max_status_points", 20))
		row["ap_spend"] = 0
	return ""


func end_sol() -> void:
	NSolTick.run(self)


# ── persistence ───────────────────────────────────────────────────────────────

func to_dict() -> Dictionary:
	return {
		"tick": tick, "resources": resources, "ap_left": ap_left, "buildings": buildings,
		"tile_remaining": tile_remaining, "hunger_streak": hunger_streak,
	}


static func from_dict(d: Dictionary) -> NColony:
	NConfig.ensure_loaded()
	var c := NColony.new()
	c.tick = int(d["tick"])
	c.ap_left = int(d["ap_left"])
	c.tile_remaining = int(d["tile_remaining"])
	c.hunger_streak = int(d["hunger_streak"])
	c.resources = {}
	for k in d["resources"]:  # JSON turns int keys into strings
		c.resources[int(k)] = int(d["resources"][k])
	c.buildings = []
	for b in d["buildings"]:
		c.buildings.append({
			"building_id": int(b["building_id"]), "instance_id": int(b["instance_id"]),
			"level": int(b["level"]), "status": float(b["status"]), "ap_spend": int(b["ap_spend"]),
			"placed": bool(b["placed"]), "ap_cap_tick": int(b["ap_cap_tick"]), "ap_cap_spent": int(b["ap_cap_spent"]),
		})
	return c
