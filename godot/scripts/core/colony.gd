# Colony state + player actions on the hex map and the supply model.
# Port of ColonyController::placeBuilding / ColonyTileService (explore, colony zone) /
# BuildingService::invest / BuildingApCapService / ResourcesService (MVP slice).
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
const PATH_BUILDINGS := [31, 44, 52]  # Labor, Hangar, Cantina (PathBuildingGateService)

var tick := 0
var resources: Dictionary = {REGOLITH: 0, COMPOUNDS: 0, ORGANIKA: 0}
var ap_left := 0
var buildings: Array = []
var tiles: Dictionary = {}  # "q,r" -> tile Dictionary (NMapGen)
var hunger_streak := 0
var free_scan_tick := -1  # Sol of the last free (uplink) deep scan
var free_explore_tick := -1  # Sol of the last free (cartography) exploration
var knowledge: Dictionary = {}  # id -> {level, ap_spend, cap_tick, cap_spent}
var hunger_unfed := 0
var hunger_need := 0
var trust := 50
var trust_events: Array = []  # {type, tick}; tick = the Sol that processes it
var rng_seed := 0
var last_deltas: Dictionary = {}  # net change of the last Sol (empty before the first)
var comm_log: Array = []  # Protokoll entries {tick, event}
var nexus_read := 0  # Nexus-Funk messages already read
var visits_seen: Array = []  # screens whose first-visit intro was shown
var hints_off := false  # settings "Onboarding-Hinweise"; carried into the next run
var hints_dismissed: Array = []  # NHint keys closed by the player, "built_<x>" for shown completion texts
var sol_extra: Array = []  # player actions of this Sol that the next Sol report mentions (stipend, hired advisor)
var colony_name := "Kolonie"
var history_recorded := false
var run_started := false  # false while the colony waits in Mission Control
var storm_warning_tick := -1  # Sol the current storm front was announced (-1 = none)
var secured: Array = []  # {key "building:instance", tick} for the current front
var last_encounter_tick := -1  # last resolved encounter (cooldown)
var plague_until := -1  # AP malus while tick <= this
var plague_ap := 0
var credits := 0
var bar_offers: Array = []  # Cantina guests (NBar)
var next_offer_id := 1
var merchant_visits: Array = []  # NMerchant visits {id, tick_start, tick_end, was_visited, items[]}
var next_visit_id := 1
var bar_encounter: Dictionary = {}  # NBarEncounter
var next_encounter_id := 1
var bartender: Dictionary = {}  # NBartender: {count, last_tick, today}
var cantina_cast: Dictionary = {}  # NPresence: {tick, size, figures}
var path_levels: Dictionary = {}  # "kind|key" -> {level, ap_spend} (NPathDepth)
var daily_caps: Dictionary = {}  # cap key -> {tick, spent}
var ships: Array = []  # NHangar ships {id, ship_id, bay (-1 none), state, sp, ap_spend, deliver_at, pending_until}
var next_ship_id := 1
var missions: Array = []  # NHangar dispatches
var next_mission_id := 1
var bar_concern: Dictionary = {}  # NBarConcern
var next_concern_id := 1
var bar_info: Dictionary = {}  # NBarInfo
var next_info_id := 1
var info_used: Dictionary = {}  # deva_knowledge / lenn_knowledge one-shots
var concern_last: Dictionary = {}  # slug -> created tick
var vouchers: Array = []  # building AP vouchers {discount, expires_tick (-1 none), consumed}
var next_item_id := 1
var nexus_debt := 0
var run_phase := 1  # NRun: 1 = Grundaufbau, 2 = Ziele
var run_status := "active"  # active / completed / failed ("off" = no run rules, for tests)
var fail_reason := ""
var run_score := 0
var phase2_start := -1
var objectives: Array = []  # {key, target, current, streak, best, done_at}
var run_log: Array = []  # Nexus messages {event, tick}
var repayments: Array = []  # Sols of paid instalments
var deliveries: Array = []  # Sols of Nexus deliveries
var nexus_imports: Array = []  # delayed Uplink imports {resource_id, amount, deliver_at_tick}
var advisors: Array = []  # {key, rank, active_ticks}
var fired: Dictionary = {}  # advisor key -> Sol of the dismissal (same-Sol re-hire guard)
var sol_events: Array = []  # what happened in the last Sol change, for the report


## New run. Mirrors OnboardingService: CC + Harvester (1,0) + Housing (0,1) at level 1, 16/20 status.
static func create(map_seed: int = 0) -> NColony:
	NConfig.ensure_loaded()
	var c := NColony.new()
	c.resources[REGOLITH] = int(NConfig.game("onboarding.start_regolith", 300))
	c.resources[ORGANIKA] = 10
	c.ap_left = c.ap_total()
	c.rng_seed = map_seed
	c.credits = int(NConfig.game("run.start_loan", 3000))
	c.nexus_debt = c.credits
	c.tiles = NMapGen.generate(map_seed)
	c.buildings.append(_new_row(CC, 1, 1, 0, 0, 16.0))
	c.buildings.append(_new_row(HARVESTER, 1, 1, 1, 0, 16.0))
	c.buildings.append(_new_row(HOUSING, 1, 1, 0, 1, 16.0))
	c.assign_zone()
	return c


