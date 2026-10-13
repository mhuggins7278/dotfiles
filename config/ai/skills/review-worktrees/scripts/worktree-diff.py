#!/usr/bin/env python3
"""Export scoped changes from multiple Git worktrees as one review patch."""

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys


def git(directory: Path, *args: str, diff: bool = False) -> bytes:
    result = subprocess.run(["git", "-C", str(directory), *args], capture_output=True)
    if result.returncode not in ((0, 1) if diff else (0,)):
        raise ValueError(result.stderr.decode(errors="replace").strip())
    return result.stdout


def paths(entry: dict, key: str, default: list[str]) -> list[str]:
    values = entry.get(key, default)
    if not isinstance(values, list) or not all(
        isinstance(value, str) and value for value in values
    ):
        raise ValueError(f"{key} must be a list of nonempty paths")
    if key == "include" and not values:
        raise ValueError("include must select at least one path")
    return values


def export(entries: list[dict]) -> bytes:
    if not isinstance(entries, list) or not entries:
        raise ValueError("manifest must be a nonempty list of worktrees")

    patches = []
    names = set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("each worktree must be an object")
        name = entry.get("name", "")
        if not isinstance(name, str) or not re.fullmatch(
            r"[A-Za-z0-9][A-Za-z0-9_.-]*", name
        ):
            raise ValueError("name must be a simple repository label")
        if name in names:
            raise ValueError(f"duplicate repository label: {name}")
        names.add(name)
        raw_path = entry.get("path")
        base = entry.get("base")
        if not isinstance(raw_path, str) or not raw_path:
            raise ValueError(f"{name}: path is required")
        if not isinstance(base, str) or not base:
            raise ValueError(f"{name}: comparison base is required")
        directory = Path(raw_path).expanduser().resolve()
        root = Path(
            git(directory, "rev-parse", "--show-toplevel").decode().strip()
        ).resolve()
        if root != directory:
            raise ValueError(f"{name}: path must name the worktree root: {root}")
        revision = (
            git(
                directory,
                "rev-parse",
                "--verify",
                "--end-of-options",
                f"{base}^{{commit}}",
            )
            .decode()
            .strip()
        )
        scope = paths(entry, "include", ["."])
        scope += [f":(exclude,literal){path}" for path in paths(entry, "exclude", [])]
        prefixes = [f"--src-prefix=a/{name}/", f"--dst-prefix=b/{name}/"]
        options = [
            "--binary",
            "--no-ext-diff",
            "--no-textconv",
            "--no-color",
            *prefixes,
        ]
        patches.append(git(directory, "diff", *options, revision, "--", *scope))
        untracked = git(
            directory,
            "ls-files",
            "--others",
            "--exclude-standard",
            "-z",
            "--",
            *scope,
        )
        for path in untracked.split(b"\0"):
            if path:
                patches.append(
                    git(
                        directory,
                        "diff",
                        "--no-index",
                        *options,
                        "--",
                        "/dev/null",
                        path.decode(),
                        diff=True,
                    )
                )

    patch = b"".join(patches)
    if not patch:
        raise ValueError("no changes match the review manifest")
    return patch


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    try:
        patch = export(json.loads(args.manifest.read_text(encoding="utf-8")))
    except (OSError, ValueError) as error:
        print(f"worktree review: {error}", file=sys.stderr)
        return 1
    sys.stdout.buffer.write(patch)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
