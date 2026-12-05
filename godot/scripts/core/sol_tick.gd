# Port of the "Sol beenden" pipeline (App\Console\Commands\GameTick), MVP slice.
# Order mirrors GameTick::handle(): decay -> production -> food -> (supply is computed live) -> next Sol.
# Not ported yet: encounters, trust, credits, advisors, bar, merchant, research decay.
class_name NSolTick
extends RefCounted


static func run(c: NColony) -> void:
	_decay(c)
	var share := c.staffing_share()
	_produce(c, share)
	_food(c)
	c.tick += 1
	c.ap_left = c.ap_base()


## GameTick::processBuildingDecay + applyLevelDown: a placed building never drops below level 1.
static func _decay(c: NColony) -> void:
	var fallback := float(NConfig.game("decay.rate", 1))
	for b in c.buildings:
		if int(b["level"]) <= 0:
			continue
		var cfg := NConfig.building(b["building_id"])
		var new_status := float(b["status"]) - float(cfg.get("decay_rate", fallback))
		if new_status <= 0.0:
			b["level"] = maxi(1, int(b["level"]) - 1)
			b["status"] = float(cfg.get("max_status_points", 20))
		else:
			b["status"] = new_status
	c.assign_zone()


static func _produce(c: NColony, share: float) -> void:
	# Harvester: constant fresh yield of its tile until the deposit is empty (harvesterYield, no geology yet).
	for b in c.instances_of(NColony.HARVESTER):
		if int(b["level"]) <= 0 or c.in_transit(b):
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
		var credited := int(roundf(fresh * share))
		c.resources[NColony.REGOLITH] = int(c.resources[NColony.REGOLITH]) + credited
		t["resource_amount"] = maxi(0, remaining - credited)
	# Other buildings: cumulative production_curve (bioFacility -> Organika).
	var curves: Dictionary = NConfig.game("production_curve", {})
	for bid in curves:
		if int(bid) == NColony.HARVESTER:
			continue
		for b in c.instances_of(int(bid)):
			if int(b["level"]) <= 0 or c.in_transit(b):
				continue
			for rid in curves[bid]:
				var base := NConfig.cumulative(curves[bid][rid], int(b["level"]))
				var yield_amt := int(roundf(base * share))
				c.resources[int(rid)] = int(c.resources.get(int(rid), 0)) + yield_amt


static func _food(c: NColony) -> void:
	var need := c.food_need()
	if need < 1:
		c.hunger_streak = 0
		return
	var stock := int(c.resources[NColony.ORGANIKA])
	c.resources[NColony.ORGANIKA] = stock - mini(stock, need)
	c.hunger_streak = 0 if stock >= need else c.hunger_streak + 1