static func _new_row(building_id: int, instance_id: int, level: int, q: int, r: int, status: float = -1.0) -> Dictionary:
	var max_sp := float(NConfig.building(building_id).get("max_status_points", 20))
	return {
		"building_id": building_id, "instance_id": instance_id, "level": level,
		"status": max_sp if status < 0.0 else status,
		"ap_spend": 0, "placed": true, "tile_x": q, "tile_y": r,
		"pending_until_tick": -1, "ap_cap_tick": -1, "ap_cap_spent": 0,
		"placed_at_tick": 0, "instability_outage_until": -1,
	}


func ap_base() -> int:
	return int(NConfig.game("ap.base", 4))


## AP pool of a Sol: base + trust band (AdvisorService::getApBreakdown; no advisors/plague yet).
func ap_total() -> int:
	return maxi(0, ap_base() + NAdvisor.ap_bonus(self) + NTrust.ap_bonus(trust) - (plague_ap if plague_until >= tick else 0))


## Out-of-tick events (level-up) are picked up by the next Sol change.
func fire_trust_event(type: String, at_tick: int = -1) -> void:
	if NConfig.game("trust.events", {}).has(type):
		trust_events.append({"type": type, "tick": tick + 1 if at_tick < 0 else at_tick})


## OnboardingHintService::checkFirstVisit: true once per screen that has an intro text.
func first_visit(screen: String) -> bool:
	if hints_off:
		return false
	if not screen in ["techtree", "cantina", "hangar", "nexusdb"] or screen in visits_seen:
		return false
	visits_seen.append(screen)
	return true


# ── queries ───────────────────────────────────────────────────────────────────

func tile(q: int, r: int) -> Dictionary:
	return tiles.get(NMapGen.key(q, r), {})


func building(building_id: int, instance_id: int) -> Dictionary:
	for b in buildings:
		if b["building_id"] == building_id and b["instance_id"] == instance_id:
			return b
	return {}


func is_placed(building_id: int) -> bool:
	return instances_of(building_id).any(func(b): return b["placed"])


## CC level the next path building waits for (game.path_building_gate).
func path_gate_level() -> int:
	return PATH_BUILDINGS.filter(is_placed).size() + 1 + int(NConfig.game("path_building_gate.cc_level_offset", 1))


func building_at(q: int, r: int) -> Dictionary:
	for b in buildings:
		if b["placed"] and b["tile_x"] == q and b["tile_y"] == r:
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


func free_supply() -> int:
	return supply_cap() - int(workplaces()["total"])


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


## ResourceFlowService::organicsBalance()['harvest']: Organika the colony brings in per Sol.
func organics_harvest() -> int:
	var share := staffing_share()
	var total := 0
	if level_of(BIO) > 0:
		total += int(roundf(NConfig.cumulative(NConfig.game("agronomy_agrardom_bonus_per_level", {}), knowledge_level(NKnowledge.AGRONOMY)) * share))
	var curves: Dictionary = NConfig.game("production_curve", {})
	for bid in curves:
		if not curves[bid].has(str(ORGANIKA)):
			continue
		for b in instances_of(int(bid)):
			if int(b["level"]) > 0 and not in_transit(b):
				total += int(roundf(NConfig.cumulative(curves[bid][str(ORGANIKA)], int(b["level"])) * share))
	return total


func food_need() -> int:
	var per_eater := maxi(1, int(NConfig.game("food.supply_per_eater", 1)))
	return int(colonists_overview()["employed"]) / per_eater


func ap_cap_per_sol() -> Variant:
	var base: Variant = NConfig.game("build.ap_cap_per_sol.base", null)
	return null if base == null else int(base) + NAdvisor.cap_bonus(self, "engineer")


## AP of this row's building still allowed this Sol (-1 = no cap rule).
func ap_cap_remaining(row: Dictionary) -> int:
	var cap: Variant = ap_cap_per_sol()
	if cap == null:
		return -1
	var spent := int(row["ap_cap_spent"]) if int(row["ap_cap_tick"]) == tick else 0
	return maxi(0, int(cap) - spent)


## Regolith due when the next invest of this row starts a level-up cycle.
func cycle_regolith_due(row: Dictionary) -> int:
	if int(row["ap_spend"]) > 0:
		return 0  # cycle already running (a fresh placement counts as its first AP, 0 -> 1 is prepaid)
	return NBuildingCost.levelup_regolith(row["building_id"], int(row["level"]) + 1)


func levelup_threshold(row: Dictionary) -> int:
	var base := int(NConfig.ref_building(row["building_id"]).get("ap_for_levelup", 4))
	return NProjectBonus.effective_building_ap(self, NBuildingCost.levelup_ap(row["building_id"], int(row["level"]) + 1, base))


