#!/usr/bin/env python3
"""Dependency-free audit regressions; fixtures live only in temporary directories."""

from pathlib import Path
import contextlib
import importlib.util
import io
import json
import subprocess
import sys
import tempfile
import unittest
from unittest import mock


sys.dont_write_bytecode = True
SPEC = importlib.util.spec_from_file_location(
    "audit_skills", Path(__file__).with_name("audit-skills.py")
)
audit = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit)


class SkillAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="audit-skills-test-")
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name).resolve()
        self.repo = self.base / "repo"
        self.home = self.base / "home"
        self.root = self.repo / "config/ai/skills"
        self.root.mkdir(parents=True)
        self.home.mkdir()
        (self.repo / ".git").mkdir()
        self.errors = []
        self.addCleanup(mock.patch.stopall)
        self.output = io.StringIO()
        context = contextlib.redirect_stdout(self.output)
        context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)

    def skill(self, root, name="example", content="Managed workflow.\n"):
        path = root / name / "SKILL.md"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            f"---\nname: {name}\ndescription: Run an example.\n---\n\n{content}",
            encoding="utf-8",
        )
        return path

    def registry(self, entries):
        return {"location": {"directory": str(self.repo)}, "data": entries}

    def entry(self, path, **changes):
        return {
            "id": audit.skill_id(path),
            "name": "Display label",
            "path": str(path),
            "content": audit.body(path),
            **changes,
        }

    def config(self, policy="## Universal Contract\n\nSame policy.\n"):
        directory = self.repo / "config/opencode"
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "opencode.json").write_text("{}")
        (directory / "cli.json").write_text("{}")
        (self.repo / "config/ai/global-policy.md").write_text(policy)
        (directory / "AGENTS.md").write_text(policy + "\n## OpenCode\n\nLocal rules.\n")
        return directory

    def manifest(self, source, origins):
        path = self.repo / "config/ai/skill-overrides.json"
        path.write_text(
            json.dumps(
                {
                    "overrides": {
                        source.parent.name: {
                            "source": str(source.relative_to(self.repo)),
                            "shadowed": [str(path) for path in origins],
                            "reason": "Intentional managed routing override.",
                        }
                    }
                }
            )
        )
        return path

    def test_default_needs_no_installed_directories_or_api(self):
        self.skill(self.root)
        self.config()
        mock.patch.object(audit, "REPO", self.repo).start()
        mock.patch.object(audit, "ROOT", self.root).start()
        api = mock.patch.object(
            audit, "api_get", side_effect=AssertionError("API called")
        ).start()
        self.assertEqual(audit.main([]), 0)
        api.assert_not_called()

    def test_permission_matching_uses_literal_brackets_and_bare_command_rule(self):
        self.assertTrue(audit.wildcard_matches("git status", "git status *"))
        self.assertTrue(audit.wildcard_matches("file[1].md", "file[1].md"))
        self.assertFalse(audit.wildcard_matches("file1.md", "file[1].md"))
        self.assertTrue(audit.wildcard_matches("file1.md", "file?.md"))

    def test_only_path_permissions_expand_home(self):
        rules = audit.normalize_rules(
            [
                {"action": "edit", "resource": "~/notes/*", "effect": "ask"},
                {"action": "shell", "resource": "~/bin/example *", "effect": "ask"},
            ],
            self.home,
        )
        self.assertEqual(rules[0]["resource"], str(self.home / "notes/*"))
        self.assertEqual(rules[1]["resource"], "~/bin/example *")

    def test_policy_alignment_is_still_checked(self):
        directory = self.config()
        audit.audit_policy(self.repo / "config", self.errors)
        self.assertEqual(self.errors, [])
        (directory / "AGENTS.md").write_text(
            "## Universal Contract\nDifferent.\n## OpenCode\n"
        )
        audit.audit_policy(self.repo / "config", self.errors)
        self.assertTrue(any("shared section differs" in error for error in self.errors))

    def test_duplicate_json_keys_are_still_errors(self):
        directory = self.config()
        (directory / "cli.json").write_text('{"a": 1, "a": 2}')
        audit.audit_policy(self.repo / "config", self.errors)
        self.assertTrue(any("duplicate JSON key" in error for error in self.errors))

    def test_artifacts_and_nested_entries_are_not_allowed_in_managed_sources(self):
        self.skill(self.root)
        self.skill(self.root / "fixtures")
        (self.root / "example-workspace").mkdir()
        audit.audit_sources(self.root, self.errors)
        self.assertTrue(any("nested source skill" in error for error in self.errors))
        self.assertTrue(
            any("keep artifacts outside skills" in error for error in self.errors)
        )

    def test_discovery_follows_symlink_directories_and_nested_synced_catalogs(self):
        vendor = self.base / "vendor"
        source = self.skill(vendor)
        installed = self.home / ".claude/skills"
        installed.mkdir(parents=True)
        (installed / "linked").symlink_to(vendor, target_is_directory=True)
        nested = self.skill(installed / "synced/catalog", "morning")
        paths = audit.discover(installed, self.errors)
        self.assertEqual({path.resolve() for path in paths}, {source, nested})
        self.assertEqual(self.errors, [])

    def test_discovery_stops_below_skills_and_ignores_hidden_directories(self):
        source = self.skill(self.root)
        self.skill(source.parent / "references", "not-discovered")
        self.skill(self.root / ".hidden", "hidden")
        self.assertEqual(audit.discover(self.root, self.errors), [source])

    def test_flat_skills_use_path_id_not_display_name(self):
        flat = self.root / "example.md"
        flat.write_text("---\nname: Friendly Display Name\n---\nBody.\n")
        self.assertEqual(audit.discover(self.root, self.errors), [flat])
        self.assertEqual(audit.skill_id(flat), "example")

    def test_explicit_directories_have_highest_precedence(self):
        roots = audit.discovery_roots(self.repo, self.home, [str(self.root)])
        self.assertEqual(roots[-1], self.root)
        self.assertLess(
            roots.index(self.home / ".claude/skills"),
            roots.index(self.home / ".agents/skills"),
        )
        self.assertLess(
            roots.index(self.repo / ".agents/skills"),
            roots.index(self.repo / ".opencode/skills"),
        )

    def test_symlink_cycles_and_dangling_links_are_reported(self):
        (self.root / "loop").symlink_to(self.root, target_is_directory=True)
        (self.root / "missing").symlink_to(
            self.root / "absent", target_is_directory=True
        )
        audit.discover(self.root, self.errors)
        self.assertTrue(any("cycle" in error for error in self.errors))
        self.assertTrue(any("broken symlink" in error for error in self.errors))

    def test_same_target_duplicate_aliases_are_harmless(self):
        source = self.skill(self.root)
        installed = self.home / ".agents/skills"
        installed.mkdir(parents=True)
        (installed / "example").symlink_to(source.parent, target_is_directory=True)
        selected = audit.audit_installed([installed, self.root], {}, self.errors)
        self.assertEqual(self.errors, [])
        self.assertEqual(selected, {"example": source})
        self.assertIn("same-target aliases", self.output.getvalue())

    def test_differing_duplicates_report_paths_and_precedence(self):
        vendor = self.skill(self.home / ".claude/skills", content="Old policy.\n")
        source = self.skill(self.root)
        selected = audit.audit_installed(
            [vendor.parent.parent, self.root], {}, self.errors
        )
        self.assertEqual(selected["example"], source)
        self.assertIn(str(vendor), self.errors[0])
        self.assertIn(str(source), self.errors[0])
        self.assertIn("later wins", self.output.getvalue())
        self.assertIn("sha256=", self.output.getvalue())

    def test_identical_copies_are_distinguished_from_differing_definitions(self):
        vendor = self.skill(self.home / ".claude/skills")
        self.skill(self.root)
        audit.audit_installed([vendor.parent.parent, self.root], {}, self.errors)
        self.assertEqual(self.errors, [])
        self.assertIn("identical definitions", self.output.getvalue())

    def test_documented_override_allows_only_known_origins_and_must_win(self):
        source = self.skill(self.root)
        vendor = self.skill(
            self.home / ".claude/skills/synced/catalog", content="Vendor policy.\n"
        )
        manifest = self.manifest(source, [vendor])
        overrides = audit.load_overrides(manifest, self.repo, self.home)
        audit.audit_installed([vendor.parent.parent, self.root], overrides, self.errors)
        self.assertEqual(self.errors, [])
        self.assertIn("documented override", self.output.getvalue())
        audit.audit_installed([self.root, vendor.parent.parent], overrides, self.errors)
        self.assertTrue(
            self.errors, "a documented source cannot silently lose precedence"
        )
        self.errors.clear()
        unknown = self.skill(
            self.home / ".agents/skills", content="Unexpected policy.\n"
        )
        audit.audit_installed(
            [vendor.parent.parent, unknown.parent.parent, self.root],
            overrides,
            self.errors,
        )
        self.assertTrue(self.errors, "an ID-only blanket exemption is unsafe")

    def test_manifest_remains_valid_after_vendor_copy_is_replaced_by_link(self):
        source = self.skill(self.root)
        vendor = self.skill(self.home / ".agents/skills", content="Vendor policy.\n")
        manifest = self.manifest(source, [vendor])
        vendor.unlink()
        vendor.parent.rmdir()
        vendor.parent.symlink_to(source.parent, target_is_directory=True)
        self.assertIn("example", audit.load_overrides(manifest, self.repo, self.home))

    def test_manifest_rejects_broad_glob_origins(self):
        source = self.skill(self.root)
        manifest = self.manifest(source, [self.home / "*/example/SKILL.md"])
        with self.assertRaisesRegex(ValueError, "cannot contain globs"):
            audit.load_overrides(manifest, self.repo, self.home)

    def test_explicit_source_does_not_hide_missing_compatibility_links(self):
        source = self.skill(self.root)
        audit.audit_links({"example": source}, self.home, self.errors)
        self.assertEqual(len(self.errors), 2)
        self.errors.clear()
        for namespace in (".agents", ".claude"):
            installed = self.home / namespace / "skills/example"
            installed.parent.mkdir(parents=True)
            installed.symlink_to(source.parent, target_is_directory=True)
        audit.audit_links({"example": source}, self.home, self.errors)
        self.assertEqual(self.errors, [])

    def test_compatibility_wrong_target_is_reported(self):
        source = self.skill(self.root)
        other = self.skill(self.home / "old-source")
        for namespace in (".agents", ".claude"):
            installed = self.home / namespace / "skills/example"
            installed.parent.mkdir(parents=True)
            installed.symlink_to(other.parent, target_is_directory=True)
        audit.audit_links({"example": source}, self.home, self.errors)
        self.assertTrue(
            all("wrong compatibility target" in error for error in self.errors)
        )

    def test_missing_registered_skill_is_error_even_when_not_autoinvoked(self):
        source = self.skill(self.root)
        source.write_text(
            source.read_text().replace(
                "description:", "disable-model-invocation: true\ndescription:"
            )
        )
        audit.audit_runtime(
            self.registry([]), {}, {"example": source}, self.repo, self.errors
        )
        self.assertIn("missing registered skill", self.errors[0])

    def test_runtime_resolves_alias_path_and_hashes_body(self):
        source = self.skill(self.root)
        alias = self.home / "alias"
        alias.symlink_to(source.parent, target_is_directory=True)
        entry = self.entry(alias / "SKILL.md", id="example")
        audit.audit_runtime(
            self.registry([entry]), {}, {"example": source}, self.repo, self.errors
        )
        self.assertEqual(self.errors, [])
        entry["content"] += "Stale injected content."
        audit.audit_runtime(
            self.registry([entry]), {}, {"example": source}, self.repo, self.errors
        )
        self.assertTrue(any("content hash mismatch" in error for error in self.errors))

    def test_runtime_wrong_path_fails_even_if_content_matches(self):
        source = self.skill(self.root)
        vendor = self.skill(self.home / "vendor")
        audit.audit_runtime(
            self.registry([self.entry(vendor)]),
            {},
            {"example": source},
            self.repo,
            self.errors,
        )
        self.assertTrue(
            any("selected" in error and "expected" in error for error in self.errors)
        )

    def test_runtime_rejects_wrong_location_and_malformed_registries(self):
        for payload in [
            [],
            {"location": None},
            self.registry({}),
            self.registry([{}]),
            self.registry([{"id": "x"}, {"id": "x"}]),
        ]:
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                audit.registry_data(payload, self.repo, "skills")
        wrong = self.registry([])
        wrong["location"]["directory"] = str(self.home)
        with self.assertRaisesRegex(ValueError, "mismatched location"):
            audit.registry_data(wrong, self.repo, "skills")

    def api_response(self, raw, status=0, stderr=b""):
        def run(command, **kwargs):
            self.assertEqual(command[:3], ["opencode", "api", "get"])
            self.assertIn("location%5Bdirectory%5D=", command[3])
            self.assertIn(str(self.repo).replace("/", "%2F"), command[3])
            self.assertEqual(kwargs["cwd"], self.repo)
            self.assertNotEqual(kwargs["stdout"], subprocess.PIPE)
            kwargs["stdout"].write(raw)
            kwargs["stderr"].write(stderr)
            return subprocess.CompletedProcess(command, status)

        return mock.patch.object(audit.subprocess, "run", side_effect=run)

    def test_api_uses_real_file_for_large_output_and_explicit_location(self):
        payload = self.registry([{"id": "large", "content": "x" * 200000}])
        with self.api_response(json.dumps(payload).encode()):
            self.assertEqual(audit.api_get("/api/skill", self.repo), payload)

    def test_api_reports_truncated_and_malformed_json_without_false_pass(self):
        for raw in [b'{"location":', b"not JSON", b'{"data":[],"data":[]}']:
            with self.subTest(raw=raw), self.api_response(raw):
                with self.assertRaisesRegex(ValueError, "malformed/truncated API JSON"):
                    audit.api_get("/api/skill", self.repo)

    def test_api_reports_exact_host_dependency_blocker(self):
        with self.api_response(
            b"", status=1, stderr=b"Cannot find module @example/runtime"
        ):
            with self.assertRaisesRegex(
                ValueError, "Cannot find module @example/runtime"
            ):
                audit.api_get("/api/skill", self.repo)

    def test_agent_parser_does_not_silently_skip_unsupported_permissions(self):
        agent = self.repo / "worker.md"
        agent.write_text("---\npermissions: {edit: deny}\n---\nBody.\n")
        with self.assertRaisesRegex(ValueError, "unsupported inline permissions"):
            audit.agent_frontmatter(agent)

    def test_agent_model_and_effective_permission_mismatches_are_errors(self):
        agents = self.repo / "agents"
        agents.mkdir()
        rules = [{"action": "shell", "resource": "git push*", "effect": "deny"}]
        config = {
            "agents": {"worker": {"model": "openai/example#high", "permissions": rules}}
        }
        entry = {
            "id": "worker",
            "model": {"providerID": "openai", "id": "wrong"},
            "permissions": rules
            + [{"action": "shell", "resource": "*", "effect": "allow"}],
        }
        audit.audit_agents(
            self.registry([entry]), config, agents, self.repo, self.home, self.errors
        )
        self.assertTrue(any("model" in error for error in self.errors))
        self.assertTrue(
            any("effective permission differs" in error for error in self.errors)
        )

    def test_managed_markdown_agent_permission_rules_are_checked(self):
        agents = self.repo / "agents"
        agents.mkdir()
        (agents / "worker.md").write_text(
            '---\nmodel: openai/example#high\nmode: subagent\npermissions:\n  - action: shell\n    resource: "git push*"\n    effect: deny\n---\nBody.\n'
        )
        entry = {
            "id": "worker",
            "mode": "subagent",
            "model": {"providerID": "openai", "id": "example", "variant": "high"},
            "permissions": [
                {"action": "*", "resource": "*", "effect": "allow"},
                {"action": "shell", "resource": "git push*", "effect": "deny"},
            ],
        }
        audit.audit_agents(
            self.registry([entry]), {}, agents, self.repo, self.home, self.errors
        )
        self.assertEqual(self.errors, [])
        entry["permissions"].pop()
        audit.audit_agents(
            self.registry([entry]), {}, agents, self.repo, self.home, self.errors
        )
        self.assertTrue(any("rules missing" in error for error in self.errors))


if __name__ == "__main__":
    unittest.main()
