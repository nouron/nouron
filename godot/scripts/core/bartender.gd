# Port of BarService::talkToBartender & co (A40): Tomas gives advice every N Sols, by relationship level.
class_name NBartender
extends RefCounted


static func level(c: NColony) -> int:
	return int(NPathDepth.state(c, NPathDepth.CHARACTER, "bartender")["level"])


## Sols between two pieces of advice, -1 at relationship level 0 (no advice).
static func advice_every(c: NColony) -> int:
	var v: Variant = NConfig.game("bartender.advice_every_sols_by_relationship_level." + str(level(c)), null)
	return -1 if v == null else maxi(1, int(v))


static func ap_bonus(c: NColony) -> int:
	return int(NConfig.game("bartender.ap_bonus", 1)) if advice_every(c) > 0 else 0


static func talked_today(c: NColony) -> bool:
	return int(c.bartender.get("last_tick", -1)) == c.tick


static func advice_in_sols(c: NColony, t: int) -> int:
	var every := advice_every(c) if advice_every(c) > 0 else 1
	if not c.bartender.has("last_tick"):
		return 0
	return maxi(0, int(c.bartender["last_tick"]) + every - t)


static func advice_open(c: NColony) -> bool:
	return ap_bonus(c) > 0 and advice_in_sols(c, c.tick) == 0


## Advice into a chosen knowledge. {"error": "" | code, "ap_added"}.
static func talk(c: NColony, knowledge_id: int) -> Dictionary:
	var added := ap_bonus(c)
	if added <= 0:
		return {"error": "relationship_too_low"}
	if advice_in_sols(c, c.tick) > 0:
		return {"error": "cooldown_active"}
	var b := NKnowledge.bonus_target_blocker(c, knowledge_id)
	if b != "":
		return {"error": b}
	c.bartender = {"count": int(c.bartender.get("count", 0)) + 1, "last_tick": c.tick, "today": {"knowledge_id": knowledge_id, "ap_added": added}}
	NKnowledge.invest_bonus(c, knowledge_id, added, "bartender")
	return {"error": "", "ap_added": added}
