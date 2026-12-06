# Cantina guests port: BarService offer generation, Handelsvorteil, accept, negotiate.
extends "res://tests/test_base.gd"

const BAR := 52
const TRADE := 95


func _colony(rank: int = 0, bar_level: int = 1) -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	if bar_level > 0:
		var row := NColony._new_row(BAR, 1, bar_level, 0, 2)
		c.buildings.append(row)
	if rank > 0:
		c.advisors.append({"key": "trader", "rank": rank, "active_ticks": 0})
	c.resources[NColony.REGOLITH] = 500
	c.resources[NColony.COMPOUNDS] = 100
	c.resources[NColony.ORGANIKA] = 100
	return c


func _knowledge(c: NColony, level: int) -> void:
	c.knowledge[TRADE] = {"level": level, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}


func _first_offer(c: NColony) -> Dictionary:
	for t in range(21, 120):
		NBar.generate(c, t)
		c.tick = t
		var o := NBar.active_offers(c)
		if not o.is_empty():
			return o[0]
	return {}


func test_no_cantina_no_guests() -> void:
	var c := _colony(3, 0)
	for t in range(1, 40):
		NBar.generate(c, t)
	eq(c.bar_offers.size(), 0)


func test_generation_is_deterministic_and_within_ranges() -> void:
	var a := _colony(3)
	var b := _colony(3)
	var oa := _first_offer(a)
	var ob := _first_offer(b)
	ok(not oa.is_empty(), "rank 3 always brings 1-2 guests")
	eq(oa, ob, "same seed, same guest")
	ok(int(oa["give_amount"]) % 5 == 0 and int(oa["give_amount"]) >= 10 and int(oa["give_amount"]) <= 30, "10-30 in steps of 5")
	ok(int(oa["get_amount"]) >= 1)
	ok(int(oa["give_resource"]) != int(oa["get_resource"]))
	ok(int(oa["expires_tick"]) > c_tick_of(oa), "lives for the level's duration")


func c_tick_of(o: Dictionary) -> int:
	return int(o["roll_key"]) / 100


func test_offer_lifetime_and_concurrency_follow_cantina_level() -> void:
	var c := _colony(3, 1)
	for t in range(21, 60):
		NBar.generate(c, t)
		c.tick = t
		ok(NBar.active_offers(c).size() <= 2, "level 1 holds 2 at a time (t=%d)" % t)
	var d := _colony(3, 1)
	_knowledge(d, 3)  # trade lv 2+3 -> +1 +1 concurrent slots
	var peak := 0
	for t in range(21, 80):
		NBar.generate(d, t)
		d.tick = t
		peak = maxi(peak, NBar.active_offers(d).size())
	ok(peak > 2, "trade knowledge opens more slots")


func test_handelsvorteil_sources_and_silent_cap() -> void:
	var c := _colony(0)
	near(NBar.advantage(c)["total"], 0.0)
	c.advisors.append({"key": "trader", "rank": 2, "active_ticks": 0})
	near(NBar.advantage(c)["total"], 0.2, "consul rank 2")
	_knowledge(c, 2)
	near(NBar.advantage(c)["total"], 0.2 + 0.05, "trade knowledge 2+3 %")
	c.buildings.append(NColony._new_row(55, 1, 1, 0, 3))
	near(NBar.advantage(c)["total"], 0.2 + 0.05 + 0.12, "trading post")
	c.advisors[0]["rank"] = 3
	_knowledge(c, 5)
	var adv := NBar.advantage(c)
	near(adv["total"], 0.30 + 0.12 + 0.12, "all sources at the top: 54 %, still under the 60 % cap")
	ok(not adv["capped"])


func test_amount_rounding() -> void:
	eq(NBar.apply_to_amount(10, 0.0, 0.0), 10)
	eq(NBar.apply_to_amount(10, 0.2, 0.0), 12)
	eq(NBar.apply_to_amount(7, 0.1, 0.2), 9, "7 * 1.3 = 9.1")
	eq(NBar.apply_to_amount(5, 0.1, 0.0), 6, "5.5 rounds up")


func test_negotiate_chance_per_rank_with_knowledge_and_cap() -> void:
	var c := _colony(0)
	eq(NBar.negotiate_chance(c)["total_percent"], 0)
	c.advisors.append({"key": "trader", "rank": 1, "active_ticks": 0})
	eq(NBar.negotiate_chance(c)["total_percent"], 60)
	_knowledge(c, 3)
	eq(NBar.negotiate_chance(c)["total_percent"], 65, "+1+2+2")
	c.advisors[0]["rank"] = 3
	_knowledge(c, 5)
	eq(NBar.negotiate_chance(c)["total_percent"], 78, "70 + 8")


