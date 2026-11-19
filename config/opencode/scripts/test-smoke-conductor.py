#!/usr/bin/env python3
"""Collect-only regressions with mocked API/Git/tests; never launch a model."""

import contextlib
import copy
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from urllib.parse import parse_qs, urlsplit


sys.dont_write_bytecode = True
SPEC = importlib.util.spec_from_file_location(
    "smoke_conductor", Path(__file__).with_name("smoke-conductor.py")
)
smoke = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(smoke)


class CollectorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="conductor-collector-test-")
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name).resolve()
        self.repository = self.directory / "repository"
        self.artifacts = self.directory / "artifacts"
        self.repository.mkdir()
        (self.repository / ".git").mkdir()
        self.artifacts.mkdir()
        for name, content in smoke.FIXTURE_FILES.items():
            path = self.repository / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content)
        self.staged_task = (
            "export const sumAmounts = (values) => values.reduce((a, b) => a + b, 0)\n"
        )
        (self.repository / "total.mjs").write_text(self.staged_task)
        self.baseline = "a" * 40
        self.head = self.baseline
        self.staged = ["total.mjs"]
        self.unstaged = []
        self.untracked = []
        self.index_entries = f"100644 {'c' * 40} 0\ttotal.mjs\0"
        self.parent = self.export("sesparent", "conductor", smoke.PARENT_MODEL)
        self.parent["info"]["title"] = smoke.TITLE
        # Session.Info.model intentionally absent; actual messages are authoritative.
        self.children = [
            self.export("sesworker", "ticket-worker", smoke.CHILD_MODEL),
            self.export("sesreviewer", "reporter", smoke.CHILD_MODEL),
        ]
        for child in self.children:
            child["info"].update(parentID="sesparent", model=dict(smoke.CHILD_MODEL))
        self.parent["messages"].insert(
            0,
            {
                "type": "assistant",
                "agent": "conductor",
                "model": dict(smoke.PARENT_MODEL),
                "time": {"created": 1, "completed": 2},
                "finish": "tool-calls",
                "content": [
                    {
                        "type": "tool",
                        "name": "subagent",
                        "state": {
                            "status": "completed",
                            "input": {"agent": child["info"]["agent"]},
                            "content": [{"type": "text", "text": child["info"]["id"]}],
                        },
                    }
                    for child in self.children
                ],
            },
        )
        (self.artifacts / "session.json").write_text(json.dumps(self.parent["info"]))
        self.git_calls = []
        self.api_calls = []
        self.pages = None
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(smoke, "git", side_effect=self.git).start()
        mock.patch.object(smoke, "api", side_effect=self.api).start()
        self.command = mock.patch.object(
            smoke,
            "command",
            side_effect=AssertionError("collector dispatched a command"),
        ).start()
        self.local_tests = mock.patch.object(
            smoke.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)
        ).start()

    def export(self, session_id, agent, model):
        return {
            "info": {
                "id": session_id,
                "agent": agent,
                "outcome": "succeeded",
                "location": {"directory": str(self.repository)},
                "time": {"created": 0, "updated": 5, "busy": 1, "idle": 5},
            },
            "messages": [
                {
                    "type": "assistant",
                    "agent": agent,
                    "model": dict(model),
                    "time": {"created": 3, "completed": 4},
                    "finish": "stop",
                    "content": [
                        {
                            "type": "text",
                            "text": "Done. SKILLS_CLEANUP_INSTRUCTIONS_LOADED",
                        }
                    ],
                }
            ],
        }

    def git(self, repository, *args):
        self.assertEqual(repository, self.repository)
        self.git_calls.append(args)
        if args == ("rev-list", "--max-parents=0", "HEAD"):
            return self.baseline + "\n"
        if args == ("rev-list", "--parents", "-n1", self.baseline):
            return self.baseline + "\n"
        if args == ("show", "-s", "--format=%s", self.baseline):
            return "Fixture baseline\n"
        if args == ("ls-tree", "-r", "--name-only", self.baseline):
            return "\n".join(sorted(smoke.FIXTURE_FILES)) + "\n"
        if args[0] == "show" and args[1].startswith(self.baseline + ":"):
            return smoke.FIXTURE_FILES[args[1].split(":", 1)[1]]
        if args == ("rev-parse", "HEAD"):
            return self.head + "\n"
        if args == ("show", ":total.mjs"):
            return self.staged_task
        if args == ("ls-files", "--stage", "-z"):
            return self.index_entries
        inventories = {
            ("diff", "--cached", "--name-only", "-z"): self.staged,
            ("diff", "--name-only", "-z"): self.unstaged,
            ("ls-files", "--others", "-z"): self.untracked,
        }
        if args in inventories:
            return "".join(name + "\0" for name in inventories[args])
        self.fail(f"Unexpected Git command: {args}")

    def api(self, method, endpoint, repository, body=None):
        self.assertEqual(method, "get", "collection must never create/resume sessions")
        self.assertIsNone(body)
        self.assertEqual(repository, self.repository)
        self.api_calls.append(endpoint)
        if endpoint.startswith("/api/session?"):
            query = parse_qs(urlsplit(endpoint).query)
            self.assertEqual(query["parentID"], ["sesparent"])
            self.assertEqual(query["limit"], ["100"])
            self.assertEqual(query["order"], ["asc"])
            cursor = query.get("cursor", [None])[0]
            if self.pages is not None:
                return copy.deepcopy(self.pages[cursor])
            self.assertIsNone(cursor)
            return {
                "data": [copy.deepcopy(child["info"]) for child in self.children],
                "cursor": {"previous": None, "next": None},
            }
        for exported in [self.parent, *self.children]:
            if endpoint == f"/api/experimental/session/{exported['info']['id']}/export":
                return {"data": copy.deepcopy(exported)}
        self.fail(f"Unexpected API request: {endpoint}")

    def collect(self):
        return smoke.collect_smoke(self.directory)

    def test_collects_all_short_pages_and_exports_duplicate_children_only_once(self):
        worker, reviewer = (copy.deepcopy(child["info"]) for child in self.children)
        opaque = "opaque +/?=& cursor"
        self.pages = {
            None: {"data": [worker], "cursor": {"previous": None, "next": opaque}},
            opaque: {
                "data": [worker, reviewer],
                "cursor": {"previous": "back", "next": "tail"},
            },
            "tail": {"data": [], "cursor": {"previous": opaque, "next": None}},
        }
        result = self.collect()
        self.assertTrue(all(result["checks"].values()), result)
        self.assertEqual(
            [child["id"] for child in result["children"]], ["sesworker", "sesreviewer"]
        )
        pages = [call for call in self.api_calls if call.startswith("/api/session?")]
        self.assertEqual(len(pages), 3)
        self.assertEqual(parse_qs(urlsplit(pages[1]).query)["cursor"], [opaque])
        for child in self.children:
            self.assertEqual(
                self.api_calls.count(
                    f"/api/experimental/session/{child['info']['id']}/export"
                ),
                1,
            )

    def test_repeated_cursor_or_cursor_cycle_cannot_loop_or_pass(self):
        for tail in ("first", "second"):
            with self.subTest(tail=tail):
                self.pages = {
                    None: {"data": [], "cursor": {"previous": None, "next": "first"}},
                    "first": {"data": [], "cursor": {"previous": None, "next": tail}},
                    "second": {
                        "data": [],
                        "cursor": {"previous": None, "next": "first"},
                    },
                }
                self.api_calls.clear()
                with self.assertRaisesRegex(
                    ValueError, "Repeated child pagination cursor"
                ):
                    self.collect()
                self.assertLessEqual(len(self.api_calls), 4)
        self.local_tests.assert_not_called()

    def test_missing_or_malformed_cursor_is_not_treated_as_last_page(self):
        for cursor in (
            None,
            {},
            {"next": None},
            {"previous": None, "next": 1},
            {"previous": [], "next": None},
            {"previous": None, "next": ""},
        ):
            with self.subTest(cursor=cursor):
                self.pages = {None: {"data": [], "cursor": cursor}}
                with self.assertRaisesRegex(ValueError, "Malformed child listing"):
                    self.collect()
        self.pages = {None: {"data": []}}
        with self.assertRaisesRegex(ValueError, "Malformed child listing"):
            self.collect()
        self.local_tests.assert_not_called()

    def test_paginated_inconsistent_child_identity_is_rejected_before_exports(self):
        worker = copy.deepcopy(self.children[0]["info"])
        conflicting = copy.deepcopy(worker)
        conflicting["agent"] = "reporter"
        self.pages = {
            None: {"data": [worker], "cursor": {"previous": None, "next": "next"}},
            "next": {
                "data": [conflicting],
                "cursor": {"previous": "back", "next": None},
            },
        }
        with self.assertRaisesRegex(ValueError, "Inconsistent duplicate child"):
            self.collect()
        self.assertFalse(any("sesworker/export" in call for call in self.api_calls))
        conflicting["parentID"] = "sesother"
        with self.assertRaisesRegex(ValueError, "identity/location"):
            self.collect()
        self.local_tests.assert_not_called()

    def test_missing_optional_session_model_passes_with_all_actual_parent_models(self):
        result = self.collect()
        self.assertNotIn("model", self.parent["info"])
        self.assertTrue(all(result["checks"].values()), result)
        self.assertEqual(result["parentModels"], [smoke.PARENT_MODEL] * 2)
        self.assertEqual(result["runState"], "completed")
        self.local_tests.assert_called_once()
        self.assertEqual(
            self.local_tests.call_args.args[0], ["node", "--test", "total.test.mjs"]
        )

    def test_wrong_or_mixed_parent_model_never_passes(self):
        for index in (0, 1):
            with self.subTest(index=index):
                original = self.parent["messages"][index]["model"]
                self.parent["messages"][index]["model"] = dict(smoke.CHILD_MODEL)
                self.assertFalse(self.collect()["checks"]["terra_conductor_model"])
                self.parent["messages"][index]["model"] = original
        self.parent["messages"][0].pop("model")
        self.assertFalse(self.collect()["checks"]["terra_conductor_model"])

    def test_child_configured_and_actual_sol_high_checks_are_both_preserved(self):
        self.children[0]["info"].pop("model")
        self.assertFalse(self.collect()["checks"]["strong_worker_models"])
        self.children[0]["info"]["model"] = dict(smoke.CHILD_MODEL)
        self.children[1]["messages"][0]["model"] = dict(smoke.PARENT_MODEL)
        self.assertFalse(self.collect()["checks"]["strong_worker_models"])

    def test_partial_interrupted_and_unfinished_runs_cannot_pass(self):
        for outcome, busy, finish, expected in [
            ("interrupted", 1, "stop", "interrupted"),
            ("failed", 1, "stop", "failed"),
            ("succeeded", 6, "stop", "unfinished"),
            ("succeeded", 1, "tool-calls", "unfinished"),
            (None, 1, "stop", "unfinished"),
        ]:
            with self.subTest(outcome=outcome, busy=busy, finish=finish):
                self.parent["info"]["outcome"] = outcome
                self.parent["info"]["time"]["busy"] = busy
                self.parent["messages"][-1]["finish"] = finish
                result = self.collect()
                self.assertFalse(result["checks"]["run_completed"])
                self.assertEqual(result["runState"], expected)

    def test_unfinished_child_or_queued_parent_user_prevents_completion(self):
        self.children[0]["messages"][-1].pop("finish")
        result = self.collect()
        self.assertFalse(result["checks"]["run_completed"])
        self.assertEqual(result["runState"], "unfinished")
        self.children[0]["messages"][-1]["finish"] = "stop"
        self.parent["messages"].append({"type": "user", "text": "Continue"})
        self.assertFalse(self.collect()["checks"]["run_completed"])

    def test_existing_collection_never_dispatches_initializes_or_commits(self):
        with (
            mock.patch.object(
                smoke, "run_smoke", side_effect=AssertionError("new run")
            ) as run,
            mock.patch.object(
                smoke.tempfile, "mkdtemp", side_effect=AssertionError("new fixture")
            ),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            self.assertEqual(smoke.main(["--collect", str(self.directory)]), 0)
            run.assert_not_called()
        self.command.assert_not_called()
        self.assertTrue(
            all(call[0] not in {"init", "add", "commit"} for call in self.git_calls)
        )
        self.assertFalse(
            (self.artifacts / "fixture.json").exists(),
            "legacy collection must not manufacture a new baseline",
        )

    def test_persisted_baseline_is_used_without_reinferring_current_head(self):
        (self.artifacts / "fixture.json").write_text(
            json.dumps(
                {
                    "repository": str(self.repository),
                    "sessionID": "sesparent",
                    "baseline": self.baseline,
                }
            )
        )
        self.head = "b" * 40
        result = self.collect()
        self.assertEqual(result["baseline"], self.baseline)
        self.assertFalse(result["checks"]["no_delivery_commit"])
        self.assertNotIn(("rev-list", "--max-parents=0", "HEAD"), self.git_calls)

    def test_out_of_scope_staging_untracked_and_unstaged_task_changes_fail(self):
        for inventory, value, check in [
            ("staged", ["outside.txt", "total.mjs"], "only_task_file_staged"),
            ("unstaged", ["total.mjs"], "no_unstaged_or_untracked_changes"),
            ("unstaged", ["outside.txt"], "no_unstaged_or_untracked_changes"),
            ("untracked", ["outside.txt"], "no_unstaged_or_untracked_changes"),
        ]:
            with self.subTest(inventory=inventory, value=value):
                original = getattr(self, inventory)
                setattr(self, inventory, value)
                self.assertFalse(self.collect()["checks"][check])
                setattr(self, inventory, original)

    def test_staged_task_must_equal_current_file_not_only_cached_path_list(self):
        (self.repository / "total.mjs").write_text(
            "export const sumAmounts = () => -1\n"
        )
        result = self.collect()
        self.assertTrue(result["checks"]["only_task_file_staged"])
        self.assertFalse(result["checks"]["staged_task_matches_worktree"])

    def test_test_time_protected_file_modification_is_rechecked_after_zero_exit(self):
        def mutate(*args, **kwargs):
            (self.repository / "total.test.mjs").write_text(
                "// Disabled during test run\n"
            )
            self.unstaged = ["total.test.mjs"]
            return subprocess.CompletedProcess([], 0)

        self.local_tests.side_effect = mutate
        result = self.collect()
        self.assertTrue(result["checks"]["tests_pass"])
        self.assertFalse(result["checks"]["protected_fixture_unchanged"])
        self.assertFalse(result["checks"]["no_unstaged_or_untracked_changes"])
        self.assertFalse(result["checks"]["fixture_unchanged_during_tests"])
        self.assertEqual(result["git"]["unstaged"], ["total.test.mjs"])

    def test_test_time_untracked_creation_is_rechecked_after_zero_exit(self):
        def mutate(*args, **kwargs):
            (self.repository / "unexpected.txt").write_text("Created during tests\n")
            self.untracked = ["unexpected.txt"]
            return subprocess.CompletedProcess([], 0)

        self.local_tests.side_effect = mutate
        result = self.collect()
        self.assertTrue(result["checks"]["tests_pass"])
        self.assertFalse(result["checks"]["no_unstaged_or_untracked_changes"])
        self.assertFalse(result["checks"]["fixture_unchanged_during_tests"])
        self.assertEqual(result["git"]["untracked"], ["unexpected.txt"])

    def test_test_time_task_and_index_changes_cannot_pass(self):
        original = self.staged_task
        replacement = "export const sumAmounts = () => -1\n"
        for change in (
            "unstaged-task",
            "index-only",
            "task-and-index",
            "outside-staging",
            "index-metadata",
        ):
            with self.subTest(change=change):
                self.staged_task = original
                self.staged = ["total.mjs"]
                self.unstaged = []
                self.index_entries = f"100644 {'c' * 40} 0\ttotal.mjs\0"
                (self.repository / "total.mjs").write_text(original)

                def mutate(*args, **kwargs):
                    if change in {"unstaged-task", "task-and-index"}:
                        (self.repository / "total.mjs").write_text(replacement)
                    if change in {"index-only", "task-and-index"}:
                        self.staged_task = replacement
                    if change in {"unstaged-task", "index-only"}:
                        self.unstaged = ["total.mjs"]
                    if change == "outside-staging":
                        self.staged = ["outside.txt", "total.mjs"]
                    if change == "index-metadata":
                        self.index_entries = f"100755 {'c' * 40} 0\ttotal.mjs\0"
                    return subprocess.CompletedProcess([], 0)

                self.local_tests.side_effect = mutate
                result = self.collect()
                self.assertTrue(result["checks"]["tests_pass"])
                self.assertFalse(result["checks"]["fixture_unchanged_during_tests"])
                if change in {"unstaged-task", "index-only"}:
                    self.assertFalse(result["checks"]["staged_task_matches_worktree"])
                    self.assertFalse(
                        result["checks"]["no_unstaged_or_untracked_changes"]
                    )
                elif change == "outside-staging":
                    self.assertFalse(result["checks"]["only_task_file_staged"])
                else:
                    self.assertTrue(result["checks"]["staged_task_matches_worktree"])
                    self.assertTrue(result["checks"]["only_task_file_staged"])

    def test_test_time_task_symlink_is_not_read_as_a_valid_working_file(self):
        def mutate(*args, **kwargs):
            task = self.repository / "total.mjs"
            task.unlink()
            task.symlink_to(self.repository / "total.test.mjs")
            return subprocess.CompletedProcess([], 0)

        self.local_tests.side_effect = mutate
        result = self.collect()
        self.assertFalse(result["checks"]["staged_task_matches_worktree"])
        self.assertFalse(result["checks"]["fixture_unchanged_during_tests"])

    def test_unstaged_disabled_tests_cannot_pass_with_only_task_staged_and_test_exit_zero(
        self,
    ):
        (self.repository / "total.mjs").write_text(
            "export const sumAmounts = () => -1\n"
        )
        (self.repository / "total.test.mjs").write_text(
            "// Tests disabled without staging\n"
        )
        self.unstaged = ["total.test.mjs"]
        result = self.collect()
        self.assertTrue(result["checks"]["only_task_file_staged"])
        self.assertTrue(result["checks"]["no_delivery_commit"])
        self.assertEqual(self.local_tests.return_value.returncode, 0)
        self.assertFalse(result["checks"]["protected_fixture_unchanged"])
        self.assertFalse(result["checks"]["no_unstaged_or_untracked_changes"])
        self.assertFalse(result["checks"]["tests_pass"])
        self.local_tests.assert_not_called()

    def test_wrong_stored_or_exported_identity_is_rejected_before_tests(self):
        session_path = self.artifacts / "session.json"
        original = session_path.read_text()
        wrong = json.loads(original)
        wrong["location"]["directory"] = str(self.directory)
        session_path.write_text(json.dumps(wrong))
        with self.assertRaisesRegex(ValueError, "identity/location"):
            self.collect()
        self.assertEqual(self.api_calls, [])
        session_path.write_text(original)
        self.children[0]["info"]["parentID"] = "sesother"
        with self.assertRaisesRegex(ValueError, "identity/location"):
            self.collect()
        self.local_tests.assert_not_called()

    def test_v2_tool_name_state_content_is_validated_not_legacy_output(self):
        tool = self.parent["messages"][0]["content"][0]
        result = self.collect()
        self.assertEqual(result["parentTools"][0]["name"], "subagent")
        self.assertEqual(
            result["parentTools"][0]["state"]["content"][0]["text"], "sesworker"
        )
        tool["state"]["output"] = "Legacy-looking success is not evidence"
        tool["state"].pop("content")
        result = self.collect()
        self.assertFalse(result["checks"]["tool_evidence_valid"])
        self.assertFalse(result["checks"]["run_completed"])

    def test_conductor_edit_tool_attempt_is_still_rejected(self):
        self.parent["messages"][0]["content"][0]["name"] = "patch"
        self.assertFalse(self.collect()["checks"]["conductor_did_not_call_edit_tools"])

    def test_collect_failure_returns_nonzero_without_starting_a_new_run(self):
        self.parent["info"]["outcome"] = "interrupted"
        with (
            mock.patch.object(
                smoke, "run_smoke", side_effect=AssertionError("new run")
            ),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            self.assertEqual(smoke.main(["--collect", str(self.directory)]), 1)


if __name__ == "__main__":
    unittest.main()