func in_transit(row: Dictionary) -> bool:
	return int(row["pending_until_tick"]) >= tick and int(row["pending_until_tick"]) >= 0


# ── colony zone (ColonyTileService::assignColonyZone / computeColonyZoneCoords) ─

func assign_zone() -> void:
	var zone := _zone_keys(level_of(CC))
	for k in tiles:
		tiles[k]["is_colony_zone"] = zone.has(k)


## Tile keys the Command Center claims at this level (ColonyTileService::computeColonyZoneCoords).
func _zone_keys(cc_level: int) -> Dictionary:
	var zone := {}
	var expansion: Array = NConfig.game("colony_zone_expansion", [6, 3, 3, 3, 0])
	var target := 0
	for i in mini(cc_level, expansion.size()):
		target += int(expansion[i])
	var max_ring := 0
	for k in tiles:
		max_ring = maxi(max_ring, int(tiles[k]["ring"]))
	if not tiles.is_empty():
		zone[NMapGen.key(0, 0)] = true
	var counted := 0
	var ring := 1
	while ring <= max_ring and counted < target:
		for c in NMapGen.ring_coords(ring):
			if counted >= target:
				break
			var t: Dictionary = tile(c.x, c.y)
			if t.is_empty() or t["tile_type"] == "terrain_impassable" or t["tile_type"].begins_with("regolith_"):
				continue
			zone[NMapGen.key(c.x, c.y)] = true
			counted += 1
		ring += 1
	return zone


## What the next Command Center level would add ("soon buildable").
func next_zone_keys() -> Dictionary:
	var out := _zone_keys(level_of(CC) + 1)
	for k in _zone_keys(level_of(CC)):
		out.erase(k)
	return out


## Sols until the Harvester's deposit is empty at today's yield (-1 = not digging).
func harvester_sols_remaining() -> int:
	var hv := building(HARVESTER, 1)
	if hv.is_empty() or not hv["placed"]:
		return -1
	var t := tile(hv["tile_x"], hv["tile_y"])
	var amount := int(t.get("resource_amount", 0))
	var rate := 0
	if amount > 0 and str(t.get("tile_type", "")).begins_with("regolith_"):
		rate = int(NConfig.game("harvester.fresh_yield." + t["tile_type"], 0)) + int(NConfig.cumulative(NConfig.game("geology_harvester_bonus_per_level", {}), knowledge_level(NKnowledge.GEOLOGY)))
	return -1 if rate <= 0 else ceili(float(amount) / rate)


# ── actions (return "" on success, otherwise the blocker key) ─────────────────

func can_afford(cost: Dictionary) -> bool:
	for rid in cost:
		if int(resources.get(rid, 0)) < int(cost[rid]):
			return false
	return true


func _pay(cost: Dictionary) -> void:
	for rid in cost:
		resources[rid] = int(resources[rid]) - int(cost[rid])


## Why placing `building_id` on (q, r) is not possible right now ("" = possible).
func place_blocker(building_id: int, q: int, r: int) -> String:
	var cfg := NConfig.building(building_id)
	if cfg.is_empty() or building_id == CC:
		return "unknown_building"
	var ref := NConfig.ref_building(building_id)
	var count := instances_of(building_id).filter(func(b): return b["placed"]).size()
	var max_inst: Variant = cfg.get("max_instances", null)
	var instanced := int(ref.get("is_instanced", 0)) == 1
	if (max_inst != null and count >= int(max_inst)) or (max_inst == null and not instanced and count >= 1):
		return "max_instances"
	var t := tile(q, r)
	if t.is_empty():
		return "tile_not_found"
	var ev: String = t.get("event_type", "")
	if ev.begins_with("find_") and not (t.get("is_deep_scanned", false) and ev == "find_false"):
		return "tile_has_find"
	if building_id == HARVESTER:
		# the Harvester stands on explored regolith, not on colony-zone ground
		if not t["is_explored"]:
			return "not_explored"
		if not t["tile_type"].begins_with("regolith_"):
			return "harvester_needs_regolith"
	else:
		if not t["is_colony_zone"]:
			return "tile_outside_colony"
		if not t["tile_type"].begins_with("terrain_") or t["tile_type"] == "terrain_impassable":
			return "tile_not_buildable"
	if not building_at(q, r).is_empty():
		return "tile_occupied"
	var req := int(ref.get("required_building_id", 0))
	if req > 0 and level_of(req) < int(ref.get("required_building_level", 1)):
		return "locked"
	if building_id in PATH_BUILDINGS:
		if not is_placed(BIO):
			return "agrardom_required"
		if count == 0 and level_of(CC) < path_gate_level():
			return "path_building_gate"
	if ap_left < 1:
		return "no_ap"
	if not can_afford(NBuildingCost.placement_cost(building_id)):
		return "not_enough_resources"
	var supply_cost := int(cfg.get("supply_cost", 0))
	if supply_cost > 0 and free_supply() < supply_cost:
		return "supply_limit"
	return ""


