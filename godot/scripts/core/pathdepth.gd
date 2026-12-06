# Port of App\Services\PathDepthService + DailyApCapService: depth of mission families (hangar training)
# and of characters (cantina relationships). Rows live in c.path_levels["kind|key"], per-Sol caps in c.daily_caps.
class_name NPathDepth
extends RefCounted

const FAMILY := "mission_family"
const CHARACTER := "character"
const ALWAYS_MET := "bartender"


static func _cfg(path: String, fallback: Variant = null) -> Variant:
	return NConfig.path_depth(path, fallback)


static func max_level() -> int:
	return int(_cfg("max_level", 5))


static func family_of(mission_key: String) -> String:
	var fams: Dictionary = _cfg("families", {})
	for f in fams:
		if fams[f].has(mission_key):
			return f
	return ""


static func families() -> Array:
	return _cfg("families", {}).keys()


static func _row(c: NColony, kind: String, key: String) -> Dictionary:
	return c.path_levels.get(kind + "|" + key, {})


static func _building_level(c: NColony, kind: String) -> int:
	return c.level_of(int(_cfg("buildings." + kind, 0)))


# ── per-Sol caps (DailyApCapService) ──────────────────────────────────────────

static func spent(c: NColony, key: String) -> int:
	var r: Dictionary = c.daily_caps.get(key, {})
	return int(r.get("spent", 0)) if int(r.get("tick", -1)) == c.tick else 0


static func record(c: NColony, key: String, points: int) -> void:
	c.daily_caps[key] = {"tick": c.tick, "spent": spent(c, key) + points}


static func would_exceed(c: NColony, key: String, cap: Variant, points: int) -> bool:
	return cap != null and spent(c, key) + points > int(cap)


static func cap_state(c: NColony, key: String, cap: Variant) -> Dictionary:
	if cap == null:
		return {}
	var s := spent(c, key)
	return {"cap": int(cap), "spent": s, "remaining": maxi(0, int(cap) - s)}


static func training_cap(c: NColony) -> Variant:
	var base: Variant = _cfg("training_ap_cap_per_sol.base", null)
	return null if base == null else int(base) + NAdvisor.cap_bonus(c, "pilot")


static func conversation_cap() -> Variant:
	var base: Variant = _cfg("conversation_ap_cap_per_sol.base", null)
	return null if base == null else int(base)


static func training_key(family: String) -> String:
	return "training:" + family


static func conversation_key(slug: String) -> String:
	return "conversation:" + slug


# ── state ─────────────────────────────────────────────────────────────────────

static func unlock_level(family: String) -> int:
	return int(_cfg("family_unlock_hangar_level." + family, -1))


static func level_cap(c: NColony, kind: String) -> int:
	if kind == CHARACTER:
		return max_level()
	var b := _building_level(c, kind)
	var cap := 0
	var gate: Dictionary = _cfg("building_gate", {})
	for lv in gate:
		if b >= int(gate[lv]):
			cap = maxi(cap, int(lv))
	return mini(cap, max_level())


static func state(c: NColony, kind: String, key: String) -> Dictionary:
	var row := _row(c, kind, key)
	var level := int(row.get("level", 0))
	var unlock := unlock_level(key) if kind == FAMILY else -1
	return {
		"level": level, "ap_spend": int(row.get("ap_spend", 0)),
		"ap_for_levelup": 0 if level >= max_level() else int(_cfg("levelup_ap.%s.%d" % [kind, level + 1], 0)),
		"level_cap": level_cap(c, kind),
		"met": kind == FAMILY or key == ALWAYS_MET or not row.is_empty(),
		"ap_cap": cap_state(c, training_key(key), training_cap(c)) if kind == FAMILY else {},
		"unlock_level": unlock,
		"locked_until": unlock if unlock >= 0 and _building_level(c, FAMILY) < unlock else -1,
	}


static func yield_factor(c: NColony, mission_key: String) -> float:
	var f := family_of(mission_key)
	if f == "":
		return 1.0
	return 1.0 + float(_cfg("yield_per_level", 0.0)) * int(state(c, FAMILY, f)["level"])


static func mark_met(c: NColony, slug: String) -> void:
	if not NConfig.characters().has(slug):
		return
	var k := CHARACTER + "|" + slug
	if not c.path_levels.has(k):
		c.path_levels[k] = {"level": 0, "ap_spend": 0}


# ── invest ────────────────────────────────────────────────────────────────────

static func _known(kind: String, key: String) -> bool:
	if kind == FAMILY:
		return _cfg("families", {}).has(key)
	return kind == CHARACTER and NConfig.characters().has(key)


## Returns {"error": "" | code, ...}: on success also level, leveled_up, points, wasted.
static func invest(c: NColony, kind: String, key: String, points: int = 1, present: bool = false) -> Dictionary:
	if not _known(kind, key):
		return {"error": "unknown_entity"}
	var s := state(c, kind, key)
	if not s["met"] and not (present and kind == CHARACTER):
		return {"error": "not_met"}
	if int(s["locked_until"]) >= 0:
		return {"error": "training_locked"}
	if int(s["level"]) >= max_level():
		return {"error": "max_level"}
	if int(s["level"]) >= int(s["level_cap"]):
		return {"error": "building_level_cap"}
	if kind == CHARACTER and points >= 1:
		var need := required_cantina_level(points)
		if cantina_level(c) < need:
			return {"error": "conversation_option_locked", "level": need}
	var to_next := int(s["ap_for_levelup"]) - int(s["ap_spend"])
	if kind == CHARACTER:
		if talked_today(c, key):
			return {"error": "conversation_done_today"}
		if points >= 1 and would_exceed(c, conversation_key(key), conversation_cap(), points):
			return {"error": "conversation_ap_cap", "cap": conversation_cap()}
	else:
		points = mini(points, to_next)
		var cap: Variant = training_cap(c)
		if would_exceed(c, training_key(key), cap, maxi(1, points)):
			return {"error": "training_ap_cap", "cap": cap}
	if points < 1 or c.ap_left < points:
		return {"error": "insufficient_ap"}
	c.ap_left -= points
	if kind == CHARACTER:
		record(c, conversation_key(key), points)
	var ap_spend := int(s["ap_spend"]) + points
	var level := int(s["level"])
	var leveled := ap_spend >= int(s["ap_for_levelup"])
	var wasted := maxi(0, points - to_next)
	if leveled:
		level += 1
		ap_spend = 0
	if kind == FAMILY:
		record(c, training_key(key), points)
	c.path_levels[kind + "|" + key] = {"level": level, "ap_spend": ap_spend}
	return {"error": "", "level": level, "ap_spend": ap_spend, "leveled_up": leveled, "points": points, "wasted": wasted}


# ── characters ────────────────────────────────────────────────────────────────

static func cantina_level(c: NColony) -> int:
	return _building_level(c, CHARACTER)


static func talked_today(c: NColony, slug: String) -> bool:
	return spent(c, conversation_key(slug)) > 0


static func option_cantina_level(option: String) -> int:
	return int(_cfg("conversation_option_cantina_level." + option, 1))


static func required_cantina_level(points: int) -> int:
	var opts: Dictionary = _cfg("conversation_options", {})
	var keys: Array = opts.keys()
	keys.sort_custom(func(a, b): return int(opts[a]) < int(opts[b]))
	var chosen: String = keys.back() if not keys.is_empty() else ""
	for k in keys:
		if int(opts[k]) >= points:
			chosen = k
			break
	return 1 if chosen == "" else option_cantina_level(chosen)
