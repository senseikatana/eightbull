#!/usr/bin/env bash
set -Eeuo pipefail
IFS=$'\n\t'

if [[ ${EUID} -eq 0 ]]; then
    echo "verify.sh no debe ejecutarse como root" >&2
    exit 1
fi

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

required=(go gofmt cmake ctest bun sha256sum find sort xargs)
for command in "${required[@]}"; do
    if ! command -v "${command}" >/dev/null 2>&1; then
        echo "falta la dependencia: ${command}" >&2
        exit 1
    fi
done

OUT="${ROOT}/build/verify"
rm -rf -- "${OUT}"
mkdir -p -- "${OUT}"

echo "== format (Go) =="
unformatted="$(gofmt -l cmd internal db)"
if [[ -n "${unformatted}" ]]; then
    echo "archivos Go sin gofmt:" >&2
    echo "${unformatted}" >&2
    exit 1
fi

echo "== syntax (bash) =="
for script in scripts/*.sh; do
    bash -n "${script}"
done

echo "== lint (go vet) =="
go vet ./...

echo "== test (Go) =="
go test -count=1 ./...

echo "== build/test (C++) =="
cmake -S core -B "${OUT}/core" \
    -DCMAKE_BUILD_TYPE=Release \
    -DEIGHTBULL_WARNINGS_AS_ERRORS=ON
cmake --build "${OUT}/core" --parallel
ctest --test-dir "${OUT}/core" --output-on-failure

echo "== typecheck + build (web) =="
(
    cd apps/web
    bun install --frozen-lockfile
    bun run typecheck
    bun run build
)

echo "== build (Go static) =="
CGO_ENABLED=0 go build \
    -trimpath \
    -buildvcs=false \
    -ldflags="-s -w" \
    -o "${OUT}/eightbull-core" \
    ./cmd/eightbull-core

echo "== checksums =="
(
    cd "${ROOT}"
    {
        sha256sum build/verify/eightbull-core
        sha256sum build/verify/core/eightbull_rules_tests
        find apps/web/dist -type f -print0 | sort -z | xargs -0 sha256sum
    } > build/verify/SHA256SUMS
)

echo "verify.sh OK"
echo "checksums: build/verify/SHA256SUMS"
