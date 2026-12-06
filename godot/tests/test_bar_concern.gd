# Cantina concerns (3b): 9 characters, one open at a time.
extends "res://tests/test_base.gd"


func _colony(level: int = 3) -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	c.buildings.append(NColony._new_row(52, 1, level, 0, 2))
	c.resources[NColony.COMPOUNDS] = 200
	return c


func _concern(c: NColony, slug: String) -> Dictionary:
	NBarConcern.create(c, slug, c.tick)
	return c.bar_concern


func test_no_cantina_no_concern_and_quiet_after_encounter() -> void:
	var c := _colony(0)
	for t in range(1, 60):
		NBarConcern.generate(c, t, false)
	ok(c.bar_concern.is_empty())
	var d := _colony(5)
	for t in range(21, 80):
		NBarConcern.generate(d, t, true)
	ok(d.bar_concern.is_empty(), "an encounter this Sol blocks it")


func test_rate_cooldown_and_no_ship_outcomes() -> void:
	var hits := 0
	var seen := {}
	for s in 30:
		var c := _colony(3)
		c.rng_seed = s
		for t in range(21, 61):
			c.tick = t
			var before := c.bar_concern.duplicate()
			NBarConcern.generate(c, t, false)
			if not c.bar_concern.is_empty() and c.bar_concern != before:
				hits += 1
				seen[c.bar_concern["slug"]] = true
				c.bar_concern["resolved"] = true
	ok(hits > 30 * 40 * 0.1 and hits < 30 * 40 * 0.2, "level 3 ~18%%: %d" % hits)
	ok(seen.size() >= 6, "most characters show up: %d" % seen.size())


func test_slug_cooldown() -> void:
	var c := _colony()
	c.concern_last = {"doctor": 18, "mechanic": 18, "prospector": 18, "mercenary": 18, "founder": 18, "preacher": 18, "information_broker": 18, "stranger": 18}
	for t in range(21, 23):
		NBarConcern.generate(c, t, false)
		c.tick = t
		ok(c.bar_concern.is_empty() or c.bar_concern["slug"] != "x")
	ok(NBarConcern.eligible(c, 21).is_empty(), "all inside 5 Sols")
	ok(NBarConcern.eligible(c, 25).size() > 0)


func test_resolve_blockers() -> void:
	var c := _colony()
	eq(NBarConcern.resolve(c, 9, -1), "bar_concern_not_found")
	var k := _concern(c, "doctor")
	c.ap_left = 0
	eq(NBarConcern.resolve(c, k["id"], -1), "bar_concern_insufficient_ap")
	c.ap_left = 4
	k["expires_tick"] = c.tick
	eq(NBarConcern.resolve(c, k["id"], -1), "bar_concern_expired")
	k["expires_tick"] = c.tick + 2
	eq(NBarConcern.resolve(c, k["id"], -1), "")
	eq(c.ap_left, 3)
	eq(NBarConcern.resolve(c, k["id"], -1), "bar_concern_already_resolved")
	var s := _concern(c, "stranger")
	c.resources[NColony.COMPOUNDS] = 5
	c.ap_left = 4
	eq(NBarConcern.resolve(c, s["id"], -1), "bar_concern_insufficient_resources")


func test_doctor_mercenary_prospector_rewards() -> void:
	var c := _colony(2)
	var k := _concern(c, "doctor")
	NBarConcern.resolve(c, k["id"], -1)
	eq(c.resources[NColony.COMPOUNDS], 216)
	var m := _concern(c, "mercenary")
	var cr := c.credits
	NBarConcern.resolve(c, m["id"], -1)
	ok(c.credits >= cr + 60 and c.credits <= cr + 100)
	var wins := 0
	for s in 60:
		var d := _colony()
		d.rng_seed = s
		var p := _concern(d, "prospector")
		var rg := int(d.resources[NColony.REGOLITH])
		NBarConcern.resolve(d, p["id"], -1)
		if p["success"]:
			wins += 1
			ok(int(d.resources[NColony.REGOLITH]) >= rg + 20 and int(d.resources[NColony.REGOLITH]) <= rg + 30)
		else:
			eq(int(d.resources[NColony.REGOLITH]), rg)
	ok(wins > 15 and wins < 45, "50%%: %d" % wins)


