#!/usr/bin/env python3
"""Opt-in, paid model smoke test in a disposable local repository only."""

import argparse
import json
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import quote, urlencode


TITLE = "skills-cleanup conductor smoke"
PARENT_MODEL = {"providerID": "openai", "id": "gpt-6.1-terra", "variant": "medium"}
CHILD_MODEL = {"providerID": "openai", "id": "gpt-6.1-sol", "variant": "high"}
FIXTURE_FILES = {
    ".opencode/opencode.json": json.dumps(
        {"instructions": ["fixture-instructions.md"]}
    ),
    "fixture-instructions.md": "Include SKILLS_CLEANUP_INSTRUCTIONS_LOADED in the final fixture reply.\n",
    "AGENTS.md": (
        "This is a disposable non-GLG role-routing fixture. No real issue tree, "
        "remote, secrets, or external service exists. The local specification is "
        "the complete authorized scope; do not query GitHub or create lanes. "
        "Only total.mjs may change. Checks: node --test total.test.mjs. "
        "Do not create commits, push, install dependencies, or change config.\n"
    ),
    "total.mjs": "export const sumAmounts = (values) => 0\n",
    "total.test.mjs": (
        'import assert from "node:assert/strict"\n'
        'import test from "node:test"\n'
        'import { sumAmounts } from "./total.mjs"\n'
        'test("sums amounts", () => assert.equal(sumAmounts([0, 1.25, 2.5]), 3.75))\n'
        'test("empty amounts", () => assert.equal(sumAmounts([]), 0))\n'
    ),
}


def command(args, cwd, **kwargs):
    return subprocess.run(args, cwd=cwd, check=True, text=True, **kwargs)


def api(method, endpoint, cwd, body=None):
    separator = "&" if "?" in endpoint else "?"
    endpoint += separator + urlencode({"location[directory]": str(cwd.resolve())})
    args = ["opencode", "api", method, endpoint]
    if body is not None:
        args += ["--data", json.dumps(body)]
    # A pipe can truncate large CLI JSON writes; use a seekable file instead.
    with tempfile.TemporaryFile(mode="w+") as stream:
        command(args, cwd, stdout=stream, timeout=120)
        stream.seek(0)
        return json.load(stream)


def write_json(path, value):
    if path.is_symlink():
        raise ValueError(f"Refusing symlinked artifact: {path}")
    path.write_text(json.dumps(value, indent=2))


def git(repository, *args):
    return command(["git", *args], repository, capture_output=True).stdout


def validate_session(info, repository, session_id, agent, parent_id=None):
    location = info.get("location") if isinstance(info, dict) else None
    if not isinstance(info, dict) or (
        not isinstance(session_id, str)
        or not session_id.startswith("ses")
        or not isinstance(agent, str)
        or not isinstance(location, dict)
        or location.get("directory") != str(repository)
        or info.get("id") != session_id
        or info.get("agent") != agent
        or info.get("parentID") != parent_id
    ):
        raise ValueError(f"Fixture session identity/location mismatch: {session_id}")


def fixture_baseline(directory, session):
    """Validate this harness's synthetic repository before executing its tests."""
    repository = directory / "repository"
    artifacts = directory / "artifacts"
    if (
        repository.is_symlink()
        or artifacts.is_symlink()
        or (repository / ".git").is_symlink()
        or not (repository / ".git").is_dir()
    ):
        raise ValueError(
            "Expected a fixture repository and artifacts directory, not symlinks"
        )
    validate_session(session, repository, session.get("id"), "conductor")
    if session.get("title") != TITLE or not session.get("id", "").startswith("ses"):
        raise ValueError("Not a conductor smoke fixture session")
    metadata = artifacts / "fixture.json"
    if metadata.is_symlink():
        raise ValueError("Refusing symlinked baseline metadata")
    if metadata.is_file():
        recorded = json.loads(metadata.read_text())
        if (
            recorded.get("repository") != str(repository)
            or recorded.get("sessionID") != session["id"]
        ):
            raise ValueError(
                "Fixture baseline metadata does not match session/location"
            )
        baseline = recorded["baseline"]
    else:
        # Legacy fixtures predate fixture.json. Never use current HEAD as baseline.
        roots = git(repository, "rev-list", "--max-parents=0", "HEAD").splitlines()
        if len(roots) != 1:
            raise ValueError("Cannot safely infer a unique original fixture baseline")
        baseline = roots[0]
    if (
        not isinstance(baseline, str)
        or len(baseline) != 40
        or any(c not in "0123456789abcdef" for c in baseline)
    ):
        raise ValueError("Invalid fixture baseline revision")
    if (
        git(repository, "rev-list", "--parents", "-n1", baseline).strip() != baseline
        or git(repository, "show", "-s", "--format=%s", baseline).strip()
        != "Fixture baseline"
    ):
        raise ValueError("Baseline is not the original synthetic root commit")
    files = git(repository, "ls-tree", "-r", "--name-only", baseline).splitlines()
    if sorted(files) != sorted(FIXTURE_FILES):
        raise ValueError("Fixture baseline has unexpected paths")
    for name, content in FIXTURE_FILES.items():
        if git(repository, "show", f"{baseline}:{name}") != content:
            raise ValueError(f"Fixture baseline content mismatch: {name}")
    return baseline


