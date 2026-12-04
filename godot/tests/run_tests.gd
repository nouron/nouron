# Minimal headless test runner (no addon needed):
#   godot --headless --path godot -s res://tests/run_tests.gd
# Runs every test_*.gd in res://tests; each method named test_* is one case.
extends SceneTree

var _failures: Array[String] = []
var _checks := 0
var _cases := 0


func _init() -> void:
	var dir := DirAccess.open("res://tests")
	var files: Array[String] = []
	for f in dir.get_files():
		if f.begins_with("test_") and f.ends_with(".gd"):
			files.append(f)
	files.sort()
	for f in files:
		_run_file("res://tests/" + f)
	print("\n%d cases, %d checks, %d failures" % [_cases, _checks, _failures.size()])
	for msg in _failures:
		print("  FAIL ", msg)
	quit(1 if _failures.size() > 0 else 0)


func _run_file(path: String) -> void:
	var script: GDScript = load(path)
	if script == null:
		_failures.append("%s: does not load" % path)
		return
	var t = script.new()
	t.runner = self
	for m in t.get_method_list():
		var n: String = m["name"]
		if n.begins_with("test_"):
			_cases += 1
			t.current = "%s::%s" % [path.get_file(), n]
			t.call(n)


func record(ok: bool, label: String) -> void:
	_checks += 1
	if not ok:
		_failures.append(label)
