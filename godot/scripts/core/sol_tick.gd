# Port of the "Sol beenden" pipeline (App\Console\Commands\GameTick), MVP slice.
# Order mirrors GameTick::handle(): decay -> production -> food -> supply -> next Sol.
# Not ported yet: encounters, trust, credits, advisors, bar, merchant, research decay.
class_name NSolTick
extends RefCounted


static func run(c: NColony) -> void:
	var next_tick := c.tick + 1
	_decay(c)
	var share := c.staffing_share()
	_produce(c, share)
	_food(c)
	c.tick = next_tick
	c.ap_left = c.ap_base()


static func _decay(c: NColony) -> void:
	var fallback := float(NConfig.game("decay.rate", 1))
	for b in c.buildings:
		if int(b["level"]) <= 0:
			continue
		var cfg := NConfig.building(b["building_id"])
		var rate := float(cfg.get("decay_rate", fallback))
		var new_status := float(b["status"]) - rate
		if new_status <= 0.0:
			b["level"] = int(b["level"]) - 1
			b["status"] = float(cfg.get("max_status_points", 20))
			b["ap_spend"] = 0
		else:
			b["status"] = new_status


static func _produce(c: NColony, share: float) -> void:
	# Harvester: constant fresh yield until the tile is empty (GameTick::harvesterYield, no geology yet).
	for b in c.instances_of(NColony.HARVESTER):
		if int(b["level"]) <= 0 or c.tile_remaining <= 0:
			continue
		var fresh := int(NConfig.game("harvester.fresh_yield.regolith_y1_d1", 0))
		var credited := int(roundf(fresh * share))
		c.resources[NColony.REGOLITH] = int(c.resources[NColony.REGOLITH]) + credited
		c.tile_remaining = maxi(0, c.tile_remaining - credited)
	# Other buildings: cumulative production_curve (bioFacility -> Organika).
	var curves: Dictionary = NConfig.game("production_curve", {})
	for bid in curves:
		if int(bid) == NColony.HARVESTER:
			continue
		for b in c.instances_of(int(bid)):
			if int(b["level"]) <= 0:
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
