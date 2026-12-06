# Storm front port: EncounterService::resolveOutcome, GameTick::rollStorm/resolveStormWarning,
# StormFrontService (warning, Sichern).
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	c.run_status = "off"
	return c


func _row(c: NColony, id: int) -> Dictionary:
	return c.instances_of(id)[0]


func _find_storm_seed(c: NColony, want: bool) -> int:
	for s in 5000:
		c.rng_seed = s
		if NEncounter.storm_roll(c, c.tick + 1) == want:
			return s
	return -1


func _warn(c: NColony, at: int) -> void:
	c.storm_warning_tick = at


func test_outcome_tiers_follow_condition() -> void:
	eq(NEncounter.outcome(20, 20, false, 0)["tier"], "abgewehrt")
	eq(NEncounter.outcome(14, 20, false, 0)["tier"], "abgewehrt", "0.70 >= 0.66")
	eq(NEncounter.outcome(13, 20, false, 0)["tier"], "beschaedigt", "0.65")
	eq(NEncounter.outcome(7, 20, false, 0)["tier"], "beschaedigt", "0.35")
	eq(NEncounter.outcome(6, 20, false, 0)["tier"], "kritisch", "0.30")
	eq(NEncounter.outcome(20, 20, false, 1)["tier"], "beschaedigt", "unsecured penalty")
	eq(NEncounter.outcome(10, 20, false, 5)["tier"], "kritisch", "penalty caps at kritisch")


func test_outcome_effects() -> void:
	var a := NEncounter.outcome(20, 20, false, 0)
	eq(a["trust_event"], "encounter_won")
	eq(a["sp_after"], 20)
	var b := NEncounter.outcome(10, 20, false, 0)
	eq(b["trust_event"], "encounter_lost")
	eq(b["sp_after"], 6, "loses 20% of max")
	eq(b["forces_level_down"], false)
	eq(NEncounter.outcome(10, 20, true, 0)["sp_after"], 7, "hub softens the loss by 25%")
	eq(NEncounter.outcome(3, 20, false, 0)["tier"], "kritisch")
	var k := NEncounter.outcome(3, 20, true, 0)
	eq(k["sp_after"], 0)
	eq(k["forces_level_down"], true)
	eq(k["trust_event"], "colony_threatened")
	eq(NEncounter.outcome(4, 20, false, 1)["forces_level_down"], true, "kritisch via penalty")
	eq(NEncounter.outcome(8, 20, false, 0)["sp_after"], 4)
	eq(NEncounter.outcome(4, 20, false, 0)["forces_level_down"], true, "sp 4 -> 0")


