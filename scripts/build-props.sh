#!/usr/bin/env bash
# Rebuild the desk props in public/models from the Sketchfab sources in assets-src. The phone's
# source is not committed: download it from the link in assets-src/phone/license.txt.
# Geometry is meshopt-compressed, so the loader needs its decoder (see src/contact/contactCorner.ts).
set -e
opt() {
  npx -y @gltf-transform/cli@4 optimize "assets-src/$1/scene.gltf" "public/models/$1.glb" \
    --texture-compress webp --texture-size 1024 --compress meshopt "${@:2}"
}
# 182k triangles as downloaded.
opt phone --simplify-ratio 0.25 --simplify-error 0.0005
opt pen --simplify false
opt mug --simplify false
