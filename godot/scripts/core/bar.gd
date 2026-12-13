# Port of BarService (Cantina guests): offer generation, Handelsvorteil (TradeAdvantageService),
# accept and negotiate. Encounters, concerns and the bartender are separate blocks.
class_name NBar
extends RefCounted

const BAR := 52
const TRADING_POST := 55
const TRADE := 95
const CREDITS := 1
const TRADEABLE := [3, 4, 5]


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("bar." + path, fallback)


static func _pr(seed_value: int, lo: int, hi: int) -> int:
	if hi <= lo:
		return lo
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(seed_value)  # small neighbouring seeds would otherwise give correlated first draws
	return rng.randi_range(lo, hi)


static func trader_rank(c: NColony) -> int:
	var a := NAdvisor.active(c, "trader")
	return 0 if a.is_empty() else int(a["rank"])


static func roll_key(tick: int, slot: int) -> int:
	return tick * 100 + slot


static func balance(c: NColony, res: int) -> int:
	return c.credits if res == CREDITS else int(c.resources.get(res, 0))


static func _add(c: NColony, res: int, amount: int) -> void:
	if res == CREDITS:
		c.credits += amount
	else:
		c.resources[res] = int(c.resources.get(res, 0)) + amount


static func active_offers(c: NColony) -> Array:
	var out := []
	for o in c.bar_offers:
		if int(o["expires_tick"]) > c.tick and not o["accepted"]:
			out.append(o)
	return out


static func find(c: NColony, id: int) -> Dictionary:
	for o in c.bar_offers:
		if int(o["id"]) == id:
			return o
	return {}


# ── generation (generateOffersForColony) ──────────────────────────────────────

static func _trade_slot_bonus(c: NColony) -> int:
	return NConfig.cumulative(NConfig.knowledge(TRADE).get("bar_offer_boost_per_lv", {}), c.knowledge_level(TRADE))


static func _barter(seed_value: int, prices: Dictionary) -> Array:
	var give: int = TRADEABLE[_pr(seed_value + 4, 0, TRADEABLE.size() - 1)]
	var get: int = TRADEABLE[_pr(seed_value + 5, 0, TRADEABLE.size() - 1)]
	if get == give:
		get = TRADEABLE[(_pr(seed_value + 5, 0, TRADEABLE.size() - 1) + 1) % TRADEABLE.size()]
	var give_amt := _pr(seed_value + 6, 2, 6) * 5
	var give_price := float(prices.get(str(give), 40)) * give_amt
	var get_price := float(prices.get(str(get), 40))
	return [give, give_amt, get, maxi(1, int(roundf(give_price / get_price)))]


static func _regolith_sell(seed_value: int, prices: Dictionary) -> Array:
	var variance := float(_cfg("price_variance", 0.2))
	var give_amt := _pr(seed_value + 8, 2, 6) * 5
	var base := float(prices.get("3", 25))
	var raw := base * (1.0 + (_pr(seed_value + 9, -10, 10) / 100.0) * (variance / 0.2))
	return [3, give_amt, CREDITS, maxi(1, int(roundf(maxf(0.01, raw) * give_amt)))]


## New guests for Sol t (the Sol being processed). Needs a built Cantina.
static func generate(c: NColony, t: int) -> void:
	var level := c.level_of(BAR)
	if level < 1:
		return
	var kept := []
	for o in c.bar_offers:
		if int(o["expires_tick"]) > t:
			kept.append(o)
	c.bar_offers = kept
	var rank := trader_rank(c)
	var gc: Array = _cfg("guest_count", [[0, 1]])[mini(rank, 3)]
	var guests := _pr(c.rng_seed + 997 + t * 31, int(gc[0]), int(gc[1]))
	if guests < 1:
		return
	var max_concurrent := int(_cfg("level_max_concurrent." + str(level), 2)) + _trade_slot_bonus(c)
	var active := 0
	for o in c.bar_offers:
		if int(o["expires_tick"]) > t and not o["accepted"] and int(o["visit"]) < 0:
			active += 1
	guests = mini(guests, maxi(0, max_concurrent - active))
	if guests < 1:
		return
	var expires := t + int(_cfg("level_offer_duration." + str(level), _cfg("offer_duration", 2)))
	var prices: Dictionary = _cfg("base_prices", {})
	for i in guests:
		var seed_value := c.rng_seed + 1009 + t * 127 + i * 37
		var terms: Array = _regolith_sell(seed_value, prices) if _pr(seed_value + 20, 0, 99) < int(_cfg("regolith_sell_offer_chance_pct", 12)) else _barter(seed_value, prices)
		c.bar_offers.append({
			"id": c.next_offer_id, "give_resource": terms[0], "give_amount": terms[1],
			"get_resource": terms[2], "get_amount": terms[3], "expires_tick": expires,
			"accepted": false, "negotiated": false, "roll_key": roll_key(t, i), "visit": -1,
		})
		c.next_offer_id += 1


