# Home simplification

Javier requested this change on 14 December 2026. Preserve the brand, services,
newsletter signup, catalogue navigation, deployment analysis, method and footer.

The home selector shows ten stable public IDs in the requested order: Optimus
(86), Atlas (16), Digit (6), NEO (1), Unitree G1 (138), Apollo (7), Figure (30),
AgiBot A3 (144), Neura 4NE1 (58), Calvin (97). The selected record retains its
actual model and generation. Search, filters and sort operate on these ten;
country, introduction and platform charts describe the entire identified
catalogue. Existing robot hash links still open their exact record.

The Components evolution slide, review summary and automatically loaded table
are removed from home. Components stays complete in its category. Category links
and counts remain in the navigation, index and footer. Old home component-table
hashes redirect to the category. Other legacy table hashes remain compatible;
the ordinary home loads no category table underneath the index.

The category index and its description use two columns, stacked on small screens.
The platform chart counts every identified model once, including unknowns.
All category counters share data/public/release.json. Evolution and deployment
charts retain their evidence dates and labelled coverage.

Non-catalogue figures live in tools/home-metrics.json. The public visits endpoint
returned 8,110 visits over 30 days through 13 December, checked on 14 December.
Both displayed visit dates update with the numbers. Javier confirmed that 44
means newsletter subscribers, not paying subscribers. Three completed reports
are retained as an owner-supplied snapshot first recorded on 1 December, with
that date visible. A live delivery count was unavailable; this is not newly
verified delivery evidence.

Validation: verified build and parity, site verification, canonical metrics,
evolution freshness, coherence, frame and CSP tests and public guards. The
read-only verify-home-layout.mjs checks five widths, all ten records and images,
the complete category, columns, overflow, metrics and retained sections.
Deployment requires exact-head CI, PR merge, Pages success and public acceptance
checks. Local checks and screenshots alone do not establish publication.
