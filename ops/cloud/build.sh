#!/usr/bin/env bash
set -euo pipefail
[[ $(node -p 'process.versions.node') == 22.24.0 ]]
[[ $(esbuild --version) == 0.27.7 ]]
[[ $(wrangler --version 2>/dev/null | tail -1) == 4.168.0 ]]
case "$1" in
 test) file=worker.staging.js; size=7271086; hash=0efab1e8d6de4e63c377dff0f1cf584d82a5ca3a323aa0ac92c3aaf97563deb7; opts=(--staging);;
 production) file=worker.dashboard.js; size=7872913; hash=d6aaab00b981922577e3f83b17bc69801491ef08e7da6df1b9a7f9e413b9d426; opts=();;
 *) exit 2;;
esac
cd server
node scripts/build-dashboard.mjs "$(command -v esbuild)" "${opts[@]}"
echo "$hash  dist/$file" | sha256sum -c -
[[ $(stat -c%s "dist/$file") == "$size" ]]
out=$(mktemp -d)
HOME="$out" wrangler deploy --config deploy/prebuilt.toml --env "$1" --keep-vars --dry-run --outdir "$out/send" >"$out/log" 2>&1
cmp "dist/$file" "$out/send/$file"
echo "DRY_ONLY $1 $size $hash"
