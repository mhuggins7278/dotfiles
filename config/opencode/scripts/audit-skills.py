#!/usr/bin/env python3
"""Audit managed sources; optionally inspect installed and effective V2 skills."""

from __future__ import annotations

from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from urllib.parse import urlencode


REPO = Path(__file__).resolve().parents[3]
ROOT = REPO / "config/ai/skills"
NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
LINK_RE = re.compile(r"\]\(([^)#]+)(?:#[^)]+)?\)")


def frontmatter(path: Path) -> tuple[str | None, str | None]:
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines or lines[0].strip() != "---":
        return None, None
    try:
        end = lines.index("---", 1)
    except ValueError:
        return None, None

    block = lines[1:end]
    name = next(
        (
            line.split(":", 1)[1].strip().strip("\"'")
            for line in block
            if line.startswith("name:")
        ),
        None,
    )
    description_index = next(
        (index for index, line in enumerate(block) if line.startswith("description:")),
        None,
    )
    if description_index is None:
        return name, None

    description = block[description_index].split(":", 1)[1].strip()
    if description in {">", "|", ">-", "|-"}:
        description = " ".join(
            line.strip() for line in block[description_index + 1 :] if line.strip()
        )
    return name, description.strip("\"'") or None


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)


def skill_id(path: Path) -> str:
    # V2 IDs come from paths, not frontmatter display names.
    return path.parent.name if path.name == "SKILL.md" else path.stem