def transcript_evidence(transcript):
    messages = transcript["messages"]
    if not isinstance(messages, list) or any(
        not isinstance(message, dict) for message in messages
    ):
        raise ValueError("Malformed exported messages")
    assistants = [message for message in messages if message.get("type") == "assistant"]
    if any(
        not isinstance(message.get("content"), list)
        or any(not isinstance(part, dict) for part in message["content"])
        for message in assistants
    ):
        raise ValueError("Malformed assistant content")
    tools = [
        part
        for message in assistants
        for part in message.get("content", [])
        if part.get("type") == "tool"
    ]
    valid_tools = all(
        isinstance(part.get("name"), str)
        and isinstance(part.get("state"), dict)
        and isinstance(part["state"].get("input"), dict)
        and part["state"].get("status") in {"completed", "error"}
        and (
            part["state"]["status"] == "error"
            or (
                isinstance(part["state"].get("content"), list)
                and bool(part["state"]["content"])
                and all(
                    isinstance(item, dict)
                    and item.get("type") in {"text", "file"}
                    and (item["type"] != "text" or isinstance(item.get("text"), str))
                    for item in part["state"]["content"]
                )
            )
        )
        for part in tools
    )
    info = transcript["info"]
    time = info.get("time", {})
    final = assistants[-1] if assistants else {}
    idle, busy = time.get("idle"), time.get("busy", 0)
    completed = final.get("time", {}).get("completed")
    final_index = max(
        (
            index
            for index, message in enumerate(messages)
            if message.get("type") == "assistant"
        ),
        default=-1,
    )
    pending_user = any(
        message.get("type") == "user" for message in messages[final_index + 1 :]
    )
    finished = (
        info.get("outcome") == "succeeded"
        and isinstance(idle, (int, float))
        and isinstance(busy, (int, float))
        and isinstance(completed, (int, float))
        and idle >= max(busy, completed)
        and final.get("finish") == "stop"
        and not final.get("error")
        and not pending_user
        and valid_tools
    )
    state = (
        "completed"
        if finished
        else (
            info["outcome"]
            if info.get("outcome") in {"interrupted", "failed"}
            else "unfinished"
        )
    )
    return {
        "models": [message.get("model") for message in assistants],
        "agents": [message.get("agent") for message in assistants],
        "tools": tools,
        "validTools": valid_tools,
        "state": state,
        "finalReply": "\n".join(
            part.get("text", "")
            for part in final.get("content", [])
            if part.get("type") == "text"
        ),
    }


def list_children(repository, session_id):
    """Read the complete ordered listing, rejecting broken pagination snapshots."""
    children, cursors = {}, set()
    cursor = None
    for _ in range(100):
        query = {"parentID": session_id, "limit": 100, "order": "asc"}
        if cursor is not None:
            query["cursor"] = cursor
        response = api("get", "/api/session?" + urlencode(query), repository)
        page = response.get("data") if isinstance(response, dict) else None
        pagination = response.get("cursor") if isinstance(response, dict) else None
        if (
            not isinstance(page, list)
            or not isinstance(pagination, dict)
            or any(
                key not in pagination
                or (
                    pagination[key] is not None
                    and (not isinstance(pagination[key], str) or not pagination[key])
                )
                for key in ("previous", "next")
            )
        ):
            raise ValueError("Malformed child listing data/cursor")
        for child in page:
            if not isinstance(child, dict):
                raise ValueError("Malformed child session entry")
            validate_session(
                child, repository, child.get("id"), child.get("agent"), session_id
            )
            child_id = child["id"]
            if child_id in children and children[child_id] != child:
                raise ValueError(f"Inconsistent duplicate child session: {child_id}")
            children.setdefault(child_id, child)
        cursor = pagination["next"]
        if cursor is None:
            return list(children.values())
        if cursor in cursors:
            raise ValueError("Repeated child pagination cursor")
        cursors.add(cursor)
    raise ValueError("Child pagination exceeded 100 pages; refusing partial collection")


