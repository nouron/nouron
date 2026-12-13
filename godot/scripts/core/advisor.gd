# Port of AdvisorService (hire/fire/promote, AP pool, field caps) + GameTick upkeep and advisor ticks
# + AdvisorController::buildSlots. Advisors cost Credits only (no Supply).
class_name NAdvisor
extends RefCounted

const KEYS := ["engineer", "scientist", "pilot", "trader"]
## Path building id -> advisor it unlocks (PathBuildingGateService::ADVISOR_TYPES).
const PATH_BUILDINGS := {31: "scientist", 44: "pilot", 52: "trader"}
const RANK_NAMES := {1: "Junior", 2: "Senior", 3: "Experte"}


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("advisor." + path, fallback)


static func get_advisor(c: NColony, key: String) -> Dictionary:
	for a in c.advisors:
		if a["key"] == key:
			return a
	return {}


static func is_unavailable(a: Dictionary, tick: int) -> bool:
	return int(a.get("unavailable_until", -1)) >= tick


## Advisor that is hired and not locked by a Nexus sanction ({} otherwise): source of every effect.
static func active(c: NColony, key: String) -> Dictionary:
	var a := get_advisor(c, key)
	return {} if a.is_empty() or is_unavailable(a, c.tick) else a


## Nexus sanction (RunProgressService::lockRandomAdvisor): one available advisor out for `sols` Sols.
static func lock_random(c: NColony, sols: int) -> bool:
	var pool := c.advisors.filter(func(a): return not is_unavailable(a, c.tick))
	if pool.is_empty():
		return false
	pool[NBar._pr(c.rng_seed + 7907 + c.tick * 337, 0, pool.size() - 1)]["unavailable_until"] = c.tick + sols
	return true


static func ap_per_rank(rank: int) -> int:
	return int(_cfg("ap_per_rank." + str(rank), 1))


## Pool AP of all advisors (AdvisorService::getApBreakdown 'advisor').
static func ap_bonus(c: NColony) -> int:
	var n := 0
	for a in c.advisors:
		if not is_unavailable(a, c.tick):
			n += ap_per_rank(int(a["rank"]))
	return n


## Field cap bonus per rank (engineer -> building cap, scientist -> knowledge cap, pilot -> training).
static func cap_bonus(c: NColony, key: String) -> int:
	var a := active(c, key)
	return 0 if a.is_empty() else int(_cfg("cap_bonus_per_rank." + str(a["rank"]), 0))


static func slot_info(c: NColony) -> Dictionary:
	var cc := c.level_of(NColony.CC)
	var mx := mini(cc, int(_cfg("max_slots", 4)))
	return {"cc_level": cc, "max": mx, "used": c.advisors.size(), "free": maxi(0, mx - c.advisors.size())}


static func hire_cost(key: String) -> int:
	return int(NConfig.advisor(key).get("credits", 0))


static func upkeep(rank: int) -> int:
	return int(_cfg("upkeep." + str(rank), 10))


static func _path_building_placed(c: NColony, building_id: int) -> bool:
	for b in c.instances_of(building_id):
		if int(b["level"]) > 0 and b["placed"]:
			return true
	return false


## AdvisorService::hire. The new advisor's pool AP is usable right away.
static func hire(c: NColony, key: String) -> String:
	if not NConfig.advisor(key).has("id"):
		return "unknown_advisor"
	if not get_advisor(c, key).is_empty():
		return "duplicate"
	if int(c.fired.get(key, -1)) == c.tick:
		return "dismissed_this_tick"
	if int(slot_info(c)["free"]) <= 0:
		return "slot_full"
	for bid in PATH_BUILDINGS:
		if PATH_BUILDINGS[bid] == key and not _path_building_placed(c, bid):
			return "path_building_missing"
	var cost := hire_cost(key)
	if c.credits < cost:
		return "insufficient_credits"
	c.credits -= cost
	c.advisors.append({"key": key, "rank": 1, "active_ticks": 0})
	c.ap_left += ap_per_rank(1)
	NCommLog.add(c, "techtree.advisor_hired", {"advisor": key, "cost": cost})
	c.sol_extra.append({"type": "advisor_hired", "key": key, "cost": cost})
	return ""


## AdvisorService::fire: experience is lost, the pool shrinks at once.
static func fire(c: NColony, key: String) -> bool:
	var a := get_advisor(c, key)
	if a.is_empty():
		return false
	c.advisors.erase(a)
	c.fired[key] = c.tick
	c.ap_left = maxi(0, c.ap_left - ap_per_rank(int(a["rank"])))
	return true


static func promote(c: NColony, key: String) -> String:
	var a := get_advisor(c, key)
	if a.is_empty():
		return "not_found"
	var rank := int(a["rank"])
	if rank >= 3:
		return "max_rank"
	var threshold: Variant = _cfg("rank_thresholds." + str(rank), null)
	if threshold == null or int(a["active_ticks"]) < int(threshold):
		return "not_eligible"
	var cost := int(_cfg("promotion_costs." + str(rank + 1), 0))
	if c.credits < cost:
		return "insufficient_credits"
	c.credits -= cost
	a["rank"] = rank + 1
	c.ap_left += ap_per_rank(rank + 1) - ap_per_rank(rank)
	return ""


static func upkeep_total(c: NColony) -> int:
	var n := 0
	for a in c.advisors:
		n += upkeep(int(a["rank"]))
	return n


## Sol change: upkeep (shortfall -> Nexus debt), then +1 active tick (GameTick 8d, 9).
static func process_sol(c: NColony) -> void:
	var total := upkeep_total(c)
	var pay := mini(c.credits, total)
	c.credits -= pay
	c.nexus_debt += total - pay
	for a in c.advisors:
		if not is_unavailable(a, c.tick):
			a["active_ticks"] = int(a["active_ticks"]) + 1


## AdvisorController::buildSlots: slot 1 = engineer, 2-4 = path advisors in placement order.
static func slots(c: NColony) -> Array:
	var info := slot_info(c)
	var placed := []  # [placed_at_tick, building_id] of path buildings that stand
	for bid in PATH_BUILDINGS:
		var first := -1
		for b in c.instances_of(bid):
			if int(b["level"]) > 0 and b["placed"]:
				first = int(b["placed_at_tick"]) if first < 0 else mini(first, int(b["placed_at_tick"]))
		if first >= 0:
			placed.append([first, bid])
	placed.sort()
	var path_keys := []
	for p in placed:
		path_keys.append(PATH_BUILDINGS[p[1]])
	var out := []
	for pos in range(1, 5):
		var key: String = "engineer" if pos == 1 else ("" if pos - 2 >= path_keys.size() else String(path_keys[pos - 2]))
		if key == "":
			out.append({"position": pos, "key": "", "state": "locked" if int(info["cc_level"]) < 2 else "empty", "path_open": true, "cc_required": 2})
			continue
		var locked := int(info["cc_level"]) < pos
		var a := get_advisor(c, key)
		out.append({
			"position": pos, "key": key, "path_open": false, "cc_required": pos,
			"state": "locked" if locked else ("active" if not a.is_empty() else "empty"),
			"advisor": a,
		})
	return out