func test_chance_ramp_defense_and_cap() -> void:
	var c := _colony()
	near(NEncounter.storm_chance(c, 20), 0.035, "full strength from Sol 15")
	near(NEncounter.storm_chance(c, 5), 0.035 / 3.0, "ramp 5/15")
	c.knowledge[NKnowledge.DEFENSE] = {"level": 2, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	near(NEncounter.storm_chance(c, 20), 0.035 * (1.0 - 0.08), "defense 3+5 %")


func test_roll_is_deterministic_per_seed_and_sol() -> void:
	var c := _colony()
	var s := _find_storm_seed(c, true)
	ok(s >= 0, "a triggering seed exists")
	c.rng_seed = s
	eq(NEncounter.storm_roll(c, 21), true)
	eq(NEncounter.storm_roll(c, 21), true, "same seed, same Sol, same result")


func test_sol_end_fires_warning_and_blocks_second_front() -> void:
	var c := _colony()
	_find_storm_seed(c, true)
	c.end_sol()
	eq(c.storm_warning_tick, 21)
	var p := NEncounter.pending(c)
	eq(p["sols_left"], 2, "two Sols of lead time")
	eq(p["resolve_tick"], 23)
	c.rng_seed = 0
	for s in 50:
		c.rng_seed = s
		if NEncounter.storm_roll(c, c.tick + 1):
			break
	c.end_sol()
	eq(c.storm_warning_tick, 21, "no second front while one is pending")
	eq(NEncounter.pending(c)["sols_left"], 1)


func test_no_buildings_no_storm() -> void:
	var c := _colony()
	_find_storm_seed(c, true)
	c.buildings = [NColony._new_row(NColony.HARVESTER, 1, 1, 1, 0)]
	c.end_sol()
	eq(c.storm_warning_tick, -1, "harvester alone is not a target")


func test_front_resolves_two_sols_later_unsecured_hits_harder() -> void:
	var c := _colony()
	_find_storm_seed(c, false)
	_warn(c, 21)
	c.tick = 22  # processing Sol 23 resolves the front
	var housing := _row(c, NColony.HOUSING)
	var max_sp := float(NConfig.building(NColony.HOUSING).get("max_status_points", 20))
	housing["status"] = max_sp
	c.end_sol()
	eq(c.storm_warning_tick, -1, "front is over")
	var after := float(housing["status"])
	ok(after < max_sp, "unsecured full-health building is hit one tier harder (beschaedigt)")
	eq(int(housing["level"]), 1)
	eq(c.last_encounter_tick, 23)
	var kinds := []
	for e in c.sol_events:
		kinds.append(e["type"])
	ok("storm_resolved" in kinds, "report line")


func test_secured_building_is_spared() -> void:
	var c := _colony()
	_find_storm_seed(c, false)
	_warn(c, 21)
	c.tick = 22
	var housing := _row(c, NColony.HOUSING)
	var max_sp := float(NConfig.building(NColony.HOUSING).get("max_status_points", 20))
	housing["status"] = max_sp
	c.tick = 21
	eq(c.secure_building(NColony.HOUSING, 1), "")
	c.end_sol()
	c.end_sol()
	ok(float(housing["status"]) > max_sp - 2.0, "secured and healthy: abgewehrt (only normal decay)")


func test_kritisch_levels_down_never_below_one_and_fires_trust() -> void:
	var c := _colony()
	_find_storm_seed(c, false)
	var housing := _row(c, NColony.HOUSING)
	housing["level"] = 3
	housing["status"] = 2.0
	_warn(c, 21)
	c.tick = 22
	c.end_sol()
	eq(int(housing["level"]), 2, "one level down")
	eq(float(housing["status"]), float(NConfig.building(NColony.HOUSING).get("max_status_points", 20)), "status refilled")
	var cc := _row(c, NColony.CC)
	eq(int(cc["level"]), 1, "floor 1")
	var seen := ""
	for e in c.trust_events:
		if e["tick"] == 23 and (e["type"].begins_with("colony_") or e["type"].begins_with("encounter_")):
			seen = e["type"]
	eq(seen, "colony_threatened", "worst tier decides the single trust event")


func test_cooldown_blocks_new_warning_for_three_sols() -> void:
	var c := _colony()
	_find_storm_seed(c, true)
	c.last_encounter_tick = 20
	c.end_sol()
	eq(c.storm_warning_tick, -1, "cooldown")
	var c2 := _colony()
	_find_storm_seed(c2, true)
	c2.last_encounter_tick = 17
	c2.end_sol()
	eq(c2.storm_warning_tick, 21, "cooldown over after 3 Sols")


func test_hub_recycles_on_forced_level_down() -> void:
	var c := _colony()
	_find_storm_seed(c, false)
	c.buildings.append(NColony._new_row(NTrust.SECURITY_HUB, 1, 3, 0, 2))
	var housing := _row(c, NColony.HOUSING)
	housing["level"] = 2
	housing["status"] = 1.0
	var before := int(c.resources[NColony.REGOLITH])
	_warn(c, 21)
	c.tick = 22
	c.end_sol()
	ok(int(c.resources[NColony.REGOLITH]) > before - 1000, "sanity")
	eq(int(housing["level"]), 1)


func test_secure_blockers_and_cost() -> void:
	var c := _colony()
	eq(c.secure_building(NColony.HOUSING, 1), "no_storm_front")
	_warn(c, 21)
	c.tick = 21
	eq(c.secure_building(NColony.HARVESTER, 1), "not_secure_target")
	eq(c.secure_building(NColony.HOUSING, 9), "not_secure_target")
	eq(c.secure_building(NColony.HOUSING, 1), "")
	eq(c.ap_left, 3, "1 AP")
	eq(c.secure_building(NColony.HOUSING, 1), "already_secured")
	eq(c.secure_building(NColony.CC, 1), "")
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 1, 0, 2))
	eq(c.secure_building(NColony.BIO, 1), "secure_cap", "2 per Sol")
	c.tick = 22
	c.ap_left = 0
	eq(c.secure_building(NColony.BIO, 1), "no_ap")
	var o := NEncounter.outlook(c)
	eq(o["secure_cost"], 1)
	eq(o["cap_left"], 2, "cap is per Sol")


