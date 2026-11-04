#!/usr/bin/env python3
"""Use temporary homes only; never alter the user's installed skill inventory."""

import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest import mock


SPEC = importlib.util.spec_from_file_location(
    "sync_agent_skills", Path(__file__).with_name("sync-agent-skills.py")
)
SYNC = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SYNC)


class SkillLinksTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name).resolve()
        self.home = self.root / "home"
        self.source = self.root / "source"
        self.skill = self.source / "example"
        self.skill.mkdir(parents=True)
        (self.skill / "SKILL.md").write_text("---\nname: example\n---\n")

    def destination(self, namespace=".agents"):
        return self.home / namespace / "skills/example"

    def test_default_is_a_non_mutating_preview(self):
        result = SYNC.reconcile(self.source, self.home)
        self.assertTrue(result["changed"])
        self.assertEqual(len(result["operations"]), 2)
        self.assertFalse(self.home.exists())

    def test_apply_creates_both_links_and_is_idempotent(self):
        SYNC.reconcile(self.source, self.home, apply=True)
        for namespace in (".agents", ".claude"):
            self.assertTrue(self.destination(namespace).is_symlink())
            self.assertEqual(self.destination(namespace).resolve(), self.skill)
        self.assertFalse(SYNC.reconcile(self.source, self.home, apply=True)["changed"])

    def test_conflict_blocks_all_changes_without_authorized_backup(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        (destination / "user.txt").write_text("preserve me")
        result = SYNC.reconcile(self.source, self.home, apply=True)
        self.assertTrue(result["blocked"])
        self.assertEqual((destination / "user.txt").read_text(), "preserve me")
        self.assertFalse(self.destination(".claude").exists())

    def test_preview_with_backup_flag_still_does_not_write(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        result = SYNC.reconcile(self.source, self.home, backup_conflicts=True)
        self.assertIsNone(result["backup"])
        self.assertFalse(destination.is_symlink())
        self.assertFalse((self.home / ".local").exists())

    def test_real_directory_is_archived_not_deleted(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        (destination / "user.txt").write_text("preserve me")
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        archived = Path(result["backup"]) / ".agents/example"
        self.assertEqual((archived / "user.txt").read_text(), "preserve me")
        self.assertEqual(destination.resolve(), self.skill)
        self.assertNotIn("skills", Path(result["backup"]).parts)

    def test_wrong_and_broken_symlinks_are_preserved_in_backup(self):
        for namespace in (".agents", ".claude"):
            destination = self.destination(namespace)
            destination.parent.mkdir(parents=True)
            destination.symlink_to(self.root / "missing")
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        for namespace in (".agents", ".claude"):
            archived = Path(result["backup"]) / namespace / "example"
            self.assertTrue(archived.is_symlink())
            self.assertEqual(archived.readlink(), self.root / "missing")
            self.assertEqual(self.destination(namespace).resolve(), self.skill)

    def test_unmanaged_skill_is_untouched(self):
        unmanaged = self.home / ".agents/skills/another"
        unmanaged.mkdir(parents=True)
        (unmanaged / "SKILL.md").write_text("personal skill")
        SYNC.reconcile(self.source, self.home, apply=True)
        self.assertEqual((unmanaged / "SKILL.md").read_text(), "personal skill")

    def alias_root(self, target, namespace=".agents"):
        root = self.destination(namespace).parent
        root.parent.mkdir(parents=True, exist_ok=True)
        root.symlink_to(target, target_is_directory=True)
        return root

    def assert_source_intact(self):
        self.assertFalse(self.skill.is_symlink())
        self.assertEqual(
            (self.skill / "SKILL.md").read_text(), "---\nname: example\n---\n"
        )

    def assert_safely_blocked(self, result):
        self.assertTrue(result["blocked"])
        self.assertIsNone(result["backup"])
        self.assertFalse(self.destination(".claude").exists())
        self.assert_source_intact()

    def test_compatibility_root_alias_to_source_is_a_noop(self):
        self.alias_root(self.source)
        for backup_conflicts in (False, True):
            with self.subTest(backup_conflicts=backup_conflicts):
                preview = SYNC.reconcile(
                    self.source, self.home, backup_conflicts=backup_conflicts
                )
                self.assertFalse(preview["blocked"])
                self.assertEqual(
                    [op["namespace"] for op in preview["operations"]], [".claude"]
                )
                result = SYNC.reconcile(
                    self.source,
                    self.home,
                    apply=True,
                    backup_conflicts=backup_conflicts,
                )
                self.assertFalse(result["blocked"])
                self.assertIsNone(result["backup"])
                self.assert_source_intact()
                self.assertFalse(SYNC.reconcile(self.source, self.home)["changed"])
                self.destination(".claude").unlink()
        self.assertFalse((self.home / ".local").exists())

    def test_both_compatibility_roots_can_alias_source(self):
        for namespace in (".agents", ".claude"):
            self.alias_root(self.source, namespace)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assertFalse(result["changed"])
        self.assertFalse(result["blocked"])
        self.assertIsNone(result["backup"])
        self.assert_source_intact()

    def test_shared_external_roots_link_once_and_archive_conflict_once(self):
        shared = self.root / "shared"
        shared.mkdir()
        for namespace in (".agents", ".claude"):
            self.alias_root(shared, namespace)
        result = SYNC.reconcile(self.source, self.home, apply=True)
        self.assertFalse(result["blocked"])
        self.assertEqual((shared / "example").resolve(), self.skill)
        self.assertFalse(SYNC.reconcile(self.source, self.home)["changed"])

        (shared / "example").unlink()
        (shared / "example").mkdir()
        (shared / "example/user.txt").write_text("preserve me")
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assertFalse(result["blocked"])
        self.assertEqual(
            (Path(result["backup"]) / ".agents/example/user.txt").read_text(),
            "preserve me",
        )
        self.assertFalse((Path(result["backup"]) / ".claude").exists())
        self.assert_source_intact()

    def test_root_alias_inside_source_blocks_all_writes(self):
        self.alias_root(self.skill)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertFalse((self.skill / "example").exists())
        self.assertIn("overlaps managed source", result["blocked"][0])

    def test_wrong_leaf_target_overlapping_source_is_not_archived(self):
        destination = self.destination()
        destination.parent.mkdir(parents=True)
        destination.symlink_to(self.source)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertEqual(destination.readlink(), self.source)

    def test_source_ancestor_target_is_not_archived(self):
        destination = self.destination()
        destination.parent.mkdir(parents=True)
        destination.symlink_to(self.root)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertEqual(destination.readlink(), self.root)

    def test_leaf_resolution_cannot_hide_mutation_inside_source(self):
        self.alias_root(self.skill)
        nested = self.skill / "example"
        nested.symlink_to(self.root / "missing")
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertTrue(nested.is_symlink())
        self.assertEqual(nested.readlink(), self.root / "missing")

    def test_lexical_source_overlap_is_blocked_even_with_external_ancestor(self):
        self.home = self.source / "embedded-home"
        external = self.root / "external"
        external.mkdir()
        self.home.mkdir()
        (self.home / ".agents").symlink_to(external)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertEqual(list(external.iterdir()), [])
        self.assertFalse((self.home / ".claude").exists())

    def test_conflicting_directory_containing_source_is_not_moved(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        moved_source = destination / "managed"
        self.source.rename(moved_source)
        self.source = moved_source
        self.skill = self.source / "example"
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertTrue(destination.is_dir())
        self.assertFalse(destination.is_symlink())

    def test_backup_root_alias_to_source_blocks_before_any_writes(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        (destination / "user.txt").write_text("preserve me")
        root = self.home / ".local/state/dotfiles/skill-backups"
        root.parent.mkdir(parents=True)
        root.symlink_to(self.source)
        result = SYNC.reconcile(
            self.source, self.home, apply=True, backup_conflicts=True
        )
        self.assert_safely_blocked(result)
        self.assertEqual((destination / "user.txt").read_text(), "preserve me")
        self.assertEqual(list(self.source.iterdir()), [self.skill])

    def test_later_ancestor_change_after_plan_blocks_before_first_write(self):
        root = self.alias_root(self.root / "missing", ".claude")
        original = SYNC.planned_links

        def changed_plan(*args):
            plan = original(*args)
            root.unlink()
            root.symlink_to(self.skill)
            return plan

        with mock.patch.object(SYNC, "planned_links", side_effect=changed_plan):
            result = SYNC.reconcile(
                self.source, self.home, apply=True, backup_conflicts=True
            )
        self.assertTrue(result["blocked"])
        self.assertFalse(self.destination().exists())
        self.assertFalse((self.skill / "example").exists())
        self.assert_source_intact()

    def test_source_retargeted_after_plan_is_rejected(self):
        alias = self.root / "source-alias"
        alias.symlink_to(self.source)
        replacement = self.root / "replacement"
        (replacement / "example").mkdir(parents=True)
        (replacement / "example/SKILL.md").write_text("replacement")
        original = SYNC.planned_links

        def changed_plan(*args):
            plan = original(*args)
            alias.unlink()
            alias.symlink_to(replacement)
            return plan

        with mock.patch.object(SYNC, "planned_links", side_effect=changed_plan):
            result = SYNC.reconcile(alias, self.home, apply=True)
        self.assert_safely_blocked(result)
        self.assertFalse(self.home.exists())
        self.assertIn("source changed", result["blocked"][0])

    def test_source_directory_replaced_at_same_path_before_link_is_rejected(self):
        original = Path.mkdir
        saved = self.root / "saved-example"

        def changed_mkdir(path, *args, **kwargs):
            original(path, *args, **kwargs)
            if path == self.destination().parent and not saved.exists():
                self.skill.rename(saved)
                original(self.skill)
                (self.skill / "SKILL.md").write_text("replacement")

        with mock.patch.object(Path, "mkdir", new=changed_mkdir):
            result = SYNC.reconcile(self.source, self.home, apply=True)
        self.assertTrue(result["blocked"])
        self.assertIn("source changed", result["blocked"][0])
        self.assertFalse(self.destination().exists())
        self.assertFalse(self.destination(".claude").exists())
        self.assertEqual((saved / "SKILL.md").read_text(), "---\nname: example\n---\n")
        self.assertEqual((self.skill / "SKILL.md").read_text(), "replacement")

    def test_ancestor_retargeted_before_link_is_rechecked(self):
        external = self.root / "external"
        external.mkdir()
        root = self.alias_root(external)
        original = Path.mkdir

        def changed_mkdir(path, *args, **kwargs):
            original(path, *args, **kwargs)
            if path == root:
                root.unlink()
                root.symlink_to(self.skill)

        with mock.patch.object(Path, "mkdir", new=changed_mkdir):
            result = SYNC.reconcile(
                self.source, self.home, apply=True, backup_conflicts=True
            )
        self.assert_safely_blocked(result)
        self.assertFalse((self.skill / "example").exists())

    def test_new_conflict_before_link_is_preserved(self):
        original = Path.mkdir
        destination = self.destination()

        def changed_mkdir(path, *args, **kwargs):
            original(path, *args, **kwargs)
            if path == destination.parent and not destination.exists():
                original(destination)
                (destination / "user.txt").write_text("preserve me")

        with mock.patch.object(Path, "mkdir", new=changed_mkdir):
            result = SYNC.reconcile(
                self.source, self.home, apply=True, backup_conflicts=True
            )
        self.assert_safely_blocked(result)
        self.assertEqual((destination / "user.txt").read_text(), "preserve me")

    def test_same_target_ancestor_change_before_archive_does_not_move_source(self):
        external = self.root / "external"
        (external / "example").mkdir(parents=True)
        (external / "example/user.txt").write_text("preserve me")
        root = self.alias_root(external)
        original = Path.mkdir

        def changed_mkdir(path, *args, **kwargs):
            original(path, *args, **kwargs)
            if path.name == ".agents" and "skill-backups" in path.parts:
                root.unlink()
                root.symlink_to(self.source)

        with mock.patch.object(Path, "mkdir", new=changed_mkdir):
            result = SYNC.reconcile(
                self.source, self.home, apply=True, backup_conflicts=True
            )
        self.assertFalse(result["blocked"])
        self.assert_source_intact()
        self.assertEqual((external / "example/user.txt").read_text(), "preserve me")
        self.assertFalse(any("backup" in op for op in result["operations"]))

    def test_backup_root_retargeted_before_archive_creation_is_rechecked(self):
        destination = self.destination()
        destination.mkdir(parents=True)
        (destination / "user.txt").write_text("preserve me")
        external = self.root / "external-backups"
        external.mkdir()
        root = self.home / ".local/state/dotfiles/skill-backups"
        root.parent.mkdir(parents=True)
        root.symlink_to(external)
        original = Path.mkdir

        def changed_mkdir(path, *args, **kwargs):
            original(path, *args, **kwargs)
            if path == root:
                root.unlink()
                root.symlink_to(self.source)

        with mock.patch.object(Path, "mkdir", new=changed_mkdir):
            result = SYNC.reconcile(
                self.source, self.home, apply=True, backup_conflicts=True
            )
        self.assert_safely_blocked(result)
        self.assertEqual((destination / "user.txt").read_text(), "preserve me")
        self.assertEqual(list(self.source.iterdir()), [self.skill])


if __name__ == "__main__":
    unittest.main()
