# Kolonisten-Zulage (ColonyController::purchaseStipend) and the Versorgung outlook (ResourceFlowService::outlook).
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(4)
	c.run_status = "off"
	c.credits = 1000
	return c


func test_tiers_come_from_config_with_trust_value() -> void:
	var t := NStipend.tiers()
	eq(t.size(), 3)
	eq([t[0]["key"], t[0]["cost"], t[0]["trust"]], ["small", 100, 1])
	eq(t[2]["trust"], 3)


func test_buying_pays_credits_and_fires_a_trust_event_for_next_sol() -> void:
	var c := _colony()
	eq(NStipend.buy(c, "small"), "")
	eq(c.credits, 900)
	var ev: Dictionary = c.trust_events.back()
	eq([ev["type"], ev["tick"]], ["stipend_small", c.tick + 1])
	eq(c.sol_extra.size(), 1, "shown in the next Sol report")


func test_only_one_tier_per_sol_and_credits_needed() -> void:
	var c := _colony()
	NStipend.buy(c, "small")
	eq(NStipend.buy(c, "large"), "stipend_already_used")
	var d := _colony()
	d.credits = 50
	eq(NStipend.buy(d, "small"), "stipend_no_credits")
	eq(NStipend.buy(d, "nope"), "unknown_tier")


func test_food_outlook() -> void:
	eq(NStipend.outlook(10, 5, 4)["status"], "ok")
	var d := NStipend.outlook(20, 1, 3)
	eq([d["status"], d["sols_left"]], ["draining", 10])
	var s := NStipend.outlook(0, 0, 4)
	eq([s["status"], s["unfed"], s["penalty"]], ["short", 4, 60])


func test_trust_event_lines_and_sum() -> void:
	var c := _colony()
	NStipend.buy(c, "medium")
	var lines := NTrust.event_lines(c, c.tick + 1)
	eq(lines.size(), 1)
	eq([lines[0]["type"], lines[0]["value"]], ["stipend_medium", 2])
	eq(NTrust.event_value(c, c.tick + 1), 2)


func test_sol_deltas() -> void:
	var c := _colony()
	var before := NSolReport.snapshot(c)
	c.credits += 7
	c.resources[NColony.ORGANIKA] -= 2
	var d := NSolReport.deltas(c, before)
	eq([d["credits"], d["organika"], d["regolith"]], [7, -2, 0])


func test_first_visit_fires_once_per_screen() -> void:
	var c := _colony()
	ok(c.first_visit("cantina"))
	ok(not c.first_visit("cantina"))
	ok(c.first_visit("hangar"))
	ok(not c.first_visit("cc"), "no intro text for the command center")
	eq(NColony.from_dict(c.to_dict()).visits_seen.size(), 2)
