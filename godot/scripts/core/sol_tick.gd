# Port of the "Sol beenden" pipeline (App\Console\Commands\GameTick), MVP slice.
# Order mirrors GameTick::handle(): decay -> production -> food -> (supply is computed live) -> next Sol.
# Not ported yet: encounters, credits, advisors, bar, merchant, research decay.
class_name NSolTick
extends RefCounted


static func run(c: NColony) -> void:
	c.sol_events = []
	NHangar.process_deliveries(c, c.tick + 1)
	NNexusImport.process_deliveries(c, c.tick + 1)
	NHangar.process_missions(c, c.tick + 1)
	_decay(c)
	var share := c.staffing_share()
	_produce(c, share)
	_food(c)
	NEncounter.process(c)
	_trust(c)
	_credits(c)
	NAdvisor.process_sol(c)
	NBar.generate(c, c.tick + 1)
	if NMerchant.should_spawn(c, c.tick + 1):
		NMerchant.spawn(c, c.tick + 1)
		c.sol_events.append({"type": "merchant"})
	var fired := NBarEncounter.generate(c, c.tick + 1)
	NBarConcern.generate(c, c.tick + 1, fired)
	NBarInfo.generate(c, c.tick + 1)
	var story := NBarInfo.story(c, c.tick + 1)
	if story != "":
		NCodex.record_progress(story)
		NPathDepth.mark_met(c, story)
	NBarEncounter.pay_contract(c, c.tick + 1)
	c.tick += 1
	c.ap_left = c.ap_total()
	NRun.process(c)
	c.sol_events.append_array(c.sol_extra)
	c.sol_extra = []


## GameTick::processBuildingDecay + applyLevelDown: a placed building never drops below level 1.
static func _decay(c: NColony) -> void:
	var fallback := float(NConfig.game("decay.rate", 1))
	for b in c.buildings:
		if int(b["level"]) <= 0:
			continue
		var cfg := NConfig.building(b["building_id"])
		var new_status := float(b["status"]) - float(cfg.get("decay_rate", fallback))
		if new_status <= 0.0:
			c.forced_level_down(b)
		else:
			b["status"] = new_status
	c.assign_zone()


## What the coming Sol end brings in, by source (ResourceFlowService). Single source for tick and popups.
static func production(c: NColony, share: float) -> Dictionary:
	var out := {"harvester": 0, "geology": 0, "agrardom": 0, "agronomy": 0, "other": {}, "digs": []}
	# Geology adds its curve ONCE per colony, to the first harvester that actually yields.
	var geology := NConfig.cumulative(NConfig.game("geology_harvester_bonus_per_level", {}), c.knowledge_level(NKnowledge.GEOLOGY))
	var geology_applied := false
	# Harvester: constant fresh yield of its tile until the deposit is empty (harvesterYield).
	for b in c.instances_of(NColony.HARVESTER):
		if int(b["level"]) <= 0 or c.in_transit(b) or int(b["instability_outage_until"]) >= c.tick + 1:
			continue
		var t := c.tile(b["tile_x"], b["tile_y"])
		if t.is_empty():
			continue
		var cfg_max := int(NConfig.game("harvester.resource_max." + t["tile_type"], 0))
		if cfg_max <= 0:
			continue  # not a regolith tile — nothing to extract
		var remaining := mini(int(t["resource_amount"]), cfg_max)
		var fresh := int(NConfig.game("harvester.fresh_yield." + t["tile_type"], 0))
		if remaining <= 0 or fresh <= 0:
			continue
		var credited := int(roundf((fresh + (0 if geology_applied else geology)) * share))
		geology_applied = true
		var own := int(roundf(fresh * share))
		out["harvester"] += own
		out["geology"] += credited - own
		out["digs"].append({"tile": t, "remaining": remaining, "amount": credited})
	# Agronomy: flat Organika bonus, only while a bio facility stands (GameTick::generateAgronomyBonus).
	if c.level_of(NColony.BIO) > 0:
		var bonus := NConfig.cumulative(NConfig.game("agronomy_agrardom_bonus_per_level", {}), c.knowledge_level(NKnowledge.AGRONOMY))
		out["agronomy"] = int(roundf(bonus * share))
	# Other buildings: cumulative production_curve (bioFacility -> Organika).
	var curves: Dictionary = NConfig.game("production_curve", {})
	for bid in curves:
		if int(bid) == NColony.HARVESTER:
			continue
		for b in c.instances_of(int(bid)):
			if int(b["level"]) <= 0 or c.in_transit(b):
				continue
			for rid in curves[bid]:
				var yield_amt := int(roundf(NConfig.cumulative(curves[bid][rid], int(b["level"])) * share))
				if int(rid) == NColony.ORGANIKA:
					out["agrardom"] += yield_amt
				else:
					out["other"][int(rid)] = int(out["other"].get(int(rid), 0)) + yield_amt
	return out


static func _produce(c: NColony, share: float) -> void:
	var p := production(c, share)
	for dig in p["digs"]:
		c.resources[NColony.REGOLITH] = int(c.resources[NColony.REGOLITH]) + int(dig["amount"])
		dig["tile"]["resource_amount"] = maxi(0, int(dig["remaining"]) - int(dig["amount"]))
	c.resources[NColony.ORGANIKA] = int(c.resources[NColony.ORGANIKA]) + int(p["agronomy"]) + int(p["agrardom"])
	for rid in p["other"]:
		c.resources[rid] = int(c.resources.get(rid, 0)) + int(p["other"][rid])


static func _food(c: NColony) -> void:
	var need := c.food_need()
	var prev_streak := c.hunger_streak
	c.hunger_streak = 0
	c.hunger_unfed = 0
	c.hunger_need = 0
	if need < 1:
		return
	var stock := int(c.resources[NColony.ORGANIKA])
	c.resources[NColony.ORGANIKA] = stock - mini(stock, need)
	if stock >= need:
		c.fire_trust_event("well_fed", c.tick + 1)
	else:
		c.hunger_streak = 1 + (prev_streak if prev_streak > 0 else 0)
		c.hunger_unfed = need - stock
		c.hunger_need = need


## GameTick::generatePassiveCredits: Nexus subsidy + Uplink relay bonus while a Command Center stands.
static func _credits(c: NColony) -> void:
	if c.level_of(NColony.CC) <= 0:
		return
	var total := int(NConfig.game("credits.nexus_subsidy", 30)) + c.level_of(54) * int(NConfig.game("credits.relay_bonus_per_uplink_level", 20))
	c.credits += total
	if total > 0:
		NCommLog.add(c, "colony.passive_credits", {"total": total})


## GameTick step 8b: TrustService::calculateAndStore for the Sol being processed (tick + 1).
static func _trust(c: NColony) -> void:
	c.trust = int(NTrust.breakdown(c, c.tick + 1)["total"])
