#!/usr/bin/env bash
#
# Builds the public chat interface and publishes it as the gh-pages branch.
#
# The branch carries nothing but the static assets of the chat interface, so
# GitHub Pages serves the same files that the Express server serves from the
# public folder.
#
#   bash scripts/build_pages.sh
#
# Author: Cavin Otieno <cavin.otieno012@gmail.com>

set -eu

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="${TMPDIR:-/tmp}/umkc-chatbot-pages"
BRANCH="gh-pages"

echo "Preparing the $BRANCH branch in $WORK_DIR"
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
cd "$WORK_DIR"

git init -q .
git checkout -q -b "$BRANCH"
git config user.name "OumaCavin"
git config user.email "cavin.otieno012@gmail.com"

# The remote of the main repository is reused, so the script never has to
# carry a credential of its own.
REMOTE_URL="$(git -C "$REPO_ROOT" remote get-url origin)"
git remote add origin "$REMOTE_URL"

cp -r "$REPO_ROOT/Chat Bot/public/." .
rm -f .DS_Store

git add -A
git commit -q -m "docs(pages): publish the chat interface on GitHub Pages"

echo "Pushing the $BRANCH branch"
git push --force origin "$BRANCH"
echo "Done. Enable the site with: POST /repos/OumaCavin/umkc-chatbot/pages"