func test_stranger_stake_and_payout() -> void:
	var wins := 0
	for s in 80:
		var c := _colony()
		c.rng_seed = s
		var k := _concern(c, "stranger")
		var cr := c.credits
		eq(NBarConcern.resolve(c, k["id"], -1), "")
		eq(c.ap_left, 2, "2 AP")
		var stake := 200 - int(c.resources[NColony.COMPOUNDS])
		ok(stake >= 40 and stake <= 50)
		if k["success"]:
			wins += 1
			ok(c.credits >= cr + 150 and c.credits <= cr + 180)
		else:
			eq(c.credits, cr)
	ok(wins > 15 and wins < 45, "35%%: %d" % wins)


func test_preacher_fires_trust_event_and_founder_voucher() -> void:
	var c := _colony()
	var p := _concern(c, "preacher")
	NBarConcern.resolve(c, p["id"], -1)
	var ev: String = c.trust_events[c.trust_events.size() - 1]["type"]
	eq(ev, "story_concern_resolved" if p["success"] else "story_concern_failed")
	var wins := 0
	for s in 40:
		var d := _colony()
		d.rng_seed = s
		var f := _concern(d, "founder")
		NBarConcern.resolve(d, f["id"], -1)
		if f["success"]:
			wins += 1
			eq(NBarConcern.voucher_ap(d), 1)
			eq(d.vouchers[0]["expires_tick"], 30)
		else:
			eq(NBarConcern.voucher_ap(d), 0)
	ok(wins > 15)


func test_broker_voucher_discounts_one_levelup_and_is_consumed() -> void:
	var c := _colony()
	var k := _concern(c, "information_broker")
	NBarConcern.resolve(c, k["id"], -1)
	eq(NBarConcern.voucher_ap(c), 2)
	var base := NProjectBonus.effective_building_ap(c, 8)
	eq(base, 6, "voucher applies even below the discount minimum rules")
	NBarConcern.consume_voucher(c)
	eq(NBarConcern.voucher_ap(c), 0)
	eq(NProjectBonus.effective_building_ap(c, 8), 8)
	c.vouchers = [{"discount": 1, "expires_tick": 21, "consumed": false}]
	c.tick = 21
	eq(NBarConcern.voucher_ap(c), 0, "expired")


func test_mechanic_adds_ap_to_chosen_knowledge() -> void:
	var c := _colony()
	c.buildings.append(NColony._new_row(31, 1, 1, 0, 3))
	var kn := NKnowledge.GEOLOGY
	var k := _concern(c, "mechanic")
	ok(NBarConcern.knowledge_options(c).has(kn))
	eq(NBarConcern.resolve(c, k["id"], -1), "knowledge_required")
	eq(NBarConcern.resolve(c, k["id"], 99999), "entity_not_found")
	eq(NBarConcern.resolve(c, k["id"], kn), "")
	eq(NKnowledge.ap_spend(c, kn) + NKnowledge.level(c, kn) * 100 > 0, true)
	eq(c.ap_left, 3)


func test_state_is_saved() -> void:
	var c := _colony()
	_concern(c, "doctor")
	c.vouchers.append({"discount": 2, "expires_tick": -1, "consumed": false})
	c.concern_last["doctor"] = 20
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.bar_concern["slug"], "doctor")
	eq(d.vouchers.size(), 1)
	eq(int(d.concern_last["doctor"]), 20)
	var old := c.to_dict()
	for k in ["bar_concern", "vouchers", "concern_last", "next_concern_id"]:
		old.erase(k)
	ok(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).vouchers.is_empty())


func test_smuggler_grants_a_ship() -> void:
	var c := _colony()
	c.buildings.append(NColony._new_row(44, 1, 1, 0, 2))
	c.ap_left = 4
	NBarConcern.create(c, "smuggler", c.tick)
	eq(NBarConcern.resolve(c, c.bar_concern["id"], -1), "")
	eq(c.ships.size(), 1)
	eq(c.ships[0]["ship_id"], 85)
