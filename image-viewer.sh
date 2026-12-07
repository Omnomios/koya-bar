#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
if [[ ${1:-} == -- ]]; then shift; fi
if (( $# > 1 )); then
  printf 'Usage: %s [path-or-file-uri]\n' "${0##*/}" >&2
  exit 2
fi
exec "$root/run.sh" --app image-viewer -- "$@"
