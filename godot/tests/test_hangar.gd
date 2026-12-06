# Hangar (H1/H2): bays, ship orders, repair, missions, wear and rewards. Finds and ruins follow with tile scans.
extends "res://tests/test_base.gd"

const HANGAR := 44


func _colony(level: int = 3) -> NColony:
	var c := NColony.create(11)
	c.run_status = "off"
	c.tick = 10
	c.credits = 5000
	if level > 0:
		c.buildings.append(NColony._new_row(HANGAR, 1, level, 0, 2))
		NHangar.ensure_gift_drone(c)
	c.resources[NColony.ORGANIKA] = 200
	return c


func _ship(c: NColony, ship_id: int, bay: int, state: String = "docked", sp: float = 20.0) -> Dictionary:
	var s := {"id": c.next_ship_id, "ship_id": ship_id, "bay": bay, "state": state, "sp": sp, "ap_spend": 0, "deliver_at": -1, "pending_until": -1}
	c.next_ship_id += 1
	c.ships.append(s)
	return s


func test_gift_drone_once_and_only_with_a_hangar() -> void:
	var c := _colony(0)
	eq(NHangar.ensure_gift_drone(c), false)
	c.buildings.append(NColony._new_row(HANGAR, 1, 1, 0, 2))
	eq(NHangar.ensure_gift_drone(c), true)
	eq(NHangar.ensure_gift_drone(c), false)
	eq(c.ships.size(), 1)
	eq([c.ships[0]["ship_id"], c.ships[0]["bay"], c.ships[0]["state"], c.ships[0]["sp"]], [85, 0, "docked", 20.0])


func test_building_the_hangar_lands_the_drone() -> void:
	var c := NColony.create(1)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(HANGAR, 1, 1, 0, 2))
	var row := c.building(HANGAR, 1)
	row["ap_spend"] = c.levelup_threshold(row) - 1
	row["level"] = 0
	c.ap_left = 4
	c.resources[NColony.REGOLITH] = 999
	eq(c.invest(HANGAR, 1), "")
	eq(c.ships.size(), 1)


func test_bay_rules() -> void:
	eq(NHangar.required_level(85), 1)
	eq(NHangar.required_level(47), 2)
	eq(NHangar.required_level(37), 3)
	ok(NHangar.bay_open(2, 2) and not NHangar.bay_open(3, 2) and NHangar.bay_open(0, 1))
	ok(NHangar.inactive(47, 1, 1), "freighter needs level 2")
	ok(not NHangar.inactive(85, 1, 1))
	ok(NHangar.inactive(85, 1, 2), "bay 2 needs level 2")


func test_request_ship_with_credits_and_free_bay() -> void:
	var c := _colony(2)
	eq(NHangar.request_ship(c, 47, false, 0), "")
	var s: Dictionary = c.ships.back()
	eq([s["ship_id"], s["state"], s["bay"], s["deliver_at"], c.credits], [47, "building", 1, 12, 4500])
	eq(NHangar.request_ship(c, 99, false, 0), "ship_not_orderable")
	eq(NHangar.request_ship(c, 37, false, 0), "hangar_level_too_low")
	c.credits = 10
	eq(NHangar.request_ship(c, 47, false, 0), "insufficient_credits")


func test_request_pending_when_no_bay_and_decay() -> void:
	var c := _colony(1)
	_ship(c, 85, 1)
	eq(NHangar.request_ship(c, 85, false, 0), "")
	var s: Dictionary = c.ships.back()
	eq([s["state"], s["bay"], s["pending_until"]], ["pending", -1, 15])
	eq(NHangar.assign(c, s["id"], 1), "hangar_occupied")
	NHangar.process_deliveries(c, 16)
	ok(not c.ships.has(s), "pending ship decays after the deadline")


func test_delivery_turns_building_into_docked() -> void:
	var c := _colony(2)
	NHangar.request_ship(c, 85, false, 0)
	var s: Dictionary = c.ships.back()
	NHangar.process_deliveries(c, 10)
	eq(s["state"], "building")
	NHangar.process_deliveries(c, 11)
	eq(s["state"], "docked")


func test_consul_ap_and_nexus_credit() -> void:
	var c := _colony(2)
	eq(NHangar.request_ship(c, 85, false, 1), "consul_required")
	c.advisors.append({"key": "trader", "rank": 2, "active_ticks": 0})
	c.ap_left = 4
	eq(NHangar.max_consul_ap(c, 85), 2, "ceil(300 / 180)")
	eq(NHangar.request_ship(c, 85, false, 2), "")
	eq([c.credits, c.ap_left], [5000 - maxi(0, 300 - 2 * 180), 2])
	var d := _colony(2)
	d.buildings[0]["level"] = 2
	d.building(NColony.CC, 1)["level"] = 1
	eq(NHangar.request_ship(d, 85, true, 0), "nexus_credit_cc_level")
	d.building(NColony.CC, 1)["level"] = 2
	var debt := d.nexus_debt
	eq(NHangar.request_ship(d, 85, true, 0), "")
	eq([d.nexus_debt, d.credits, d.ships.back()["deliver_at"]], [debt + 300, 5000, 10])
	eq(d.trust_events.back()["type"], "nexus_credit")


