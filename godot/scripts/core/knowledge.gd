# Port of App\Services\Techtree\ResearchService (Kenntnisse): invest, per-Sol cap, level-up gates.
# Not ported: silent research / investBonus.
class_name NKnowledge
extends RefCounted

const CARTOGRAPHY := 91
const GEOLOGY := 92
const AGRONOMY := 93
const HEALTH := 94
const DEFENSE := 96


static func _row(c: NColony, id: int) -> Dictionary:
	if not c.knowledge.has(id):
		c.knowledge[id] = {"level": 0, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	return c.knowledge[id]


static func level(c: NColony, id: int) -> int:
	return int(c.knowledge.get(id, {}).get("level", 0))


static func ap_spend(c: NColony, id: int) -> int:
	return int(c.knowledge.get(id, {}).get("ap_spend", 0))


static func max_level(id: int) -> int:
	var top := 0
	for k in NConfig.knowledge(id).get("levelup_costs", {}):
		top = maxi(top, int(k))
	return top


## AP for the NEXT level (config curve minus lab discount), 0 beyond the top level.
static func cost(c: NColony, id: int) -> int:
	var raw := int(NConfig.knowledge(id).get("levelup_costs", {}).get(str(level(c, id) + 1), 0))
	return NProjectBonus.effective_knowledge_ap(c, raw) if raw > 0 else 0


## Per-Sol AP cap per knowledge (null = rule off).
static func cap() -> Variant:
	return NConfig.game("knowledge_ap_cap_per_sol.base", null)


## Cap incl. the scientist's field bonus (ResearchService).
static func cap_for(c: NColony) -> Variant:
	var base: Variant = cap()
	return null if base == null else int(base) + NAdvisor.cap_bonus(c, "scientist")


static func cap_remaining(c: NColony, id: int) -> int:
	var limit: Variant = cap_for(c)
	if limit == null:
		return -1
	var row: Dictionary = c.knowledge.get(id, {})
	var spent := int(row.get("cap_spent", 0)) if int(row.get("cap_tick", -1)) == c.tick else 0
	return maxi(0, int(limit) - spent)


static func building_met(c: NColony, id: int) -> bool:
	var ref := NConfig.ref_research(id)
	var need := int(ref.get("required_building_id", 0))
	return need <= 0 or c.level_of(need) >= int(ref.get("required_building_level", 1))


static func cc_gate_blocks(c: NColony, target_level: int) -> bool:
	var caps: Dictionary = NConfig.game("knowledge_cc_level_cap", {})
	return caps.has(str(target_level)) and c.level_of(NColony.CC) < int(caps[str(target_level)])


## "" when 1 AP may go into the knowledge (ResearchService::investBlocker order).
static func invest_blocker(c: NColony, id: int) -> String:
	if NConfig.knowledge(id).is_empty():
		return "unknown_knowledge"
	if level(c, id) >= max_level(id):
		return "max_level"
	if not building_met(c, id):
		return "requires_building"
	if cap_remaining(c, id) == 0:
		return "knowledge_ap_cap"
	if c.ap_left < 1:
		return "no_ap"
	return ""


static func levelup_blocker(c: NColony, id: int) -> String:
	if level(c, id) >= max_level(id):
		return "max_level"
	if cc_gate_blocks(c, level(c, id) + 1):
		return "knowledge_cc_gate"
	if not building_met(c, id):
		return "requires_building"
	if ap_spend(c, id) < cost(c, id):
		return "insufficient_ap_invested"
	return ""


## Level-up once the threshold is paid (free; the AP went in via invest). Returns the blocker or "".
static func levelup(c: NColony, id: int) -> String:
	var blocker := levelup_blocker(c, id)
	if blocker != "":
		return blocker
	var row := _row(c, id)
	row["level"] = int(row["level"]) + 1
	row["ap_spend"] = 0
	c.fire_trust_event("research_level_up")
	NCommLog.add(c, "techtree.level_up_finished", {"knowledge_id": id, "new_level": int(row["level"])})
	return ""


## 1 AP into a knowledge; levels up automatically when the threshold is reached and no gate holds
## (a held level keeps the AP, like the Laravel "levelup_blocked_reason" case).
static func invest(c: NColony, id: int) -> String:
	var blocker := invest_blocker(c, id)
	if blocker != "":
		return blocker
	var row := _row(c, id)
	c.ap_left -= 1
	row["ap_spend"] = mini(int(row["ap_spend"]) + 1, cost(c, id))
	row["cap_spent"] = (int(row["cap_spent"]) if int(row["cap_tick"]) == c.tick else 0) + 1
	row["cap_tick"] = c.tick
	levelup(c, id)
	return ""


## Card state for the Techtree screen: "max", "locked" (building missing), "gate" (paid, CC too low),
## "cap" (today's AP cap used up), otherwise "open".
static func status(c: NColony, id: int) -> String:
	if level(c, id) >= max_level(id):
		return "max"
	if not building_met(c, id):
		return "locked"
	if ap_spend(c, id) >= cost(c, id) and cc_gate_blocks(c, level(c, id) + 1):
		return "gate"
	if cap_remaining(c, id) == 0:
		return "cap"
	return "open"


## Player-facing text of an invest/levelup blocker (lang/de/techtree.php).
static func error_text(blocker: String) -> String:
	var key: String = {
		"no_ap": "error_insufficient_ap", "requires_building": "error_requires_building",
		"max_level": "error_max_level", "knowledge_ap_cap": "error_knowledge_ap_cap",
		"knowledge_cc_gate": "error_knowledge_cc_gate",
	}.get(blocker, "error_" + blocker)
	return NConfig.text("techtree." + key, {"cap": int(cap()) if cap() != null else 0})


## Why a knowledge may not receive bonus AP ("" = fine); ResearchService::bonusTargetBlocker.
static func bonus_target_blocker(c: NColony, id: int) -> String:
	if NConfig.knowledge(id).is_empty():
		return "entity_not_found"
	if level(c, id) >= max_level(id):
		return "max_level"
	if cc_gate_blocks(c, level(c, id) + 1):
		return "knowledge_cc_gate"
	if not building_met(c, id):
		return "requires_building"
	return ""


## Bonus AP straight into a knowledge (no AP cost, no cap), levelling silently on the way (investBonus).
static func invest_bonus(c: NColony, id: int, points: int, source: String = "") -> void:
	var blocker := bonus_target_blocker(c, id)
	if blocker != "":
		if points > 0:
			NCommLog.add(c, "knowledge.bonus_lapsed", {"knowledge_key": NConfig.knowledge_key(id), "source": source, "ap_forfeited": points, "block_reason": blocker})
		return
	var lvl_before := level(c, id)
	var lost := _invest_bonus_inner(c, id, points)  # [points, blocker]
	var up := level(c, id) > lvl_before
	NCommLog.add(c, "knowledge.bonus_breakthrough" if up else "knowledge.bonus_progress", {"knowledge_key": NConfig.knowledge_key(id), "source": source, "ap_invested": mini(points, points - int(lost[0])), "leveled_up": up, "level": level(c, id), "ap_forfeited": lost[0], "block_reason": lost[1]})


static func _invest_bonus_inner(c: NColony, id: int, points: int) -> Array:
	var row := _row(c, id)
	var remaining := maxi(0, points)
	while remaining > 0:
		var threshold := cost(c, id)
		var spend := int(row["ap_spend"])
		if spend > threshold:
			remaining += spend - threshold
			spend = threshold
		var need := threshold - spend
		if need > remaining:
			row["ap_spend"] = spend + remaining
			break
		row["ap_spend"] = threshold
		remaining -= need
		var blocker := levelup_blocker(c, id)
		if blocker != "":
			return [remaining, blocker]
		row["level"] = int(row["level"]) + 1
		row["ap_spend"] = 0
		var stop := bonus_target_blocker(c, id)
		if remaining > 0 and stop != "":
			return [remaining, stop]
	return [0, ""]