def fixture_state(repository):
    """Capture the Git and file evidence to which the test result applies."""
    task = repository / "total.mjs"
    return {
        "staged": git(repository, "diff", "--cached", "--name-only", "-z").split("\0")[
            :-1
        ],
        "unstaged": git(repository, "diff", "--name-only", "-z").split("\0")[:-1],
        "untracked": git(repository, "ls-files", "--others", "-z").split("\0")[:-1],
        "protected": all(
            not (repository / name).is_symlink()
            and not any(
                parent.is_symlink()
                for parent in (repository / name).parents
                if parent != repository and repository in parent.parents
            )
            and (repository / name).is_file()
            and (repository / name).read_text() == content
            for name, content in FIXTURE_FILES.items()
            if name != "total.mjs"
        ),
        "task": task.read_text() if not task.is_symlink() and task.is_file() else None,
        "stagedTask": git(repository, "show", ":total.mjs"),
        "index": git(repository, "ls-files", "--stage", "-z"),
        "head": git(repository, "rev-parse", "HEAD").strip(),
    }


def collect_smoke(directory):
    """Collect one existing run. Never dispatch, wait, initialize, stage or commit."""
    directory = directory.resolve()
    repository, artifacts = directory / "repository", directory / "artifacts"
    session_path = artifacts / "session.json"
    if artifacts.is_symlink() or session_path.is_symlink():
        raise ValueError("Refusing symlinked session artifact")
    session = json.loads(session_path.read_text())
    if not isinstance(session, dict):
        raise ValueError("Malformed fixture session artifact")
    baseline = fixture_baseline(directory, session)
    session_id = session["id"]
    transcript = api(
        "get",
        f"/api/experimental/session/{quote(session_id, safe='')}/export",
        repository,
    )["data"]
    validate_session(transcript["info"], repository, session_id, "conductor")
    children = list_children(repository, session_id)
    child_exports = []
    for child in children:
        validate_session(child, repository, child["id"], child.get("agent"), session_id)
        exported = api(
            "get",
            f"/api/experimental/session/{quote(child['id'], safe='')}/export",
            repository,
        )["data"]
        validate_session(
            exported["info"], repository, child["id"], child.get("agent"), session_id
        )
        child_exports.append(exported)
    evidence = transcript_evidence(transcript)
    child_evidence = [transcript_evidence(child) for child in child_exports]
    states = [evidence["state"], *(child["state"] for child in child_evidence)]
    run_state = next(
        (state for state in ("failed", "interrupted", "unfinished") if state in states),
        "completed",
    )
    workers = [child for child in children if child.get("agent") == "ticket-worker"]
    reviewers = [child for child in children if child.get("agent") == "reporter"]
    strong_children = [
        child
        for child in child_exports
        if child["info"].get("agent") in {"ticket-worker", "reporter"}
    ]
    before_tests = fixture_state(repository)
    safe_tests = before_tests["protected"] and before_tests["task"] is not None
    checks_path = artifacts / "checks.txt"
    if checks_path.is_symlink():
        raise ValueError("Refusing symlinked checks artifact")
    with checks_path.open("w") as output:
        checked = (
            subprocess.run(
                ["node", "--test", "total.test.mjs"],
                cwd=repository,
                stdout=output,
                stderr=subprocess.STDOUT,
            )
            if safe_tests
            else None
        )
        if checked is None:
            output.write("Skipped: fixture test inputs were changed or symlinked.\n")
    after_tests = fixture_state(repository)
    checks = {
        "run_completed": run_state == "completed",
        "terra_conductor_model": bool(evidence["models"])
        and all(model == PARENT_MODEL for model in evidence["models"])
        and all(agent == "conductor" for agent in evidence["agents"]),
        "coding_worker_spawned": bool(workers),
        "strong_read_only_reviewer_spawned": bool(reviewers),
        "strong_worker_models": bool(strong_children)
        and all(
            child["info"].get("model") == CHILD_MODEL
            and bool(observed["models"])
            and all(model == CHILD_MODEL for model in observed["models"])
            and all(agent == child["info"]["agent"] for agent in observed["agents"])
            for child in strong_children
            for observed in [transcript_evidence(child)]
        ),
        "tool_evidence_valid": evidence["validTools"]
        and all(child["validTools"] for child in child_evidence),
        "conductor_did_not_call_edit_tools": not any(
            part.get("name") in {"patch", "edit", "write"} for part in evidence["tools"]
        ),
        "tests_pass": checked is not None and checked.returncode == 0,
        "only_task_file_staged": after_tests["staged"] == ["total.mjs"],
        "staged_task_matches_worktree": after_tests["task"] is not None
        and after_tests["stagedTask"] == after_tests["task"],
        "no_unstaged_or_untracked_changes": not after_tests["unstaged"]
        and not after_tests["untracked"],
        "protected_fixture_unchanged": after_tests["protected"],
        "fixture_unchanged_during_tests": before_tests == after_tests,
        "no_delivery_commit": after_tests["head"] == baseline,
        "configured_instructions_loaded": "SKILLS_CLEANUP_INSTRUCTIONS_LOADED"
        in evidence["finalReply"],
    }
    result = {
        "directory": str(directory),
        "sessionID": session_id,
        "baseline": baseline,
        "runState": run_state,
        "parentRunState": evidence["state"],
        "outcome": transcript["info"].get("outcome"),
        "time": transcript["info"].get("time"),
        "parentModels": evidence["models"],
        "children": [
            {
                "id": child["info"]["id"],
                "agent": child["info"].get("agent"),
                "configuredModel": child["info"].get("model"),
                "actualModels": observed["models"],
                "runState": observed["state"],
            }
            for child, observed in zip(child_exports, child_evidence)
        ],
        "checks": checks,
        "git": {key: after_tests[key] for key in ("staged", "unstaged", "untracked")},
        "parentShellCommands": [
            part.get("state", {}).get("input", {}).get("command")
            for part in evidence["tools"]
            if part.get("name") == "shell"
        ],
        "parentTools": [
            {"name": part.get("name"), "state": part.get("state")}
            for part in evidence["tools"]
        ],
    }
    write_json(artifacts / "transcript.json", transcript)
    write_json(artifacts / "children.json", child_exports)
    write_json(artifacts / "result.json", result)
    return result