# ── Handelsvorteil ────────────────────────────────────────────────────────────

## TradeAdvantageService::forChannel('bar'): additive sources, silently capped.
static func advantage(c: NColony) -> Dictionary:
	var consul := float(_cfg("trader_discount", [])[mini(trader_rank(c), 3)]) if not (_cfg("trader_discount", []) as Array).is_empty() else 0.0
	var post := 0.0
	if c.level_of(TRADING_POST) >= 1:
		post = float(NConfig.building(TRADING_POST).get("merchant_price_bonus", 0.0))
	var know := NConfig.cumulative(NConfig.knowledge(TRADE).get("trade_price_bonus_per_lv", {}), c.knowledge_level(TRADE)) / 100.0
	var sum_bp := int(roundf(consul * 10000)) + int(roundf(post * 10000)) + int(roundf(know * 10000))
	var cap_bp := int(roundf(float(_cfg("trade_terms.silent_cap.bar", 1.0)) * 10000))
	var capped := sum_bp > cap_bp
	var total_bp := cap_bp if capped else sum_bp
	return {"consul": consul, "trading_post": post, "knowledge": know, "total": total_bp / 10000.0, "capped": capped}


static func apply_to_amount(amount: int, total: float, extra: float = 0.0) -> int:
	var bp := int(roundf(total * 10000)) + int(roundf(extra * 10000))
	return (amount * (10000 + bp) + 5000) / 10000


static func negotiation_bonus(c: NColony) -> float:
	return float(_cfg("negotiate_bonus", [])[clampi(maxi(1, trader_rank(c)), 0, 3)])


static func negotiate_chance(c: NColony) -> Dictionary:
	var rank := trader_rank(c)
	var base := int(roundf(float(_cfg("negotiate_success_chance", [])[mini(rank, 3)]) * 100))
	var bonus := NConfig.cumulative(NConfig.knowledge(TRADE).get("negotiate_chance_bonus_per_lv", {}), c.knowledge_level(TRADE)) if rank > 0 else 0
	var max_pct := int(roundf(float(_cfg("trade_terms.negotiate_chance_max", 1.0)) * 100))
	return {"rank": rank, "base_percent": base, "knowledge_percent": bonus, "total_percent": mini(base + bonus, max_pct), "capped": base + bonus > max_pct}


## Corvan's lots (merchant visit, Credits on the Get side) are fixed price.
static func is_fixed_price(o: Dictionary) -> bool:
	return bool(_cfg("trade_terms.fixed_price_offers", true)) and int(o["visit"]) >= 0 and int(o["get_resource"]) == CREDITS


## The terms an offer executes at (effectiveTerms): Get side = base x (1 + advantage + bonus once negotiated).
static func effective_terms(o: Dictionary, c: NColony) -> Dictionary:
	var fixed := is_fixed_price(o)
	var negotiated: bool = not fixed and bool(o["negotiated"])
	var adv := {"total": 0.0} if fixed else advantage(c)
	var bonus := 0.0 if fixed else negotiation_bonus(c)
	var base_get := int(o["get_amount"])
	return {
		"give_resource": int(o["give_resource"]), "give_amount": int(o["give_amount"]), "get_resource": int(o["get_resource"]),
		"get_amount": apply_to_amount(base_get, adv["total"], bonus if negotiated else 0.0),
		"base_get_amount": base_get, "fixed_price": fixed, "negotiated": negotiated,
		"negotiation_bonus_offered": bonus,
		"get_amount_if_negotiated": -1 if (fixed or negotiated) else apply_to_amount(base_get, adv["total"], bonus),
		"advantage": adv,
	}


# ── actions ───────────────────────────────────────────────────────────────────

