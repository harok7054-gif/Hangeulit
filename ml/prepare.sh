#!/bin/sh
set -eu
cd "$(dirname "$0")"
for module in gen varied diverse; do
    g++ -shared -fPIC -fopenmp -O3 -ffast-math -o "$module.so" "$module.cpp"
done
g++ -shared -fPIC -fopenmp -O3 -ffast-math -DCOMPACT_INK -o compact_gen.so diverse.cpp
