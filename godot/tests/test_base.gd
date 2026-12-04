# Base class for test files: assertion helpers that report to the runner.
extends RefCounted

var runner
var current := ""


func eq(actual, expected, msg := "") -> void:
	runner.record(actual == expected, "%s %s: expected %s, got %s" % [current, msg, str(expected), str(actual)])


func ok(cond: bool, msg := "") -> void:
	runner.record(cond, "%s %s" % [current, msg])
