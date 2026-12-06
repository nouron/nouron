# Run goals and end (R0-R4): phases, objectives, Nexus checkpoints, repayment/delivery, fail states, score.
extends "res://tests/test_base.gd"


func _phase1_ready() -> NColony:
	var c := NColony.create(7)
	for row in [[25, 1, 2], [54, 1, 1], [31, 1, 1]]:
		var b := c.building(row[0], row[1])
		if b.is_empty():
			c.buildings.append(NColony._new_row(row[0], row[1], row[2], 0, 4))
		else:
			b["level"] = row[2]
	for bid in [27, 28, 41]:
		if c.building(bid, 1).is_empty():
			c.buildings.append(NColony._new_row(bid, 1, 1, 0, 5))
	c.advisors = [{"key": "engineer", "rank": 1, "active_ticks": 0}, {"key": "scientist", "rank": 1, "active_ticks": 0}]
	return c


func test_new_run_starts_in_phase1_with_the_loan_as_debt() -> void:
	var c := NColony.create(1)
	eq(c.run_phase, 1)
	eq(c.run_status, "active")
	eq(c.nexus_debt, 3000)
	eq(c.objectives.size(), 0)


func test_phase1_criteria() -> void:
	var c := NColony.create(1)
	var crit := NRun.phase1_criteria(c)
	eq(crit.size(), 7)
	var keys := []
	for k in crit:
		keys.append(k["key"])
	eq(keys, ["cc_level", "harvester", "housing", "agrardom", "uplink", "path_building", "advisors"])
	ok(not NRun.phase1_complete(c))
	ok(NRun.phase1_complete(_phase1_ready()))


func test_transition_draws_three_objectives_one_economy_and_opening() -> void:
	var c := _phase1_ready()
	c.tick = 12
	NRun.process(c)
	eq(c.run_phase, 2)
	eq(c.phase2_start, 12)
	eq(c.objectives.size(), 3)
	var economy := 0
	for o in c.objectives:
		if NRun.task(o["key"]).get("category", "") == "economy":
			economy += 1
	ok(economy <= 1)
	var keys := []
	for o in c.objectives:
		keys.append(o["key"])
	ok(keys.has("task_research_lead") or keys.has("task_research_breadth"), "lab opening brings its own goal")
	eq(NRun.select(c.rng_seed, "sciencelab"), NRun.select(c.rng_seed, "sciencelab"), "deterministic")


func _phase2(keys: Array) -> NColony:
	var c := _phase1_ready()
	c.tick = 12
	NRun.process(c)
	c.objectives = []
	for k in keys:
		c.objectives.append({"key": k, "target": int(NRun.task(k)["target"]), "current": 0, "streak": 0, "best": 0, "done_at": -1})
	return c


func test_counter_and_streak_trackers() -> void:
	var c := _phase2(["task_engineering_output", "task_colony_prosperity"])
	c.tick = 13
	c.trust = 80
	NRun.process(c)
	var eng: Dictionary = c.objectives[0]
	var sum := 0
	for b in c.buildings:
		sum += int(b["level"])
	eq(eng["current"], sum)
	eq(c.objectives[1]["streak"], 1)
	c.tick = 14
	c.trust = 10
	NRun.process(c)
	eq(c.objectives[1]["streak"], 0)
	eq(c.objectives[1]["best"], 1)


func test_two_completed_goals_win_the_run_with_score() -> void:
	var c := _phase2(["task_engineering_output", "task_research_lead", "task_colony_prosperity"])
	c.objectives[0]["target"] = 1
	c.objectives[1]["target"] = 0
	c.tick = 20
	c.trust = 40
	c.credits = 1000
	NRun.process(c)
	eq(c.run_status, "completed")
	eq(c.run_score, 2 * 1000 + (100 - 20) * 10 + 100 + 40 * 5)


func test_fail_states() -> void:
	var c := NColony.create(1)
	c.tick = 5
	c.trust = 4
	NRun.process(c)
	eq([c.run_status, c.fail_reason, c.run_score], ["failed", "trust_collapse", 0])
	var d := NColony.create(1)
	d.tick = 20
	NRun.process(d)
	eq(d.fail_reason, "phase1_deadline")
	var e := _phase2(["task_engineering_output"])
	e.tick = 40
	e.nexus_debt = 12001
	NRun.process(e)
	eq(e.fail_reason, "nexus_debt")
	var f := _phase2(["task_engineering_output"])
	f.tick = 100
	NRun.process(f)
	eq(f.fail_reason, "time_limit")


func test_debt_only_ends_the_run_from_phase2_sol_55() -> void:
	var c := _phase2(["task_engineering_output"])
	c.nexus_debt = 12001
	c.tick = c.phase2_start + 20
	NRun.process(c)
	eq(c.run_status, "failed", "checkFailStates catches it right away")


