# Port of MerchantService: the traveling merchant Corvan (visits, special wares, everyday lots).
class_name NMerchant
extends RefCounted

const LOT_SLOT := 50
const BUY_SLOT := 99


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("merchant." + path, fallback)


static func _target(c: NColony, anchor: int, lo: int, hi: int) -> int:
	return NBar._pr(c.rng_seed + 1009 + (anchor + 1) * 7919, lo, hi)


static func scheduled_start(c: NColony) -> int:
	if c.merchant_visits.is_empty():
		return _target(c, -1, int(_cfg("first_appearance_min", 15)), int(_cfg("first_appearance_max", 20)))
	var last_end := -1
	for v in c.merchant_visits:
		last_end = maxi(last_end, int(v["tick_end"]))
	return last_end + _target(c, last_end, int(_cfg("interval_min", 10)), int(_cfg("interval_max", 15)))


static func should_spawn(c: NColony, t: int) -> bool:
	if c.level_of(NBar.BAR) < 1 or t < int(_cfg("first_appearance_min", 15)):
		return false
	for v in c.merchant_visits:
		if int(v["tick_end"]) >= t:
			return false
	return t >= scheduled_start(c)


static func active_visit(c: NColony) -> Dictionary:
	for v in c.merchant_visits:
		if int(v["tick_start"]) <= c.tick and int(v["tick_end"]) >= c.tick:
			return v
	return {}


static func _pick(c: NColony, pool: Array, count: int, t: int) -> Array:
	var avail := pool.duplicate()
	var out := []
	for i in mini(count, avail.size()):
		var idx := NBar._pr(c.rng_seed + 997 + t * 31 + i * 127, 0, avail.size() - 1)
		out.append(avail[idx])
		avail.remove_at(idx)
	return out


static func spawn(c: NColony, t: int) -> void:
	var items: Dictionary = _cfg("items", {})
	if items.is_empty():
		return
	var end := t + int(_cfg("duration_ticks", 2)) - 1
	var visit := {"id": c.next_visit_id, "tick_start": t, "tick_end": end, "was_visited": false, "items": []}
	c.next_visit_id += 1
	for type in _pick(c, items.keys(), int(_cfg("items_count", 3)), t):
		var def: Dictionary = items[type]
		var payload := {}
		if def.has("ap_amount"):
			payload["amount"] = int(def["ap_amount"])
		if def.has("sp_amount"):
			payload["sp_amount"] = int(def["sp_amount"])
		visit["items"].append({"id": c.next_item_id, "type": type, "label": def.get("label", type),
			"cost": int(def.get("cost", 0)), "payload": payload, "sold": false})
		c.next_item_id += 1
	c.merchant_visits.append(visit)
	NCommLog.add(c, "merchant.visit", {"visit_id": int(visit["id"])})
	_commodity(c, visit, t, end + 1)


static func _offer(c: NColony, visit: int, terms: Array, expires: int, t: int, slot: int) -> void:
	c.bar_offers.append({"id": c.next_offer_id, "give_resource": terms[0], "give_amount": terms[1],
		"get_resource": terms[2], "get_amount": terms[3], "expires_tick": expires,
		"accepted": false, "negotiated": false, "roll_key": NBar.roll_key(t, slot), "visit": visit})
	c.next_offer_id += 1


static func _commodity(c: NColony, visit: Dictionary, t: int, expires: int) -> void:
	var cm: Dictionary = _cfg("commodity", {})
	if cm.is_empty():
		return
	var res := int(cm.get("sell_resource_id", 5))
	var price := int(cm.get("sell_price_per_unit", 35))
	var available := maxi(0, int(c.resources.get(res, 0)) - int(cm.get("sell_reserve_multiplier", 2)) * c.food_need())
	var lots := NBar._pr(c.rng_seed + 331 + t * 71, int(cm.get("sell_lot_count_min", 2)), int(cm.get("sell_lot_count_max", 3)))
	for i in lots:
		var size := NBar._pr(c.rng_seed + 4441 + t * 211 + i * 17, int(cm.get("sell_lot_size_min", 15)), int(cm.get("sell_lot_size_max", 25)))
		if size > available:
			break
		available -= size
		_offer(c, visit["id"], [res, size, NBar.CREDITS, size * price], expires, t, LOT_SLOT + i)
	var buy := NBar.corvan_buy_offer(c.rng_seed + 8887 + t * 349, NBar.trader_rank(c), c.credits)
	if not buy.is_empty():
		_offer(c, visit["id"], buy, expires, t, BUY_SLOT)