func place(building_id: int, q: int, r: int) -> String:
	var blocker := place_blocker(building_id, q, r)
	if blocker != "":
		return blocker
	_pay(NBuildingCost.placement_cost(building_id))
	ap_left -= 1
	tile(q, r)["is_explored"] = true  # settle -> see
	# A single building (or the Harvester) that was torn down keeps its row: re-placing reuses it.
	var existing := {}
	for b in instances_of(building_id):
		if not b["placed"]:
			existing = b
			break
	if not existing.is_empty():
		existing["placed"] = true
		existing["tile_x"] = q
		existing["tile_y"] = r
		existing["pending_until_tick"] = -1
		existing["placed_at_tick"] = tick
		existing["ap_spend"] = maxi(int(existing["ap_spend"]), 1)
		NCommLog.add(self, "colony.building_placed", {"building_id": building_id})
		return ""
	var next_id := 1
	for b in instances_of(building_id):
		next_id = maxi(next_id, int(b["instance_id"]) + 1)
	var row := _new_row(building_id, next_id, 0, q, r)
	row["placed_at_tick"] = tick
	row["ap_spend"] = 1  # the placement AP is the first AP of the 0 -> 1 level-up
	buildings.append(row)
	NCommLog.add(self, "colony.building_placed", {"building_id": building_id})
	return ""


## Why the Harvester cannot move to (q, r) ("" = possible). Needs an explored regolith tile.
func move_blocker(q: int, r: int) -> String:
	var hv := building(HARVESTER, 1)
	if hv.is_empty():
		return "unknown_building"
	if in_transit(hv):
		return "harvester_in_transit"
	var t := tile(q, r)
	if t.is_empty():
		return "tile_not_found"
	if q == 0 and r == 0:
		return "tile_occupied"
	if not t["is_explored"]:
		return "not_explored"
	if not t["tile_type"].begins_with("regolith_"):
		return "harvester_needs_regolith"
	if not building_at(q, r).is_empty():
		return "tile_occupied"
	if ap_left < move_cost(q, r):
		return "no_ap"
	return ""


func move_cost(q: int, r: int) -> int:
	var hv := building(HARVESTER, 1)
	var dist := NMapGen.distance(Vector2i(hv["tile_x"], hv["tile_y"]), Vector2i(q, r))
	return maxi(1, dist * int(NConfig.game("harvester.relocate_ap_per_hex", 2)))


func move_harvester(q: int, r: int) -> String:
	var blocker := move_blocker(q, r)
	if blocker != "":
		return blocker
	var hv := building(HARVESTER, 1)
	ap_left -= move_cost(q, r)
	hv["tile_x"] = q
	hv["tile_y"] = r
	hv["placed_at_tick"] = tick
	hv["instability_outage_until"] = -1
	hv["pending_until_tick"] = tick  # relocation takes one Sol: no production until arrival
	return ""


## Cartography grants the first exploration of a Sol for free (ColonyTileService::hasFreeExploreToday).
func has_free_explore_today() -> bool:
	var from: Variant = NConfig.knowledge(NKnowledge.CARTOGRAPHY).get("free_explore_from_level", null)
	return from != null and knowledge_level(NKnowledge.CARTOGRAPHY) >= int(from) and free_explore_tick != tick


func scan_cost() -> int:
	var from: Variant = NConfig.game("finds.free_scan_uplink_level", null)
	if from != null and level_of(54) >= int(from) and free_scan_tick != tick:
		return 0
	return int(NConfig.game("finds.scan_ap", 1))


func deep_scan(q: int, r: int) -> String:
	var t := tile(q, r)
	if t.is_empty():
		return "tile_not_found"
	if not t["is_explored"]:
		return "not_explored"
	if str(t.get("event_type", "")) == "":
		return "no_signal"
	if t.get("is_deep_scanned", false):
		return "already_scanned"
	var cost := scan_cost()
	if ap_left < cost:
		return "no_ap"
	if cost == 0:
		free_scan_tick = tick
	ap_left -= cost
	t["is_deep_scanned"] = true
	NCommLog.add(self, "colony.tile_deep_scanned", {"q": q, "r": r})
	return ""


## What a scanned find allows right now (ColonyTileService::findAction, reduced to the reasons the UI shows).
func find_action(q: int, r: int) -> Dictionary:
	var t := tile(q, r)
	var ev: String = t.get("event_type", "")
	if not t.get("is_deep_scanned", false):
		return {"action": "scan", "reason": "unscanned"}
	if not ev.begins_with("find_") or ev == "find_false":
		return {"action": "none", "reason": "false"}
	var back := NHangar.find_flight_return(self, q, r)
	if back >= 0:
		return {"action": "none", "reason": "in_flight", "return_sol": back}
	if NHangar.level(self) < 1:
		return {"action": "self_salvage", "reason": "self"}
	return {"action": "flight", "reason": "flight"}


