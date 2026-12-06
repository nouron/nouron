# Credits + advisors port: AdvisorService hire/fire/promote, GameTick passive credits, upkeep, advisor ticks.
extends "res://tests/test_base.gd"

const LAB := 31
const HANGAR := 44
const BAR := 52


func _colony() -> NColony:
	return NColony.create(11)


func _cc(c: NColony, level: int) -> void:
	c.building(NColony.CC, 1)["level"] = level


func _place(c: NColony, id: int, at: int) -> void:
	var row := NColony._new_row(id, 1, 1, 0, 2)
	row["placed_at_tick"] = at
	c.buildings.append(row)


func test_start_credits_are_the_nexus_loan_and_income_flows_each_sol() -> void:
	var c := _colony()
	eq(c.credits, 3000)
	eq(c.nexus_debt, 3000)
	c.end_sol()
	eq(c.credits, 3050, "nexus subsidy 50")
	c.buildings.append(NColony._new_row(54, 1, 2, 0, 2))
	c.end_sol()
	eq(c.credits, 3050 + 50 + 2 * 45, "uplink relay bonus per level")


func test_hire_costs_credits_and_adds_ap_at_once() -> void:
	var c := _colony()
	eq(c.ap_left, 4)
	eq(NAdvisor.hire(c, "engineer"), "")
	eq(c.credits, 2700)
	eq(c.ap_left, 5, "+1 AP right away")
	eq(c.ap_total(), 5)
	eq(NAdvisor.get_advisor(c, "engineer")["rank"], 1)
	eq(NAdvisor.hire(c, "engineer"), "duplicate")
	eq(c.credits, 2700, "blocked hire costs nothing")


func test_hire_blockers_in_laravel_order() -> void:
	var c := _colony()
	eq(NAdvisor.hire(c, "engineer"), "")
	eq(NAdvisor.hire(c, "scientist"), "slot_full", "CC 1 = one slot")
	_cc(c, 2)
	eq(NAdvisor.hire(c, "scientist"), "path_building_missing")
	_place(c, LAB, 3)
	c.credits = 100
	eq(NAdvisor.hire(c, "scientist"), "insufficient_credits")
	c.credits = 1000
	eq(NAdvisor.hire(c, "scientist"), "")
	eq(c.credits, 600)
	eq(NAdvisor.slot_info(c), {"cc_level": 2, "max": 2, "used": 2, "free": 0})


func test_placed_building_is_required_not_just_a_row() -> void:
	var c := _colony()
	_cc(c, 2)
	_place(c, HANGAR, 1)
	c.buildings[c.buildings.size() - 1]["level"] = 0
	eq(NAdvisor.hire(c, "pilot"), "path_building_missing", "level 0 = not built")


func test_fire_removes_adviser_takes_ap_and_blocks_same_sol_rehire() -> void:
	var c := _colony()
	NAdvisor.hire(c, "engineer")
	NAdvisor.fire(c, "engineer")
	eq(c.ap_left, 4)
	ok(NAdvisor.get_advisor(c, "engineer").is_empty())
	eq(NAdvisor.hire(c, "engineer"), "dismissed_this_tick")
	c.end_sol()
	eq(NAdvisor.hire(c, "engineer"), "", "next Sol is fine")
	eq(NAdvisor.get_advisor(c, "engineer")["active_ticks"], 0, "experience is gone")


func test_sol_end_pays_upkeep_counts_ticks_and_shortfall_becomes_debt() -> void:
	var c := _colony()
	NAdvisor.hire(c, "engineer")
	c.credits = 100
	c.end_sol()
	eq(c.credits, 100 + 50 - 10, "income then upkeep rank 1")
	eq(NAdvisor.get_advisor(c, "engineer")["active_ticks"], 1)
	c.credits = 0
	c.end_sol()
	eq(c.credits, 50 - 10, "income covers it, no debt")
	eq(c.nexus_debt, 3000)
	c.credits = 0
	c.building(NColony.CC, 1)["level"] = 0  # no CC, no subsidy
	c.end_sol()
	eq(c.credits, 0)
	eq(c.nexus_debt, 3010, "shortfall goes to the Nexus debt")


