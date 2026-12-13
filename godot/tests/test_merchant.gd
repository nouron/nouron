# Traveling merchant port: MerchantService schedule, visit, items, buying, forecast.
extends "res://tests/test_base.gd"

const BAR := 52


func _colony(bar: bool = true) -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	if bar:
		c.buildings.append(NColony._new_row(BAR, 1, 1, 0, 2))
	c.resources[NColony.ORGANIKA] = 200
	return c


func _first_visit_tick(c: NColony) -> int:
	for t in range(1, 40):
		if NMerchant.should_spawn(c, t):
			return t
	return -1


func test_first_visit_falls_into_the_configured_window_and_needs_a_cantina() -> void:
	var c := _colony()
	var t := _first_visit_tick(c)
	ok(t >= 15 and t <= 20, "first visit Sol 15-20, got %d" % t)
	eq(NMerchant.should_spawn(_colony(false), 30), false, "no Cantina, no merchant")
	eq(NMerchant.scheduled_start(c), NMerchant.scheduled_start(c), "deterministic")


func test_visit_lasts_two_sols_with_three_items_and_next_comes_later() -> void:
	var c := _colony()
	var t := _first_visit_tick(c)
	NMerchant.spawn(c, t)
	var v: Dictionary = c.merchant_visits[0]
	eq(v["tick_start"], t)
	eq(v["tick_end"], t + 1)
	eq(v["items"].size(), 3)
	var seen := {}
	for it in v["items"]:
		ok(not seen.has(it["type"]), "no duplicate item type")
		seen[it["type"]] = true
		ok(int(it["cost"]) > 0)
	eq(NMerchant.should_spawn(c, t + 1), false, "visit running")
	var nxt := NMerchant.scheduled_start(c)
	ok(nxt - (t + 1) >= 5 and nxt - (t + 1) <= 8, "5-8 Sols after the last visit")
	c.tick = t
	ok(not NMerchant.active_visit(c).is_empty())
	c.tick = t + 2
	ok(NMerchant.active_visit(c).is_empty())


func test_commodity_lots_respect_the_food_reserve_and_are_fixed_price() -> void:
	var c := _colony()
	c.resources[NColony.ORGANIKA] = 500
	NMerchant.spawn(c, 20)
	var lots := 0
	for o in c.bar_offers:
		if int(o["visit"]) >= 0 and int(o["give_resource"]) == 5:
			lots += 1
			ok(int(o["give_amount"]) >= 15 and int(o["give_amount"]) <= 25)
			eq(int(o["get_resource"]), 1)
			eq(int(o["get_amount"]), int(o["give_amount"]) * 35)
			ok(NBar.is_fixed_price(o))
			eq(int(o["expires_tick"]), 22, "stays until the visit ends")
	ok(lots >= 2 and lots <= 3, "2-3 lots, got %d" % lots)
	var poor := _colony()
	poor.resources[NColony.ORGANIKA] = 0
	NMerchant.spawn(poor, 20)
	for o in poor.bar_offers:
		ok(not (int(o["visit"]) >= 0 and int(o["give_resource"]) == 5), "no stock, no lots")


func test_corvan_buy_offer_is_bounded_by_credits() -> void:
	var seed_value := 123
	var o := NBar.corvan_buy_offer(seed_value, 0, 3000)
	ok(not o.is_empty())
	eq(o[0], 1, "pays Credits")
	ok(int(o[3]) >= 1 and int(o[3]) <= 50)
	eq(NBar.corvan_buy_offer(seed_value, 0, 5), [], "cannot afford even the smallest unit price")


func test_item_price_uses_merchant_channel_sources() -> void:
	var c := _colony()
	eq(NMerchant.item_price(c, 800), 800)
	c.buildings.append(NColony._new_row(55, 1, 2, 0, 3))
	eq(NMerchant.item_price(c, 800), 704, "trading post level 2: -12%")
	var d := _colony()
	d.advisors.append({"key": "trader", "rank": 3, "active_ticks": 0})
	eq(NMerchant.item_price(d, 800), 800, "consul does not discount the merchant channel")


