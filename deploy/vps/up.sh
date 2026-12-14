#!/usr/bin/env bash
# Levanta o actualiza el servicio de campañas en el VPS. Los secretos salen de Doppler (proyecto
# `raiz-contrato-meta`, config `prd`) con la imagen oficial del CLI: quedan en el entorno de este
# proceso y nunca se escriben en disco.
#
#   up.sh             trae el código nuevo, reconstruye la imagen y (re)inicia el servicio
#   up.sh <args>      cualquier otro comando de docker compose, por ejemplo "ps" o "logs api"
set -euo pipefail

aqui="$(cd "$(dirname "$0")" && pwd)"
token="${RAIZ_DOPPLER_TOKEN_FILE:-/opt/raiz/doppler-token}"
[ -r "$token" ] || { echo "Falta el token de Doppler en $token" >&2; exit 1; }

secretos() {
  docker run --rm -e DOPPLER_TOKEN="$(cat "$token")" dopplerhq/cli:3 \
    secrets download --no-file --format docker
}

# Cada línea se exporta tal cual; el shell nunca la evalúa.
while IFS= read -r linea; do
  [ -n "$linea" ] && export "$linea"
done < <(secretos)

compose() {
  docker compose -f "$aqui/compose.yml" "$@"
}

if [ "$#" -eq 0 ]; then
  git -C "$aqui/../.." pull --ff-only
  compose up -d --build --remove-orphans
  compose ps
else
  compose "$@"
fi
