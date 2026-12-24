#!/usr/bin/env bash
# Rebuilds one Worker bundle and checks that Wrangler would send exactly the reviewed bytes. Uploads nothing.
# Usage, from the repository root, after `npm ci --ignore-scripts` in ops/cloud/tool: bash ops/cloud/build.sh test|production
set -euo pipefail
case "${1:-}" in test) opts=(--staging);; production) opts=();; *) echo "usage: build.sh test|production" >&2; exit 2;; esac
root=$(pwd)
export PATH="$root/ops/cloud/tool/node_modules/.bin:$PATH" WRANGLER_SEND_METRICS=false
[[ $(node -p 'process.versions.node') == 22.24.0 ]] || { echo "Node 22.24.0 is required" >&2; exit 1; }
[[ $(esbuild --version) == 0.27.7 ]]
[[ $(wrangler --version 2>/dev/null | tail -1) == 4.168.0 ]]
read -r file size hash < <(node -p "const b=require('$root/ops/cloud/inventory.json')['$1'].bundle; [b.file,b.bytes,b.sha256].join(' ')")
cd server
node scripts/build-dashboard.mjs "$(command -v esbuild)" "${opts[@]}"
echo "$hash  dist/$file" | sha256sum -c -
[[ $(stat -c%s "dist/$file") == "$size" ]]
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
# No credential may be in reach of a dry run.
env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID HOME="$out" wrangler deploy --config deploy/prebuilt.toml --env "$1" --keep-vars --dry-run --outdir "$out/send" >"$out/log" 2>&1 \
  || { echo "Wrangler dry run failed" >&2; exit 1; }
cmp "dist/$file" "$out/send/$file"
echo "DRY_ONLY $1 $size $hash"