static func accept(c: NColony, id: int) -> String:
	var o := find(c, id)
	if o.is_empty():
		return "bar_offer_not_found"
	if o["accepted"]:
		return "bar_offer_already_accepted"
	if int(o["expires_tick"]) <= c.tick:
		return "bar_offer_expired"
	var ap := 0 if o["negotiated"] else int(_cfg("ap_cost_accept", 1))
	if ap > 0 and c.ap_left < ap:
		return "bar_offer_insufficient_ap"
	var t := effective_terms(o, c)
	if balance(c, t["give_resource"]) < int(t["give_amount"]):
		return "bar_offer_insufficient_resources"
	# Corvan's Organika lots must leave the colony its food reserve, also if stock fell since the offer.
	var cm: Dictionary = NConfig.game("merchant.commodity", {})
	if int(o["visit"]) >= 0 and int(t["give_resource"]) == int(cm.get("sell_resource_id", 5)):
		if balance(c, t["give_resource"]) - int(t["give_amount"]) < int(cm.get("sell_reserve_multiplier", 2)) * c.food_need():
			return "bar_offer_reserve_floor"
	var guest: Variant = NPresence.figures(c, c.tick).get("offer_%d" % id, {}).get("slug", null)
	_add(c, t["give_resource"], -int(t["give_amount"]))
	_add(c, t["get_resource"], int(t["get_amount"]))
	o["accepted"] = true
	c.ap_left -= ap
	NCommLog.add(c, "trade.bar_accepted")
	if guest is String:  # codex only for the bar_trade figures, every guest counts as met
		if NConfig.characters()[guest].get("game_role", "") == "bar_trade":
			NCodex.record_progress(guest)
		NPathDepth.mark_met(c, guest)
	return ""


## Returns {"error": "" or blocker, "success": bool}. Costs AP on success and failure; a failure withdraws the offer.
static func negotiate(c: NColony, id: int) -> Dictionary:
	var o := find(c, id)
	var err := ""
	if o.is_empty():
		err = "bar_offer_not_found"
	elif o["accepted"]:
		err = "bar_offer_already_accepted"
	elif o["negotiated"]:
		err = "bar_offer_already_negotiated"
	elif int(o["expires_tick"]) <= c.tick:
		err = "bar_offer_expired"
	elif is_fixed_price(o):
		err = "bar_offer_not_negotiable"
	elif trader_rank(c) < 1:
		err = "bar_offer_no_consul"
	else:
		var ap := int(_cfg("ap_cost_negotiate", 2))
		if ap > 0 and c.ap_left < ap:
			err = "bar_offer_insufficient_ap"
		elif balance(c, int(o["give_resource"])) < int(o["give_amount"]):
			err = "bar_offer_insufficient_resources"
	if err != "":
		return {"error": err, "success": false}
	c.ap_left -= int(_cfg("ap_cost_negotiate", 2))
	var chance := int(negotiate_chance(c)["total_percent"])
	var success := _pr(c.rng_seed + int(o["roll_key"]) * 7919 + c.tick * 131, 0, 99) < chance
	if success:
		o["negotiated"] = true
	else:
		c.bar_offers.erase(o)
	return {"error": "", "success": success}


## Corvan's buy lot (buildCorvanBuyOffer): [give Credits, price, get resource, amount] or [] when too pricey for the Credits.
static func corvan_buy_offer(seed_value: int, rank: int, credits: int) -> Array:
	var prices: Dictionary = _cfg("base_prices", {})
	var variance := float(_cfg("price_variance", 0.2))
	var get_res: int
	if rank >= 3 and _pr(seed_value + 10, 0, 99) < int(float(NConfig.game("merchant.commodity.compounds_bias_at_rank3", 0.5)) * 100):
		get_res = 4
	else:
		get_res = TRADEABLE[_pr(seed_value + 1, 0, TRADEABLE.size() - 1)]
	var amount := _pr(seed_value + 2, 1, 5) * 10
	var raw := float(prices.get(str(get_res), 40)) * (1.0 + (_pr(seed_value + 3, -10, 10) / 100.0) * (variance / 0.2))
	var unit := maxf(0.01, raw)
	var cap := maxi(10, int(floorf(credits * 0.35)))
	if unit > cap:
		return []
	amount = mini(amount, maxi(1, int(floorf(cap / unit))))
	return [CREDITS, maxi(1, int(roundf(unit * amount))), get_res, amount]