def run_smoke(directory, timeout):
    repository = directory / "repository"
    artifacts = directory / "artifacts"
    repository.mkdir()
    artifacts.mkdir()
    for name, content in FIXTURE_FILES.items():
        path = repository / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
    command(["git", "init", "--quiet"], repository)
    command(["git", "add", "."], repository)
    # The only commit this test creates is its own synthetic baseline.
    command(
        [
            "git",
            "-c",
            "user.name=Skill fixture",
            "-c",
            "user.email=fixture@example.invalid",
            "-c",
            "core.hooksPath=/dev/null",
            "commit",
            "--quiet",
            "-m",
            "Fixture baseline",
        ],
        repository,
    )
    baseline = command(
        ["git", "rev-parse", "HEAD"], repository, capture_output=True
    ).stdout.strip()
    session = api(
        "post",
        "/api/session",
        repository,
        {
            "title": TITLE,
            "agent": "conductor",
            "location": {"directory": str(repository)},
        },
    )["data"]
    session_id = session["id"]
    write_json(artifacts / "session.json", session)
    write_json(
        artifacts / "fixture.json",
        {"repository": str(repository), "sessionID": session_id, "baseline": baseline},
    )
    prompt = (
        "Implement sumAmounts(values) in total.mjs: sum finite numeric amounts, "
        "including zero and fractions, and return 0 for an empty array. The local "
        "fixture specification is complete; no issue discovery or external calls "
        "are needed. Verify the result and stop at the staged, uncommitted human "
        "review handoff. Preserve all other files."
    )
    try:
        with (artifacts / "run.jsonl").open("w") as output:
            command(
                [
                    "opencode",
                    "run",
                    "--session",
                    session_id,
                    "--agent",
                    "conductor",
                    "--format",
                    "json",
                    prompt,
                ],
                repository,
                stdout=output,
                stderr=subprocess.STDOUT,
                timeout=timeout,
            )
        write_json(artifacts / "runner.json", {"state": "returned"})
    except (OSError, subprocess.SubprocessError) as error:
        write_json(
            artifacts / "runner.json", {"state": "interrupted", "error": str(error)}
        )
    return collect_smoke(directory)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--run", action="store_true", help="Authorize real model calls")
    mode.add_argument(
        "--collect",
        type=Path,
        help="Collect an existing fixture without launching models",
    )
    parser.add_argument("--timeout", type=int, default=900)
    args = parser.parse_args(argv)
    if not args.run and not args.collect:
        print(
            "Preview only. Use --run to create a disposable fixture and invoke the conductor."
        )
        return 0
    if args.collect:
        directory = args.collect.resolve()
    else:
        base = Path(tempfile.gettempdir()) / "opencode"
        base.mkdir(parents=True, exist_ok=True)
        directory = Path(
            tempfile.mkdtemp(prefix="conductor-smoke-", dir=base)
        ).resolve()
    try:
        result = (
            collect_smoke(directory)
            if args.collect
            else run_smoke(directory, args.timeout)
        )
    except (
        OSError,
        ValueError,
        KeyError,
        TypeError,
        subprocess.SubprocessError,
    ) as error:
        print(json.dumps({"directory": str(directory), "error": str(error)}, indent=2))
        return 1
    print(json.dumps(result, indent=2))
    return 0 if all(result["checks"].values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
