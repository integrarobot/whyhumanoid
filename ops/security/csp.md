# Content-Security-Policy of whyhumanoid.com

Operational note. Cloudflare sends these headers for `whyhumanoid.com` and `www.whyhumanoid.com` (response header
rules, enforced since 1 Dec 2026, after a report-only period). Their source is `ops/security/csp-policy.json`; the two
texts below are rendered from it by `node tools/check-csp.mjs --print`, and CI fails if they differ from that file.

Also sent at the edge (not part of this file): `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a
`Permissions-Policy` that disables camera, microphone, geolocation, payment and USB, `X-Content-Type-Options: nosniff`
and `Strict-Transport-Security: max-age=2592000` (no `includeSubDomains`, no `preload`). The app at `/app/` also carries
its own `<meta>` policy (`tools/build-app.mjs`).

### General policy

```text
default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-hashes' https://static.cloudflareinsights.com 'sha256-ecJK/Jy9o4fv+dgiWohGUg24WeKms2d5Pz8PqK5hRzs=' 'sha256-ZHH+G8W92hGxz4YlB5IJ1T5BsOmODAnFhrGZGVB//N8=' 'sha256-PoTMBUTHOFSWl/Lz6ymXC1J8SgRjuiEpClkuZ/19bIw=' 'sha256-27NYseilzXoTJI4D+GZtl1KP6FF5MvkvFuBYSw+OqSw=' 'sha256-wkRjIiPkyvl4wb3V+5y7dnF0Ets4MnAkxSKFJPU1+Zg=' 'sha256-GZIcz60Uwd6wT3vaYke/atSr53TehbYAPepOa3d03Vw='; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://whyhumanoid-premium.javier-198.workers.dev https://cloudflareinsights.com https://*.cloudflareinsights.com https://codepawl-open-robots-glb-viewer.static.hf.space; worker-src 'self' blob:; frame-src https://codepawl-open-robots-glb-viewer.static.hf.space; upgrade-insecure-requests
```

### Simulators policy

```text
default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' 'unsafe-hashes' https://static.cloudflareinsights.com 'sha256-ecJK/Jy9o4fv+dgiWohGUg24WeKms2d5Pz8PqK5hRzs=' 'sha256-ZHH+G8W92hGxz4YlB5IJ1T5BsOmODAnFhrGZGVB//N8=' 'sha256-PoTMBUTHOFSWl/Lz6ymXC1J8SgRjuiEpClkuZ/19bIw=' 'sha256-27NYseilzXoTJI4D+GZtl1KP6FF5MvkvFuBYSw+OqSw=' 'sha256-wkRjIiPkyvl4wb3V+5y7dnF0Ets4MnAkxSKFJPU1+Zg=' 'sha256-GZIcz60Uwd6wT3vaYke/atSr53TehbYAPepOa3d03Vw='; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://whyhumanoid-premium.javier-198.workers.dev https://cloudflareinsights.com https://*.cloudflareinsights.com https://codepawl-open-robots-glb-viewer.static.hf.space; worker-src 'self' blob:; frame-src https://codepawl-open-robots-glb-viewer.static.hf.space; upgrade-insecure-requests
```

The simulators rule matches `starts_with(http.request.uri.path, "/simulators/")` and is evaluated last; it only adds
`'unsafe-eval'` (Emscripten builds of the MuJoCo experiments). `'unsafe-eval'` is never in the general policy.

## What CI checks (`node tools/check-csp.mjs`)

- Every published page (what GitHub Pages serves, Jekyll exclusions left out): each inline executable `<script>` and
  each inline event handler (`on…="…"`) must hash to an approved entry; JSON and JSON-LD blocks are data and are not
  checked. External script hosts must be in `script_hosts`, iframe hosts in `frame_hosts`. `javascript:` URLs fail.
- The policy file: well-formed hashes with purpose and source, handler hashes that match their value, script and frame
  hosts present in their directives, overrides limited to one section and to `'unsafe-eval'`.
- The two texts above equal the rendered policy.
- An approved hash that no page uses is reported as a warning, to be removed in the next policy update.

## Changing an inline script or handler

1. Prefer moving the code to a file under `/assets/` (covered by `'self'`, no policy change).
2. If it must stay inline, change the generator (never the HTML), rebuild, and run `node tools/check-csp.mjs`: it fails
   with the new hash. `node tools/check-csp.mjs --hashes` lists the hashes found.
3. Add the new hash to `ops/security/csp-policy.json` with its purpose and source; keep the old one while pages that
   use it are still served. Run `node tools/check-csp.mjs --print` and update the two texts above.
4. In the same PR, ask Codex to update the native Cloudflare rules with the new texts. For a new directive or host, use
   the report-only rule first and check the browser reports.
5. Merge after CI; Codex applies the edge rule before or together with the Pages publication, then verifies the pages
   in a real browser. Old hashes are removed in a later update.
