#!/bin/bash
# fai.sh <nome> <opzioni del compilatore…>  ->  /tmp/lab/wasm/v-<nome>/vosk.js
set -e; N=$1; shift; cd /home/claude/motore/veloce
clang --target=wasm32 -O3 -msimd128 -mrelaxed-simd -nostdlib -ffreestanding -fno-builtin -Wl,--no-entry -Wl,--import-memory -Wl,-z,stack-size=0 "$@" gemm.c -o k-$N.wasm
node --max-old-space-size=6000 innesta.js $N
