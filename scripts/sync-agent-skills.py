#!/usr/bin/env python3
"""Preview or reconcile managed skill links without deleting installed skills."""

import argparse
import json
import os
from pathlib import Path
import shutil
import tempfile


def link_operation(target: Path, destination: Path, namespace: str, skill: str):
    occupied = destination.exists() or destination.is_symlink()
    if occupied and destination.resolve() == target:
        return None
    return {
        "source": str(target),
        "destination": str(destination),
        "namespace": namespace,
        "skill": skill,
        "action": "backup-and-link" if occupied else "link",
    }


def require_outside_source(path: Path, source_paths):
    lexical = Path(os.path.abspath(path))
    # Resolving only the leaf can hide a link located inside the source tree.
    candidates = (lexical, lexical.parent.resolve() / lexical.name, path.resolve())
    for candidate in candidates:
        for source in source_paths:
            if (
                candidate == source
                or candidate in source.parents
                or source in candidate.parents
            ):
                raise ValueError(f"{path} overlaps managed source tree {source}")


def check_operation(operation, source_paths, home, backup_conflicts):
    destination = Path(operation["destination"])
    require_outside_source(destination, source_paths)
    if operation["action"] == "backup-and-link":
        require_outside_source(backup_root(home), source_paths)
        if not backup_conflicts:
            raise ValueError(
                f"{destination} is not the managed link; inspect it, then use "
                "--backup-conflicts to archive it before replacement"
            )


def backup_root(home):
    return home / ".local/state/dotfiles/skill-backups"


def source_paths(source, skills):
    return [Path(os.path.abspath(source)), source.resolve()] + [
        entry.parent.resolve() for entry in skills
    ]


def path_identity(path):
    status = path.stat()
    return path.resolve(), status.st_dev, status.st_ino


def planned_links(source: Path, home: Path, backup_conflicts: bool):
    operations = []
    blocked = []
    skills = sorted(source.glob("*/SKILL.md"))
    if not skills:
        raise ValueError(f"No managed skills found under {source}")
    protected = source_paths(source, skills)
    for namespace in (".agents", ".claude"):
        for entry in skills:
            target = entry.parent.resolve()
            destination = home / namespace / "skills" / entry.parent.name
            operation = link_operation(
                target, destination, namespace, entry.parent.name
            )
            if operation is None:
                continue
            operations.append(operation)
            try:
                check_operation(operation, protected, home, backup_conflicts)
            except ValueError as error:
                blocked.append(str(error))
    return operations, blocked


def reconcile(source: Path, home: Path, apply=False, backup_conflicts=False):
    source_identity = path_identity(source)
    skills = sorted(source.glob("*/SKILL.md"))
    targets = {entry.parent.name: path_identity(entry.parent) for entry in skills}
    protected = source_paths(source, skills)
    operations, blocked = planned_links(source, home, backup_conflicts)
    result = {
        "mode": "apply" if apply else "check",
        "changed": bool(operations),
        "operations": operations,
        "blocked": blocked,
        "backup": None,
    }
    if not apply or blocked:
        return result

    def validate(operation, action=None, extra_paths=()):
        try:
            unchanged = path_identity(source) == source_identity and path_identity(
                source / operation["skill"]
            ) == targets.get(operation["skill"])
        except OSError:
            unchanged = False
        if not unchanged:
            raise ValueError(
                "Managed source changed since planning; rerun reconciliation"
            )
        current = link_operation(
            Path(operation["source"]),
            Path(operation["destination"]),
            operation["namespace"],
            operation["skill"],
        )
        if current is None:
            return False  # Another namespace may share this compatibility root.
        check_operation(current, protected, home, backup_conflicts)
        if current["action"] != (action or operation["action"]):
            raise ValueError(f"{current['destination']} changed since planning; rerun")
        for path in extra_paths:
            require_outside_source(path, protected)
        return True

    backup = None
    try:
        # Check the whole plan before the first write, then again at each mutation.
        for operation in operations:
            validate(operation)
        for operation in operations:
            if not validate(operation):
                continue
            destination = Path(operation["destination"])
            destination.parent.mkdir(parents=True, exist_ok=True)
            if not validate(operation):
                continue
            if operation["action"] == "backup-and-link":
                if backup is None:
                    root = backup_root(home)
                    root.mkdir(parents=True, exist_ok=True)
                    if not validate(operation):
                        continue
                    backup = Path(tempfile.mkdtemp(prefix="reconcile-", dir=root))
                    result["backup"] = str(backup)
                archived = backup / operation["namespace"] / operation["skill"]
                if not validate(operation, extra_paths=(archived,)):
                    continue
                archived.parent.mkdir(parents=True, exist_ok=True)
                if not validate(operation, extra_paths=(archived,)):
                    continue
                shutil.move(str(destination), str(archived))
                operation["backup"] = str(archived)
            if validate(operation, action="link"):
                destination.symlink_to(operation["source"], target_is_directory=True)
    except ValueError as error:
        result["blocked"].append(str(error))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "config/ai/skills",
    )
    parser.add_argument("--home", type=Path, default=Path.home())
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Preview only (default)")
    mode.add_argument("--apply", action="store_true", help="Apply planned links")
    parser.add_argument(
        "--backup-conflicts",
        action="store_true",
        help="Archive conflicting destinations outside skill discovery before linking",
    )
    args = parser.parse_args()
    try:
        result = reconcile(
            args.source.expanduser(),
            args.home.expanduser(),
            apply=args.apply,
            backup_conflicts=args.backup_conflicts,
        )
    except (OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}))
        return 1
    print(json.dumps(result, indent=2))
    return 1 if result["blocked"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
