#!/usr/bin/env bash
# Says which parts a push changed, so that CI checks only those. A pull request, a manual or a scheduled
# run checks everything, and so does a push that has nothing trustworthy to compare with.
#
# Reads EVENT, REF and, on main, PASSED: the last commit of main that passed CI. Prints `web=` and
# `backend=` lines.
set -euo pipefail

everything() {
  printf 'web=true\nbackend=true\n'
  exit 0
}

[[ ${EVENT:-} == push ]] || everything

if [[ ${REF:-} == refs/heads/main ]]; then
  # Not the commit before: what a failed push changed must be checked again until it passes.
  base=${PASSED:-}
else
  base=$(git merge-base origin/main HEAD 2>/dev/null) || everything
fi
# Unknown, or removed by a forced push.
[[ -n $base ]] && git cat-file -e "$base^{commit}" 2>/dev/null || everything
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