## Instant salvage without a hangar: flat AP per find size, Regolith at once, tile freed.
func salvage_find(q: int, r: int) -> String:
	var t := tile(q, r)
	if t.is_empty():
		return "tile_not_found"
	var ev: String = t.get("event_type", "")
	if not t.get("is_deep_scanned", false):
		return "not_scanned"
	if not ev.begins_with("find_"):
		return "no_find"
	if ev == "find_false":
		return "find_false"
	var action := find_action(q, r)
	if action["reason"] == "in_flight":
		return "find_in_flight"
	if action["action"] != "self_salvage":
		return "salvage_by_flight"
	var def: Dictionary = NConfig.game("finds.types." + ev, {})
	var ap := int(def.get("ap", 0))
	if ap <= 0:
		return "no_find"
	if ap_left < ap:
		return "no_ap"
	ap_left -= ap
	complete_find(t, int(def.get("rg", 0)))
	NCommLog.add(self, "colony.tile_salvaged")
	return ""


func complete_find(t: Dictionary, rg: int) -> void:
	resources[REGOLITH] = int(resources[REGOLITH]) + rg
	t["event_type"] = ""
	t["is_deep_scanned"] = false


func explore_cost(q: int, r: int) -> int:
	if has_free_explore_today() or info_used.get("nav_voucher", false):
		return 0
	var ring := int(tile(q, r).get("ring", 0))
	var per_ring: Dictionary = NConfig.game("colony.explore_cost_per_ring", {})
	return int(per_ring.get(str(ring), NConfig.game("colony.explore_cost_default", 1)))


func explore(q: int, r: int) -> String:
	var t := tile(q, r)
	if t.is_empty():
		return "tile_not_found"
	if t["is_explored"]:
		return "already_explored"
	var cost := explore_cost(q, r)
	if ap_left < cost:
		return "no_ap"
	if has_free_explore_today():
		free_explore_tick = tick
	elif info_used.get("nav_voucher", false):
		info_used["nav_voucher"] = false  # Lenn's navigation discount: one free exploration
	ap_left -= cost
	t["is_explored"] = true
	NCommLog.add(self, "colony.tile_explored")
	return ""


## Invest 1 AP into the level-up of one instance; completes the level when the threshold is met.
## Names of what needs this building at exactly this level (BuildingUnlockService).
func unlocks_at(building_id: int, level: int) -> Array:
	var out := []
	for type in ["building", "ship", "personell", "research"]:
		for row in NConfig.ref_rows(type):
			for slot in ["required_building", "required_building2"]:
				var need: Variant = row.get(slot + "_id", null)
				if need != null and int(need) == building_id and int(row.get(slot + "_level", 0)) == level:
					out.append(NConfig.text("techtree." + row["name"]))
					break
	return out


## CC level needed for this row's next level (building level N needs CC level N).
func cc_level_needed(row: Dictionary) -> int:
	return int(row["level"]) + 1 - int(NConfig.game("building_cc_level_offset", 0))


## Why the next level of a building is closed ("" = open). The first level of a placed site
## reserved its workplaces on placement; CC and housing lead out of a shortage and are exempt.
func level_gate(row: Dictionary) -> String:
	var id: int = row["building_id"]
	if id != CC and level_of(CC) < cc_level_needed(row):
		return "building_cc_gate"
	var supply := int(NConfig.building(id).get("supply_cost", 0))
	if int(row["level"]) > 0 and supply > 0 and not id in [CC, HOUSING] and free_supply() < supply:
		return "supply_limit"
	return ""


func invest(building_id: int, instance_id: int) -> String:
	var row := building(building_id, instance_id)
	if row.is_empty() or not row["placed"]:
		return "not_placed"
	var max_level: Variant = NConfig.building(building_id).get("max_level", null)
	if max_level != null and int(row["level"]) >= int(max_level):
		return "max_level"
	if building_id == CC and int(row["level"]) == 1 and not is_placed(BIO):
		return "agrardom_required"
	var gate := level_gate(row)
	if gate != "":
		return gate
	if ap_left < 1:
		return "no_ap"
	if ap_cap_remaining(row) == 0:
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
	var leveled := int(row["ap_spend"]) >= levelup_threshold(row)
	NCommLog.add(self, "colony.building_invested", {"building_id": building_id, "ap": 1, "level_up": leveled, "new_level": int(row["level"]) + 1})
	if leveled:
		row["level"] = int(row["level"]) + 1
		row["status"] = float(NConfig.building(building_id).get("max_status_points", 20))
		row["ap_spend"] = 0
		fire_trust_event("building_level_up")
		NBarConcern.consume_voucher(self)
		if building_id == NHangar.HANGAR:
			NHangar.ensure_gift_drone(self)
		if building_id == NBar.BAR:
			NCodex.record_progress("bartender")
			NPathDepth.mark_met(self, "bartender")
		if building_id == CC:
			assign_zone()
	return ""


## One repair click: sp_per_click points for 1 AP; Regolith per point (CC + Harvester exempt).
## ColonyController::repairStep
func repair_step(building_id: int, status: float) -> Dictionary:
	var per_click := maxi(1, int(NConfig.game("repair.sp_per_click", 3)))
	var max_sp := float(NConfig.building(building_id).get("max_status_points", 20))
	var missing := max_sp - status
	var sp := minf(float(per_click), missing) if missing > 0.0 else float(per_click)
	var exempt := building_id == CC or building_id == HARVESTER
	var rg := 0 if exempt else int(ceil(sp)) * maxi(0, int(NConfig.game("repair.regolith_per_sp", 1)))
	return {"sp": sp, "rg": rg}


