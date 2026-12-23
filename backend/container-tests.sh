#!/bin/sh
# Builds the image and tests it under the limits of the smallest hosting plan.
# Usage: ./container-tests.sh [suite-a] [suite-b] [suite-c] [smoke] [probes]
# Without names all parts run at the same time, which needs 2.5 GB of free memory.
# Uses ports 18310 and 18311.
set -u
cd "$(dirname "$0")" || exit 1
image=${PDF_TOOLS_IMAGE:-pdf-tools-backend:tools}
parts=${*:-suite-a suite-b suite-c smoke probes}
out=$(mktemp -d)
names="pdf-tools-suite-a pdf-tools-suite-b pdf-tools-suite-c pdf-tools-smoke pdf-tools-probes"
clean() { docker rm -f $names >/dev/null 2>&1; }
trap 'clean; rm -rf "$out"' EXIT
clean
{ docker build -q -t $image . && docker build -q --target test -t $image-test .; } || exit 1

limits="--memory=512m --memory-swap=512m --cap-drop=ALL --security-opt=no-new-privileges"
part() { name=$1; shift; { "$@" >"$out/$name" 2>&1; echo $? >"$out/$name.rc"; } & }
suite() {
  container=$1; shift
  docker run --rm --name "$container" $limits --cpus=1 $image-test \
    /opt/test/bin/python -m pytest -p no:cacheprovider --durations=5 "$@"
}
smoke() {
  docker run -d --name pdf-tools-smoke $limits --cpus=0.1 -p 127.0.0.1:18310:8000 \
    -e PDF_TOOLS_JOBS_PER_WINDOW=100 $image &&
    .venv/bin/python -m tests.smoke http://127.0.0.1:18310 &&
    docker exec pdf-tools-smoke cat /sys/fs/cgroup/memory.peak &&
    docker exec pdf-tools-smoke id -u &&
    docker stop -t 30 pdf-tools-smoke >/dev/null && docker logs pdf-tools-smoke
}
probes() {
  # The watchdog is set above the container's memory, so the kernel has to act.
  docker run -d --name pdf-tools-probes $limits --cpus=1 -p 127.0.0.1:18311:8000 \
    -e PDF_TOOLS_MEMORY_LIMIT_BYTES=4000000000 $image-test \
    /opt/test/bin/python -m tests.serve &&
    .venv/bin/python -m tests.smoke http://127.0.0.1:18311 --probes &&
    docker exec pdf-tools-probes grep oom_kill /sys/fs/cgroup/memory.events &&
    test -z "$(docker exec pdf-tools-probes sh -c 'grep -l "^State:.Z" /proc/[0-9]*/status 2>/dev/null')" &&
    echo "no zombie processes" &&
    test -z "$(docker exec pdf-tools-probes ls /tmp/pdf-tools-jobs)" && echo "no files left" &&
    docker logs pdf-tools-probes
}
slow="tests/test_lifecycle.py tests/test_runner.py"
office="tests/test_office.py tests/test_pdf_to_word.py tests/test_pdf_to_html.py tests/test_pdf_to_pdfa.py"
for name in $parts; do
  case $name in
    suite-a) part suite-a suite pdf-tools-suite-a $(printf ' --ignore=%s' $slow $office) ;;
    suite-b) part suite-b suite pdf-tools-suite-b $slow ;;
    suite-c) part suite-c suite pdf-tools-suite-c $office ;;
    smoke | probes) part $name $name ;;
    *) echo "unknown part: $name" && exit 2 ;;
  esac
done
wait
failed=0
for name in $parts; do
  rc=$(cat "$out/$name.rc")
  echo "== $name: exit $rc"
  cat "$out/$name"
  [ "$rc" = 0 ] || failed=1
done
docker image inspect $image --format 'image size: {{.Size}} bytes'
exit $failed
