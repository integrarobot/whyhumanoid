# Enforced browser policy

Updated: 2026-12-30. `csp-policy.json` records the Cloudflare response policy. It contains public policy values only. This directory is excluded from GitHub Pages.

The general response-header rule covers whyhumanoid.com and www.whyhumanoid.com. The next rule matches the same hosts and `/simulators/` only, replacing CSP with the same policy plus `unsafe-eval`. Emscripten needs that exception for the MuJoCo experiments. Do not broaden it globally. The two existing discovery MIME-type rules precede these rules and are preserved.

The market rule follows those rules and replaces the same header on `/companies/<slug>/`, `/companies/<slug>/index.html`, `/investment/` and `/investment/index.html`. It adds five specific TradingView script URLs and their matching frame paths. The market pages use those widgets for charts, quotes, fundamentals, company profiles and news. After a policy change, open a listed company and verify that its chart plots candles and that its quote displays the same symbol. Select that company in the investment comparator to verify its quote there too. Check the company directory at `/companies/` and confirm it receives the general policy.

The NEO response-header rule was activated on 2026-12-30 for exactly `/neo/` and `/neo/index.html` on those hosts. It replaces the general CSP in last position, adding only `https://www.youtube-nocookie.com/embed/` to frame-src. Keep every other directive aligned with the general rule. No player or external thumbnail loads before a click. The iframe sends the site origin for YouTube player identification. All other paths, including the JSON, RSS, robot and company pages, retain their prior policies. Verify the header on both URLs after release. To revert, use outbound player links on the article and disable this single rule after review.

`node tools/check-csp.mjs` checks tracked, published HTML against approved inline hashes, handlers and external script origins. It parses HTML, including template contents and entity-decoded attributes. Non-executable JSON data can change without approval or frozen catalogue counts. New executable inline code fails until its policy change is reviewed. `node --test tools/test-csp.mjs` exercises both compatible changes and rejected weakenings. The existing CI command `node tools/verify-pages.mjs` runs both after installing the site tooling; no workflow change is needed. parse5 is declared at the exact version already in the jsdom dependency tree; no installed dependency version changes.

The check does not update Cloudflare, prove the live headers match, or inspect dynamically constructed script source. Production browser verification is still required. A policy edit in Git alone is not a deployment receipt.

For a script change, prefer a same-origin external module so the inline hash stays stable. If inline code is necessary:

1. Review the code and its exact hash with `cspHash` from the checker. Never add hashes automatically to make CI pass.
2. Before publishing changed code, add the new reviewed hash alongside the old one in the native Cloudflare rules. Keep both versions working during rollout. Update the source contract to those exact rules.
3. Run the checker, its rejection tests and the affected product/browser tests, then publish through the normal PR flow.
4. Verify the enforced headers and browser console in production, including actual MuJoCo runs and the GLB viewer for simulator changes. Check the app, Components and responsive navigation for shared changes.
5. Remove obsolete hashes only after cached clients have been accounted for and the current code has been verified. Re-run checks and record the final policy/production evidence.

`X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, the listed Permissions-Policy, HSTS for one month and nosniff are active. HSTS includeSubDomains and preload were not enabled. The CSP keeps the existing style compatibility allowance; it does not establish that the application is free of XSS.

The public `/.well-known/security.txt` points researchers to the existing HTTPS Contact form, without publishing an email address or claiming a bounty or response deadline. Its expiry is 2027-06-01T00:00:00Z; review and renew it before that date. Format: RFC9116, including Contact, Expires, Canonical and Preferred-Languages.
