# Finished runs for Mission Control (account level, like the codex): user://history.json once `persist` is on.
class_name NHistory
extends RefCounted

const PATH := "user://history.json"

static var persist := false
static var _runs: Array = []
static var _loaded := false


static func reset() -> void:
	_runs = []
	_loaded = true


static func _ensure() -> void:
	if _loaded:
		return
	_loaded = true
	if persist and FileAccess.file_exists(PATH):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(PATH))
		if parsed is Array:
			_runs = parsed


## Newest first.
static func list() -> Array:
	_ensure()
	var out := _runs.duplicate()
	out.reverse()
	return out


static func next_id() -> int:
	_ensure()
	return _runs.size() + 1


static func record(c: NColony) -> void:
	_ensure()
	if c.run_status != "completed" and c.run_status != "failed":
		return
	var done := 0
	for o in c.objectives:
		done += 1 if int(o["done_at"]) >= 0 else 0
	_runs.append({"id": _runs.size() + 1, "status": c.run_status, "sol": c.tick, "limit": NRun.tick_limit(), "done": done, "total": c.objectives.size(),
		"score": c.run_score, "ended": Time.get_date_string_from_system()})
	if persist:
		var f := FileAccess.open(PATH, FileAccess.WRITE)
		if f != null:
			f.store_string(JSON.stringify(_runs))