func _visit_with(c: NColony, type: String, cost: int, payload: Dictionary = {}) -> Dictionary:
	c.merchant_visits = [{"id": 1, "tick_start": c.tick, "tick_end": c.tick + 1, "was_visited": false,
		"items": [{"id": 7, "type": type, "label": type, "cost": cost, "payload": payload, "sold": false}]}]
	return c.merchant_visits[0]["items"][0]


func test_buy_blockers() -> void:
	var c := _colony()
	eq(NMerchant.buy(c, 7), "merchant_item_not_found")
	_visit_with(c, "trust_boost", 600)
	c.credits = 100
	eq(NMerchant.buy(c, 7), "insufficient_credits")
	c.credits = 1000
	c.merchant_visits[0]["tick_end"] = c.tick - 1
	eq(NMerchant.buy(c, 7), "merchant_visit_over")
	c.merchant_visits[0]["tick_end"] = c.tick + 1
	eq(NMerchant.buy(c, 7), "")
	eq(c.credits, 400)
	eq(NMerchant.buy(c, 7), "merchant_item_sold")


func test_item_effects() -> void:
	var c := _colony()
	c.credits = 5000
	_visit_with(c, "ap_flex", 800, {"amount": 7})
	var ap := c.ap_left
	eq(NMerchant.buy(c, 7), "")
	eq(c.ap_left, ap + 7)
	_visit_with(c, "information", 1200)
	eq(NMerchant.buy(c, 7), "")
	for k in c.tiles:
		ok(c.tiles[k]["is_explored"])
	var hurt := c.building(NColony.HOUSING, 1)
	hurt["status"] = 2.0
	_visit_with(c, "repair_kit", 400, {"sp_amount": 30})
	eq(NMerchant.buy(c, 7), "")
	var max_sp := float(NConfig.building(NColony.HOUSING).get("max_status_points", 20))
	eq(float(hurt["status"]), max_sp, "the most damaged building gets the kit, capped at max")
	_visit_with(c, "trust_boost", 600)
	eq(NMerchant.buy(c, 7), "")
	var fired := false
	for e in c.trust_events:
		fired = fired or e["type"] == "merchant_trust_boost"
	ok(fired)


func test_forecast_by_consul_rank() -> void:
	var c := _colony()
	var start := NMerchant.scheduled_start(c)
	c.tick = start - 1
	ok(NMerchant.forecast(c).is_empty(), "no consul, no notice")
	c.advisors.append({"key": "trader", "rank": 1, "active_ticks": 0})
	var f := NMerchant.forecast(c)
	eq(f["sols"], 1)
	eq(f["categories"], [], "rank 1 does not list the wares")
	c.tick = start - 3
	ok(NMerchant.forecast(c).is_empty(), "rank 1 announces only 1 Sol ahead")
	c.advisors[0]["rank"] = 3
	var f3 := NMerchant.forecast(c)
	eq(f3["sols"], 3)
	ok(f3["categories"].size() >= 1, "rank 3 also lists categories")


func test_sol_end_spawns_the_visit_and_state_is_saved() -> void:
	var c := _colony()
	c.tick = 0
	for i in 30:
		c.end_sol()
	ok(c.merchant_visits.size() >= 1, "a visit happened by Sol 30")
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.merchant_visits.size(), c.merchant_visits.size())
	eq(d.merchant_visits[0]["items"].size(), c.merchant_visits[0]["items"].size())
	var old := c.to_dict()
	for k in ["merchant_visits", "next_visit_id", "next_item_id"]:
		old.erase(k)
	eq(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).merchant_visits.size(), 0)


func test_accepting_a_lot_keeps_the_food_reserve() -> void:
	var c := _colony()
	c.resources[NColony.ORGANIKA] = 500
	c.ap_left = 4
	NMerchant.spawn(c, 20)
	var lot: Dictionary = c.bar_offers.filter(func(o): return int(o["visit"]) >= 0 and int(o["give_resource"]) == 5)[0]
	var keep := int(NConfig.game("merchant.commodity.sell_reserve_multiplier", 2)) * c.food_need()
	ok(keep > 0)
	c.resources[NColony.ORGANIKA] = int(lot["give_amount"]) + keep - 1  # eaten since the offer was made
	eq(NBar.accept(c, int(lot["id"])), "bar_offer_reserve_floor")
	c.resources[NColony.ORGANIKA] += 1
	eq(NBar.accept(c, int(lot["id"])), "")
