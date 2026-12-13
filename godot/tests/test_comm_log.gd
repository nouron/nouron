# Kolonieprotokoll (CommLogController): Protokoll entries, collapse per Sol, Nexus-Funk from the run log + unread count.
extends "res://tests/test_base.gd"


func test_player_actions_are_logged() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	c.ap_left = 4
	eq(c.place(NColony.CC + 0, 99, 99) != "", true)  # blocked placement logs nothing
	eq(c.comm_log.size(), 0)
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs the Agrardom
	eq(c.invest(NColony.CC, 1), "")
	eq(c.comm_log.back()["event"], "colony.building_invested")
	c.repair(NColony.CC, 1)
	eq(c.comm_log.back()["event"], "colony.building_repaired")


func test_entries_collapse_investments_of_one_sol() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	c.ap_left = 4
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs the Agrardom
	c.invest(NColony.CC, 1)
	c.invest(NColony.CC, 1)
	var e := NCommLog.entries(c)
	eq(e.size(), 1)
	eq(e[0]["collapsed"], 0, "investments merge into one line, no counter")
	c.comm_log.append({"tick": c.tick, "event": "colony.tile_explored"})
	c.comm_log.append({"tick": c.tick, "event": "colony.tile_explored"})
	eq(NCommLog.entries(c)[0]["collapsed"], 2)


func test_nexus_funk_unread_and_read() -> void:
	var c := NColony.create(4)
	eq(NCommLog.nexus(c).size(), 1, "briefing at the start")
	eq(NCommLog.unread(c), 1)
	NCommLog.mark_read(c)
	eq(NCommLog.unread(c), 0)
	c.run_log.append({"event": "run.phase1_complete", "tick": 5})
	eq(NCommLog.unread(c), 1)
	eq(NCommLog.nexus(c)[0]["event"], "run.phase1_complete", "newest first")


func test_descriptions_carry_names_and_amounts() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	c.ap_left = 4
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs the Agrardom
	c.invest(NColony.CC, 1)
	c.comm_log.append(c.comm_log[0].duplicate())  # second investment of the same Sol (the AP cap would block a real one)
	var e: Dictionary = NCommLog.entries(c)[0]
	eq(NCommLog.describe(e), "2 AP in Kommandozentrale investiert.", "merged investments sum their AP")
	c.repair(NColony.CC, 1)
	ok(NCommLog.describe(NCommLog.entries(c)[0]).begins_with("Kommandozentrale repariert ("))
	c.comm_log.append({"tick": 0, "event": "techtree.advisor_hired", "advisor": "engineer", "cost": 300})
	eq(NCommLog.describe(NCommLog.entries(c)[0]), "Baumeister eingestellt. Kosten: -300 CR.")
	c.comm_log.append({"tick": 0, "event": "colony.tile_deep_scanned"})
	eq(NCommLog.describe(NCommLog.entries(c)[0]), "Tiefen-Scan eines Sektors durchgeführt.")


func test_encounters_and_trade_are_logged() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	NEncounter._trigger_instability(c, 1)
	eq(c.comm_log.back()["event"], "encounter.instability_triggered")
	NEncounter._trigger_plague(c, 1)
	eq(c.comm_log.back()["event"], "encounter.plague_triggered")
	c.tick = 0
	c.storm_warning_tick = 1
	NEncounter._resolve_storm(c, 3)
	eq(c.comm_log.back()["event"], "encounter.storm_resolved")
	eq(NCommLog.describe(c.comm_log[0]), "Geologische Instabilität: Harvester-Ertrag für 3 Sole gestört.")


func test_remaining_original_events_are_logged() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	c.ap_left = 4
	c.credits = 500
	NStipend.buy(c, "small")
	eq(c.comm_log.back()["event"], "colony.stipend_purchased")
	ok(NCommLog.describe(c.comm_log.back()).contains("100"), "cost in the line")
	var n := c.comm_log.size()
	NSolTick._credits(c)
	eq(c.comm_log.back()["event"], "colony.passive_credits")
	ok(NCommLog.describe(c.comm_log.back()).contains("erhalten"))
	NMerchant.spawn(c, 3)
	eq(c.comm_log.back()["event"], "merchant.visit")
	ok(NCommLog.describe(c.comm_log.back()).contains("Händler"))
	c.forced_level_down(c.buildings[0])
	eq(c.comm_log.back()["event"], "techtree.level_down")
	ok(NCommLog.describe(c.comm_log.back()).contains("gesunken"))
	c.buildings.append(NColony._new_row(44, 1, 2, 0, 2))
	var r := NPathDepth.invest(c, "mission_family", "exploration", 1)
	eq(r["error"], "")
	eq(c.comm_log.back()["event"], "colony.pathdepth_invested")
	ok(NCommLog.describe(c.comm_log.back()).contains("Training"))
	ok(n > 0)


func test_knowledge_bonus_is_logged_or_lapses() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	var id := NBarInfo.knowledge_id("construction")
	NKnowledge.invest_bonus(c, id, 1, "mechanic")
	var e: Dictionary = c.comm_log.back()
	ok(e["event"] in ["knowledge.bonus_progress", "knowledge.bonus_breakthrough", "knowledge.bonus_lapsed"])
	ok(NCommLog.describe(e) != "")


func test_segments_split_out_entity_chips() -> void:
	var c := NColony.create(4)
	c.run_status = "off"
	c.ap_left = 4
	c.buildings.append(NColony._new_row(NColony.BIO, 1, 0, -1, 0))  # CC upgrade needs the Agrardom
	c.invest(NColony.CC, 1)
	var segs := NCommLog.segments(c.comm_log.back())
	var chips := segs.filter(func(s): return s["type"] == "building")
	eq(chips.size(), 1)
	var joined := ""
	for s in segs:
		joined += s["text"]
	eq(joined, NCommLog.describe(c.comm_log.back()), "segments rebuild the line")
	eq(NCommLog.segments({"tick": 0, "event": "merchant.visit"}).size(), 1, "no chip: one text segment")
	eq(chips[0]["tooltip"]["link"], "tile", "building chip links to its tile")
	eq(chips[0]["tooltip"]["building_id"], NColony.CC)
	var kn := NCommLog.segments({"tick": 0, "event": "techtree.level_up_finished", "knowledge_id": 1, "new_level": 2}).filter(func(s): return s["type"] == "knowledge")
	eq(kn[0]["tooltip"]["link"], "nexusdb", "knowledge chip links to the Nexus-DB")
	eq(kn[0]["tooltip"]["level"], 2)
