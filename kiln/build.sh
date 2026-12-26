#!/bin/sh
# Rebuilds src/clay/kiln.wasm. Only needed after a change in kiln/src: the result is committed.
set -e
cd "$(dirname "$0")"
cargo test --release --quiet
RUSTFLAGS="-C target-feature=+simd128,+bulk-memory" cargo build --release --quiet --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/kiln.wasm ../src/clay/kiln.wasm
ls -l ../src/clay/kiln.wasm
