# Cantina presence (T60): who sits in the room today — cast of figures, characters at the hotspots.
extends "res://tests/test_base.gd"


func _colony(bar: int = 2) -> NColony:
	var c := NColony.create(7)
	c.run_status = "off"
	c.tick = 20
	if bar > 0:
		c.buildings.append(NColony._new_row(52, 1, bar, 0, 2))
	return c


func _offer(c: NColony, id: int, visit: int = -1) -> void:
	c.bar_offers.append({"id": id, "give_resource": 3, "give_amount": 10, "get_resource": 5, "get_amount": 6, "expires_tick": c.tick + 2,
		"accepted": false, "negotiated": false, "roll_key": id * 100, "visit": visit})


func test_every_hotspot_gets_one_of_its_characters() -> void:
	var a := NPresence.assignment(_colony())
	eq(a.size(), 5)
	eq(a["spot_2"], "preacher")
	ok(NConfig.hotspots()["spot_1"]["characters"].has(a["spot_1"]))
	eq(NPresence.assignment(_colony()), a, "stable")


func test_no_cast_without_a_cantina() -> void:
	var c := _colony(0)
	eq(NPresence.cast(c, c.tick), [])
	ok(NPresence.in_cast(c, "anything"), "without a cantina nothing is filtered")


func test_cast_size_is_between_one_and_three_and_stable() -> void:
	var c := _colony()
	for i in 6:
		_offer(c, i + 1)
	var cast := NPresence.cast(c, c.tick)
	ok(cast.size() >= 1 and cast.size() <= 3, str(cast))
	eq(NPresence.cast(c, c.tick), cast)
	eq(NPresence.cast(c, c.tick).size(), cast.size())


func test_merchant_always_has_a_seat() -> void:
	var c := _colony()
	c.merchant_visits.append({"id": 1, "tick_start": c.tick, "tick_end": c.tick + 1, "was_visited": false, "items": []})
	for i in 5:
		_offer(c, i + 1)
	for t in range(20, 30):
		c.tick = t
		c.merchant_visits[0]["tick_start"] = t
		c.merchant_visits[0]["tick_end"] = t + 1
		ok(NPresence.cast(c, t).has("merchant"), "sol %d" % t)


func test_present_characters_include_bartender_and_cast_figures() -> void:
	var c := _colony()
	_offer(c, 1)
	var present := NPresence.present(c, c.tick)
	ok(present.has("bartender"))
	var figures := NPresence.figures(c, c.tick)
	var slug: Variant = figures["offer_1"]["slug"]
	if NPresence.cast(c, c.tick).has("offer_1") and slug != null:
		ok(present.has(slug))
	ok(NPresence.is_present(c, "bartender", c.tick))


func test_story_and_concern_figures_carry_their_character() -> void:
	var c := _colony()
	c.bar_concern = {"id": 4, "slug": "doctor", "created_tick": c.tick, "expires_tick": c.tick + 2, "resolved": false}
	var f := NPresence.figures(c, c.tick)
	eq(f["concern_4"]["slug"], "doctor")


func test_cast_is_saved() -> void:
	var c := _colony()
	_offer(c, 1)
	var cast := NPresence.cast(c, c.tick)
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(NPresence.cast(d, d.tick), cast)
