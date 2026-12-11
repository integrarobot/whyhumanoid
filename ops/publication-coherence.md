# Public release coherence

Updated: 2026-12-02.

Every publication uses one pinned set of public inputs. `tools/publication.mjs` owns catalogue counts, the release identity and introduction totals. `data/public/release.json` records their hashes and meanings. Home counters, category navigation and the introduction chart in the interactive catalogue read this release. The generated evolution snapshot must match the same inputs. A release can contain source snapshots of different ages: those dates remain explicit and are never relabelled as a new source review.

Humanoids counts identified robot models; uncertain identities and software are listed separately. Deployment cases, evidence records, dated cases and undated cases are different quantities. Current status and the final historical column use the same latest-dated-source policy in `server/src/public/status.js`; the historical series can move back to an earlier stage when a later source reports it. Year/month precision and overlapping date periods retain the existing explicit tie rule. Undated cases are excluded from dated-status filters and have a separate filter.

`server/src/public/text.js` contains reviewed wording for source caveats and editorial placeholders. It is shared by the public export, public API reads and the public import projection. Subscription-only source records retain their fields and values. The one-time `node tools/prepare-public-text.mjs` migration applies these same rewrites to already-public deployment and integrator inputs; it never reads the master or private records. Rebuild the Integrators atlas after that migration. New editorial wording fails review rather than receiving an automatic substantive rewrite.

Each deployment case exposes its evidence records in expandable HTML, readable without JavaScript. No evidence record or original identifier is deleted; their original identifiers remain available in the existing public dataset. Public HTML drill-downs use public fields only. Status and source attribution are separate: “Reported by the customer or operator” does not assert operation.

Before publishing:

1. Run the existing relevant snapshot exporters, then `node tools/export-evolution.mjs`.
2. Run `node tools/publication.mjs`, then `node tools/build-site.mjs`, `node tools/build-pages.mjs` and, when changed, `node tools/build-app.mjs`.
3. Run `node tools/publication.mjs --check`, `node tools/check-public-text.mjs`, `node tools/check-public.mjs` and the normal build checks.
4. Run `node --test tools/test-publication.mjs tools/test-coherence.mjs tools/test-evolution.mjs`, the affected server tests and normal site/browser checks. The metric test deliberately corrupts a repeated counter and must reject it.
5. Publish through a PR with green CI. Server changes require the normal TEST then production Worker procedure. Verify the release identity, source wording, counts, filters, expansions and public/premium boundary in production.

The text guard rejects editorial instructions, internal placeholders, obsolete metric labels and known Spanish interface fragments. It deliberately permits genuine manufacturer specification sheets, names in source material and safety advice. It is a regression guard, not a proof of language or source correctness.

The two home interfaces live in same-origin external scripts (`assets/home-catalogue.js`, `assets/database-browser.js`). Builds version their URLs by content hash. No new inline CSP hash or weaker policy is needed.

Research and Benchmarks chart counts name their populations explicitly. Research counts report editions in the library separately from findings across topics, annual-shipment findings and deduplicated original estimates plotted. Benchmarks counts the full catalogue separately from dated benchmarks plotted and entries without a checked date. The carousel and section use the same chart model; replay readouts keep their plotted unit. Never describe a fraction of estimates over findings as a fraction of reports.
