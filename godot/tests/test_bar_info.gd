# Cantina information encounters (3c) + story encounters (3d, text only).
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(11)
	c.tick = 20
	c.buildings.append(NColony._new_row(52, 1, 3, 0, 2))
	c.buildings.append(NColony._new_row(31, 1, 1, 0, 3))
	c.buildings.append(NColony._new_row(44, 1, 1, 0, 4))
	return c


func test_generation_rate_and_slugs() -> void:
	var hits := 0
	var slugs := {}
	for s in 30:
		var c := _colony()
		c.rng_seed = s
		for t in range(21, 61):
			c.tick = t
			var before := c.bar_info.duplicate()
			NBarInfo.generate(c, t)
			if c.bar_info != before:
				hits += 1
				slugs[c.bar_info["slug"]] = true
				c.bar_info["resolved"] = true
	ok(hits > 30 * 40 * 0.08 and hits < 30 * 40 * 0.17, "12%%: %d" % hits)
	eq(slugs.size(), 2)
	var d := _colony()
	d.buildings.clear()
	for t in range(21, 80):
		NBarInfo.generate(d, t)
	ok(d.bar_info.is_empty(), "no Cantina")


func test_outcomes_exclude_unported_effects() -> void:
	var c := _colony()
	for slug in ["veteran", "ai_researcher"]:
		var o := NBarInfo.outcomes(c, slug)
		ok(not o.has("drill_buffer") and not o.has("nav_discount"), "waits for drill buffer / hangar")
		ok(o.has("knowledge_boost") and o.has("narrative_1") and o.has("narrative_2"))
	c.info_used["deva_knowledge"] = true
	ok(not NBarInfo.outcomes(c, "veteran").has("knowledge_boost"), "one-shot")
	ok(NBarInfo.outcomes(c, "ai_researcher").has("knowledge_boost"))


func _info(c: NColony, slug: String, key: String) -> Dictionary:
	c.bar_info = {"id": 1, "slug": slug, "outcome_key": key, "created_tick": c.tick, "expires_tick": c.tick + 2, "resolved": false}
	return c.bar_info


func test_resolve_blockers_and_narrative() -> void:
	var c := _colony()
	eq(NBarInfo.resolve(c, 9, -1), "bar_information_not_found")
	var e := _info(c, "veteran", "narrative_1")
	e["expires_tick"] = c.tick
	eq(NBarInfo.resolve(c, 1, -1), "bar_information_expired")
	e["expires_tick"] = c.tick + 2
	eq(NBarInfo.resolve(c, 1, -1), "")
	eq(c.ap_left, 4, "free")
	eq(NBarInfo.resolve(c, 1, -1), "bar_information_already_resolved")


func test_veteran_boost_needs_a_choice_from_the_list() -> void:
	var c := _colony()
	_info(c, "veteran", "knowledge_boost")
	eq(NBarInfo.resolve(c, 1, -1), "knowledge_required")
	eq(NBarInfo.resolve(c, 1, NKnowledge.CARTOGRAPHY), "knowledge_required", "only geology / health")
	eq(NBarInfo.resolve(c, 1, NKnowledge.GEOLOGY), "")
	ok(NKnowledge.ap_spend(c, NKnowledge.GEOLOGY) + NKnowledge.level(c, NKnowledge.GEOLOGY) > 0)
	ok(c.info_used["deva_knowledge"])


func test_ai_researcher_boosts_cartography() -> void:
	var c := _colony()
	_info(c, "ai_researcher", "knowledge_boost")
	eq(NBarInfo.resolve(c, 1, -1), "")
	ok(NKnowledge.ap_spend(c, NKnowledge.CARTOGRAPHY) + NKnowledge.level(c, NKnowledge.CARTOGRAPHY) > 0)
	ok(c.info_used["lenn_knowledge"])


func test_story_encounter_is_deterministic_and_rare() -> void:
	var c := _colony()
	var n := 0
	for t in range(1, 400):
		var s := NBarInfo.story(c, t)
		eq(s, NBarInfo.story(c, t))
		if s != "":
			n += 1
			ok(["preacher", "founder", "stranger"].has(s))
	ok(n > 400 * 0.2 and n < 400 * 0.4, "30%%: %d" % n)


func test_state_is_saved() -> void:
	var c := _colony()
	_info(c, "veteran", "knowledge_boost")
	c.info_used["deva_knowledge"] = true
	var d := NColony.from_dict(JSON.parse_string(JSON.stringify(c.to_dict())))
	eq(d.bar_info["slug"], "veteran")
	ok(d.info_used["deva_knowledge"])
	var old := c.to_dict()
	for k in ["bar_info", "info_used", "next_info_id"]:
		old.erase(k)
	ok(NColony.from_dict(JSON.parse_string(JSON.stringify(old))).info_used.is_empty())
