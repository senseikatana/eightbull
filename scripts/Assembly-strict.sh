#!/usr/bin/env bash
set -Eeuo pipefail
IFS=$'\n\t'

if [[ ${EUID} -eq 0 ]]; then
    echo "Assembly-strict.sh no debe ejecutarse como root" >&2
    exit 1
fi

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

required=(go cmake sha256sum sort xargs date find)
for command in "${required[@]}"; do
    if ! command -v "${command}" >/dev/null 2>&1; then
        echo "falta la dependencia: ${command}" >&2
        exit 1
    fi
done

VERSION="${VERSION:-0.1.0}"
COMMIT="${COMMIT:-$(git rev-parse --short HEAD 2>/dev/null || echo unknown)}"
SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1700000000}"
BUILD_DATE="$(date -u -d "@${SOURCE_DATE_EPOCH}" +%Y-%m-%dT%H:%M:%SZ)"
DIST="${ROOT}/dist"

rm -rf -- "${DIST}"
mkdir -p -- "${DIST}"

echo "== release Go =="
CGO_ENABLED=0 SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH}" go build \
    -trimpath \
    -buildvcs=false \
    -ldflags="-s -w -X main.version=${VERSION} -X main.commit=${COMMIT} -X main.buildDate=${BUILD_DATE}" \
    -o "${DIST}/eightbull-core" \
    ./cmd/eightbull-core

echo "== release core C++ (sin crypto arena) =="
cmake -S core -B "${DIST}/core-build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DENABLE_CRYPTO_ARENA=OFF \
    -DEIGHTBULL_WARNINGS_AS_ERRORS=ON
cmake --build "${DIST}/core-build" --parallel
cp "${DIST}/core-build/libeightbull_rules.a" "${DIST}/libeightbull_rules.a"
cp "${DIST}/core-build/eightbull_rules_tests" "${DIST}/eightbull_rules_tests"
rm -rf -- "${DIST}/core-build"

echo "== checksums =="
(
    cd "${DIST}"
    find . -maxdepth 1 -type f ! -name 'SHA256SUMS' -print0 \
        | sort -z \
        | xargs -0 sha256sum \
        | sed 's#  \./#  #' \
        > SHA256SUMS
)

echo "== verificación de binario estático =="
if command -v file >/dev/null 2>&1; then
    file "${DIST}/eightbull-core"
fi

echo "release OK: ${DIST}/eightbull-core"
echo "checksums: ${DIST}/SHA256SUMS"