func test_checkpoints_fire_once_when_progress_is_short() -> void:
	var c := _phase2(["task_engineering_output", "task_research_lead", "task_colony_prosperity"])
	c.trust = 30
	c.tick = c.phase2_start + 30
	NRun.process(c)
	ok(NRun.fired(c, "run.nexus_warning_sol30"))
	var n := c.run_log.size()
	NRun.process(c)
	eq(c.run_log.size(), n, "only once")
	var d := _phase2(["task_engineering_output"])
	d.objectives[0]["current"] = 0
	d.objectives[0]["done_at"] = 3
	d.tick = d.phase2_start + 30
	NRun.process(d)
	ok(not NRun.fired(d, "run.nexus_warning_sol30"), "a finished goal meets the 50 % step")


func test_phase1_warning_and_trust_warning() -> void:
	var c := NColony.create(1)
	c.tick = 17
	NRun.process(c)
	ok(NRun.fired(c, "run.nexus_phase1_warning"))
	var d := NColony.create(1)
	d.tick = 5
	d.trust = 7
	NRun.process(d)
	ok(NRun.fired(d, "run.nexus_trust_critical"))


func test_repayment_rules() -> void:
	var c := _phase2(["task_nexus_repayment"])
	c.credits = 5000
	var st := NRun.repayment_status(c)
	eq([st["done"], st["due"], st["ready"], st["debt_after"]], [0, 1000, true, 2000])
	eq(NRun.repay(c), "")
	eq([c.credits, c.nexus_debt], [4000, 2000])
	eq(NRun.repay(c), "repayment_too_early")
	c.tick += 8
	c.nexus_debt = 5000
	st = NRun.repayment_status(c)
	eq(st["arrears"], 5000 - (3000 - 1000), "debt above plan is due on top")
	c.credits = 10
	eq(NRun.repay(c), "repayment_no_credits")
	c.buildings = c.buildings.filter(func(b): return b["building_id"] != 54)
	eq(NRun.repay(c), "uplink_required")
	eq(NRun.repay(_phase1_ready()), "repayment_not_active")


func test_delivery_rules() -> void:
	var c := _phase2(["task_nexus_delivery"])
	c.resources[NColony.REGOLITH] = 10
	eq(NRun.deliver(c), "delivery_missing_goods")
	c.resources[NColony.REGOLITH] = 100
	c.resources[NColony.ORGANIKA] = 100
	c.resources[NColony.COMPOUNDS] = 10
	eq(NRun.deliver(c), "")
	eq([c.resources[NColony.REGOLITH], c.resources[NColony.ORGANIKA], c.resources[NColony.COMPOUNDS]], [40, 60, 4])
	eq(NRun.deliver(c), "delivery_too_early")
	c.tick += 12
	NRun.process(c)
	eq(c.objectives[0]["current"], 1)


func test_sol_end_runs_the_check_and_a_finished_run_stops() -> void:
	var c := NColony.create(1)
	c.tick = 19
	c.end_sol()
	eq(c.run_status, "failed")
	var t := c.tick
	c.end_sol()
	eq(c.tick, t, "no more Sols after the end")


func test_state_is_saved() -> void:
	var c := _phase2(["task_engineering_output"])
	c.repayments.append(14)
	c.run_log.append({"event": "run.nexus_phase1_warning", "tick": 17})
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq([d.run_phase, d.phase2_start, d.objectives.size(), d.repayments.size(), d.run_log.size()], [2, 12, 1, 1, 2])
	var old := c.to_dict()
	for k in ["run_phase", "run_status", "objectives", "run_log", "repayments", "deliveries", "phase2_start", "fail_reason", "run_score"]:
		old.erase(k)
	var e := NColony.from_dict(JSON.parse_string(JSON.stringify(old)))
	eq([e.run_phase, e.run_status], [1, "active"])


func test_hangar_goals_count_successful_missions() -> void:
	var c := _phase2(["task_expedition_coverage", "task_mission_variety"])
	for i in 3:
		c.missions.append({"id": i, "bay": 0, "ship_id": 85, "key": "mission_courier_run" if i < 2 else "mission_recon_flight", "sol_distance": 1,
			"target": {}, "difficulty": "hard" if i != 1 else "normal", "dispatch_tick": 1, "state": "completed", "succeeded": i != 2})
	c.tick += 1
	NRun.process(c)
	eq(c.objectives[0]["current"], 1, "only hard counts, only successes")
	eq(c.objectives[1]["current"], 1, "distinct kinds among successes")


func test_cantina_circle_sums_the_five_closest_relationships_capped() -> void:
	var c := NColony.create(5)
	c.run_status = "off"
	c.objectives = [{"key": "task_cantina_circle", "target": 18, "current": 0, "streak": 0, "best": 0, "done_at": -1}]
	for i in 6:
		c.path_levels["character|f%d" % i] = {"level": 5 if i < 2 else 3, "ap_spend": 0}
	c.path_levels["mission_family|exploration"] = {"level": 5, "ap_spend": 0}
	NRun._update(c)
	eq(int(c.objectives[0]["current"]), 4 + 4 + 3 + 3 + 3, "top five, each capped at 4")
	ok(NRun.pool().has("task_cantina_circle"))