func test_repair_costs_one_ap_and_stops_at_max() -> void:
	var c := _colony()
	var s := _ship(c, 37, 3, "docked", 10.0)
	c.ap_left = 2
	eq(NHangar.repair(c, 3), "")
	eq([s["sp"], s["ap_spend"], c.ap_left], [16.0, 1, 1])
	NHangar.repair(c, 3)
	eq(s["sp"], 20.0)
	eq(NHangar.repair(c, 3), "ship_full_status")
	c.ap_left = 0
	s["sp"] = 5.0
	eq(NHangar.repair(c, 3), "no_ap")
	eq(NHangar.repair(c, 2), "no_docked_ship")


func test_readiness() -> void:
	var r := NHangar.readiness(85, 3.0, 1)
	eq([r["ready"], r["wear"]], [false, 3.0])
	ok(r["repair_clicks"] >= 1)
	ok(NHangar.readiness(85, 20.0, 1)["ready"])


func test_mission_costs() -> void:
	var c := _colony()
	eq(NHangar.mission_ap(c, 1), 1)
	eq(NHangar.mission_ap(c, 3), 2)
	eq(NHangar.mission_ap(c, 5), 3)
	NKnowledge._row(c, NBarInfo.knowledge_id("cartography"))["level"] = 2
	eq(NHangar.mission_ap(c, 3), 1, "cartography 2 takes 1 AP off from distance 3")
	eq(NHangar.mission_ap(c, 1), 1)
	eq(NHangar.organika_cost(c, NHangar.mission("mission_courier_run"), 1), 3)
	eq(NHangar.organika_cost(c, NHangar.mission("mission_aid_transport"), 2), 6 + 10)


func test_dispatch_blockers_in_order() -> void:
	var c := _colony()
	c.ap_left = 4
	eq(NHangar.dispatch(c, 0, "nope", {}, "normal"), "unknown_mission")
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "hard"), "invalid_difficulty")
	eq(NHangar.dispatch(c, 2, "mission_courier_run", {}, "normal"), "no_ship_in_hangar")
	eq(NHangar.dispatch(c, 0, "mission_supply_run", {}, "normal"), "wrong_ship_type")
	eq(NHangar.dispatch(c, 0, "mission_data_sweep", {}, "normal"), "knowledge_gate")
	c.ships[0]["sp"] = 1.0
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "normal"), "ship_too_worn")
	c.ships[0]["sp"] = 20.0
	c.ap_left = 0
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "normal"), "no_nav_ap")
	c.ap_left = 4
	c.resources[NColony.ORGANIKA] = 1
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "normal"), "no_organika")
	c.resources[NColony.ORGANIKA] = 50
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "normal"), "")
	eq([c.ap_left, c.resources[NColony.ORGANIKA], c.ships[0]["state"]], [3, 47, "dispatched"])
	eq(NHangar.dispatch(c, 0, "mission_courier_run", {}, "normal"), "ship_not_docked")


func test_inactive_ship_cannot_fly() -> void:
	var c := _colony(1)
	_ship(c, 47, 1)
	eq(NHangar.dispatch(c, 1, "mission_supply_run", {}, "normal"), "ship_inactive")


func test_success_chance() -> void:
	var c := _colony()
	near(NHangar.success_chance(c, NHangar.mission("mission_courier_run"), "normal"), 0.7)
	c.advisors.append({"key": "pilot", "rank": 3, "active_ticks": 0})
	near(NHangar.success_chance(c, NHangar.mission("mission_courier_run"), "easy"), 0.95, "capped")
	near(NHangar.success_chance(c, NHangar.mission("mission_courier_run"), "normal"), 0.85)
	NKnowledge._row(c, NBarInfo.knowledge_id("cartography"))["level"] = 3
	near(NHangar.success_chance(c, NHangar.mission("mission_data_sweep"), "normal"), 0.7 + 0.15 + 2 * 0.03)


func _fly(c: NColony, key: String, difficulty: String = "normal", target: Dictionary = {}) -> void:
	c.ap_left = 4
	eq(NHangar.dispatch(c, 0, key, target, difficulty), "")


func test_wear_each_sol_and_return_after_two_times_distance() -> void:
	var c := _colony()
	_fly(c, "mission_courier_run")
	var s: Dictionary = c.ships[0]
	NHangar.process_missions(c, 11)
	eq([s["sp"], s["state"]], [18.5, "dispatched"])
	NHangar.process_missions(c, 12)
	eq(s["state"], "docked")
	eq(c.missions[0]["state"], "completed")


