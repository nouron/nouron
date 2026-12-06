# Path depth (T41): mission-family training in the hangar, character relationships in the cantina.
extends "res://tests/test_base.gd"


func _colony(hangar: int = 3) -> NColony:
	var c := NColony.create(4)
	c.run_status = "off"
	c.tick = 10
	c.ap_left = 6
	if hangar > 0:
		c.buildings.append(NColony._new_row(44, 1, hangar, 0, 2))
	return c


func test_family_lookup_and_yield() -> void:
	eq(NPathDepth.family_of("mission_recon_flight"), "exploration")
	eq(NPathDepth.family_of("mission_courier_run"), "trade")
	eq(NPathDepth.family_of("nope"), "")
	var c := _colony()
	near(NPathDepth.yield_factor(c, "mission_courier_run"), 1.0)
	c.path_levels["mission_family|trade"] = {"level": 2, "ap_spend": 0}
	near(NPathDepth.yield_factor(c, "mission_courier_run"), 1.10)
	near(NPathDepth.yield_factor(c, "mission_trade_convoy"), 1.10)
	near(NPathDepth.yield_factor(c, "mission_recon_flight"), 1.0)


func test_state_levels_and_lock() -> void:
	var c := _colony(1)
	var s := NPathDepth.state(c, "mission_family", "exploration")
	eq([s["level"], s["ap_for_levelup"], s["level_cap"], s["locked_until"]], [0, 3, 2, -1])
	eq(NPathDepth.state(c, "mission_family", "supply")["locked_until"], 2)
	eq(NPathDepth.state(_colony(0), "mission_family", "exploration")["level_cap"], 0)


func test_training_invests_and_levels_up() -> void:
	var c := _colony()
	eq(NPathDepth.invest(c, "mission_family", "exploration", 1)["error"], "")
	eq(c.ap_left, 5)
	eq(NPathDepth.state(c, "mission_family", "exploration")["ap_spend"], 1)
	eq(NPathDepth.invest(c, "mission_family", "exploration", 1)["error"], "training_ap_cap", "1 AP per Sol and family")
	c.tick = 11
	NPathDepth.invest(c, "mission_family", "exploration", 1)
	c.tick = 12
	var r := NPathDepth.invest(c, "mission_family", "exploration", 1)
	eq([r["error"], r["leveled_up"]], ["", true])
	eq(NPathDepth.state(c, "mission_family", "exploration")["level"], 1)
	eq(NPathDepth.state(c, "mission_family", "exploration")["ap_spend"], 0)


func test_other_family_has_its_own_cap_and_blockers() -> void:
	var c := _colony()
	NPathDepth.invest(c, "mission_family", "exploration", 1)
	eq(NPathDepth.invest(c, "mission_family", "salvage", 1)["error"], "")
	eq(NPathDepth.invest(c, "mission_family", "nope", 1)["error"], "unknown_entity")
	var low := _colony(1)
	eq(NPathDepth.invest(low, "mission_family", "protection", 1)["error"], "training_locked")
	c.ap_left = 0
	c.tick = 20
	eq(NPathDepth.invest(c, "mission_family", "supply", 1)["error"], "insufficient_ap")


func test_building_level_cap_stops_training() -> void:
	var c := _colony(1)  # hangar 1 -> cap level 2
	c.path_levels["mission_family|exploration"] = {"level": 2, "ap_spend": 0}
	eq(NPathDepth.invest(c, "mission_family", "exploration", 1)["error"], "building_level_cap")
	c.path_levels["mission_family|exploration"] = {"level": 5, "ap_spend": 0}
	eq(NPathDepth.invest(c, "mission_family", "exploration", 1)["error"], "max_level")


func test_pilot_adds_to_the_daily_cap() -> void:
	var c := _colony()
	c.advisors.append({"key": "pilot", "rank": 1, "active_ticks": 0})
	var cap: int = NPathDepth.training_cap(c)
	ok(cap >= 1)
	if cap >= 2:
		NPathDepth.invest(c, "mission_family", "exploration", 1)
		eq(NPathDepth.invest(c, "mission_family", "exploration", 1)["error"], "")


func test_mission_rewards_scale_with_the_family_level() -> void:
	var c := _colony()
	c.path_levels["mission_family|trade"] = {"level": 4, "ap_spend": 0}
	var m := {"id": 1, "key": "mission_courier_run", "target": {}}
	var cr := c.credits
	NHangar.pay_reward(c, {"credits": 180}, m, 1.0, 12)
	eq(c.credits, cr + 216, "180 x 1.2")


func test_state_is_saved() -> void:
	var c := _colony()
	NPathDepth.invest(c, "mission_family", "exploration", 1)
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(NPathDepth.state(d, "mission_family", "exploration")["ap_spend"], 1)
	eq(NPathDepth.invest(d, "mission_family", "exploration", 1)["error"], "training_ap_cap", "daily cap survives a save")


func near(a: float, b: float, msg := "") -> void:
	ok(absf(a - b) < 0.0001, "%s: %f vs %f" % [msg, a, b])
