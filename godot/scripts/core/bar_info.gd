# Port of BarService information encounters (Deva / Lenn) and story encounters.
class_name NBarInfo
extends RefCounted


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.game("bar.information_pool." + path, fallback)


static func knowledge_id(key: String) -> int:
	for id in NConfig.knowledge_ids():
		if NConfig.knowledge_key(id) == key:
			return id
	return -1


static func deva_choices() -> Array:
	var out := []
	for key in _cfg("veteran.knowledge_choices", []):
		out.append(knowledge_id(key))
	return out


static func lenn_target() -> int:
	return knowledge_id(str(_cfg("ai_researcher.knowledge_target", "cartography")))


static func _any_selectable(c: NColony, ids: Array) -> bool:
	for id in ids:
		if NKnowledge.bonus_target_blocker(c, id) == "":
			return true
	return false


static func outcomes(c: NColony, slug: String) -> Array:
	var out := []
	var used := "deva_knowledge" if slug == "veteran" else "lenn_knowledge"
	var targets := deva_choices() if slug == "veteran" else [lenn_target()]
	if slug == "veteran" and not c.info_used.get("deva_buff", false):
		out.append("drill_buffer")
	if slug == "ai_researcher" and not c.info_used.get("lenn_nav", false):
		out.append("nav_discount")
	if not c.info_used.get(used, false) and _any_selectable(c, targets):
		out.append("knowledge_boost")
	out.append("narrative_1")
	out.append("narrative_2")
	return out


static func is_open(e: Dictionary, t: int) -> bool:
	return not e.is_empty() and not e["resolved"] and int(e["expires_tick"]) > t


static func generate(c: NColony, t: int) -> void:
	if c.level_of(NBar.BAR) < 1:
		return
	if not c.bar_info.is_empty() and not c.bar_info["resolved"] and int(c.bar_info["expires_tick"]) <= t:
		c.bar_info = {}
	if is_open(c.bar_info, t):
		return
	if NBar._pr(c.rng_seed + 9137 + t * 251, 0, 999) >= int(roundf(float(_cfg("spawn_chance_per_tick", 0.0)) * 1000)):
		return
	var slug := "veteran" if NBar._pr(c.rng_seed + 6199 + t * 271, 0, 999) < int(roundf(float(_cfg("character_split", 0.5)) * 1000)) else "ai_researcher"
	var avail := outcomes(c, slug)
	c.bar_info = {"id": c.next_info_id, "slug": slug, "outcome_key": avail[NBar._pr(c.rng_seed + 8293 + t * 293, 0, avail.size() - 1)],
		"created_tick": t, "expires_tick": t + int(_cfg("offer_duration", 2)), "resolved": false}
	c.next_info_id += 1


static func resolve(c: NColony, id: int, choice: int) -> String:
	var e := c.bar_info
	if e.is_empty() or int(e["id"]) != id:
		return "bar_information_not_found"
	if e["resolved"]:
		return "bar_information_already_resolved"
	if int(e["expires_tick"]) <= c.tick:
		return "bar_information_expired"
	if e["outcome_key"] == "knowledge_boost":
		var veteran: bool = e["slug"] == "veteran"
		var target := choice if veteran else lenn_target()
		if veteran and not deva_choices().has(choice):
			return "knowledge_required"
		var b := NKnowledge.bonus_target_blocker(c, target)
		if b != "":
			return b
		NKnowledge.invest_bonus(c, target, int(_cfg(("veteran" if veteran else "ai_researcher") + ".knowledge_boost_ap", 0)), str(e["slug"]))
		c.info_used["deva_knowledge" if veteran else "lenn_knowledge"] = true
	elif e["outcome_key"] == "drill_buffer":
		c.info_used["drill_buffer_active"] = true
		c.info_used["deva_buff"] = true
	elif e["outcome_key"] == "nav_discount":
		c.info_used["nav_voucher"] = true
		c.info_used["lenn_nav"] = true
	e["resolved"] = true
	NCodex.record_progress(e["slug"])
	NPathDepth.mark_met(c, e["slug"])
	return ""


## Story encounter of Sol t ("" = none): pure flavour, shown only that Sol.
static func story(c: NColony, t: int) -> String:
	var slugs: Array = NConfig.game("bar.story_encounter.slugs", [])
	if slugs.is_empty():
		return ""
	if NBar._pr(c.rng_seed + 5099 + t * 233, 0, 999) >= int(roundf(float(NConfig.game("bar.story_encounter.chance", 0.0)) * 1000)):
		return ""
	return slugs[NBar._pr(c.rng_seed + 3169 + t * 149, 0, slugs.size() - 1)]
