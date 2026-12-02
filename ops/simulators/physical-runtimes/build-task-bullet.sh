#!/bin/sh
# Local, free build. Does not publish files or open a network service.
set -eu
WH_BUILD_ROOT=${1:-/private/tmp/wh-task-bullet-release}
WH_EMSDK_ROOT=${WH_TASK_EMSDK:-/private/tmp/wh-task-bullet-emsdk}
WH_RECIPE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/bullet-task-build" && pwd)
WH_BULLET_COMMIT=d3afe76132fc76b0f9b2359cbaef47a3766e7fbb
WH_SOURCE_DIR="$WH_BUILD_ROOT/source"
WH_ARTIFACT_DIR="$WH_BUILD_ROOT/build"
if [ ! -f "$WH_EMSDK_ROOT/emsdk_env.sh" ]; then
  echo 'Install/activate Emscripten 7.0.1 in WH_TASK_EMSDK before building.' >&2
  exit 1
fi
if [ ! -d "$WH_SOURCE_DIR/.git" ]; then
  mkdir -p "$WH_BUILD_ROOT"
  git clone --no-checkout --filter=blob:none --sparse https://github.com/bulletphysics/bullet3.git "$WH_SOURCE_DIR"
  git -C "$WH_SOURCE_DIR" checkout "$WH_BULLET_COMMIT"
  git -C "$WH_SOURCE_DIR" sparse-checkout set src
fi
if [ "$(git -C "$WH_SOURCE_DIR" rev-parse HEAD)" != "$WH_BULLET_COMMIT" ]; then
  echo 'The Bullet source commit differs from the reviewed build.' >&2
  exit 1
fi
if git -C "$WH_SOURCE_DIR" apply --check "$WH_RECIPE_DIR/source-armature.patch"; then
  git -C "$WH_SOURCE_DIR" apply "$WH_RECIPE_DIR/source-armature.patch"
else
  git -C "$WH_SOURCE_DIR" apply --reverse --check "$WH_RECIPE_DIR/source-armature.patch"
fi
# No shell startup file is edited. SDK environment changes apply to this process.
. "$WH_EMSDK_ROOT/emsdk_env.sh"
WH_COMPILER_VERSION=$("$WH_EMSDK_ROOT/upstream/emscripten/emcc" --version | head -n 1)
case "$WH_COMPILER_VERSION" in *7.0.1*) ;; *) echo "Use the reviewed Emscripten 7.0.1 toolchain." >&2; exit 1 ;; esac
WH_CMAKE=${WH_TASK_CMAKE:-/private/tmp/wh-task-pybullet/bin/cmake}
WH_PYTHON="$WH_EMSDK_ROOT/python/3.13.3_64bit/bin/python3"
"$WH_EMSDK_ROOT/upstream/emscripten/emcmake" "$WH_CMAKE" \
  -S "$WH_RECIPE_DIR" -B "$WH_ARTIFACT_DIR" \
  -DBULLET_PHYSICS_SOURCE_DIR="$WH_SOURCE_DIR" \
  -DPython3_EXECUTABLE="$WH_PYTHON" -DCLOSURE=OFF -DINSTALL_LIBS=OFF
"$WH_CMAKE" --build "$WH_ARTIFACT_DIR" --target ammo-wasm --parallel 4
shasum -a 256 "$WH_ARTIFACT_DIR/ammo.wasm.js" "$WH_ARTIFACT_DIR/ammo.wasm.wasm"
echo "Built locally in $WH_ARTIFACT_DIR; run native regression tests before copying any artifact."
