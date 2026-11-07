#!/usr/bin/env sh
# Rebuild public/models/crt.glb from the Sketchfab source in assets-src/crt.
# Keeps meshes separate (the screen must stay its own mesh) and only compresses textures.
set -e
npx -y @gltf-transform/cli@4 optimize assets-src/crt/scene.gltf public/models/crt.glb \
  --texture-compress webp --texture-size 1024 \
  --compress false --join false --flatten false --instance false --simplify false
