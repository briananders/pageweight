#!/usr/bin/env python3
"""Derive reproducible patch versions from full Git history without release commits."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
RELEASE_BRANCH = "origin/main"


def git(*arguments):
    """Run Git without shell interpolation and fail on incomplete history."""
    return subprocess.check_output(["git", "-C", str(ROOT), *arguments], text=True).strip()


def parse_version(value, label):
    """Return numeric components so 3.0.10 sorts above 3.0.9."""
    if not re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value):
        raise ValueError(f"{label} must be major.minor.patch without leading zeroes")
    return tuple(map(int, value.split(".")))


def tracked_versions(revisions):
    """Read VERSION at each revision in one Git process; absent revisions or files yield None."""
    requests = "".join(f"{revision}:VERSION\n" for revision in revisions)
    output = subprocess.run(["git", "-C", str(ROOT), "cat-file", "--batch"], input=requests.encode(), stdout=subprocess.PIPE, check=True).stdout
    versions = []
    for revision in revisions:
        header, output = output.split(b"\n", 1)
        if header.endswith(b" missing"):
            versions.append(None)
            continue
        size = int(header.split()[-1])
        versions.append(parse_version(output[:size].decode().strip(), f"VERSION at {revision}"))
        output = output[size + 1:]
    return versions


def next_patch(version):
    """Advance one patch without changing the major or minor epoch."""
    major, minor, patch = version
    return major, minor, patch + 1


def release_version(config, pending=False):
    """Add one patch per first-parent commit after the anchor, never falling below a tracked version."""
    if git("rev-parse", "--is-shallow-repository") != "false":
        raise ValueError("Full history required; run git fetch --unshallow")
    git("merge-base", "--is-ancestor", config["anchor"], "HEAD")
    history = git("rev-list", "--first-parent", "HEAD").splitlines()
    if config["anchor"] not in history:
        raise ValueError("Version anchor must be on the first-parent history")
    version = parse_version(config["base"], "Base version")
    adopted = history[:history.index(config["anchor"])]
    for tracked in reversed(tracked_versions(adopted)):
        version = next_patch(version)
        if tracked:
            version = max(version, tracked)
    if pending:
        # A branch's own count can trail main, so also stamp above main and any branch being merged.
        others = [tracked for tracked in tracked_versions(["MERGE_HEAD", RELEASE_BRANCH]) if tracked]
        version = next_patch(max([version, *others]))
    major, minor, patch = version
    # Chrome uses bounded integer version components; fail before an invalid release.
    if max(major, minor, patch) > 65535:
        raise ValueError("Version component exhausted; start a new major/minor epoch")
    return f"{major}.{minor}.{patch}", int(git("rev-list", "--count", "HEAD")) + int(pending)


def metadata_paths(config):
    """List only the version-bearing files owned by this repository."""
    return ["VERSION", *config["json"], *config["plists"]]


def stamp(config, version, build):
    """Synchronize package, lockfile, extension and native bundle identities."""
    updates = {ROOT / "VERSION": version + "\n"}
    for name in config["json"]:
        path = ROOT / name
        value = json.loads(path.read_text())
        value["version"] = version
        if name == "release.json":
            value["build"] = str(build)
        if "packages" in value and "" in value["packages"]:
            value["packages"][""]["version"] = version
        updates[path] = json.dumps(value, indent=2, ensure_ascii=False) + "\n"
    for name in config["plists"]:
        path = ROOT / name
        # Preserve plist formatting and unrelated metadata to keep diffs reviewable.
        content = path.read_text()
        for key, value in [("CFBundleShortVersionString", version), ("CFBundleVersion", str(build))]:
            content, count = re.subn(r"(<key>" + key + r"</key>\s*<string>)[^<]*(</string>)", lambda match: match[1] + value + match[2], content)
            if count != 1:
                raise ValueError(f"Expected exactly one {key} in {name}")
        plistlib.loads(content.encode())
        updates[path] = content
    # Validate every input before changing any tracked file.
    for path, content in updates.items():
        path.write_text(content)


def require_increase(config, base):
    """Reject a change whose version files do not all exceed the version at the base revision."""
    git("rev-parse", "--verify", f"{base}^{{commit}}")
    minimum = tracked_versions([base])[0]
    if minimum is None:
        raise ValueError(f"{base} has no VERSION to compare")
    found = [("VERSION", (ROOT / "VERSION").read_text().strip())]
    for name in config["json"]:
        value = json.loads((ROOT / name).read_text())
        found.append((name, value["version"]))
        if "packages" in value and "" in value["packages"]:
            found.append((name, value["packages"][""]["version"]))
    for name, version in found:
        if parse_version(version, name) <= minimum:
            floor = ".".join(map(str, minimum))
            raise ValueError(f"{name} is {version} but must be higher than {floor} at {base}; merge {base} and commit with the hooks installed")


def install():
    """Install the tracked hook without replacing an existing custom hook setup."""
    current = subprocess.run(["git", "-C", str(ROOT), "config", "--get", "core.hooksPath"], capture_output=True, text=True).stdout.strip()
    if current and current != "scripts/hooks":
        raise ValueError(f"Existing hooksPath {current}; chain scripts/version.py --pending --stage from your hook")
    old_hook = Path(git("rev-parse", "--git-path", "hooks/pre-commit"))
    if not old_hook.is_absolute():
        old_hook = ROOT / old_hook
    if not current and old_hook.exists():
        raise ValueError("Existing pre-commit hook; chain scripts/version.py --pending --stage manually")
    git("config", "core.hooksPath", "scripts/hooks")


def main():
    """Offer safe local commit stamping and deterministic CI artifact stamping."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pending", action="store_true")
    parser.add_argument("--stage", action="store_true")
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--require-increase", metavar="BASE")
    parser.add_argument("--print", dest="print_only", action="store_true")
    args = parser.parse_args()
    if args.install:
        install()
        return
    config = json.loads((ROOT / ".release.json").read_text())
    if args.require_increase:
        require_increase(config, args.require_increase)
        return
    version, build = release_version(config, args.pending)
    if not args.print_only:
        if args.stage:
            # Never accidentally stage someone's unrelated edits to a manifest.
            if subprocess.run(["git", "-C", str(ROOT), "diff", "--quiet", "--", *metadata_paths(config)]).returncode:
                raise ValueError("Stage or stash version-file edits before committing")
        stamp(config, version, build)
        if args.stage:
            git("add", "--", *metadata_paths(config))
    output = os.environ.get("GITHUB_OUTPUT")
    if output:
        with open(output, "a") as stream:
            stream.write(f"version={version}\nbuild={build}\n")
    print(version)


if __name__ == "__main__":
    main()