func repair_blocker(building_id: int, instance_id: int) -> String:
	if ap_left < 1:
		return "no_ap"
	var row := building(building_id, instance_id)
	if row.is_empty() or not row["placed"]:
		return "building_not_found"
	if int(row["level"]) < 1:
		return "repair_under_construction"
	var max_sp := float(NConfig.building(building_id).get("max_status_points", 20))
	if float(row["status"]) >= max_sp:
		return "repair_full"
	if int(resources[REGOLITH]) < int(repair_step(building_id, float(row["status"]))["rg"]):
		return "repair_no_regolith"
	return ""


func repair(building_id: int, instance_id: int) -> String:
	var blocker := repair_blocker(building_id, instance_id)
	if blocker != "":
		return blocker
	var row := building(building_id, instance_id)
	var max_sp := float(NConfig.building(building_id).get("max_status_points", 20))
	var step := repair_step(building_id, float(row["status"]))
	row["status"] = minf(float(row["status"]) + float(step["sp"]), max_sp)
	resources[REGOLITH] = int(resources[REGOLITH]) - int(step["rg"])
	ap_left -= 1
	NCommLog.add(self, "colony.building_repaired", {"building_id": building_id, "status": row["status"], "max": max_sp})
	NHint.dismiss(self, "hint_repair")  # taught once (ColonyController::repair)
	return ""


## Rückbau: one level down for free, no refund. Level 0 releases the tile (a level-0 site is cancelled).
func leveldown_blocker(building_id: int, instance_id: int) -> String:
	var row := building(building_id, instance_id)
	if row.is_empty():
		return "instance_not_found"
	if building_id == CC:
		return "min_level" if int(row["level"]) <= 1 else ""
	if not row["placed"]:
		return "not_placed"
	return ""


func leveldown(building_id: int, instance_id: int) -> String:
	var blocker := leveldown_blocker(building_id, instance_id)
	if blocker != "":
		return blocker
	var row := building(building_id, instance_id)
	var new_level := maxi(0, int(row["level"]) - 1)
	var instanced := int(NConfig.ref_building(building_id).get("is_instanced", 0)) == 1 and building_id != HARVESTER
	if new_level == 0 and instanced:
		buildings.erase(row)
	else:
		row["level"] = new_level
		row["status"] = float(NConfig.building(building_id).get("max_status_points", 20))
		row["ap_spend"] = 0
		if new_level == 0:
			row["placed"] = false
			row["pending_until_tick"] = -1
	if building_id == CC:
		assign_zone()
	return ""


## The numbers for the confirmation dialog, from the real leveldown on a throwaway copy
## (BuildingService::leveldownPreview). Empty when the Rückbau is blocked.
func leveldown_preview(building_id: int, instance_id: int) -> Dictionary:
	if leveldown_blocker(building_id, instance_id) != "":
		return {}
	var before_row := building(building_id, instance_id)
	var clone := NColony.from_dict(to_dict().duplicate(true))
	var wp_before: int = workplaces()["total"]
	var ov_before := colonists_overview()
	clone.leveldown(building_id, instance_id)
	var after_row := clone.building(building_id, instance_id)
	var ov_after := clone.colonists_overview()
	var new_level := int(after_row["level"]) if not after_row.is_empty() else 0
	return {
		"building_id": building_id, "instance_id": instance_id,
		"current_level": int(before_row["level"]), "new_level": new_level,
		"construction_cancelled": int(before_row["level"]) == 0,
		"ap_forfeited": int(before_row["ap_spend"]),
		"freed_workplaces": wp_before - int(clone.workplaces()["total"]),
		"colonists_lost": int(ov_before["colonists"]) - int(ov_after["colonists"]),
		"unfilled_now": ov_before["unfilled"], "unfilled_after": ov_after["unfilled"],
		"tile_released": new_level == 0,
	}


# ── knowledge (Techtree) ──────────────────────────────────────────────────────

func knowledge_level(id: int) -> int:
	return NKnowledge.level(self, id)


func knowledge_ap_spend(id: int) -> int:
	return NKnowledge.ap_spend(self, id)


func knowledge_cost(id: int) -> int:
	return NKnowledge.cost(self, id)


func invest_knowledge(id: int) -> String:
	return NKnowledge.invest(self, id)


func knowledge_levelup(id: int) -> String:
	return NKnowledge.levelup(self, id)


## Sichern during a storm front warning (StormFrontService::secure).
func secure_building(building_id: int, instance_id: int) -> String:
	return NEncounter.secure(self, building_id, instance_id)