func test_courier_pays_credits_scaled_by_difficulty_or_fails() -> void:
	var paid := 0
	var failed := 0
	for seed_value in 40:
		var c := _colony()
		c.rng_seed = seed_value
		_fly(c, "mission_courier_run", "easy")
		var cr := c.credits
		NHangar.process_missions(c, 11)
		NHangar.process_missions(c, 12)
		var m: Dictionary = c.missions[0]
		if m["succeeded"]:
			paid += 1
			eq(c.credits, cr + int(roundf(180 * 0.7)))
		else:
			failed += 1
			eq(c.credits, cr)
	ok(paid > 25 and failed > 0, "85%%: %d/%d" % [paid, failed])


func test_hard_failure_costs_extra_wear() -> void:
	for seed_value in 60:
		var c := _colony()
		c.rng_seed = seed_value
		c.ships.append({"id": 9, "ship_id": 37, "bay": 3, "state": "docked", "sp": 20.0, "ap_spend": 0, "deliver_at": -1, "pending_until": -1})
		c.ap_left = 4
		NHangar.dispatch(c, 3, "mission_escort_convoy", {}, "hard")
		NHangar.process_missions(c, 11)
		NHangar.process_missions(c, 12)
		NHangar.process_missions(c, 13)
		NHangar.process_missions(c, 14)
		NHangar.process_missions(c, 15)
		NHangar.process_missions(c, 16)
		var m: Dictionary = c.missions[0]
		var worn: float = c.ships[1]["sp"]
		if not m["succeeded"]:
			near(worn, 20.0 - 6 * 0.75 - 1.0, "extra wear on a failed hard run")
			return
	ok(false, "no failing seed found")


func test_wear_to_zero_aborts_without_reward() -> void:
	var c := _colony()
	_fly(c, "mission_courier_run")
	c.ships[0]["sp"] = 1.0
	var cr := c.credits
	NHangar.process_missions(c, 11)
	eq([c.ships[0]["state"], c.ships[0]["sp"], c.missions[0]["state"], c.credits], ["docked", 0.0, "aborted", cr])


func test_recall_returns_the_ship_without_reward() -> void:
	var c := _colony()
	_fly(c, "mission_courier_run")
	eq(NHangar.recall(c, 0), "")
	eq([c.ships[0]["state"], c.missions[0]["state"]], ["docked", "recalled"])
	eq(NHangar.recall(c, 0), "no_active_mission")


func test_rewards_resources_reveal_trust_and_research() -> void:
	var c := _colony()
	c.rng_seed = 3
	var m := {"id": 1, "bay": 0, "ship_id": 85, "key": "x", "sol_distance": 1, "target": {}, "difficulty": "normal", "dispatch_tick": 10, "state": "active", "succeeded": false}
	var cr := c.credits
	NHangar.pay_reward(c, {"credits": 100, "organics": 10, "trust_event": "trade_success"}, m, 1.0, 12)
	eq([c.credits, c.resources[NColony.ORGANIKA]], [cr + 100, 210])
	eq(c.trust_events.back()["type"], "trade_success")
	var hidden := 0
	for k in c.tiles:
		hidden += 0 if c.tiles[k]["is_explored"] else 1
	var rev := NHangar.pay_reward(c, {"reveal_tiles": 2}, m, 1.0, 12)
	eq(rev["reveal_tiles"], 2)
	var hidden2 := 0
	for k in c.tiles:
		hidden2 += 0 if c.tiles[k]["is_explored"] else 1
	eq(hidden2, hidden - 2)
	var got := NHangar.pay_reward(c, {"loot_table": [{"credits": [700, 1100]}, {"compounds": [8, 12]}, {"regolith": [30, 45]}]}, m, 1.0, 12)
	eq(got.size(), 1)
	var sweep := {"id": 2, "target": {"research_id": NBarInfo.knowledge_id("cartography")}}
	c.buildings.append(NColony._new_row(31, 1, 1, 0, 3))
	NHangar.pay_reward(c, {"research_ap": 3}, sweep, 1.0, 12)
	ok(NKnowledge.ap_spend(c, NBarInfo.knowledge_id("cartography")) + NKnowledge.level(c, NBarInfo.knowledge_id("cartography")) * 100 > 0)


func test_state_is_saved() -> void:
	var c := _colony()
	_fly(c, "mission_courier_run")
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq([d.ships.size(), d.missions.size(), d.next_ship_id, d.next_mission_id], [c.ships.size(), 1, c.next_ship_id, c.next_mission_id])
	var old := c.to_dict()
	for k in ["ships", "missions", "next_ship_id", "next_mission_id"]:
		old.erase(k)
	eq(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).ships.size(), 0)


func test_sol_end_runs_missions() -> void:
	var c := _colony()
	_fly(c, "mission_courier_run")
	c.end_sol()
	c.end_sol()
	ok(c.ships[0]["state"] == "docked" and c.missions[0]["state"] == "completed")


func near(a: float, b: float, msg := "") -> void:
	ok(absf(a - b) < 0.0001, "%s: %f vs %f" % [msg, a, b])
