import os
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.dirname(__file__))
from docs_check import ci_problems, todo_markers  # noqa: E402
from guards import bot_problem  # noqa: E402


class BotGuard(unittest.TestCase):
    def test_playtest_without_approval(self):
        self.assertIsNotNone(bot_problem("npm run bot -- --seeds=8", "/nonexistent/.bot-approved"))

    def test_fresh_approval_allows(self):
        f = tempfile.NamedTemporaryFile()
        self.assertIsNone(bot_problem("npm run bot", f.name))

    def test_stale_approval_is_a_problem(self):
        f = tempfile.NamedTemporaryFile()
        self.assertIsNotNone(bot_problem("npm run bot", f.name, now=time.time() + 4 * 3600))

    def test_other_commands_unaffected(self):
        self.assertIsNone(bot_problem("npm test", "/nonexistent"))


class MergeChecks(unittest.TestCase):
    def test_ci_buckets(self):
        failing, pending = ci_problems([{"name": "lint", "bucket": "pass"}, {"name": "tests", "bucket": "fail"}, {"name": "e2e", "bucket": "pending"}])
        self.assertEqual((failing, pending), (["tests"], ["e2e"]))

    def test_todo_markers_count_only_added_lines(self):
        diff = "+++ b/x.ts\n+a // TODO content-writer\n-b // TODO content-writer\n context TODO content-writer\n"
        self.assertEqual(todo_markers(diff), 1)


if __name__ == "__main__":
    unittest.main()
