#!/bin/sh
set -eu
exec "$OPENHEALTH_LD" --allow-undefined-file="$(dirname "$0")/wasm-imports.txt" "$@"
