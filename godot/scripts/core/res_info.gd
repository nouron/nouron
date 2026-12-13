# What each resource number is made of: the chip popups of ResourceBar.svelte as data.
# info(c, key) -> {title, desc, lead?, groups: [[[label, value], ...], ...]}
class_name NResInfo
extends RefCounted

const POPUP := {"credits": "cr", "colonists": "sup", "regolith": "rg", "organics": "or", "compounds": "co", "trust": "trust", "ap": "ap", "sol": "sol"}


static func info(c: NColony, key: String) -> Dictionary:
	var stem: String = POPUP[key]
	var out := {"title": _t("popup_%s_title" % stem), "desc": _t("popup_%s_desc" % stem), "groups": []}
	match key:
		"credits": out["groups"] = _credits(c)
		"colonists": out["groups"] = _colonists(c)
		"regolith":
			var p := NSolTick.production(c, c.staffing_share())
			out["groups"] = _flow([["popup_flow_harvester", p["harvester"]], ["popup_flow_geology", p["geology"]]], int(p["harvester"]) + int(p["geology"]))
		"organics":
			var p := NSolTick.production(c, c.staffing_share())
			var eaten := mini(int(c.resources[NColony.ORGANIKA]) + int(p["agrardom"]) + int(p["agronomy"]), c.food_need())
			out["groups"] = _flow([["popup_flow_agrardom", p["agrardom"]], ["popup_flow_agronomy", p["agronomy"]], ["popup_flow_colonists", -eaten]], int(p["agrardom"]) + int(p["agronomy"]) - eaten)
		"compounds": out["groups"] = [[[_t("popup_flow_none"), ""]]]
		"trust":
			var band := NTrust.band(c.trust)
			out["lead"] = _t("popup_trust_band_effect", {"band": _band(band["key"]), "ap": _signed_ap(int(band["ap"]))})
			out["groups"] = _trust(c, band["key"])
		"ap": out["groups"] = [_ap(c)]
	out["groups"] = out["groups"].filter(func(g): return not g.is_empty())
	return out


static func _t(key: String, params: Dictionary = {}) -> String:
	return NConfig.text("resources." + key, params)


static func _signed(n: int) -> String:
	return ("+" if n > 0 else ("−" if n < 0 else "")) + str(absi(n))


static func _signed_ap(n: int) -> String:
	return "±0" if n == 0 else _signed(n)


static func _band(key: String) -> String:
	return NConfig.text("trust.band_" + key)


## Non-zero sources, then the net of the coming Sol.
static func _flow(pairs: Array, net: int) -> Array:
	var lines := []
	for p in pairs:
		if int(p[1]) != 0:
			lines.append([_t(p[0]), _signed(int(p[1]))])
	return [lines, [[_t("popup_flow_net"), _signed(net)]]]


static func _credits(c: NColony) -> Array:
	var running := c.level_of(NColony.CC) > 0
	var subsidy := int(NConfig.game("credits.nexus_subsidy", 30)) if running else 0
	var relay := c.level_of(54) * int(NConfig.game("credits.relay_bonus_per_uplink_level", 20)) if running else 0
	var upkeep := NAdvisor.upkeep_total(c)
	var groups := _flow([["popup_flow_subsidy", subsidy], ["popup_flow_relay", relay], ["popup_flow_upkeep", -upkeep]], subsidy + relay - upkeep)
	groups.append([[_t("popup_nx_title"), "%d / %d Cr" % [c.nexus_debt, int(NConfig.game("run.nexus_debt_fail_threshold", 12000))]]])
	return groups


static func _rows(pairs: Array) -> Array:
	var out := []
	for p in pairs:
		if int(p[1]) != 0:
			out.append([_t(p[0]), str(p[1])])
	return out


static func _colonists(c: NColony) -> Array:
	var cc := int(NConfig.building(NColony.CC).get("supply_cap", 10)) if c.level_of(NColony.CC) > 0 else 0
	var housing := c.level_sum(NColony.HOUSING) * int(NConfig.building(NColony.HOUSING).get("supply_cap", 8))
	var ov := c.colonists_overview()
	var people := [[_t("popup_sup_colonists"), str(ov["colonists"])], [_t("popup_sup_employed"), str(ov["employed"])], [_t("popup_sup_free"), str(ov["free"])]]
	if int(ov["unfilled"]) > 0:
		people.append([_t("popup_sup_unfilled"), str(ov["unfilled"])])
		people.append([_t("popup_sup_staffing"), _t("popup_sup_staffing_value", {"pct": roundi(c.staffing_share() * 100)})])
	return [_rows([["popup_sup_source_cc", cc], ["popup_sup_source_housing", housing]]),
		_rows([["popup_sup_used_buildings", c.workplaces()["total"]]]), people]


## Band ladder (worst first), then the sources; amounts only with a science lab (T59).
static func _trust(c: NColony, current: String) -> Array:
	var ladder := []
	for b in NTrust.bands():
		ladder.append([("▶ " if b["key"] == current else "") + _band(b["key"]), _signed_ap(int(b["ap"])) + " AP"])
	var lab := NTrust.numbers_visible(c)
	var live := NTrust.breakdown(c, c.tick)
	var sources := []
	var footer := []
	if int(live["total"]) == c.trust:
		for k in live:
			if k == "total":
				continue
			var v := int(live[k])
			if k == "base" or v != 0:
				sources.append([_t("popup_trust_" + k), _signed(v) if lab else ""])
	if lab:
		var min_of := int(NTrust.band(c.trust)["min"])
		footer.append([_t("popup_trust_total", {"total": c.trust, "band": _band(current), "min": min_of}), ""])
	var next: String = NTrust.band(int(live["total"]))["key"]
	if int(live["total"]) != c.trust and (lab or next != current):
		var value := _t("popup_trust_total", {"total": live["total"], "band": _band(next), "min": int(NTrust.band(int(live["total"]))["min"])}) if lab else _band(next)
		footer.append([_t("popup_trust_next", {"value": value}), ""])
	if not lab and not sources.is_empty():
		footer.append([_t("popup_trust_numbers_locked"), ""])
	return [ladder, sources, footer]


static func _ap(c: NColony) -> Array:
	var rows := [[_t("popup_ap_base"), str(c.ap_base())]]
	var advisor := NAdvisor.ap_bonus(c)
	var trust := NTrust.ap_bonus(c.trust)
	var plague := c.plague_ap if c.plague_until >= c.tick else 0
	if advisor != 0:
		rows.append([_t("popup_ap_advisor"), _signed(advisor)])
	if trust != 0:
		rows.append(["%s (%s)" % [_t("popup_ap_trust"), _band(NTrust.band(c.trust)["key"])], _signed(trust)])
	if plague != 0:
		rows.append([_t("popup_ap_plague"), _signed(-plague)])
	return rows
