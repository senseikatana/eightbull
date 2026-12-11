#!/usr/bin/env bash
set -Eeuo pipefail
IFS=$'\n\t'

if [[ ${EUID} -eq 0 ]]; then
    echo "seed-demo.sh no debe ejecutarse como root" >&2
    exit 1
fi

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

if ! command -v docker >/dev/null 2>&1; then
    echo "falta la dependencia: docker" >&2
    exit 1
fi

USER_NAME="${POSTGRES_USER:-}"
DB_NAME="${POSTGRES_DB:-}"
if [[ -z "${USER_NAME}" ]]; then
    USER_NAME="$(docker compose exec -T postgres printenv POSTGRES_USER 2>/dev/null | tr -d '\r' || true)"
fi
if [[ -z "${DB_NAME}" ]]; then
    DB_NAME="$(docker compose exec -T postgres printenv POSTGRES_DB 2>/dev/null | tr -d '\r' || true)"
fi
USER_NAME="${USER_NAME:-eightbull}"
DB_NAME="${DB_NAME:-eightbull}"

echo "== esperando Postgres =="
for _ in $(seq 1 30); do
    if docker compose exec -T postgres pg_isready -U "${USER_NAME}" -d "${DB_NAME}" >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

docker compose exec -T postgres pg_isready -U "${USER_NAME}" -d "${DB_NAME}" >/dev/null
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "${USER_NAME}" -d "${DB_NAME}" < db/seeds/demo.sql

echo "seed demo aplicado"
