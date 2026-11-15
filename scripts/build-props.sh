#!/usr/bin/env bash
# Rebuild the desk props in public/models from the Sketchfab sources in assets-src. The phone's
# source is not committed: download it from the link in assets-src/phone/license.txt.
# Geometry is meshopt-compressed, so the loader needs its decoder (see src/contact/contactCorner.ts).
set -e
opt() {
  npx -y @gltf-transform/cli@4 optimize "assets-src/$1/scene.gltf" "public/models/$1.glb" \
    --texture-compress webp --compress meshopt --texture-size 1024 "${@:2}"
}
# 182k triangles as downloaded.
opt phone --simplify-ratio 0.25 --simplify-error 0.0005
opt pen --simplify false
opt mug --simplify false
# 85k triangles and 33 MB of maps as downloaded. Its source is not committed either.
opt lamp --texture-size 512 --simplify-ratio 0.3 --simplify-error 0.001
# 51 MB of maps as downloaded. Its source is not committed either.
opt radio --texture-size 512 --simplify false
# The floppy's materials are the old specular kind, which three.js no longer reads: convert first.
npx -y @gltf-transform/cli@4 metalrough assets-src/floppy/scene.gltf assets-src/floppy/metalrough.glb
npx -y @gltf-transform/cli@4 optimize assets-src/floppy/metalrough.glb public/models/floppy.glb \
  --texture-compress webp --texture-size 1024 --compress meshopt --simplify false
rm assets-src/floppy/metalrough.glb
