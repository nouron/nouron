# Port of frontend/src/lib/cantinaSeats.ts: who stands where in the cantina picture.
extends "res://tests/test_base.gd"


func _figs() -> Array:
	return [
		{"key": "bartender", "slug": "bartender", "met": false},
		{"key": "offer_1", "slug": "gambler", "met": true},
		{"key": "offer_2", "slug": "stranger", "met": false},
		{"key": "merchant", "slug": "merchant", "met": true},
	]


func test_pools_and_uniqueness() -> void:
	var s := NCantinaSeats.assign(_figs())
	eq(s.size(), 4)
	eq(s["bartender"]["kind"], "bar")
	eq(s["offer_2"]["kind"], "corner", "the stranger takes the corner")
	var ids := {}
	for k in s:
		ids[s[k]["id"]] = true
	eq(ids.size(), 4, "no two figures share a seat")
	ok(["counter", "table"].has(s["offer_1"]["kind"]), "a met guest sits at the counter or a table")


func test_stable_for_the_same_cast_and_hash_matches_js() -> void:
	eq(NCantinaSeats.assign(_figs()), NCantinaSeats.assign(_figs()))
	# JS: [..."a"].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))|0, 7)>>>0  ->  7*31+97 = 314
	eq(NCantinaSeats.hash_of("a"), 314)
	eq(NCantinaSeats.hash_of("ab"), (314 * 31 + 98) % 4294967296)


func test_too_many_figures_leave_some_unseated() -> void:
	var many := []
	for i in 20:
		many.append({"key": "f%d" % i, "slug": "gambler", "met": true})
	ok(NCantinaSeats.assign(many).size() <= NCantinaSeats.seats().size())
