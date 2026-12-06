# Cantina encounters (3a): wager / auction / contract.
extends "res://tests/test_base.gd"


func _colony(level: int = 1) -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	c.buildings.append(NColony._new_row(52, 1, level, 0, 2))
	c.resources[NColony.REGOLITH] = 500
	c.resources[NColony.ORGANIKA] = 500
	return c


func _spawn(c: NColony, type: String) -> Dictionary:
	NBarEncounter.create(c, type, c.tick)
	return c.bar_encounter


func test_no_cantina_no_encounter() -> void:
	var c := _colony(0)
	for t in range(1, 80):
		eq(NBarEncounter.generate(c, t), false)


func test_generation_rate_follows_level_and_one_at_a_time() -> void:
	var hits := 0
	for s in 40:
		var c := _colony(3)
		c.rng_seed = s
		for t in range(21, 61):
			if NBarEncounter.generate(c, t):
				hits += 1
				c.tick = t
				ok(not c.bar_encounter.is_empty())
				c.bar_encounter = {}  # let the next one come
	ok(hits > 40 * 40 * 0.25 and hits < 40 * 40 * 0.5, "level 3 ~36%%: %d" % hits)
	var d := _colony(5)
	for t in range(21, 100):
		NBarEncounter.generate(d, t)
		d.tick = t
		ok(d.bar_encounter.is_empty() or int(d.bar_encounter["id"]) >= 0)


func test_open_encounter_blocks_new_and_expired_is_dropped() -> void:
	var c := _colony(5)
	var e := _spawn(c, "wager")
	var id: int = e["id"]
	eq(NBarEncounter.generate(c, 21), false, "still open")
	NBarEncounter.generate(c, int(e["expires_tick"]))
	ok(c.bar_encounter.is_empty() or int(c.bar_encounter["id"]) != id, "unaccepted one is gone after expiry")


func test_terms_per_level() -> void:
	var c := _colony(2)
	var w := _spawn(c, "wager")
	eq([w["give_resource"], w["give_amount"], w["credits"]], [3, 20, 110])
	eq(w["expires_tick"], 22)
	var a := _spawn(c, "auction")
	eq([a["give_resource"], a["give_amount"], a["credits"]], [5, 30, 76])
	var k := _spawn(c, "contract")
	eq([k["credits"], k["duration"]], [24, 3])


func test_accept_blockers() -> void:
	var c := _colony()
	eq(NBarEncounter.accept(c, 99), "bar_encounter_not_found")
	var e := _spawn(c, "wager")
	c.ap_left = 0
	eq(NBarEncounter.accept(c, e["id"]), "bar_encounter_insufficient_ap")
	c.ap_left = 4
	c.resources[NColony.REGOLITH] = 1
	eq(NBarEncounter.accept(c, e["id"]), "bar_encounter_insufficient_resources")
	c.resources[NColony.REGOLITH] = 500
	e["expires_tick"] = c.tick
	eq(NBarEncounter.accept(c, e["id"]), "bar_encounter_expired")
	e["expires_tick"] = c.tick + 2
	eq(NBarEncounter.accept(c, e["id"]), "")
	eq(NBarEncounter.accept(c, e["id"]), "bar_encounter_already_accepted")


func test_wager_pays_on_win_only_and_is_deterministic() -> void:
	var wins := 0
	for s in 80:
		var c := _colony()
		c.rng_seed = s
		var e := _spawn(c, "wager")
		var cr := c.credits
		eq(NBarEncounter.accept(c, e["id"]), "")
		eq(c.resources[NColony.REGOLITH], 485, "stake is gone either way")
		eq(c.ap_left, 3, "1 AP")
		if e["won"]:
			wins += 1
			eq(c.credits, cr + 80)
		else:
			eq(c.credits, cr)
		ok(e["resolved"])
	ok(wins > 20 and wins < 50, "45%%: %d/80" % wins)


func test_auction_pays_fixed() -> void:
	var c := _colony()
	var e := _spawn(c, "auction")
	var cr := c.credits
	eq(NBarEncounter.accept(c, e["id"]), "")
	eq(c.credits, cr + 50)
	eq(c.resources[NColony.ORGANIKA], 480)
	ok(e["resolved"])


func test_contract_pays_per_sol_for_three_sols() -> void:
	var c := _colony()
	var e := _spawn(c, "contract")
	eq(NBarEncounter.accept(c, e["id"]), "")
	eq(e["ends_tick"], 23)
	ok(not e["resolved"])
	var cr := c.credits
	for t in range(21, 26):
		NBarEncounter.pay_contract(c, t)
	eq(c.credits, cr + 3 * 16, "Sols 21..23 only")
	ok(e["resolved"])


func test_state_is_saved() -> void:
	var c := _colony()
	var e := _spawn(c, "contract")
	NBarEncounter.accept(c, e["id"])
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(int(d.bar_encounter["ends_tick"]), 23)
	eq(d.next_encounter_id, c.next_encounter_id)
	var old := c.to_dict()
	for k in ["bar_encounter", "next_encounter_id"]:
		old.erase(k)
	ok(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).bar_encounter.is_empty())