func test_promotion_needs_ticks_and_credits() -> void:
	var c := _colony()
	NAdvisor.hire(c, "engineer")
	eq(NAdvisor.promote(c, "engineer"), "not_eligible")
	c.advisors[0]["active_ticks"] = 15
	c.credits = 100
	eq(NAdvisor.promote(c, "engineer"), "insufficient_credits")
	c.credits = 500
	eq(NAdvisor.promote(c, "engineer"), "")
	eq(c.credits, 350, "150 Cr")
	eq(NAdvisor.get_advisor(c, "engineer")["rank"], 2)
	eq(c.ap_left, 5, "rank 2 gives the same pool AP as rank 1")
	eq(NAdvisor.promote(c, "engineer"), "not_eligible", "needs 45")
	c.advisors[0]["active_ticks"] = 45
	eq(NAdvisor.promote(c, "engineer"), "")
	eq(c.ap_left, 6, "rank 3: pool 2")
	eq(NAdvisor.promote(c, "engineer"), "max_rank")
	eq(NAdvisor.promote(c, "pilot"), "not_found")


func test_pool_and_field_caps_follow_rank() -> void:
	var c := _colony()
	eq(c.ap_cap_per_sol(), 1)
	NAdvisor.hire(c, "engineer")
	eq(c.ap_cap_per_sol(), 2, "engineer rank 1: building cap +1")
	c.advisors[0]["rank"] = 2
	eq(c.ap_cap_per_sol(), 3)
	_cc(c, 2)
	_place(c, LAB, 1)
	NAdvisor.hire(c, "scientist")
	eq(NKnowledge.cap(), 1, "base unchanged")
	eq(NKnowledge.cap_for(c), 2, "scientist rank 1: knowledge cap +1")
	c.end_sol()
	eq(c.ap_left, 4 + 1 + 1, "next Sol pool: base + engineer + scientist")


func test_slots_view_orders_path_slots_by_placement() -> void:
	var c := _colony()
	var s := NAdvisor.slots(c)
	eq(s.size(), 4)
	eq(s[0]["key"], "engineer")
	eq(s[0]["state"], "empty")
	eq(s[1]["state"], "locked", "CC 1: path slots locked")
	_cc(c, 3)
	_place(c, BAR, 5)
	_place(c, LAB, 2)
	s = NAdvisor.slots(c)
	eq(s[1]["key"], "scientist", "lab was placed first")
	eq(s[2]["key"], "trader")
	eq(s[3]["state"], "empty")
	ok(s[3]["path_open"], "fourth slot still waits for a path building")


func test_state_survives_save_and_load() -> void:
	var c := _colony()
	NAdvisor.hire(c, "engineer")
	c.advisors[0]["active_ticks"] = 7
	c.nexus_debt = 12
	NAdvisor.fire(c, "engineer")
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.credits, c.credits)
	eq(d.nexus_debt, 12)
	eq(d.advisors.size(), 0)
	eq(NAdvisor.hire(d, "engineer"), "dismissed_this_tick")
	NAdvisor.hire(c, "engineer") if false else null
	var e := _colony()
	NAdvisor.hire(e, "engineer")
	e.advisors[0]["active_ticks"] = 7
	var f := NColony.from_dict(JSON.parse_string(JSON.stringify(e.to_dict())))
	eq(f.advisors[0]["active_ticks"], 7)
	var old := e.to_dict()
	for k in ["credits", "nexus_debt", "advisors", "fired"]:
		old.erase(k)
	eq(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).credits, 3000, "old save gets the start loan")


# ── Nexus sanction: one advisor unavailable ───────────────────────────────────

func test_sanction_locks_one_advisor_and_removes_its_effects() -> void:
	var c := _colony()
	c.run_status = "off"
	c.advisors.append({"key": "engineer", "rank": 2, "active_ticks": 0})
	var ap := NAdvisor.ap_bonus(c)
	c.tick = 80
	ok(NAdvisor.lock_random(c, 1), "one locked")
	eq(int(c.advisors[0]["unavailable_until"]), 81)
	eq(NAdvisor.ap_bonus(c), 0, "no AP while locked")
	eq(NAdvisor.cap_bonus(c, "engineer"), 0)
	NAdvisor.process_sol(c)
	eq(int(c.advisors[0]["active_ticks"]), 0, "no active tick while locked")
	ok(NAdvisor.is_unavailable(c.advisors[0], 81))
	c.tick = 82
	eq(NAdvisor.ap_bonus(c), ap, "back after the lock")
	ok(not NAdvisor.lock_random(_colony(), 1), "nobody to lock")


func test_sanction_fires_with_the_sol65_checkpoint() -> void:
	var c := _colony()
	c.advisors.append({"key": "engineer", "rank": 1, "active_ticks": 0})
	c.run_phase = 2
	c.phase2_start = 10
	c.tick = 75
	c.objectives = [{"key": "task_nexus_repayment", "target": 8, "current": 0, "streak": 0, "best": 0, "done_at": -1}]
	NRun._interventions(c)
	ok(NRun.fired(c, "run.nexus_sanction_sol65"))
	ok(NAdvisor.is_unavailable(c.advisors[0], 76))
