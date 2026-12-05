# Kenntnisse (Techtree) port: ResearchService invest/levelup gates, per-Sol cap, persistence.
extends "res://tests/test_base.gd"

const CONSTRUCTION := 90
const CARTOGRAPHY := 91
const GEOLOGY := 92


func _colony() -> NColony:
	return NColony.create(11)


func _next_sol(c: NColony) -> void:
	c.resources[NColony.ORGANIKA] = 100  # no hunger noise
	c.end_sol()


func test_config_has_seven_knowledges_with_building_prerequisites() -> void:
	eq(NConfig.knowledge_ids(), [90, 91, 92, 93, 94, 95, 96])
	eq(NConfig.knowledge(CONSTRUCTION)["levelup_costs"]["3"], 14)
	eq(int(NConfig.ref_research(CARTOGRAPHY)["required_building_id"]), 44, "hangar")
	eq(int(NConfig.ref_research(GEOLOGY)["required_building_id"]), 27, "harvester")


func test_start_has_no_knowledge() -> void:
	var c := _colony()
	for id in NConfig.knowledge_ids():
		eq(c.knowledge_level(id), 0)


func test_invest_costs_one_ap_and_is_capped_per_sol() -> void:
	var c := _colony()
	eq(c.invest_knowledge(CONSTRUCTION), "")
	eq(c.ap_left, 3)
	eq(c.knowledge_ap_spend(CONSTRUCTION), 1)
	eq(c.invest_knowledge(CONSTRUCTION), "knowledge_ap_cap", "cap 1 per knowledge and Sol")
	eq(c.ap_left, 3, "blocked invest keeps the AP")
	eq(c.invest_knowledge(GEOLOGY), "", "other knowledge has its own cap")
	_next_sol(c)
	eq(c.invest_knowledge(CONSTRUCTION), "", "cap resets with the next Sol")


func test_level_up_at_threshold_resets_ap_and_fires_trust_event() -> void:
	var c := _colony()
	var cost := int(NConfig.knowledge(CONSTRUCTION)["levelup_costs"]["1"])
	for i in cost:
		eq(c.invest_knowledge(CONSTRUCTION), "", "invest %d" % i)
		_next_sol(c)
	eq(c.knowledge_level(CONSTRUCTION), 1)
	eq(c.knowledge_ap_spend(CONSTRUCTION), 0)
	var fired := false
	for e in c.trust_events:
		fired = fired or e["type"] == "research_level_up"
	ok(fired, "research_level_up event")
	eq(c.knowledge_cost(CONSTRUCTION), 11, "next level costs the next curve entry")


func test_blockers_in_laravel_order() -> void:
	var c := _colony()
	eq(c.invest_knowledge(CARTOGRAPHY), "requires_building", "no hangar")
	c.ap_left = 0
	eq(c.invest_knowledge(CONSTRUCTION), "no_ap")
	c.ap_left = 4
	c.knowledge[CONSTRUCTION] = {"level": 5, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	eq(c.invest_knowledge(CONSTRUCTION), "max_level")
	eq(c.invest_knowledge(999), "unknown_knowledge")


func test_cc_gate_holds_level_four_until_command_center_is_level_four() -> void:
	var c := _colony()
	c.knowledge[CONSTRUCTION] = {"level": 3, "ap_spend": 17, "cap_tick": -1, "cap_spent": 0}
	eq(c.knowledge_cost(CONSTRUCTION), 18)
	eq(c.invest_knowledge(CONSTRUCTION), "", "AP is taken ...")
	eq(c.knowledge_level(CONSTRUCTION), 3, "... but the level waits for CC 4")
	eq(c.knowledge_ap_spend(CONSTRUCTION), 18)
	eq(c.knowledge_levelup(CONSTRUCTION), "knowledge_cc_gate")
	c.building(NColony.CC, 1)["level"] = 4
	eq(c.knowledge_levelup(CONSTRUCTION), "")
	eq(c.knowledge_level(CONSTRUCTION), 4)


func test_knowledge_survives_losing_its_building_but_stops_progressing() -> void:
	var c := _colony()
	c.knowledge[GEOLOGY] = {"level": 2, "ap_spend": 3, "cap_tick": -1, "cap_spent": 0}
	c.building(NColony.HARVESTER, 1)["level"] = 0
	eq(c.knowledge_level(GEOLOGY), 2, "effect stays")
	eq(c.invest_knowledge(GEOLOGY), "requires_building", "research rests")


func test_save_roundtrip_and_old_saves_without_knowledge() -> void:
	var c := _colony()
	c.invest_knowledge(CONSTRUCTION)
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.knowledge_ap_spend(CONSTRUCTION), 1)
	eq(d.invest_knowledge(CONSTRUCTION), "knowledge_ap_cap", "cap state survives the save")
	var old: Dictionary = c.to_dict()
	old.erase("knowledge")
	eq(NColony.from_dict(old).knowledge_level(CONSTRUCTION), 0)
