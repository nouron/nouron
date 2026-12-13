# Trust port: TrustService::breakdown/band/eventLines + GameTick food/trust steps.
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(11)
	c.run_status = "off"
	return c


func _building_with_trust() -> int:
	for id in NConfig.building_ids():
		if int(NConfig.building(id).get("trust_per_lv", 0)) > 0:
			return id
	return -1


func test_start_trust_is_base_and_band_stable() -> void:
	var c := _colony()
	eq(c.trust, 50, "start = base")
	eq(NTrust.band(50)["key"], "stable")
	eq(NTrust.band(0)["key"], "riot")
	eq(NTrust.band(14)["key"], "riot")
	eq(NTrust.band(15)["key"], "restless")
	eq(NTrust.band(80)["key"], "euphoric")
	eq(NTrust.band(100)["ap"], 2)
	eq(NTrust.band(15)["ap"], -1)


func test_ap_follows_trust_band_after_sol_end() -> void:
	var c := _colony()
	c.trust = 65
	eq(c.ap_total(), 5, "content = +1")
	c.trust = 10
	eq(c.ap_total(), 2, "riot = -2")
	c.trust = 50
	c.end_sol()
	eq(c.ap_left, 4, "stable: base AP")


func test_well_fed_event_raises_trust_by_one() -> void:
	var c := _colony()
	c.resources[NColony.ORGANIKA] = 100
	c.end_sol()
	eq(c.trust, 51, "base 50 + well_fed 1 (fed, nobody to feed or not — see need)")


func test_hunger_penalty_scales_with_unfed_share() -> void:
	var c := _colony()
	var need := c.food_need()
	ok(need >= 2, "start colony has employed colonists")
	c.resources[NColony.ORGANIKA] = 0
	c.end_sol()
	# all unfed: share 1.0 * 60 = 60 -> 50 - 60 clamped to 0
	eq(c.trust, 0, "everybody unfed")
	eq(c.hunger_unfed, need)
	c.resources[NColony.ORGANIKA] = need - 1
	c.end_sol()
	# one unfed: max(1, round(1/need*60))
	eq(c.hunger_unfed, 1)
	eq(c.trust, 50 - maxi(1, int(roundf(60.0 / need))) + 0, "partial hunger, old well_fed gone")
	c.resources[NColony.ORGANIKA] = 100
	c.end_sol()
	eq(c.hunger_unfed, 0, "fed Sol clears shortfall")
	eq(c.trust, 51, "penalty vanishes, well_fed returns")


func test_building_trust_per_level_only_when_status_positive() -> void:
	var id := _building_with_trust()
	ok(id > 0, "some building has trust_per_lv")
	var c := _colony()
	var per := int(NConfig.building(id).get("trust_per_lv", 0))
	c.buildings.append(NColony._new_row(id, 1, 2, -1, 1))
	eq(NTrust.breakdown(c, 1)["buildings"], per * 2)
	c.buildings[c.buildings.size() - 1]["status"] = 0.0
	eq(NTrust.breakdown(c, 1)["buildings"], 0, "status 0 does not count")


func test_level_up_fires_building_level_up_event_next_sol() -> void:
	var c := _colony()
	c.building(NColony.CC, 1)["level"] = 2  # building level 2 needs CC 2
	c.resources[NColony.ORGANIKA] = 100
	var row := c.building(NColony.HOUSING, 1)
	row["ap_spend"] = c.levelup_threshold(row) - 1
	c.resources[NColony.REGOLITH] = 1000
	eq(c.invest(NColony.HOUSING, 1), "")
	eq(c.trust_events.size(), 1)
	eq(c.trust_events[0]["type"], "building_level_up")
	c.end_sol()
	eq(c.trust, 52, "well_fed 1 + level_up 1")
	c.end_sol()
	eq(c.trust, 51, "level_up is instant: gone after one Sol")


func test_same_event_same_sol_does_not_stack_different_sols_do() -> void:
	var c := _colony()
	c.trust_events = [
		{"type": "well_fed", "tick": 1}, {"type": "well_fed", "tick": 1}, {"type": "well_fed", "tick": 2},
	]
	eq(NTrust.breakdown(c, 2)["events"], 1, "only the Sol-2 line acts (instant profile)")
	c.trust_events = [{"type": "merchant_trust_boost", "tick": 1}, {"type": "merchant_trust_boost", "tick": 2}]
	eq(NTrust.breakdown(c, 2)["events"], 6 + 8, "75% of 8 + 100% of 8 (profile merchant_boost)")


func test_clamp_and_persistence_roundtrip() -> void:
	var c := _colony()
	c.trust = 77
	c.hunger_unfed = 2
	c.hunger_need = 5
	c.trust_events = [{"type": "well_fed", "tick": 3}]
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.trust, 77)
	eq(d.hunger_unfed, 2)
	eq(d.hunger_need, 5)
	eq(d.trust_events.size(), 1)
	eq(d.trust_events[0]["tick"], 3)


func test_chip_text_shows_band_always_and_number_only_with_lab() -> void:
	var c := _colony()
	c.trust = 65
	eq(NTrust.chip_text(c), "Zufrieden", "no lab: band only")
	eq(NTrust.numbers_visible(c), false)
	c.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
	eq(NTrust.numbers_visible(c), true)
	eq(NTrust.chip_text(c), "Zufrieden · 65")
	c.trust = 10
	eq(NTrust.chip_text(c), "Aufruhr · 10")


func test_freighter_adds_trust() -> void:
	var c := _colony()
	var before: int = NTrust.breakdown(c, c.tick)["total"]
	c.ships.append({"id": 1, "ship_id": 47, "bay": 1, "state": "docked", "sp": 20.0, "ap_spend": 0, "deliver_at": -1, "pending_until": -1})
	eq(NTrust.breakdown(c, c.tick)["ships"], 1)
	eq(NTrust.breakdown(c, c.tick)["total"], before + 1)