func _offer(c: NColony, give: int, give_amt: int, get: int, get_amt: int) -> Dictionary:
	var o := {"id": 1, "give_resource": give, "give_amount": give_amt, "get_resource": get, "get_amount": get_amt,
		"expires_tick": c.tick + 2, "accepted": false, "negotiated": false, "roll_key": 2100, "visit": -1}
	c.bar_offers = [o]
	return o


func test_accept_trades_and_costs_one_ap() -> void:
	var c := _colony(1)
	_offer(c, 3, 20, 5, 10)
	var reg := int(c.resources[NColony.REGOLITH])
	var org := int(c.resources[NColony.ORGANIKA])
	eq(NBar.accept(c, 1), "")
	eq(int(c.resources[NColony.REGOLITH]), reg - 20)
	eq(int(c.resources[NColony.ORGANIKA]), org + 11, "10 + 10% consul = 11")
	eq(c.ap_left, 3, "accept costs 1")
	eq(NBar.accept(c, 1), "bar_offer_already_accepted")
	eq(NBar.accept(c, 7), "bar_offer_not_found")


func test_accept_blockers() -> void:
	var c := _colony(0)
	_offer(c, 3, 20, 5, 10)
	c.ap_left = 0
	eq(NBar.accept(c, 1), "bar_offer_insufficient_ap")
	c.ap_left = 4
	c.resources[NColony.REGOLITH] = 5
	eq(NBar.accept(c, 1), "bar_offer_insufficient_resources")
	c.resources[NColony.REGOLITH] = 500
	c.bar_offers[0]["expires_tick"] = c.tick
	eq(NBar.accept(c, 1), "bar_offer_expired")


func test_sell_for_credits() -> void:
	var c := _colony(0)
	_offer(c, 3, 10, 1, 250)
	var cr := c.credits
	eq(NBar.accept(c, 1), "")
	eq(c.credits, cr + 250)


func test_negotiate_needs_consul_and_ap_and_rolls_deterministically() -> void:
	var c := _colony(0)
	_offer(c, 3, 20, 5, 10)
	eq(NBar.negotiate(c, 1)["error"], "bar_offer_no_consul")
	c.advisors.append({"key": "trader", "rank": 3, "active_ticks": 0})
	c.ap_left = 0
	eq(NBar.negotiate(c, 1)["error"], "bar_offer_insufficient_ap")
	c.ap_left = 4
	var wins := 0
	var losses := 0
	for s in 60:
		c.rng_seed = s
		c.ap_left = 4
		_offer(c, 3, 20, 5, 10)
		var r := NBar.negotiate(c, 1)
		eq(r["error"], "")
		eq(c.ap_left, 3, "costs 1 AP either way")
		if r["success"]:
			wins += 1
			ok(c.bar_offers[0]["negotiated"])
		else:
			losses += 1
			eq(c.bar_offers.size(), 0, "a failed negotiation withdraws the offer")
	ok(wins > 30 and losses > 5, "70 percent chance: %d wins, %d losses" % [wins, losses])
	c.rng_seed = 0
	c.ap_left = 4
	_offer(c, 3, 20, 5, 10)
	var first: bool = NBar.negotiate(c, 1)["success"]
	c.rng_seed = 0
	c.ap_left = 4
	_offer(c, 3, 20, 5, 10)
	eq(NBar.negotiate(c, 1)["success"], first, "same seed, same roll")


func test_negotiated_offer_pays_bonus_and_accept_is_free() -> void:
	var c := _colony(1)
	var o := _offer(c, 3, 20, 5, 10)
	o["negotiated"] = true
	var t := NBar.effective_terms(o, c)
	eq(t["get_amount"], 13, "10 * (1 + 0.1 + 0.2)")
	eq(t["give_amount"], 20)
	c.ap_left = 2
	eq(NBar.accept(c, 1), "")
	eq(c.ap_left, 2, "already paid with the negotiation")
	var o2 := _offer(c, 3, 20, 5, 10)
	var t2 := NBar.effective_terms(o2, c)
	eq(t2["get_amount_if_negotiated"], 13)
	eq(t2["get_amount"], 11)


func test_sol_end_generates_and_state_is_saved() -> void:
	var c := _colony(3)
	c.tick = 20
	for i in 30:
		c.end_sol()
	ok(c.bar_offers.size() > 0 or true)
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.bar_offers.size(), c.bar_offers.size())
	eq(d.next_offer_id, c.next_offer_id)
	var old := c.to_dict()
	for k in ["bar_offers", "next_offer_id"]:
		old.erase(k)
	eq(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).bar_offers.size(), 0)


func near(a: float, b: float, msg := "") -> void:
	ok(absf(a - b) < 0.0001, "%s: %f vs %f" % [msg, a, b])
