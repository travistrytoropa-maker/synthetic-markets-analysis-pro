#!/bin/sh

rm -rf dist
mkdir -p dist

cp index.html dist/
cp style.css dist/
cp -r js dist/

echo "Synthetic Markets Analysis PRO build complete."
echo "Files published:"
find dist -maxdepth 2 -type f