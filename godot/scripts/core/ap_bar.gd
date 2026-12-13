# Port of public/js/ap-bar.js: the segmented AP bar of the upgrade button. 1 segment = 1 AP.
# row: {ap_spend, ap_for_levelup, ap_cap?: {cap, spent, remaining}, cap_at_start?}
class_name NApBar
extends RefCounted

const MAX_COLS := 10


static func reached(row: Dictionary) -> bool:
	return not row.get("ap_cap", {}).is_empty() and int(row["ap_cap"]["remaining"]) <= 0


static func layout(row: Dictionary) -> Dictionary:
	var n := maxi(int(row.get("ap_for_levelup", 0)), 1)
	var rows := ceili(float(n) / MAX_COLS)
	return {"rows": rows, "cols": ceili(float(n) / rows)}


static func _cap_shown(row: Dictionary) -> bool:
	return not row.get("ap_cap", {}).is_empty() and (int(row["ap_spend"]) > 0 or row.get("cap_at_start", false))


## Day-limit marker {left: share of the row width, row}; {} = none.
static func limit_place(row: Dictionary) -> Dictionary:
	var need := int(row.get("ap_for_levelup", 0))
	if need <= 0 or not _cap_shown(row):
		return {}
	var boundary := mini(int(row["ap_spend"]) + maxi(int(row["ap_cap"]["remaining"]), 0), need)
	if boundary >= need:
		return {}
	var cols: int = layout(row)["cols"]
	var line := ceili(float(boundary) / cols) - 1  # a boundary at a row start sits at the end of the row above
	return {"left": float(boundary - line * cols) / cols, "row": line}


## State of segment i (1-based): filled, today, free, locked or empty.
static func segment(row: Dictionary, i: int) -> String:
	var spend := int(row["ap_spend"])
	if not _cap_shown(row):
		return "filled" if i <= spend else "empty"
	if i <= spend:
		return "today" if i > spend - int(row["ap_cap"]["spent"]) else "filled"
	return "free" if i <= spend + maxi(int(row["ap_cap"]["remaining"]), 0) else "locked"