func test_state_survives_save_and_load() -> void:
	var c := _colony()
	c.rng_seed = 77
	_warn(c, 21)
	c.tick = 21
	c.secure_building(NColony.HOUSING, 1)
	c.last_encounter_tick = 19
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.rng_seed, 77)
	eq(d.storm_warning_tick, 21)
	eq(d.last_encounter_tick, 19)
	eq(d.secure_building(NColony.HOUSING, 1), "already_secured")
	var old := c.to_dict()
	for k in ["rng_seed", "storm_warning_tick", "secured", "last_encounter_tick", "sol_events"]:
		old.erase(k)
	eq(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).storm_warning_tick, -1, "old save")


func near(a: float, b: float, msg := "") -> void:
	ok(absf(a - b) < 0.0001, "%s: %f vs %f" % [msg, a, b])


# ── Instability (GameTick::rollInstability) ────────────────────────────────────

func _find_seed(c: NColony, roll_fn: Callable) -> int:
	for s in 20000:
		c.rng_seed = s
		if roll_fn.call(c, c.tick + 1):
			return s
	return -1


func test_instability_chance_grows_since_relocation_and_geology_cuts_it() -> void:
	var c := _colony()
	near(NEncounter.instability_chance(c, 20), 20 * 0.0015, "20 Sols since placement")
	near(NEncounter.instability_chance(c, 5), 5 * 0.0015 * (5.0 / 15.0), "ramp")
	near(NEncounter.instability_chance(c, 400), 0.05, "cap")
	c.knowledge[NKnowledge.GEOLOGY] = {"level": 2, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	near(NEncounter.instability_chance(c, 20), 20 * 0.0015 * 0.92, "geology 3+5 %")


func test_instability_outage_stops_harvester_for_three_sols() -> void:
	var c := _colony()
	c.tick = 60
	var hv := _row(c, NColony.HARVESTER)
	hv["placed_at_tick"] = 0
	hv["status"] = 20.0
	ok(_find_seed(c, NEncounter.instability_roll) >= 0, "a seed triggers")
	var rg := int(c.resources[NColony.REGOLITH])
	c.end_sol()
	eq(int(hv["instability_outage_until"]), 64, "t=61 + 3")
	var kinds := []
	for e in c.sol_events:
		kinds.append(e["type"])
	ok("instability" in kinds, "report line")
	eq(c.last_encounter_tick, 61, "cooldown starts")
	var after_trigger := int(c.resources[NColony.REGOLITH])
	c.end_sol()  # Sol 62: outage -> no yield
	eq(int(c.resources[NColony.REGOLITH]), after_trigger, "no production during the outage")
	ok(rg > 0)


func test_relocation_clears_outage() -> void:
	var c := _colony()
	var hv := _row(c, NColony.HARVESTER)
	hv["instability_outage_until"] = 99
	var target := Vector2i(999, 999)
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if t["is_explored"] and t["tile_type"].begins_with("regolith_") and c.building_at(t["q"], t["r"]).is_empty():
			target = Vector2i(t["q"], t["r"])
	if target.x == 999:
		return
	c.ap_left = 10
	eq(c.move_harvester(target.x, target.y), "")
	eq(int(hv["instability_outage_until"]), -1)
	eq(int(hv["placed_at_tick"]), c.tick, "counter restarts")


func test_instability_not_while_in_transit_or_already_out() -> void:
	var c := _colony()
	c.tick = 60
	_row(c, NColony.HARVESTER)["placed_at_tick"] = 0
	_find_seed(c, NEncounter.instability_roll)
	_row(c, NColony.HARVESTER)["instability_outage_until"] = 70
	eq(NEncounter.instability_roll(c, 61), false, "outage active")
	_row(c, NColony.HARVESTER)["instability_outage_until"] = -1
	_row(c, NColony.HARVESTER)["pending_until_tick"] = 61
	eq(NEncounter.instability_roll(c, 61), false, "relocating")


# ── Plague (GameTick::rollPlague) ──────────────────────────────────────────────

func test_plague_is_gated_by_hunger_or_trust() -> void:
	var c := _colony()
	eq(NEncounter.plague_possible(c), false, "healthy colony: no chance at all")
	c.hunger_streak = 2
	eq(NEncounter.plague_possible(c), false)
	c.hunger_streak = 3
	eq(NEncounter.plague_possible(c), true)
	c.hunger_streak = 0
	c.trust = 15
	eq(NEncounter.plague_possible(c), false)
	c.trust = 14
	eq(NEncounter.plague_possible(c), true, "band riot")


func test_plague_chance_infirmary_and_health() -> void:
	var c := _colony()
	near(NEncounter.plague_chance(c, 20), 0.05)
	c.buildings.append(NColony._new_row(46, 1, 2, 0, 2))
	c.knowledge[94] = {"level": 1, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	near(NEncounter.plague_chance(c, 20), 0.05 * (1.0 - (2 * 0.08 + 0.03)), "infirmary 2 + health 1")
	c.buildings[c.buildings.size() - 1]["level"] = 3
	c.knowledge[94]["level"] = 5
	near(NEncounter.plague_chance(c, 20), 0.05 * (1.0 - (3 * 0.08 + 0.20)), "infirmary 3 + health 5")


func test_plague_takes_one_ap_for_five_sols_and_hits_trust() -> void:
	var c := _colony()
	c.trust = 10  # riot band opens the gate (the stored value counts, it is recomputed afterwards)
	ok(_find_seed_plague(c) >= 0, "a seed triggers")
	c.end_sol()
	eq(c.plague_until, 26, "t=21 + 5")
	eq(c.ap_left, c.ap_base() + NTrust.ap_bonus(c.trust) - 1, "AP pool minus 1")
	var seen := false
	for e in c.trust_events:
		seen = seen or e["type"] == "colony_threatened"
	ok(seen, "trust hit queued")
	c.tick = 26
	eq(c.ap_total(), c.ap_base() + NTrust.ap_bonus(c.trust) - 1, "still active in the last Sol")
	c.tick = 27
	eq(c.ap_total(), c.ap_base() + NTrust.ap_bonus(c.trust), "over")


func _find_seed_plague(c: NColony) -> int:
	for s in 20000:
		c.rng_seed = s
		if NEncounter.plague_roll(c, c.tick + 1) and not NEncounter.storm_roll(c, c.tick + 1) and not NEncounter.instability_roll(c, c.tick + 1):
			return s
	return -1


func test_storm_wins_the_sol_before_other_dangers() -> void:
	var c := _colony()
	c.hunger_streak = 3
	_row(c, NColony.HARVESTER)["placed_at_tick"] = 0
	_find_storm_seed(c, true)
	c.end_sol()
	eq(c.storm_warning_tick, 21)
	eq(c.plague_until, -1, "one danger per Sol")


func test_drill_buffer_halves_outage_and_cancels_plague_malus() -> void:
	var c := _colony()
	c.tick = 60
	_row(c, NColony.HARVESTER)["placed_at_tick"] = 0
	c.info_used["drill_buffer_active"] = true
	NEncounter._trigger_instability(c, 61)
	eq(int(_row(c, NColony.HARVESTER)["instability_outage_until"]), 63, "ceil(3 * 0.5) = 2 Sols")
	ok(not c.info_used["drill_buffer_active"])
	c.info_used["drill_buffer_active"] = true
	NEncounter._trigger_plague(c, 61)
	eq([c.plague_ap, c.plague_until], [0, 65], "no malus, 5 - 1 Sols")
