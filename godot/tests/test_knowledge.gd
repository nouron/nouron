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


# ── discounts (ProjectBonusService) ───────────────────────────────────────────

func test_apply_discount_never_below_floor_and_never_raises_cheap_costs() -> void:
	eq(NProjectBonus.apply_discount(8, 1, 2), 7)
	eq(NProjectBonus.apply_discount(8, 99, 2), 2, "floor")
	eq(NProjectBonus.apply_discount(1, 5, 2), 1, "a base below the floor stays")
	eq(NProjectBonus.discountable(5), false, "below min_discountable_cost_ap")
	eq(NProjectBonus.discountable(6), true)


func test_lab_levels_discount_knowledge_levelups() -> void:
	var c := _colony()
	eq(c.knowledge_cost(CONSTRUCTION), 8, "no lab")
	c.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
	eq(c.knowledge_cost(CONSTRUCTION), 8, "lab 1: no discount yet")
	c.building(31, 1)["level"] = 3
	eq(c.knowledge_cost(CONSTRUCTION), 7, "lab 3: -1")
	c.building(31, 1)["level"] = 5
	eq(c.knowledge_cost(CONSTRUCTION), 6, "lab 5: -2 cumulative")


func test_construction_knowledge_discounts_command_center_levelups_only() -> void:
	var c := _colony()
	var cc := c.building(NColony.CC, 1)
	var base := NBuildingCost.levelup_ap(NColony.CC, 2, 4)
	ok(base >= 6, "CC levelup is discountable")
	eq(c.levelup_threshold(cc), base, "no knowledge")
	c.knowledge[CONSTRUCTION] = {"level": 2, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	eq(c.levelup_threshold(cc), base - 1, "construction Lv2: -1")
	c.knowledge[CONSTRUCTION]["level"] = 4
	eq(c.levelup_threshold(cc), base - 2, "construction Lv4: -2")
	var housing := c.building(NColony.HOUSING, 1)
	var hbase := int(NConfig.ref_building(NColony.HOUSING).get("ap_for_levelup", 4))
	ok(hbase < 6, "housing levelup is below the discount threshold")
	eq(c.levelup_threshold(housing), hbase, "cheap levelups stay untouched")


# ── trust share (TrustService::researchContribution) ──────────────────────────

func test_knowledge_levels_add_trust_per_level() -> void:
	var c := _colony()
	eq(NTrust.breakdown(c, 1)["research"], 0)
	c.knowledge[94] = {"level": 2, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}  # health, 2 per level
	c.knowledge[93] = {"level": 3, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}  # agronomy, 1 per level
	c.knowledge[CONSTRUCTION] = {"level": 5, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}  # 0 per level
	eq(NTrust.breakdown(c, 1)["research"], 2 * 2 + 3 * 1)
	eq(NTrust.breakdown(c, 1)["total"], 50 + 7)


# ── sol effects ───────────────────────────────────────────────────────────────

## Harvester onto a regolith tile (the start harvester stands on an empty field).
func _on_regolith(c: NColony) -> Dictionary:
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if String(t["tile_type"]).begins_with("regolith_"):
			t["is_explored"] = true
			var h := c.building(NColony.HARVESTER, 1)
			h["tile_x"] = t["q"]
			h["tile_y"] = t["r"]
			return t
	return {}


func _regolith_after_sol(geology_level: int) -> int:
	var c := _colony()
	_on_regolith(c)
	c.knowledge[GEOLOGY] = {"level": geology_level, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	c.resources[NColony.ORGANIKA] = 100
	var before: int = c.resources[NColony.REGOLITH]
	c.end_sol()
	return int(c.resources[NColony.REGOLITH]) - before


func test_geology_adds_its_curve_once_to_the_harvester_yield() -> void:
	var c := _colony()
	var share := c.staffing_share()
	var tile := _on_regolith(c)
	var fresh := int(NConfig.game("harvester.fresh_yield." + String(tile["tile_type"]), 0))
	ok(fresh > 0, "start harvester stands on a regolith tile")
	eq(_regolith_after_sol(0), int(roundf(fresh * share)))
	eq(_regolith_after_sol(2), int(roundf((fresh + 6) * share)), "geology Lv2: +3 +3")


func test_agronomy_adds_flat_organika_only_with_bio_facility() -> void:
	var with_bio := _colony()
	with_bio.buildings.append(NColony._new_row(41, 1, 1, -1, 1))
	with_bio.resources[NColony.ORGANIKA] = 100
	var plain := _colony()
	plain.resources[NColony.ORGANIKA] = 100
	for c in [with_bio, plain]:
		c.knowledge[93] = {"level": 3, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	var control := _colony()
	control.buildings.append(NColony._new_row(41, 1, 1, -1, 1))
	control.resources[NColony.ORGANIKA] = 100
	with_bio.end_sol()
	plain.end_sol()
	control.end_sol()
	var share := with_bio.staffing_share()
	eq(int(with_bio.resources[NColony.ORGANIKA]) - int(control.resources[NColony.ORGANIKA]), int(roundf(5 * share)), "Lv3: 1+2+2")
	ok(int(plain.resources[NColony.ORGANIKA]) <= 100, "no bio facility, no bonus")


func test_cartography_level_four_makes_first_exploration_of_a_sol_free() -> void:
	var c := _colony()
	var targets: Array = []
	for k in c.tiles:
		var t: Dictionary = c.tiles[k]
		if not t["is_explored"]:
			targets.append(Vector2i(t["q"], t["r"]))
	var a: Vector2i = targets[0]
	var b: Vector2i = targets[1]
	var normal := c.explore_cost(a.x, a.y)
	ok(normal > 0)
	c.knowledge[CARTOGRAPHY] = {"level": 3, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	eq(c.explore_cost(a.x, a.y), normal, "Lv3: not yet free")
	c.knowledge[CARTOGRAPHY]["level"] = 4
	eq(c.explore_cost(a.x, a.y), 0, "Lv4: first one is free")
	var ap := c.ap_left
	eq(c.explore(a.x, a.y), "")
	eq(c.ap_left, ap, "no AP spent")
	eq(c.explore_cost(b.x, b.y), c.explore_cost(b.x, b.y))
	ok(c.explore_cost(b.x, b.y) > 0, "second exploration of the Sol costs")
	_next_sol(c)
	eq(c.explore_cost(b.x, b.y), 0, "free again next Sol")


# ── card status for the Techtree screen ───────────────────────────────────────

func test_status_for_the_techtree_cards() -> void:
	var c := _colony()
	eq(NKnowledge.status(c, CONSTRUCTION), "open")
	eq(NKnowledge.status(c, CARTOGRAPHY), "locked", "no hangar")
	c.invest_knowledge(CONSTRUCTION)
	eq(NKnowledge.status(c, CONSTRUCTION), "cap", "today's cap is used up")
	_next_sol(c)
	eq(NKnowledge.status(c, CONSTRUCTION), "open")
	c.knowledge[CONSTRUCTION] = {"level": 3, "ap_spend": 18, "cap_tick": -1, "cap_spent": 0}
	eq(NKnowledge.status(c, CONSTRUCTION), "gate", "paid, but the CC is too low")
	c.knowledge[CONSTRUCTION] = {"level": 5, "ap_spend": 0, "cap_tick": -1, "cap_spent": 0}
	eq(NKnowledge.status(c, CONSTRUCTION), "max")


func test_error_text_keys_map_to_lang() -> void:
	for blocker in ["requires_building", "max_level", "knowledge_ap_cap", "knowledge_cc_gate", "no_ap"]:
		ok(NKnowledge.error_text(blocker) != "techtree.error_" + blocker, "text for " + blocker)
	ok(NKnowledge.error_text("knowledge_ap_cap").contains("1"), "cap number is filled in")