## Merchant channel: only the trading post discounts (consul/knowledge do not); capped silently.
static func item_price(c: NColony, base: int) -> int:
	var post := 0.0
	if c.level_of(NBar.TRADING_POST) >= int(NConfig.game("trading_post.merchant_tier", 2)):
		post = float(NConfig.building(NBar.TRADING_POST).get("merchant_price_bonus", 0.0))
	var bp := int(roundf(minf(post, float(NConfig.game("bar.trade_terms.silent_cap.merchant", 1.0))) * 10000))
	return (base * (10000 - bp) + 5000) / 10000


static func find_item(c: NColony, id: int) -> Array:
	for v in c.merchant_visits:
		for it in v["items"]:
			if int(it["id"]) == id:
				return [v, it]
	return []


static func buy(c: NColony, id: int) -> String:
	var f := find_item(c, id)
	if f.is_empty():
		return "merchant_item_not_found"
	var v: Dictionary = f[0]
	var it: Dictionary = f[1]
	if it["sold"]:
		return "merchant_item_sold"
	if int(v["tick_start"]) > c.tick or int(v["tick_end"]) < c.tick:
		return "merchant_visit_over"
	var price := item_price(c, int(it["cost"]))
	if c.credits < price:
		return "insufficient_credits"
	c.credits -= price
	_apply(c, it)
	it["sold"] = true
	NCommLog.add(c, "trade.merchant_purchase")
	return ""


static func _apply(c: NColony, it: Dictionary) -> void:
	match str(it["type"]):
		"repair_kit":
			var worst := {}
			var ratio := INF
			for b in c.buildings:
				if int(b["level"]) < 1:
					continue
				var mx := maxf(1.0, float(NConfig.building(int(b["building_id"])).get("max_status_points", 20)))
				if float(b["status"]) / mx < ratio:
					ratio = float(b["status"]) / mx
					worst = b
			if not worst.is_empty():
				var mx2 := maxf(1.0, float(NConfig.building(int(worst["building_id"])).get("max_status_points", 20)))
				worst["status"] = minf(mx2, float(worst["status"]) + int(it["payload"].get("sp_amount", 30)))
		"trust_boost":
			c.fire_trust_event("merchant_trust_boost")
		"information":
			for k in c.tiles:
				c.tiles[k]["is_explored"] = true
		"ap_flex", "ap_targeted":
			c.ap_left += int(it["payload"].get("amount", 15))


## Marktbericht: {} (no notice) or {sols, tick, categories}; categories only from the top consul rank.
static func forecast(c: NColony) -> Dictionary:
	var rank := NBar.trader_rank(c)
	var lead := int((_cfg("forecast_sols", [0]) as Array)[mini(rank, 3)])
	if rank < 1 or lead < 1 or not active_visit(c).is_empty() or c.level_of(NBar.BAR) < 1:
		return {}
	var start := maxi(scheduled_start(c), c.tick + 1)
	if start - c.tick > lead:
		return {}
	var cats := []
	if rank >= int(_cfg("forecast_inventory_min_rank", 3)):
		var map: Dictionary = _cfg("forecast_categories", {})
		var present := {}
		for type in _pick(c, (_cfg("items", {}) as Dictionary).keys(), int(_cfg("items_count", 3)), start):
			present[map.get(type, type)] = true
		for cat in map.values():
			if present.has(cat) and not cats.has(cat):
				cats.append(cat)
	return {"sols": start - c.tick, "tick": start, "categories": cats}
