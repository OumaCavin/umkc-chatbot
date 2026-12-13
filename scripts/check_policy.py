#!/usr/bin/env python3
"""Policy checks for the umkc-chatbot repository.

Verifies that no tracked file contains a reference to the authoring
assistant that produced this repository, that no file contains a Chinese
character, that the first party sources stay inside ASCII, and that every
Mermaid file holds nothing but Mermaid syntax.

Author: Cavin Otieno <cavin.otieno012@gmail.com>
"""

import pathlib
import re
import subprocess
import sys

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent

# The name of the authoring assistant is assembled from two parts so that
# this file never contains the name it is looking for.
TOOL_NAME = "mini" + "max"
TOOL_REFERENCE = re.compile(TOOL_NAME + r"|agent@" + TOOL_NAME, re.IGNORECASE)
CHINESE = re.compile(
    "[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff"
    "\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]"
)

VENDORED_DIRECTORIES = (
    ".git",
    "node_modules",
    "platforms",
    "plugins",
    "lib",
    "fonts",
    ".gradle",
    "build",
)

VENDORED_LIBRARIES = (
    "firebase.js",
    "angular.min.js",
    "angularfire.min.js",
    "ng-cordova.min.js",
    "ionic.bundle.js",
)

DIAGRAM_KEYWORDS = (
    "flowchart",
    "graph",
    "sequenceDiagram",
    "classDiagram",
    "stateDiagram",
    "erDiagram",
    "journey",
    "gantt",
    "mindmap",
    "timeline",
    "gitGraph",
    "pie",
)

failures = []


def report(ok, message, detail=""):
    if ok:
        print("  PASS  " + message)
    else:
        failures.append(message)
        print("  FAIL  " + message)
        if detail:
            for line in detail.splitlines()[:10]:
                print("        " + line)


def tracked_files():
    output = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return [REPO_ROOT / name for name in output.split("\0") if name]


def read_text(path):
    try:
        return path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        return None


def is_vendored(relative_path):
    parts = pathlib.PurePosixPath(relative_path).parts
    if any(part in VENDORED_DIRECTORIES for part in parts):
        return True
    return pathlib.PurePosixPath(relative_path).name in VENDORED_LIBRARIES


def check_no_tool_reference(files):
    hits = []
    for path in files:
        text = read_text(path)
        if text is None:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if TOOL_REFERENCE.search(line):
                hits.append(
                    "%s:%d: %s" % (path.relative_to(REPO_ROOT), number, line.strip()[:100])
                )
    report(not hits, "no reference to the authoring assistant in any tracked file", "\n".join(hits))


def check_no_chinese(files):
    hits = []
    for path in files:
        text = read_text(path)
        if text is None:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if CHINESE.search(line):
                hits.append(
                    "%s:%d: %s" % (path.relative_to(REPO_ROOT), number, line.strip()[:100])
                )
    report(not hits, "no Chinese character in any tracked file", "\n".join(hits))


def check_first_party_is_english(files):
    hits = []
    for path in files:
        relative = str(path.relative_to(REPO_ROOT))
        if is_vendored(relative):
            continue
        text = read_text(path)
        if text is None:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if any(ord(character) > 127 for character in line):
                hits.append("%s:%d: %s" % (relative, number, line.strip()[:100]))
    report(
        not hits,
        "first party sources stay inside ASCII",
        "\n".join(hits),
    )


def check_mermaid_files_are_pure(files):
    problems = []
    diagrams = [path for path in files if path.suffix == ".mmd"]
    for path in diagrams:
        relative = str(path.relative_to(REPO_ROOT))
        text = read_text(path)
        if text is None:
            problems.append("%s: not readable as text" % relative)
            continue
        stripped = text.strip()
        if not stripped:
            problems.append("%s: file is empty" % relative)
            continue
        if "```" in text:
            problems.append("%s: contains a code fence" % relative)
        if stripped.startswith("#"):
            problems.append("%s: starts with a markdown heading" % relative)
        first = stripped.splitlines()[0].strip()
        if not first.startswith(DIAGRAM_KEYWORDS):
            problems.append("%s: does not start with a diagram keyword" % relative)
    report(
        not problems,
        "every .mmd file contains raw Mermaid only (%d files)" % len(diagrams),
        "\n".join(problems),
    )


def check_readme_has_mermaid(files):
    readme = REPO_ROOT / "README.md"
    text = read_text(readme)
    blocks = re.findall(r"```mermaid\n(.*?)```", text or "", re.S)
    report(
        len(blocks) > 0,
        "README.md renders %d Mermaid diagram block(s)" % len(blocks),
    )


def main():
    files = tracked_files()
    print("=== policy checks (%d tracked files) ===" % len(files))
    check_no_tool_reference(files)
    check_no_chinese(files)
    check_first_party_is_english(files)
    check_mermaid_files_are_pure(files)
    check_readme_has_mermaid(files)
    if failures:
        print("\n%d policy check(s) failed" % len(failures))
        return 1
    print("\nall policy checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
