# Tomas (A40) and the character codex (A42).
extends "res://tests/test_base.gd"


func _colony(level: int = 0) -> NColony:
	var c := NColony.create(9)
	c.run_status = "off"
	c.tick = 30
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.buildings.append(NColony._new_row(31, 1, 1, 0, 3))
	c.buildings[0]["level"] = 2
	if level > 0:
		c.path_levels["character|bartender"] = {"level": level, "ap_spend": 0}
	return c


func before_each_codex() -> void:
	NCodex.reset()


func test_no_advice_at_relationship_level_zero() -> void:
	var c := _colony()
	eq(NBartender.advice_every(c), -1)
	eq(NBartender.ap_bonus(c), 0)
	eq(NBartender.talk(c, 91)["error"], "relationship_too_low")


func test_advice_frequency_follows_the_level() -> void:
	eq(NBartender.advice_every(_colony(1)), 3)
	eq(NBartender.advice_every(_colony(3)), 2)
	eq(NBartender.advice_every(_colony(5)), 1)
	eq(NBartender.ap_bonus(_colony(1)), 1)


func test_advice_puts_bonus_ap_into_a_knowledge_and_starts_the_cooldown() -> void:
	var c := _colony(1)
	var kid := NBarInfo.knowledge_id("construction")
	eq(NBartender.advice_in_sols(c, c.tick), 0)
	var r := NBartender.talk(c, kid)
	eq([r["error"], r["ap_added"]], ["", 1])
	eq(NKnowledge.ap_spend(c, kid), 1)
	eq(c.ap_left, 4, "no AP cost")
	ok(NBartender.talked_today(c))
	eq(NBartender.advice_in_sols(c, c.tick), 3)
	eq(NBartender.talk(c, kid)["error"], "cooldown_active")
	c.tick += 3
	eq(NBartender.advice_in_sols(c, c.tick), 0)
	eq(NBartender.talk(c, kid)["error"], "")


func test_unselectable_knowledge_is_refused() -> void:
	var c := _colony(1)
	eq(NBartender.talk(c, 9999)["error"], "entity_not_found")


func test_codex_unlocks_entries_in_order_up_to_the_cap() -> void:
	NCodex.reset()
	for i in 7:
		NCodex.record_progress("smuggler")
	eq(NCodex.unlocked("smuggler"), [1, 2, 3, 4, 5])
	eq(NCodex.unlocked("doctor"), [])
	NCodex.record_progress("nobody")
	eq(NCodex.unlocked("nobody"), [])
	var roster := NCodex.roster()
	eq(roster.size(), NConfig.characters().size())
	eq(roster[0]["max_entries"], 5)
	NCodex.reset()


func test_building_the_cantina_meets_and_codexes_tomas() -> void:
	NCodex.reset()
	var c := NColony.create(2)
	c.run_status = "off"
	c.buildings.append(NColony._new_row(52, 1, 0, 0, 2))
	var row := c.building(52, 1)
	row["ap_spend"] = c.levelup_threshold(row) - 1
	c.ap_left = 4
	c.resources[NColony.REGOLITH] = 999
	eq(c.invest(52, 1), "")
	eq(NCodex.unlocked("bartender"), [1])
	ok(c.path_levels.has("character|bartender"))
	NCodex.reset()


func test_guest_trade_meets_the_guest() -> void:
	NCodex.reset()
	var c := _colony()
	c.advisors.append({"key": "trader", "rank": 1, "active_ticks": 0})
	c.bar_offers.append({"id": 1, "give_resource": 3, "give_amount": 10, "get_resource": 5, "get_amount": 6, "expires_tick": 40, "accepted": false,
		"negotiated": false, "roll_key": 100, "visit": -1})
	c.resources[NColony.REGOLITH] = 50
	var slug: Variant = NPresence.figures(c, c.tick)["offer_1"]["slug"]
	eq(NBar.accept(c, 1), "")
	if slug != null:
		ok(c.path_levels.has("character|" + slug))
	NCodex.reset()
