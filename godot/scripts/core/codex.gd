# Port of App\Services\CharacterCodexService: the codex is account-level (survives runs), so it lives apart
# from the colony. Persisted to user://codex.json once `persist` is switched on (the game does, tests do not).
class_name NCodex
extends RefCounted

const PATH := "user://codex.json"

static var persist := false
static var _entries: Dictionary = {}  # slug -> number of unlocked entries
static var _loaded := false


static func reset() -> void:
	_entries = {}
	_loaded = true


static func _ensure() -> void:
	if _loaded:
		return
	_loaded = true
	if persist and FileAccess.file_exists(PATH):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(PATH))
		if parsed is Dictionary:
			_entries = parsed


static func max_entries() -> int:
	return int(NConfig.game("character_codex.entries_per_character", 5))


static func record_progress(slug: String) -> void:
	_ensure()
	if not NConfig.characters().has(slug):
		return
	var n := int(_entries.get(slug, 0))
	if n >= max_entries():
		return
	_entries[slug] = n + 1
	if persist:
		var f := FileAccess.open(PATH, FileAccess.WRITE)
		if f != null:
			f.store_string(JSON.stringify(_entries))


static func unlocked(slug: String) -> Array:
	_ensure()
	var out := []
	for i in int(_entries.get(slug, 0)):
		out.append(i + 1)
	return out


static func roster() -> Array:
	_ensure()
	var out := []
	for slug in NConfig.characters():
		var ch: Dictionary = NConfig.characters()[slug]
		out.append({"slug": slug, "name": ch.get("name", null), "role": ch.get("role", null), "unlocked": unlocked(slug), "max_entries": max_entries()})
	return out
