#!/bin/sh
# Runs every check at the same time. Usage: ./check.sh [pytest arguments]
cd "$(dirname "$0")" || exit 1
bin=.venv/bin
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
run() { name=$1; shift; { "$@" >"$out/$name.log" 2>&1; echo $? >"$out/$name.rc"; } & }
run format $bin/ruff format --check .
run lint $bin/ruff check .
run types $bin/mypy
run tests $bin/pytest -n 6 "$@"
wait
failed=0
for name in format lint types tests; do
  rc=$(cat "$out/$name.rc")
  echo "== $name: exit $rc"
  cat "$out/$name.log"
  [ "$rc" = 0 ] || failed=1
done
exit $failed
