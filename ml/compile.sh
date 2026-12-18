python3 -m ziglang cc -target wasm32-freestanding -nostdlib -msimd128 -fno-builtin -ffast-math -O3 -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all infer.c -o infer.wasm
