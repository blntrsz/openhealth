#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
mkdir -p cloud/src
blood build openhealth.wasm.weight_validate --target wasm32-unknown-unknown --emit cdylib -o cloud/src/openhealth.wasm
