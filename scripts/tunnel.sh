#!/usr/bin/env bash
set -Eeuo pipefail
IFS=$'\n\t'

if [[ ${EUID} -eq 0 ]]; then
    echo "tunnel.sh no debe ejecutarse como root" >&2
    exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
    echo "falta la dependencia: cloudflared" >&2
    echo "Instala Cloudflare Tunnel: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/" >&2
    exit 1
fi

PORT="${1:-5173}"
HOST="${HOST:-127.0.0.1}"

if [[ ! "${PORT}" =~ ^[0-9]+$ ]]; then
    echo "puerto inválido: ${PORT}" >&2
    exit 1
fi

echo "Abriendo túnel temporal para http://${HOST}:${PORT}"
echo "La URL trycloudflare.com es efímera y no tiene garantía de uptime."
echo

exec cloudflared tunnel --url "http://${HOST}:${PORT}" --no-autoupdate
