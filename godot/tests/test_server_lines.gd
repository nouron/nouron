extends "res://tests/test_base.gd"
# Lines only the Laravel server builds (SolReportService, CommLogController).


func _colony() -> NColony:
	var c := NColony.create(5)
	c.run_status = "off"
	c.credits = 100000
	return c


func test_report_names_a_hired_advisor_and_a_missing_find() -> void:
	var c := _colony()
	eq(NAdvisor.hire(c, "engineer"), "")
	c.sol_events = c.sol_extra.duplicate(true)
	c.sol_events.append({"type": "mission_failed", "key": "salvage_flight", "rewards": {"find_missing": true}})
	var report := JSON.stringify(NSolReport.build(c, NSolReport.snapshot(c)))
	ok(report.contains(NConfig.text("colony.sol_report_advisor_hired")), report)
	ok(report.contains(NConfig.text("missions.sol_report_find_missing")), report)


func test_comm_log_knows_scan_tile_rename_and_forfeited_bonus() -> void:
	var c := _colony()
	eq(NCommLog.describe({"event": "colony.tile_deep_scanned", "q": 2, "r": -1}), NConfig.text("comm_log.desc.tile_deep_scanned_coords", {"q": 2, "r": -1}))
	eq(NCommLog.describe({"event": "colony.renamed"}), NConfig.text("comm_log.desc.colony_renamed"))
	NKnowledge.invest_bonus(c, 90, 999, "bartender")
	var e: Dictionary = c.comm_log.back()
	ok(int(e.get("ap_forfeited", 0)) > 0, str(e))
	ok(NCommLog.describe(e).contains(NConfig.text("comm_log.desc.knowledge_bonus_forfeited", {"ap": e.get("ap_forfeited", 0), "reason": NConfig.text("knowledge.bonus_wait_" + str(e.get("block_reason", "")))})), NCommLog.describe(e))


func test_build_list_warns_about_the_hangar_and_cantina_names_trade_sources() -> void:
	var c := _colony()
	var sheet := NCantinaSheet.new()
	c.buildings.append(NColony._new_row(NBar.BAR, 1, 1, -1, 2))
	c.buildings.append(NColony._new_row(NBar.TRADING_POST, 1, 1, 1, -1))
	sheet.setup(c)
	var short := NConfig.text("colony.trade_short_trading_post")
	ok(sheet._strip.text.contains(short), sheet._strip.text)
	sheet.free()
	var node: Control = load("res://scenes/main.tscn").instantiate()
	node.save_path = "user://test_smoke_save.json"
	node._ready()
	node.colony = _colony()
	node._selected = Vector2i(0, 1)
	node._open_sheet()
	var all := " ".join(_labels(node, []))
	ok(all.contains(NConfig.text("colony.hangar_build_notice")), "hangar notice")
	node.free()


func _labels(n: Node, out: Array) -> Array:
	if n is Label:
		out.append(n.text)
	for ch in n.get_children():
		_labels(ch, out)
	return out
