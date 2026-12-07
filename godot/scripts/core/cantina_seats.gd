# Port of frontend/src/lib/cantinaSeats.ts: where each figure stands in the cantina picture.
# Seats are in % of the 16:9 image. figures: [{key, slug, met}] -> {key: seat}.
class_name NCantinaSeats
extends RefCounted

const PAGES := 4
const GUEST := ["counter", "table"]

static var _seats: Array = []


static func seats() -> Array:
	if _seats.is_empty():
		_seats = JSON.parse_string(FileAccess.get_file_as_string("res://data/cantina_seats.json"))
	return _seats


## JS: [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0
static func hash_of(s: String) -> int:
	var h := 7
	for i in s.length():
		h = (h * 31 + s.unicode_at(i)) & 0xFFFFFFFF
	return h


static func _pools(f: Dictionary) -> Array:
	var slug: String = f["slug"]
	if slug == "bartender":
		return [["bar"]]
	if slug == "stranger":
		return [["corner"], ["entrance"], GUEST]
	if not f["met"]:
		return [["entrance"], GUEST, ["corner"]]
	return [GUEST, ["entrance"], ["corner"]]


static func _rank(f: Dictionary) -> int:
	if f["slug"] == "bartender":
		return 0
	if f["slug"] == "stranger":
		return 1
	return 3 if f["met"] else 2


## Seats above each other: the larger phone cards would touch, so these pairs are filled last.
static func _stacked(a: Dictionary, b: Dictionary) -> bool:
	return absf(float(a["x"]) - float(b["x"])) <= 4.0 and absf(float(a["y"]) - float(b["y"])) <= 30.0


static func assign(figures: Array) -> Dictionary:
	var keys := []
	for f in figures:
		keys.append(f["key"])
	keys.sort()
	var cast := "|".join(keys)
	var free := seats().duplicate()
	var out := {}
	var order := []
	for i in figures.size():
		order.append([_rank(figures[i]), i])
	order.sort()  # most constrained first, input order within a rank (like JS's stable sort)
	order = order.map(func(p): return figures[p[1]])
	for f in order:
		var seat: Variant = _pick(f, free, out, cast, true)
		if seat == null:
			seat = _pick(f, free, out, cast, false)
		if seat == null:
			continue
		free.erase(seat)
		out[f["key"]] = seat
	return out


static func _pick(f: Dictionary, free: Array, out: Dictionary, cast: String, clear_only: bool) -> Variant:
	for kinds in _pools(f):
		var pool := []
		for s in free:
			if not kinds.has(s["kind"]):
				continue
			if clear_only:
				var blocked := false
				for k in out:
					if _stacked(s, out[k]):
						blocked = true
						break
				if blocked:
					continue
			pool.append(s)
		if not pool.is_empty():
			return pool[hash_of(cast + f["key"]) % pool.size()]
	return null
