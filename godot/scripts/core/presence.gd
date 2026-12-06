# Port of App\Services\CantinaPresenceService (T60): only the cast of the Sol sits in the cantina.
class_name NPresence
extends RefCounted

const SPOTS := ["spot_1", "spot_2", "spot_3", "spot_4", "spot_5"]
const ENCOUNTER_CHARACTERS := {"wager": "gambler", "auction": "scrap_dealer"}


static func _crc(s: String) -> int:
	return NRun._crc32(s)


static func _seed(c: NColony) -> int:
	return c.rng_seed


## spot -> character slug, stable for the run.
static func assignment(c: NColony) -> Dictionary:
	var out := {}
	var spots: Dictionary = NConfig.hotspots()
	for spot in spots:
		var list: Array = spots[spot].get("characters", [])
		if list.is_empty():
			continue
		var slug: String = list[_crc(str(_seed(c)) + spot) % list.size()]
		if NConfig.characters().has(slug):
			out[spot] = slug
	return out


## offer id -> spot for the offers still open.
static func offer_spots(c: NColony, t: int) -> Dictionary:
	var ids := []
	for o in c.bar_offers:
		if int(o["expires_tick"]) > t:
			ids.append(int(o["id"]))
	ids.sort()
	var out := {}
	for i in ids.size():
		out[ids[i]] = SPOTS[i % SPOTS.size()]
	return out


static func figures(c: NColony, t: int) -> Dictionary:
	var f := {}
	for v in c.merchant_visits:
		if int(v["tick_start"]) <= t and int(v["tick_end"]) >= t:
			f["merchant"] = {"slug": null, "draw": "merchant"}
	var assign := assignment(c)
	var spots := offer_spots(c, t)
	for o in c.bar_offers:
		if int(o["expires_tick"]) <= t or o["accepted"]:
			continue
		if int(o["visit"]) >= 0:
			f["merchant"] = {"slug": null, "draw": "merchant"}
			continue
		var slug: Variant = assign.get(spots.get(int(o["id"]), ""), null)
		var story: bool = slug != null and NConfig.characters()[slug].get("game_role", "") == "story_hook"
		f["offer_%d" % int(o["id"])] = {"slug": null if (slug == null or story) else slug, "draw": "offer:%d" % int(o["roll_key"])}
	var e := c.bar_encounter
	if not e.is_empty() and not e["accepted"] and int(e["expires_tick"]) > t:
		f["encounter_%d" % int(e["id"])] = {"slug": ENCOUNTER_CHARACTERS.get(e["type"], null), "draw": "encounter:%d" % int(e["expires_tick"])}
	var story_slug := NBarInfo.story(c, t)
	if story_slug != "":
		f["story_" + story_slug] = {"slug": story_slug, "draw": "story:" + story_slug}
	if NBarConcern.is_open(c.bar_concern, t):
		f["concern_%d" % int(c.bar_concern["id"])] = {"slug": c.bar_concern["slug"], "draw": "concern:%d" % int(c.bar_concern["created_tick"])}
	if NBarInfo.is_open(c.bar_info, t):
		f["information_%d" % int(c.bar_info["id"])] = {"slug": c.bar_info["slug"], "draw": "information:%d" % int(c.bar_info["created_tick"])}
	return f


static func _roll_size(c: NColony, t: int) -> int:
	var mn := int(NConfig.game("bar.guests_per_sol.min", 1))
	var mx := maxi(mn, int(NConfig.game("bar.guests_per_sol.max", 3)))
	return mn + _crc("%d:size:%d" % [_seed(c), t]) % (mx - mn + 1)


## Keys of the figures sitting in the cantina in Sol t; fixed once the cast is full, filled up as figures turn up.
static func cast(c: NColony, t: int) -> Array:
	if c.level_of(NBar.BAR) < 1:
		return []
	var row: Dictionary = c.cantina_cast if int(c.cantina_cast.get("tick", -1)) == t else {}
	var size := int(row["size"]) if not row.is_empty() else _roll_size(c, t)
	var current: Array = row.get("figures", []).duplicate()
	var figs := figures(c, t)
	var waiting := []
	for k in figs:
		if not current.has(k):
			waiting.append(k)
	if not row.is_empty() and (current.size() >= size or waiting.is_empty()):
		return current
	var rank := func(k: String) -> int: return _crc("%d:%d:%s" % [_seed(c), t, figs[k]["draw"]])
	waiting.sort_custom(func(a, b):
		var ka := [a != "merchant", rank.call(a)]
		var kb := [b != "merchant", rank.call(b)]
		return ka < kb)
	current.append_array(waiting.slice(0, maxi(0, size - current.size())))
	c.cantina_cast = {"tick": t, "size": size, "figures": current}
	return current


static func in_cast(c: NColony, key: String) -> bool:
	return c.level_of(NBar.BAR) < 1 or cast(c, c.tick).has(key)


static func present(c: NColony, t: int) -> Array:
	if c.level_of(NBar.BAR) < 1:
		return []
	var figs := figures(c, t)
	var out := ["bartender"]
	for k in cast(c, t):
		var s: Variant = figs.get(k, {}).get("slug", null)
		if s is String and NConfig.characters().has(s) and not out.has(s):
			out.append(s)
	return out


static func is_present(c: NColony, slug: String, t: int) -> bool:
	return present(c, t).has(slug)
