#!/usr/bin/env bash
# Says which parts a push changed, so that CI checks only those. A pull request or a manual run checks
# everything, and so does a push whose earlier commit is unknown.
#
# Reads EVENT and BEFORE, and prints `web=` and `backend=` lines.
set -euo pipefail

everything() {
  printf 'web=true\nbackend=true\n'
  exit 0
}

[[ ${EVENT:-} == push ]] || everything

base=${BEFORE:-}
# A new branch has no earlier commit: compare with the point where it left main.
if [[ ! $base =~ [^0] ]]; then
  base=$(git merge-base origin/main HEAD 2>/dev/null) || everything
fi
# A forced push can remove the earlier commit.
git cat-file -e "$base^{commit}" 2>/dev/null || everything
# Both sides of a move, so that a file that leaves a part still counts for it.
files=$(git diff --name-only --no-renames "$base" HEAD) || everything

web=false
backend=false
while IFS= read -r file; do
  case $file in
    "") ;;
    .github/workflows/ci.yml | .github/scripts/*) web=true backend=true ;;
    # A web test compares its texts with this file.
    backend/app/errors.py) web=true backend=true ;;
    docs/* | README.md | CLAUDE.md | LICENSE | backend/README.md) ;;
    backend/*) backend=true ;;
    *) web=true ;;
  esac
done <<<"$files"

printf 'web=%s\nbackend=%s\n' "$web" "$backend"