## Decay or encounter pushes a building one level down (floor 1), refills its status;
## a Leitstelle at recycle level returns a share of the build cost (GameTick::applyLevelDown).
func forced_level_down(row: Dictionary) -> void:
	var id := int(row["building_id"])
	row["level"] = maxi(1, int(row["level"]) - 1)
	sol_events.append({"type": "level_down", "building_id": id, "new_level": int(row["level"])})
	NCommLog.add(self, "techtree.level_down", {"entity_type": "building", "tech_id": id, "new_level": int(row["level"])})
	row["status"] = float(NConfig.building(id).get("max_status_points", 20))
	var hub: Dictionary = NConfig.building(NTrust.SECURITY_HUB)
	if level_of(NTrust.SECURITY_HUB) >= int(hub.get("recycle_min_level", 3)):
		var cost: Dictionary = NConfig.building(id).get("build_cost", {})
		for rid in cost:
			if int(rid) in [REGOLITH, COMPOUNDS, ORGANIKA]:
				resources[int(rid)] = int(resources.get(int(rid), 0)) + maxi(1, floori(float(cost[rid]) * float(hub.get("recycle_pct", 0.1))))
	if id == CC:
		assign_zone()


func end_sol() -> void:
	if run_status == "completed" or run_status == "failed":
		return
	NSolTick.run(self)


# ── persistence ───────────────────────────────────────────────────────────────

func to_dict() -> Dictionary:
	return {
		"tick": tick, "resources": resources, "ap_left": ap_left, "buildings": buildings,
		"tiles": tiles, "hunger_streak": hunger_streak, "hunger_unfed": hunger_unfed,
		"hunger_need": hunger_need, "knowledge": knowledge, "free_scan_tick": free_scan_tick, "free_explore_tick": free_explore_tick, "trust": trust, "trust_events": trust_events,
		"rng_seed": rng_seed, "storm_warning_tick": storm_warning_tick, "secured": secured,
		"last_encounter_tick": last_encounter_tick, "credits": credits, "bar_offers": bar_offers, "next_offer_id": next_offer_id, "merchant_visits": merchant_visits, "next_visit_id": next_visit_id, "bar_encounter": bar_encounter, "next_encounter_id": next_encounter_id, "bartender": bartender, "cantina_cast": cantina_cast, "path_levels": path_levels, "daily_caps": daily_caps, "ships": ships, "next_ship_id": next_ship_id, "missions": missions, "next_mission_id": next_mission_id, "bar_concern": bar_concern, "next_concern_id": next_concern_id, "bar_info": bar_info, "next_info_id": next_info_id, "info_used": info_used, "concern_last": concern_last, "vouchers": vouchers, "next_item_id": next_item_id, "nexus_debt": nexus_debt, "run_phase": run_phase, "run_status": run_status, "fail_reason": fail_reason, "run_score": run_score, "phase2_start": phase2_start, "objectives": objectives, "run_log": run_log, "repayments": repayments, "deliveries": deliveries, "nexus_imports": nexus_imports, "advisors": advisors, "fired": fired, "plague_until": plague_until, "plague_ap": plague_ap, "sol_events": sol_events, "sol_extra": sol_extra, "visits_seen": visits_seen, "hints_dismissed": hints_dismissed, "hints_off": hints_off, "comm_log": comm_log, "nexus_read": nexus_read, "last_deltas": last_deltas, "colony_name": colony_name, "history_recorded": history_recorded, "run_started": run_started,
	}


