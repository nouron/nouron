# Port of NexusImportService + ColonyController::nexusImportCompounds/nexusImportResource +
# GameTick::processNexusImportDeliveries: Uplink direct import of Werkstoffe (instant) and Regolith/Organika (delayed).
class_name NNexusImport
extends RefCounted

const UPLINK := 54


## Importable resources in display order.
static func resource_ids() -> Array:
	return [NColony.REGOLITH, NColony.COMPOUNDS, NColony.ORGANIKA]


static func base_price(res: int) -> int:
	if res == NColony.COMPOUNDS:
		return int(NConfig.game("economy.compound_import_price", 165))
	return int(NConfig.game("economy.delayed_import_price." + str(res), 0))


## Handelsvorteil of the 'nexus' channel: trading post (tier 3) + trade knowledge, silently capped.
static func advantage(c: NColony) -> Dictionary:
	var post := 0.0
	if c.level_of(NBar.TRADING_POST) >= int(NConfig.game("trading_post.nexus_tier", 3)):
		post = float(NConfig.building(NBar.TRADING_POST).get("merchant_price_bonus", 0.0))
	var know := NConfig.cumulative(NConfig.knowledge(NBar.TRADE).get("trade_price_bonus_per_lv", {}), c.knowledge_level(NBar.TRADE)) / 100.0
	var sum_bp := int(roundf(post * 10000)) + int(roundf(know * 10000))
	var cap_bp := int(roundf(float(NConfig.game("bar.trade_terms.silent_cap.nexus", 1.0)) * 10000))
	var capped := sum_bp > cap_bp
	return {"trading_post": post, "knowledge": know, "total": (cap_bp if capped else sum_bp) / 10000.0, "capped": capped}


## Credits per unit after the advantage (rounded, never below 1).
static func unit_price(c: NColony, res: int) -> int:
	var base := base_price(res)
	if base <= 0:
		return base
	var bp := int(roundf(float(advantage(c)["total"]) * 10000))
	return maxi(1, (base * (10000 - bp) + 5000) / 10000)


static func delivery_sols(c: NColony) -> int:
	var by_level: Dictionary = NConfig.game("economy.delayed_import_delivery_ticks", {})
	var top := 0
	for k in by_level:
		top = maxi(top, int(k))
	return int(by_level.get(str(mini(c.level_of(UPLINK), top)), 5))


static func _check(c: NColony, amount: int, price: int) -> String:
	if c.level_of(UPLINK) < 1:
		return "uplink_required"
	if amount < 1:
		return "invalid_amount"
	if c.credits < amount * price:
		return "credit_limit"
	return ""


static func import_compounds(c: NColony, amount: int) -> String:
	var price := unit_price(c, NColony.COMPOUNDS)
	var err := _check(c, amount, price)
	if err != "":
		return err
	c.credits -= amount * price
	c.resources[NColony.COMPOUNDS] = int(c.resources[NColony.COMPOUNDS]) + amount
	NCommLog.add(c, "colony.compounds_imported", {"amount": amount, "cost": amount * price, "unit_price": price})
	return ""


static func import_resource(c: NColony, res: int, amount: int) -> String:
	if res != NColony.REGOLITH and res != NColony.ORGANIKA:
		return "unknown_resource"
	var price := unit_price(c, res)
	var err := _check(c, amount, price)
	if err != "":
		return err
	c.credits -= amount * price
	var at := c.tick + delivery_sols(c)
	c.nexus_imports.append({"resource_id": res, "amount": amount, "deliver_at_tick": at})
	NCommLog.add(c, "colony.nexus_import_requested", {"resource_id": res, "amount": amount, "cost": amount * price, "unit_price": price, "deliver_at_tick": at})
	return ""


static func process_deliveries(c: NColony, tick: int) -> void:
	var keep := []
	for i in c.nexus_imports:
		if int(i["deliver_at_tick"]) <= tick:
			var res := int(i["resource_id"])
			c.resources[res] = int(c.resources[res]) + int(i["amount"])
			NCommLog.add(c, "colony.nexus_import_delivered", {"resource_id": res, "amount": int(i["amount"])})
		else:
			keep.append(i)
	c.nexus_imports = keep
