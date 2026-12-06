# Sol report (SolReportService): groups, lines, finale and phase screens built from a before/after snapshot.
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(5)
	c.run_status = "off"
	return c


func _group(r: Dictionary, key: String) -> Dictionary:
	for g in r["groups"]:
		if g["key"] == key:
			return g
	return {}


func test_report_numbers_and_group_order() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	var r := NSolReport.build(c, before)
	eq([r["completed_sol"], r["next_sol"]], [1, 2])
	var keys := []
	for g in r["groups"]:
		keys.append(g["key"])
	eq(keys.slice(-3), ["production", "colony", "run"])
	ok(r["finale"] == null)


func test_production_lists_grown_resources_with_from_to() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	c.resources[NColony.ORGANIKA] = 50
	before = NSolReport.snapshot(c)
	c.resources[NColony.REGOLITH] += 7
	var g := _group(NSolReport.build(c, before), "production")
	var rg: Dictionary = g["lines"][0]
	eq(rg["detail"], "+%d" % (int(rg["to"]) - int(rg["from"])))
	eq(rg["tone"], "good")
	ok(int(rg["to"]) > int(rg["from"]))


func test_colony_group_shows_credit_delta_subsidy_and_trust_band() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	var g := _group(NSolReport.build(c, before), "colony")
	var labels := []
	for l in g["lines"]:
		labels.append(l["label"])
	ok(labels.has(NConfig.text("resources.res_credits")))
	ok(labels.has(NConfig.text("colony.sol_report_subsidy")))
	var trust_line: Dictionary = g["lines"][0]
	eq(trust_line["key"], "trust")
	ok(trust_line.has("band_to"))


func test_decay_group_shows_wear_or_level_loss() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	eq(_group(NSolReport.build(c, before), "decay")["lines"][0]["tone"], "neutral")
	var b := _colony()
	var snap := NSolReport.snapshot(b)
	var row := b.building(NColony.HOUSING, 1)
	row["status"] = 0.1
	snap = NSolReport.snapshot(b)
	b.end_sol()
	var l: Dictionary = _group(NSolReport.build(b, snap), "decay")["lines"][0]
	eq([l["tone"], l["beat"]], ["danger", true])


func test_events_group_lists_storm_and_plague() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	c.sol_events = [{"type": "storm_resolved", "counts": {"abgewehrt": 1, "beschaedigt": 0, "kritisch": 2}}, {"type": "instability", "sols_since": 7}]
	var g := _group(NSolReport.build(c, before), "events")
	eq(g["lines"].size(), 2)
	eq([g["lines"][0]["tone"], g["lines"][0]["beat"]], ["danger", true])
	eq(g["lines"][1]["tone"], "warning")


func test_finale_win_and_lose_replace_the_run_group() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	c.run_status = "completed"
	var r := NSolReport.build(c, before)
	eq(r["finale"]["outcome"], "win")
	ok(_group(r, "run").is_empty())
	c.run_status = "failed"
	c.fail_reason = "trust_collapse"
	eq(NSolReport.build(c, before)["finale"]["outcome"], "lose")


func test_phase_progress_screens() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.end_sol()
	var p: Dictionary = NSolReport.build(c, before)["phase_progress"]
	eq(p["phase"], 1)
	eq(p["criteria"].size(), 7)
	ok(p["criteria"][0]["label"] != "")
	c.run_phase = 2
	c.phase2_start = 1
	c.objectives = [{"key": "task_nexus_repayment", "target": 8, "current": 2, "streak": 0, "best": 0, "done_at": -1}]
	var p2: Dictionary = NSolReport.build(c, before)["phase_progress"]
	eq(p2["phase"], 2)
	ok(p2["objectives"][0].has("revealed"))
	var tr: Variant = NSolReport.build(c, NSolReport.snapshot(_colony()))["phase_transition"]
	ok(tr != null, "phase changed 1 -> 2 during this Sol")
