#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
# Blood's common ld_flags also affect native tests. Limit the import grant
# to this Wasm link, and reject any other unresolved symbol.
export OPENHEALTH_LD="${BLOOD_WASM_LD:-wasm-ld}"
export BLOOD_WASM_LD="$ROOT/cloud/scripts/wasm-link.sh"
blood build openhealth.wasm.handle --target wasm32-unknown-unknown --emit cdylib -o cloud/src/openhealth.wasm
