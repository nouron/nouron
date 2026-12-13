# Port of the resource chip popups (ResourceBar.svelte) and ResourceFlowService: what each number is made of.
extends "res://tests/test_base.gd"


func _colony() -> NColony:
	var c := NColony.create(11)
	c.run_status = "off"
	return c


func _values(info: Dictionary) -> Dictionary:
	var out := {}
	for g in info["groups"]:
		for row in g:
			out[row[0]] = row[1]
	return out


func _t(key: String) -> String:
	return NConfig.text("resources." + key)


func test_every_chip_explains_itself() -> void:
	var c := _colony()
	for key in ["credits", "colonists", "regolith", "organics", "compounds", "trust", "ap", "sol"]:
		var i := NResInfo.info(c, key)
		ok(str(i.get("title", "")) != "" and str(i.get("desc", "")) != "", key)


func test_regolith_balance_matches_what_the_sol_end_credits() -> void:
	var c := _colony()
	var t := c.tile(1, 0)
	t["tile_type"] = "regolith_y2_d2"
	t["resource_amount"] = 450
	var shown: String = _values(NResInfo.info(c, "regolith"))[_t("popup_flow_net")]
	var before := int(c.resources[3])
	NSolTick.run(c)
	eq(shown, "+%d" % (int(c.resources[3]) - before))


func test_credits_list_subsidy_upkeep_and_debt() -> void:
	var c := _colony()
	c.advisors.append({"key": "engineer", "rank": 1, "active_ticks": 0})
	var v := _values(NResInfo.info(c, "credits"))
	eq(v[_t("popup_flow_subsidy")], "+%d" % int(NConfig.game("credits.nexus_subsidy")))
	eq(v[_t("popup_flow_upkeep")], "−%d" % NAdvisor.upkeep(1))
	ok(v.has(_t("popup_nx_title")))


func test_colonists_and_ap_show_their_sources() -> void:
	var c := _colony()
	var v := _values(NResInfo.info(c, "colonists"))
	eq(v[_t("popup_sup_source_cc")], "10")
	eq(v[_t("popup_sup_source_housing")], "8")
	eq(v[_t("popup_sup_free")], str(c.colonists_overview()["free"]))
	eq(_values(NResInfo.info(c, "ap"))[_t("popup_ap_base")], str(c.ap_base()))


func test_trust_shows_the_ladder_but_no_amounts_without_a_lab() -> void:
	var c := _colony()
	var i := NResInfo.info(c, "trust")
	var v := _values(i)
	eq(v[_t("popup_trust_base")], "", "names only")
	ok(v.has(_t("popup_trust_numbers_locked")))
	eq(i["groups"][0].size(), NTrust.bands().size(), "ladder first")
	c.buildings.append(NColony._new_row(31, 1, 1, -1, 1))
	ok(_values(NResInfo.info(c, "trust"))[_t("popup_trust_base")] != "")
