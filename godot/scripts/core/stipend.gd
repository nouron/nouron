# Kolonisten-Zulage (GDD §14) and the food outlook of the Kommandozentrale.
class_name NStipend
extends RefCounted


static func tiers() -> Array:
	var out := []
	var cfg: Dictionary = NConfig.game("stipend.tiers", {})
	for k in cfg:
		out.append({"key": k, "cost": int(cfg[k]["cost"]), "event_key": cfg[k]["event_key"], "trust": int(NConfig.game("trust.events." + str(cfg[k]["event_key"]), 0))})
	return out


## "" or stipend_already_used / stipend_no_credits / unknown_tier. One tier per Sol; effect on the next Sol's trust.
static func buy(c: NColony, tier: String) -> String:
	var t := {}
	for x in tiers():
		if x["key"] == tier:
			t = x
	if t.is_empty():
		return "unknown_tier"
	for e in c.trust_events:
		if int(e["tick"]) == c.tick + 1 and str(e["type"]).begins_with("stipend_"):
			return "stipend_already_used"
	if c.credits < int(t["cost"]):
		return "stipend_no_credits"
	c.credits -= int(t["cost"])
	c.fire_trust_event(str(t["event_key"]))
	NCommLog.add(c, "colony.stipend_purchased", {"tier": tier, "cost": int(t["cost"])})
	c.sol_extra.append({"type": "stipend", "tier": tier, "cost": int(t["cost"]), "trust": int(t["trust"])})
	return ""


## ResourceFlowService::outlook: {status ok|draining|short, sols_left, unfed, need, penalty}.
static func outlook(stock: int, harvest: int, need: int) -> Dictionary:
	if need < 1 or harvest >= need:
		return {"status": "ok", "sols_left": null, "unfed": 0, "need": need, "penalty": 0}
	var unfed := maxi(0, need - stock - harvest)
	if unfed == 0:
		return {"status": "draining", "sols_left": stock / (need - harvest), "unfed": 0, "need": need, "penalty": 0}
	var penalty := maxi(int(NConfig.game("food.hunger_base_malus", 1)), int(roundf(float(unfed) / need * int(NConfig.game("food.hunger_share_malus", 60)))))
	return {"status": "short", "sols_left": 0, "unfed": unfed, "need": need, "penalty": penalty}


static func food_outlook(c: NColony) -> Dictionary:
	return outlook(int(c.resources[NColony.ORGANIKA]), c.organics_harvest(), c.food_need())