def digest(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def body(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    # The registry strips frontmatter but preserves the following newline.
    return re.sub(
        r"\A---\r?\n.*?\r?\n---[^\S\r\n]*(?:\r?\n|$)", "", text, count=1, flags=re.S
    )


def discover(root: Path, errors: list[str]) -> list[Path]:
    """V2 filesystem discovery, following directory symlinks without cycles.

    Do not use rglob: it misses symlinked skills and nested synced catalogs.
    A SKILL.md ends discovery below its directory; root-level *.md is valid.
    """
    found = []

    def visit(directory, depth, ancestors):
        resolved = directory.resolve()
        if resolved in ancestors:
            errors.append(f"{directory}: symlink directory cycle")
            return
        if depth and (directory / "SKILL.md").is_file():
            found.append(directory / "SKILL.md")
            return
        if depth >= 6:
            return
        for entry in sorted(directory.iterdir()):
            if entry.name.startswith(".") or entry.name == "node_modules":
                continue
            if entry.is_symlink() and not entry.exists():
                errors.append(f"{entry}: broken symlink -> {os.readlink(entry)}")
            elif entry.is_dir():
                visit(entry, depth + 1, ancestors | {resolved})
            elif depth == 0 and entry.suffix == ".md":
                found.append(entry)

    if root.is_dir():
        visit(root, 0, set())
    elif root.is_symlink():
        errors.append(f"{root}: broken discovery directory symlink")
    return found


def audit_sources(root: Path, errors: list[str]) -> dict[str, Path]:
    skills = sorted(root.rglob("SKILL.md"))
    names: dict[str, Path] = {}

    if not skills:
        errors.append(f"no skills found under {root}")

    for path in skills:
        folder = path.parent.name
        if path.parent.parent != root:
            errors.append(f"{path}: nested source skill entry is not allowed")
        name, description = frontmatter(path)
        if name is None or description is None:
            errors.append(f"{path}: missing valid name or description")
            continue
        if name != folder:
            errors.append(f"{path}: name {name!r} does not match folder {folder!r}")
        if not NAME_RE.fullmatch(name):
            errors.append(f"{path}: invalid skill name {name!r}")
        if name in names:
            errors.append(f"duplicate skill name {name!r}: {names[name]} and {path}")
        names[name] = path

        for target in LINK_RE.findall(path.read_text(encoding="utf-8")):
            if target.startswith(("http://", "https://", "#")):
                continue
            if not (path.parent / target).resolve().exists():
                errors.append(f"{path}: broken local reference {target!r}")

    for directory in sorted(root.iterdir()):
        if not directory.is_dir() or (directory / "SKILL.md").exists():
            continue
        errors.append(
            f"{directory}: directory has no SKILL.md; keep artifacts outside skills"
        )

    total_bytes = sum(path.stat().st_size for path in skills)
    total_lines = sum(
        len(path.read_text(encoding="utf-8").splitlines()) for path in skills
    )
    print(f"skills: {len(skills)}")
    print(f"primary SKILL.md surface: {total_lines} lines, {total_bytes} bytes")
    for path in skills:
        lines = len(path.read_text(encoding="utf-8").splitlines())
        print(f"  {path.parent.name}: {lines} lines")
    return names


def audit_policy(config_root: Path, errors: list[str]):
    policy = (config_root / "ai/global-policy.md").read_text(encoding="utf-8")
    guidance = (config_root / "opencode/AGENTS.md").read_text(encoding="utf-8")
    shared = policy.split("## Universal Contract", 1)[1].strip()
    loaded = (
        guidance.split("## Universal Contract", 1)[1].split("## OpenCode", 1)[0].strip()
    )
    if shared != loaded:
        errors.append("OpenCode AGENTS.md shared section differs from global-policy.md")

    for name in ("opencode.json", "cli.json"):
        path = config_root / "opencode" / name
        try:
            read_json(path)
        except (ValueError, OSError) as error:
            errors.append(f"{path}: {error}")


def expand_path(value: str, base: Path, home: Path) -> Path:
    path = Path(str(home) + value[1:] if value.startswith("~/") else value)
    return path if path.is_absolute() else base / path


def load_overrides(path: Path, repo: Path, home: Path) -> dict:
    if not path.exists():
        return {}
    manifest = read_json(path)
    if not isinstance(manifest, dict) or set(manifest) != {"overrides"}:
        raise ValueError(f"{path}: expected an overrides object")
    result = {}
    if not isinstance(manifest["overrides"], dict):
        raise ValueError(f"{path}: overrides must be an object keyed by skill ID")
    for name, entry in manifest["overrides"].items():
        if not isinstance(entry, dict) or set(entry) != {
            "source",
            "shadowed",
            "reason",
        }:
            raise ValueError(f"{path}: {name}: expected source, shadowed, reason")
        if (
            not isinstance(entry["source"], str)
            or not isinstance(entry["reason"], str)
            or not entry["reason"].strip()
        ):
            raise ValueError(
                f"{path}: {name}: source and reason must be nonempty strings"
            )
        source = repo / entry["source"]
        if not source.resolve().is_relative_to((repo / "config/ai/skills").resolve()):
            raise ValueError(f"{path}: {name}: source must be a managed skill")
        if not source.is_file() or skill_id(source) != name:
            raise ValueError(f"{path}: {name}: missing or mismatched source {source}")
        shadowed = entry["shadowed"]
        if not isinstance(shadowed, list) or not shadowed:
            raise ValueError(f"{path}: {name}: shadowed must list exact entry paths")
        origins = []
        for origin in shadowed:
            if not isinstance(origin, str) or any(char in origin for char in "*?[]"):
                raise ValueError(f"{path}: {name}: shadowed paths cannot contain globs")
            target = expand_path(origin, repo, home)
            if skill_id(target) != name or target.absolute() == source.absolute():
                raise ValueError(f"{path}: {name}: invalid shadowed origin {origin}")
            origins.append(target.resolve())
        result[name] = {
            "source": source.resolve(),
            "shadowed": origins,
            "reason": entry["reason"],
        }
    return result


def discovery_roots(location: Path, home: Path, explicit: list[str]) -> list[Path]:
    ancestors = [location]
    while (
        ancestors[-1].parent != ancestors[-1] and not (ancestors[-1] / ".git").exists()
    ):
        ancestors.append(ancestors[-1].parent)
    # Registration order is low -> high; explicit config sources are last.
    roots = []
    for namespace in (".claude", ".agents"):
        roots.append(home / namespace / "skills")
        roots.extend(path / namespace / "skills" for path in reversed(ancestors))
    config_home = Path(os.environ.get("XDG_CONFIG_HOME", str(home / ".config")))
    roots.append(config_home / "opencode/skills")
    roots.extend(path / ".opencode/skills" for path in reversed(ancestors))
    for value in explicit:
        if value.startswith(("http://", "https://")):
            print(
                f"note: remote catalog {value}: filesystem audit skipped; inspect runtime"
            )
        else:
            roots.append(expand_path(value, location, home))
    return roots


def audit_links(managed: dict[str, Path], home: Path, errors: list[str]):
    for namespace in (".agents", ".claude"):
        for name, source in managed.items():
            installed = home / namespace / "skills" / name
            if not installed.is_symlink():
                errors.append(
                    f"{installed}: missing expected compatibility symlink -> {source.parent}"
                )
            elif installed.resolve() != source.parent.resolve():
                errors.append(
                    f"{installed}: wrong compatibility target {installed.resolve()}; expected {source.parent.resolve()}"
                )


def audit_installed(
    roots: list[Path], overrides: dict, errors: list[str]
) -> dict[str, Path]:
    definitions: dict[str, list[Path]] = {}
    for rank, root in enumerate(roots, 1):
        paths = discover(root, errors)
        if paths:
            print(
                f"installed precedence {rank} (later wins): {root}: {len(paths)} entries"
            )
        for path in paths:
            definitions.setdefault(skill_id(path), []).append(path)
    selected = {}
    for name, paths in sorted(definitions.items()):
        selected[name] = paths[-1]
        distinct = {path.resolve() for path in paths}
        hashes = {digest(path.read_text(encoding="utf-8")) for path in paths}
        if len(paths) == 1:
            continue
        status = (
            "same-target aliases" if len(distinct) == 1 else "identical definitions"
        )
        if len(hashes) > 1:
            override = overrides.get(name)
            allowed = override and all(
                path.resolve() == override["source"]
                or path.resolve() in override["shadowed"]
                for path in paths
            )
            if allowed and selected[name].resolve() == override["source"]:
                status = f"documented override ({override['reason']})"
            else:
                status = "UNEXPECTED differing definitions"
                errors.append(
                    f"duplicate ID {name!r}: {status}; selected {selected[name]}; paths: {', '.join(map(str, paths))}"
                )
        print(f"duplicate {name}: {status}; selected {selected[name]}")
        if len(distinct) > 1:
            for path in paths:
                print(
                    f"  {path} -> {path.resolve()} sha256={digest(path.read_text(encoding='utf-8'))}"
                )
    print(
        f"installed: {sum(map(len, definitions.values()))} entries, {len(selected)} IDs"
    )
    return selected


def api_get(route: str, location: Path):
    request = route + "?" + urlencode({"location[directory]": str(location.resolve())})
    # The CLI can truncate large stdout writes to a pipe. A real file avoids it.
    with tempfile.TemporaryFile() as output, tempfile.TemporaryFile() as stderr:
        try:
            result = subprocess.run(
                ["opencode", "api", "get", request],
                cwd=location,
                stdout=output,
                stderr=stderr,
                timeout=60,
            )
        except (OSError, subprocess.TimeoutExpired) as error:
            raise ValueError(f"runtime {route}: {error}") from error
        if result.returncode:
            stderr.seek(0)
            detail = stderr.read().decode("utf-8", errors="replace").strip()
            output.seek(0)
            detail = detail or output.read().decode("utf-8", errors="replace").strip()
            raise ValueError(
                f"runtime {route}: opencode exited {result.returncode}: {detail[:2000]}"
            )
        output.seek(0)
        try:
            return json.load(output, object_pairs_hook=unique_keys)
        except (ValueError, UnicodeError) as error:
            raise ValueError(
                f"runtime {route}: malformed/truncated API JSON: {error}"
            ) from error


def registry_data(payload, location: Path, kind: str) -> list[dict]:
    scope = payload.get("location") if isinstance(payload, dict) else None
    if not isinstance(scope, dict) or scope.get("directory") != str(location.resolve()):
        raise ValueError(
            f"runtime {kind}: missing/mismatched location; expected {location.resolve()}"
        )
    entries = payload.get("data")
    if not isinstance(entries, list) or any(
        not isinstance(entry, dict) for entry in entries
    ):
        raise ValueError(f"runtime {kind}: expected a registry data array")
    ids = [entry.get("id") for entry in entries]
    if any(not isinstance(name, str) for name in ids) or len(set(ids)) != len(ids):
        raise ValueError(f"runtime {kind}: missing or duplicate registry IDs")
    return entries


def audit_runtime(
    payload,
    selected: dict[str, Path],
    managed: dict[str, Path],
    location: Path,
    errors: list[str],
):
    entries = registry_data(payload, location, "skills")
    registered = {entry["id"]: entry for entry in entries}
    # Managed definitions must win even when not linked/explicitly configured.
    expected = {**selected, **managed}
    for name, source in sorted(expected.items()):
        entry = registered.get(name)
        if entry is None:
            errors.append(
                f"runtime missing registered skill {name!r}; expected {source}"
            )
            continue
        if not isinstance(entry.get("path"), str) or not isinstance(
            entry.get("content"), str
        ):
            errors.append(
                f"runtime {name}: malformed skill entry (path/content required)"
            )
            continue
        actual = Path(entry["path"])
        if actual.resolve() != source.resolve():
            errors.append(
                f"runtime {name}: selected {actual} -> {actual.resolve()}; expected {source.resolve()}"
            )
        expected_hash = digest(body(source))
        actual_hash = digest(entry["content"])
        if actual_hash != expected_hash:
            errors.append(
                f"runtime {name}: content hash mismatch: {actual_hash}; expected {expected_hash} from {source}"
            )
        print(
            f"runtime {name}: {actual} -> {actual.resolve()} body-sha256={actual_hash}"
        )
    print(
        f"runtime: {len(entries)} registered IDs, {len(expected)} filesystem definitions checked"
    )


def agent_frontmatter(path: Path) -> dict:
    """Read only the simple scalar/list schema used by managed agent files.

    Fail on unsupported policy syntax rather than silently claiming coverage.
    This deliberately is not a general YAML parser.
    """
    text = path.read_text(encoding="utf-8")
    match = re.match(r"\A---\n(.*?)\n---", text, re.S)
    if not match:
        raise ValueError(f"{path}: missing agent frontmatter")
    result = {}
    rule = None
    in_permissions = False
    for line in match[1].splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line.startswith(" "):
            key, value = line.split(":", 1)
            in_permissions = key == "permissions"
            if in_permissions:
                if value.strip():
                    raise ValueError(f"{path}: unsupported inline permissions")
                result["permissions"] = []
            elif key in {"model", "mode", "hidden"}:
                result[key] = value.strip().strip("\"'")
            continue
        if in_permissions:
            field = re.fullmatch(r"  (?:- |  )(action|resource|effect):\s*(.+)", line)
            if not field:
                raise ValueError(f"{path}: unsupported permission syntax: {line}")
            if line.startswith("  - "):
                rule = {}
                result["permissions"].append(rule)
            if rule is None:
                raise ValueError(f"{path}: permission field before first rule")
            rule[field[1]] = field[2].strip("\"'")
    return result


def normalize_rules(rules: list[dict], home: Path) -> list[dict]:
    result = []
    for rule in rules:
        if not isinstance(rule, dict) or not all(
            isinstance(rule.get(key), str) for key in ("action", "resource", "effect")
        ):
            raise ValueError(
                "invalid permission rule; expected action/resource/effect strings"
            )
        normalized = dict(rule)
        if normalized["action"] in {
            "read",
            "edit",
            "external_directory",
        } and normalized["resource"].startswith("~/"):
            normalized["resource"] = str(home) + normalized["resource"][1:]
        result.append(normalized)
    return result


def wildcard_matches(value: str, pattern: str):
    # V2 supports only * and ? wildcards, not fnmatch's character classes.
    expression = re.escape(pattern).replace(r"\*", ".*").replace(r"\?", ".")
    return bool(re.fullmatch(expression, value, flags=re.S)) or (
        pattern.endswith(" *") and value == pattern[:-2]
    )


def permission_effect(rules: list[dict], action: str, resource: str):
    effect = None
    for rule in rules:
        if wildcard_matches(action, rule["action"]) and wildcard_matches(
            resource, rule["resource"]
        ):
            effect = rule["effect"]
    return effect


def audit_agents(
    payload,
    config: dict,
    directory: Path,
    location: Path,
    home: Path,
    errors: list[str],
):
    actual = {
        entry["id"]: entry for entry in registry_data(payload, location, "agents")
    }
    expected = {
        path.stem: agent_frontmatter(path) for path in sorted(directory.glob("*.md"))
    }
    for name, settings in config.get("agents", {}).items():
        expected.setdefault(name, {}).update(settings)
    for name, settings in sorted(expected.items()):
        entry = actual.get(name)
        if entry is None:
            errors.append(f"runtime missing configured agent {name!r}")
            continue
        model = settings.get("model")
        if model:
            base, _, variant = model.partition("#")
            provider, identifier = base.split("/", 1)
            expected_model = {"providerID": provider, "id": identifier}
            if variant:
                expected_model["variant"] = variant
            if entry.get("model") != expected_model:
                errors.append(
                    f"runtime agent {name}: model {entry.get('model')} != {expected_model}"
                )
        for key in ("mode", "hidden"):
            if key in settings:
                value = settings[key]
                if key == "hidden" and isinstance(value, str):
                    value = value.lower() == "true"
                if entry.get(key) != value:
                    errors.append(
                        f"runtime agent {name}: {key} {entry.get(key)!r} != {value!r}"
                    )
        rules = normalize_rules(
            config.get("permissions", []) + settings.get("permissions", []), home
        )
        loaded = normalize_rules(entry.get("permissions", []), home)
        # Runtime adds defaults. Managed rules must still occur in source order.
        cursor = iter(loaded)
        if any(not any(candidate == rule for candidate in cursor) for rule in rules):
            errors.append(
                f"runtime agent {name}: managed permission rules missing or reordered"
            )
        for rule in rules:
            action = rule["action"].replace("*", "audit-probe").replace("?", "x")
            resource = rule["resource"].replace("*", "audit-probe").replace("?", "x")
            if permission_effect(rules, action, resource) != permission_effect(
                loaded, action, resource
            ):
                errors.append(
                    f"runtime agent {name}: effective permission differs for {action} {resource}"
                )
        print(
            f"runtime agent {name}: model={entry.get('model')}, {len(loaded)} permission rules ({len(rules)} managed)"
        )


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--installed",
        action="store_true",
        help="check compatibility links and local duplicate IDs",
    )
    parser.add_argument(
        "--runtime",
        action="store_true",
        help="check V2 registry paths/content and managed agent config via opencode api",
    )
    parser.add_argument(
        "--location",
        type=Path,
        default=REPO,
        help="explicit V2 project location (default: this repository)",
    )
    args = parser.parse_args(argv)
    errors: list[str] = []
    try:
        managed = audit_sources(ROOT, errors)
        audit_policy(REPO / "config", errors)
        overrides = load_overrides(
            REPO / "config/ai/skill-overrides.json", REPO, Path.home()
        )
        if args.installed or args.runtime:
            config = read_json(REPO / "config/opencode/opencode.json")
            location = args.location.resolve()
            explicit = config.get("skills", [])
            if args.installed:
                audit_links(managed, Path.home(), errors)
            if args.runtime:
                documents = api_get("/api/config", location)
                if not isinstance(documents, list) or any(
                    not isinstance(entry, dict) for entry in documents
                ):
                    raise ValueError("runtime config: expected config entry array")
                explicit = [
                    value
                    for entry in documents
                    if entry.get("type") == "document"
                    for value in entry.get("info", {}).get("skills", [])
                ]
            roots = discovery_roots(location, Path.home(), explicit)
            selected = audit_installed(roots, overrides, errors)
            if args.runtime:
                audit_runtime(
                    api_get("/api/skill", location), selected, managed, location, errors
                )
                audit_agents(
                    api_get("/api/agent", location),
                    config,
                    REPO / "config/opencode/agents",
                    location,
                    Path.home(),
                    errors,
                )
    except (ValueError, OSError, KeyError, TypeError) as error:
        errors.append(str(error))
    for error in errors:
        print(f"error: {error}", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
