# Port of OnboardingHintService: ranked hints, dismissal, completion texts. Mirrors OnboardingHintServiceTest.
extends "res://tests/test_base.gd"

const CC := 25
const BIO := 41
const LAB := 31
const HANGAR := 44
const BAR := 52


func _colony() -> NColony:
	var c := NColony.create(11)
	c.run_status = "off"
	return c


func _key(c: NColony) -> String:
	return NHint.active(c).get("key", "")


func _engineer(c: NColony) -> void:
	c.advisors.append({"key": "engineer", "rank": 1, "active_ticks": 0})


func _add(c: NColony, id: int, level: int, at: int = 0) -> void:
	var row := NColony._new_row(id, 1, level, 3 + c.buildings.size(), 3)
	row["placed_at_tick"] = at
	c.buildings.append(row)


func _heal(c: NColony) -> void:
	for b in c.buildings:
		b["status"] = 20.0


## Engineer hired, Harvester out of the zone, nothing damaged: ranks 1-3 are done.
func _ramp() -> NColony:
	var c := _colony()
	_engineer(c)
	_heal(c)
	c.building_at(1, 0)["tile_x"] = 9
	return c


func test_fresh_colony_asks_for_the_engineer() -> void:
	var h := NHint.active(_colony())
	eq(h.get("key"), "hint_1")
	eq(h.get("text"), NConfig.text("colony.onboarding_hint_1"))
	eq(h.get("target"), "advisors")


func test_dismissed_hint_makes_room_for_the_next_and_is_saved() -> void:
	var c := _colony()
	NHint.dismiss(c, "hint_1")
	ok(_key(c) != "hint_1" and _key(c) != "")
	eq(_key(NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))), _key(c))


func test_urgent_repair_outranks_the_harvester() -> void:
	var c := _colony()
	_engineer(c)
	eq(_key(c), "hint_2", "harvester still in the zone")
	c.building(CC, 1)["status"] = 3.0
	eq(_key(c), "hint_repair_urgent")


func test_agrardome_is_the_first_project() -> void:
	var c := _ramp()
	eq(_key(c), "hint_agrardome")
	c.ap_left = 0
	ok(_key(c) != "hint_agrardome", "nothing to place without AP")


func test_repair_hint_names_the_most_damaged_building_and_ends_with_a_repair() -> void:
	var c := _ramp()
	NHint.dismiss(c, "hint_agrardome")
	c.building(NColony.HOUSING, 1)["status"] = 10.0
	var h := NHint.active(c)
	eq(h["key"], "hint_repair")
	ok(h["text"].contains(NConfig.text("techtree.building_housingComplex")), h["text"])
	eq(c.repair(NColony.HOUSING, 1), "")
	ok("hint_repair" in c.hints_dismissed, "taught once")


func test_open_site_asks_for_ap_until_capped() -> void:
	var c := _ramp()
	_add(c, BIO, 0)
	eq(_key(c), "hint_invest_site")
	c.ap_left = 0
	ok(_key(c) != "hint_invest_site")


func test_cc_upgrade_once_the_agrardome_stands() -> void:
	var c := _ramp()
	_add(c, BIO, 1)
	c.tick = 2
	eq(_key(c), "hint_3")
	c.building(CC, 1)["ap_spend"] = 1
	eq(_key(c), "hint_invest_site", "started: finish it")


func test_path_hints_wait_for_cc_level_2() -> void:
	var c := _ramp()
	_add(c, BIO, 1)
	c.tick = 2
	c.resources[3] = 5000
	c.resources[4] = 5000
	c.ap_left = 20
	_add(c, NColony.HOUSING, 6)
	NHint.dismiss(c, "hint_3")
	ok(not _key(c) in ["hint_build_priority", "hint_6", "hint_analytik", "hint_hangar_path"])
	c.building(CC, 1)["level"] = 2
	c.advisors.append({"key": "pilot", "rank": 1, "active_ticks": 0})  # keep the slot hint quiet
	eq(_key(c), "hint_build_priority")
	NHint.dismiss(c, "hint_build_priority")
	eq(_key(c), "hint_6")


func test_second_advisor_slot_names_the_building_and_needs_a_ship_for_the_hangar() -> void:
	var c := _ramp()
	c.building(CC, 1)["level"] = 2
	_add(c, BIO, 1)
	_add(c, HANGAR, 1)
	c.ap_left = 0
	ok(_key(c) != "hint_advisor_slot2", "no ship yet")
	_add(c, LAB, 1, 5)
	var h := NHint.active(c)
	eq(h["key"], "hint_advisor_slot2")
	eq(h["text"], NConfig.text("colony.onboarding_hint_advisor_slot2_analytik"))
	NHangar.ensure_gift_drone(c)
	eq(NHint.active(c)["text"], NConfig.text("colony.onboarding_hint_advisor_slot2_hangar"), "hangar was placed first")


func test_explore_on_sol_1_names_the_ring_costs_then_end_sol() -> void:
	var c := _ramp()
	NHint.dismiss(c, "hint_agrardome")
	c.ap_left = 9
	var h := NHint.active(c)
	eq(h["key"], "hint_explore")
	ok(not h["text"].contains(":ring"), h["text"])
	c.ap_left = 0
	eq(_key(c), "hint_end_sol")


func test_leftover_ap_points_to_what_can_use_it() -> void:
	var c := _ramp()
	NHint.dismiss(c, "hint_agrardome")
	c.tick = 1
	c.ap_left = 9
	var h := NHint.active(c)
	eq([h["key"], h["text"], h["target"]], ["hint_spend_remaining_ap", NConfig.text("colony.onboarding_hint_spend_ap_navigation"), "colony"])
	_add(c, LAB, 1)
	eq(NHint.active(c)["target"], "techtree")


func test_late_hints() -> void:
	var c := _ramp()
	for k in ["hint_agrardome", "hint_spend_remaining_ap", "hint_end_sol"]:
		NHint.dismiss(c, k)
	c.tick = 8
	c.ap_left = 0
	eq(_key(c), "hint_4")
	NHint.dismiss(c, "hint_4")
	c.trust = 30
	eq(_key(c), "hint_5")
	c.trust = 50
	c.last_encounter_tick = 7
	eq(_key(c), "hint_encounter")


func test_completion_text_only_once_and_only_for_milestones() -> void:
	var c := _colony()
	eq(NHint.completion(c, BIO), {})
	eq(NHint.completion(c, LAB).get("title"), NConfig.text("colony.built_popup_sciencelab_title"))
	eq(NHint.completion(c, LAB), {})
	ok(NHint.completion(c, 54).has("title"), "Uplink-Station")


func test_an_old_save_gets_no_belated_completion_texts() -> void:
	var c := _colony()
	_add(c, LAB, 1)
	var d: Dictionary = JSON.parse_string(JSON.stringify(c.to_dict()))
	d.erase("hints_dismissed")
	var old := NColony.from_dict(d)
	eq(NHint.completion(old, LAB), {}, "built long ago")
	ok(NHint.completion(old, BAR).has("title"), "not built yet: still to come")


func test_switched_off_hints_show_no_intro_or_completion_cards() -> void:
	var c := NColony.create(5)
	c.hints_off = true
	eq(NHint.completion(c, 44), {})
	ok(not c.first_visit("hangar"))
