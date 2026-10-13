#!/usr/bin/env python3
"""Exercise repository checks against staged and committed content."""

from pathlib import Path
import os
import subprocess
import tempfile
import unittest


SCRIPT = Path(__file__).with_name("check-principles.sh")


class RepositoryChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="principles-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.env = {
            **os.environ,
            "GIT_AUTHOR_NAME": "Fixture",
            "GIT_AUTHOR_EMAIL": "fixture@example.invalid",
            "GIT_COMMITTER_NAME": "Fixture",
            "GIT_COMMITTER_EMAIL": "fixture@example.invalid",
        }
        self.git("init", "-q")
        self.git(
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "--allow-empty",
            "-qm",
            "fixture base",
        )

    def git(self, *args):
        return subprocess.run(
            ["git", *args],
            cwd=self.root,
            env=self.env,
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()

    def check(self, *args):
        before = self.git("write-tree")
        result = subprocess.run(
            ["bash", str(SCRIPT), *args],
            cwd=self.root,
            env=self.env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(before, self.git("write-tree"), "check modified index")
        return result

    def stage(self, text):
        (self.root / "module.js").write_text(text)
        self.git("add", "module.js")

    def test_checks_staged_content_not_newer_unstaged_edits(self):
        self.stage("export const value = 1\n")
        (self.root / "module.js").write_text("console.log('unstaged')\n")
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_rejects_staged_log_even_when_worktree_is_cleaned_up(self):
        self.stage("console.log('staged')\n")
        (self.root / "module.js").write_text("export const value = 1\n")
        self.assertEqual(self.check().returncode, 1)

    def test_range_checks_committed_content_not_dirty_worktree(self):
        self.stage("export const value = 1\n")
        self.git(
            "-c",
            "core.hooksPath=/dev/null",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qm",
            "fixture change",
        )
        (self.root / "module.js").write_text("console.log('unstaged')\n")
        result = self.check("HEAD~1..HEAD")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_rejects_staged_conflict_marker(self):
        self.stage("<<<<<<< HEAD\nexport const value = 1\n=======\n>>>>>>> other\n")
        self.assertEqual(self.check().returncode, 1)

    def test_does_not_treat_review_fixtures_as_production_code(self):
        folder = self.root / "fixtures/code-review"
        folder.mkdir(parents=True)
        (folder / "module.ts").write_text("console.log('intentional review finding')\n")
        self.git("add", "fixtures")
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_invalid_comparison_does_not_report_success(self):
        self.assertEqual(self.check("missing-revision..HEAD").returncode, 1)


if __name__ == "__main__":
    unittest.main()
