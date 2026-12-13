#!/usr/bin/env bash
#
# Verification suite for the umkc-chatbot repository.
#
# Runs the checks that guard the authoring rules of this repository:
#   * the git identity and the commit message format
#   * no reference to the authoring assistant and no Chinese character
#     in any tracked file
#   * every Mermaid file holds raw Mermaid and parses with the Mermaid parser
#   * the Chat Bot passes lint and its unit tests
#   * the Java source of the appointment pages compiles
#
# Usage: bash scripts/verify.sh
# Exit code 0 means that every check that could run passed.
#
# Author: Cavin Otieno <cavin.otieno012@gmail.com>

set -u

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT" || exit 1

PASSED=0
FAILED=0
SKIPPED=0

section() {
  printf '\n=== %s ===\n' "$1"
}

pass() {
  PASSED=$((PASSED + 1))
  printf '  PASS  %s\n' "$1"
}

fail() {
  FAILED=$((FAILED + 1))
  printf '  FAIL  %s\n' "$1"
  if [ -n "${2:-}" ]; then
    printf '%s\n' "$2" | sed 's/^/        /'
  fi
}

skip() {
  SKIPPED=$((SKIPPED + 1))
  printf '  SKIP  %s\n' "$1"
}

section "git identity"

GIT_NAME="$(git config --local user.name 2>/dev/null)"
GIT_EMAIL="$(git config --local user.email 2>/dev/null)"

if [ "$GIT_NAME" = "OumaCavin" ]; then
  pass "user.name is OumaCavin"
else
  fail "user.name is OumaCavin" "found: ${GIT_NAME:-<unset>}"
fi

if [ "$GIT_EMAIL" = "cavin.otieno012@gmail.com" ]; then
  pass "user.email is cavin.otieno012@gmail.com"
else
  fail "user.email is cavin.otieno012@gmail.com" "found: ${GIT_EMAIL:-<unset>}"
fi

section "commit conventions"

BAD_AUTHORS="$(git log --format='%an <%ae>' | sort -u | grep -v '^OumaCavin <cavin.otieno012@gmail.com>$')"
if [ -z "$BAD_AUTHORS" ]; then
  pass "every commit is authored by OumaCavin <cavin.otieno012@gmail.com>"
else
  fail "every commit is authored by OumaCavin <cavin.otieno012@gmail.com>" "$BAD_AUTHORS"
fi

BAD_SUBJECTS="$(git log --format='%s' | grep -vE '^[a-z]+\([a-z0-9._/-]+\): .+' | sort -u)"
if [ -z "$BAD_SUBJECTS" ]; then
  pass "every commit message uses the <type>(<scope>): <description> format"
else
  fail "every commit message uses the <type>(<scope>): <description> format" "$BAD_SUBJECTS"
fi

section "content policy"

if command -v python3 >/dev/null 2>&1; then
  if python3 scripts/check_policy.py; then
    PASSED=$((PASSED + 1))
  else
    FAILED=$((FAILED + 1))
  fi
else
  skip "content policy checks, python3 is not available"
fi

section "mermaid parser"

if command -v node >/dev/null 2>&1; then
  if node scripts/validate_mermaid.mjs; then
    PASSED=$((PASSED + 1))
  else
    FAILED=$((FAILED + 1))
  fi
else
  skip "mermaid parser check, node is not available"
fi

section "chat bot"

if command -v node >/dev/null 2>&1 && [ -d "Chat Bot/node_modules" ]; then
  if (cd "Chat Bot" && npm run lint >/dev/null 2>&1); then
    pass "npm run lint"
  else
    fail "npm run lint" "$(cd 'Chat Bot' && npm run lint 2>&1 | tail -20)"
  fi

  if (cd "Chat Bot" && npm run test-unit >/dev/null 2>&1); then
    pass "npm run test-unit"
  else
    fail "npm run test-unit" "$(cd 'Chat Bot' && npm run test-unit 2>&1 | tail -20)"
  fi
else
  skip "chat bot checks, run npm install in the Chat Bot folder first"
fi

section "appointment pages"

CONNECTOR_JAR="Appointment page/WebContent/WEB-INF/lib/mysql-connector-java-5.1.21.jar"
if command -v javac >/dev/null 2>&1; then
  if [ -f "$CONNECTOR_JAR" ]; then
    BUILD_DIR="$(mktemp -d)"
    if javac -cp "$CONNECTOR_JAR" -d "$BUILD_DIR" \
      "Appointment page/src/com/pavan/chatbot/Utility/MySQLConnection.java" 2>&1; then
      pass "MySQLConnection.java compiles against the bundled connector"
      rm -rf "$BUILD_DIR"
    else
      fail "MySQLConnection.java compiles against the bundled connector"
      rm -rf "$BUILD_DIR"
    fi
  else
    skip "java compilation, the bundled connector jar is missing"
  fi
else
  skip "java compilation, javac is not available"
fi

section "summary"

printf '  passed   %s\n' "$PASSED"
printf '  failed   %s\n' "$FAILED"
printf '  skipped %s\n' "$SKIPPED"

if [ "$FAILED" -gt 0 ]; then
  printf '\nVERIFICATION FAILED\n'
  exit 1
fi

printf '\nVERIFICATION PASSED\n'
exit 0