static func from_dict(d: Dictionary) -> NColony:
	NConfig.ensure_loaded()
	var c := NColony.new()
	c.tick = int(d["tick"])
	c.ap_left = int(d["ap_left"])
	c.hunger_streak = int(d["hunger_streak"])
	c.hunger_unfed = int(d.get("hunger_unfed", 0))
	c.hunger_need = int(d.get("hunger_need", 0))
	c.trust = int(d.get("trust", 50))
	c.free_explore_tick = int(d.get("free_explore_tick", -1))
	c.free_scan_tick = int(d.get("free_scan_tick", -1))
	c.rng_seed = int(d.get("rng_seed", 0))
	c.colony_name = str(d.get("colony_name", "Kolonie"))
	c.sol_extra = d.get("sol_extra", [])
	c.visits_seen = d.get("visits_seen", [])
	c.hints_dismissed = d.get("hints_dismissed", [])
	var old_save := not d.has("hints_dismissed")
	c.hints_off = bool(d.get("hints_off", false))
	c.comm_log = d.get("comm_log", [])
	c.nexus_read = int(d.get("nexus_read", 0))
	c.last_deltas = d.get("last_deltas", {})
	c.history_recorded = bool(d.get("history_recorded", false))
	c.run_started = bool(d.get("run_started", true))
	c.storm_warning_tick = int(d.get("storm_warning_tick", -1))
	c.last_encounter_tick = int(d.get("last_encounter_tick", -1))
	c.plague_until = int(d.get("plague_until", -1))
	c.credits = int(d.get("credits", NConfig.game("run.start_loan", 3000)))
	c.nexus_debt = int(d.get("nexus_debt", 0))
	c.run_phase = int(d.get("run_phase", 1))
	c.run_status = str(d.get("run_status", "active"))
	c.fail_reason = str(d.get("fail_reason", ""))
	c.run_score = int(d.get("run_score", 0))
	c.phase2_start = int(d.get("phase2_start", -1))
	c.objectives = d.get("objectives", [])
	c.run_log = d.get("run_log", [])
	c.repayments = d.get("repayments", [])
	c.deliveries = d.get("deliveries", [])
	c.nexus_imports = d.get("nexus_imports", [])
	c.next_offer_id = int(d.get("next_offer_id", 1))
	c.next_visit_id = int(d.get("next_visit_id", 1))
	c.next_encounter_id = int(d.get("next_encounter_id", 1))
	c.next_ship_id = int(d.get("next_ship_id", 1))
	c.next_mission_id = int(d.get("next_mission_id", 1))
	c.ships = d.get("ships", [])
	c.bartender = d.get("bartender", {})
	c.cantina_cast = d.get("cantina_cast", {})
	c.path_levels = d.get("path_levels", {})
	c.daily_caps = d.get("daily_caps", {})
	c.missions = d.get("missions", [])
	c.next_concern_id = int(d.get("next_concern_id", 1))
	c.next_info_id = int(d.get("next_info_id", 1))
	c.bar_info = d.get("bar_info", {})
	c.info_used = d.get("info_used", {})
	c.bar_concern = d.get("bar_concern", {})
	c.concern_last = d.get("concern_last", {})
	c.vouchers = d.get("vouchers", [])
	c.bar_encounter = d.get("bar_encounter", {})
	c.next_item_id = int(d.get("next_item_id", 1))
	c.merchant_visits = d.get("merchant_visits", [])
	c.bar_offers = []
	for o in d.get("bar_offers", []):
		c.bar_offers.append({
			"id": int(o["id"]), "give_resource": int(o["give_resource"]), "give_amount": int(o["give_amount"]),
			"get_resource": int(o["get_resource"]), "get_amount": int(o["get_amount"]), "expires_tick": int(o["expires_tick"]),
			"accepted": bool(o["accepted"]), "negotiated": bool(o["negotiated"]), "roll_key": int(o["roll_key"]), "visit": int(o["visit"]),
		})
	c.advisors = []
	for a in d.get("advisors", []):
		c.advisors.append({"key": String(a["key"]), "rank": int(a["rank"]), "active_ticks": int(a["active_ticks"]), "unavailable_until": int(a.get("unavailable_until", -1))})
	c.fired = {}
	for k in d.get("fired", {}):
		c.fired[String(k)] = int(d["fired"][k])
	c.plague_ap = int(d.get("plague_ap", 0))
	c.secured = []
	for x in d.get("secured", []):
		c.secured.append({"key": String(x["key"]), "tick": int(x["tick"])})
	c.sol_events = d.get("sol_events", [])
	c.knowledge = {}
	for k in d.get("knowledge", {}):
		var r: Dictionary = d["knowledge"][k]
		c.knowledge[int(k)] = {
			"level": int(r["level"]), "ap_spend": int(r["ap_spend"]),
			"cap_tick": int(r["cap_tick"]), "cap_spent": int(r["cap_spent"]),
		}
	c.trust_events = []
	for e in d.get("trust_events", []):
		c.trust_events.append({"type": String(e["type"]), "tick": int(e["tick"])})
	c.resources = {}
	for k in d["resources"]:  # JSON turns int keys into strings
		c.resources[int(k)] = int(d["resources"][k])
	c.buildings = []
	for b in d["buildings"]:
		c.buildings.append({
			"building_id": int(b["building_id"]), "instance_id": int(b["instance_id"]),
			"level": int(b["level"]), "status": float(b["status"]), "ap_spend": int(b["ap_spend"]),
			"placed": bool(b["placed"]), "tile_x": int(b["tile_x"]), "tile_y": int(b["tile_y"]),
			"pending_until_tick": int(b["pending_until_tick"]),
			"ap_cap_tick": int(b["ap_cap_tick"]), "ap_cap_spent": int(b["ap_cap_spent"]),
			"placed_at_tick": int(b.get("placed_at_tick", 0)), "instability_outage_until": int(b.get("instability_outage_until", -1)),
		})
	c.tiles = {}
	for k in d["tiles"]:
		var t: Dictionary = d["tiles"][k]
		c.tiles[k] = {
			"q": int(t["q"]), "r": int(t["r"]), "ring": int(t["ring"]), "tile_type": String(t["tile_type"]),
			"is_explored": bool(t["is_explored"]), "is_colony_zone": bool(t["is_colony_zone"]),
			"resource_amount": int(t["resource_amount"]), "resource_max": int(t["resource_max"]),
		}
		if t.has("event_type"):
			c.tiles[k]["event_type"] = String(t["event_type"])
			c.tiles[k]["is_deep_scanned"] = bool(t.get("is_deep_scanned", false))
	if old_save:  # no "finished" cards for what has stood for ages
		for id in NHint.MILESTONES:
			if c.level_of(id) >= 1:
				NHint.completion(c, id)
	return c
