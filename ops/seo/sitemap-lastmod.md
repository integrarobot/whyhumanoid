# Sitemap `lastmod` policy

Since 1 Dec 2026. Code: `sitemapLastmods()` in `tools/structured-data.mjs`, used by `sitemap()` in
`tools/build-pages.mjs`. Test: `tools/test-seo-metadata.mjs` (CI).

## Rule

Google uses `<lastmod>` only when it is consistently and verifiably accurate, and it should reflect the last
significant change to the page's main content, not template, navigation or build changes
(https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

Until 1 Dec 2026 every URL carried the catalogue snapshot date, so every export claimed that all pages had changed.
Now a page gets `<lastmod>` only when both hold:

1. the repository records a date that is the date of that page's main content, in reviewed data or in the generator,
   reproducible from a fresh clone (no git history, no build clock, no local state);
2. the page itself states that date to readers.

Every other page has no `<lastmod>`. Omitting it is allowed and is better than a date that is not true.

Dates that are **not** a page's last substantial change, and are never used: the catalogue or atlas snapshot and
export dates, build or import times, source-check and "reviewed" dates of individual records, the original Spanish
publication date of a newsletter edition, the English translation date and the translation review date.

## Per page type

| Page type | URLs (1 Dec 2026) | `lastmod` | Source and reasoning |
|---|---|---|---|
| Wiki article `/wiki/<slug>/` | 28 | yes | `reviewedOn` in `knowledge/wiki/articles.json`, shown as "Content checked <date>". The article is the reviewed text: a content change needs a new technical review and a new hash in `tools/test-wiki.mjs` (AGENTS.md, Wiki), so the review date moves with the content. |
| Wiki main page `/wiki/` | 1 | yes | The latest `reviewedOn` of the articles it lists, which the page states as "Content checked <date>". |
| Terms of use `/terms/` | 1 | yes | `TERMS_UPDATED` in `tools/structured-data.mjs`, printed as "Last updated: <date>". The test pins the SHA-256 of the terms text, so changing the terms fails CI until the date and the hash are updated together. |
| Wiki category pages | 6 | no | They state no content date; their lists can change without any member's review date changing. |
| Home, categories, the companies index, robots, companies, cases, components, other robots, software, simulators, datasets, benchmarks and results, investment, reports, safety | 1,783 | no | Built from catalogue and atlas snapshots. A snapshot date says when data was exported, not that this page changed; per-record source-check dates describe sources, not the page. No per-page content-change date exists in the repository. |
| Blog posts `/blog/<id>/` | 121 | no | The page shows the original Spanish publication date and the English translation date. Neither is the English page's last substantial change: translations and presentation are revised without a recorded date (the reviewed News headlines of 1 Dec 2026 changed every News page after its translation date). |
| News items `/news/<id>/<n>/` | 787 | no | Same reason as Blog posts; roundup items show the roundup date, which is its publication date, not a modification date. |
| Blog and News lists and year archives | 6 | no | Lists change whenever an item is added; no recorded date. |
| Static pages (About, Contact, Subscribe, Agents, Method, Privacy, Evidence, Agents demo) | 8 | no | No stated content date. |

Totals on 1 Dec 2026: 2,741 URLs, 30 with `<lastmod>` (28 wiki articles, `/wiki/`, `/terms/`) and 2,711 without.

## Adding a date to another page type

Only with a field that records when that page's main content changed and that the page displays. Add it to
`sitemapLastmods()`, show it on the page, extend the expected set in `tools/test-seo-metadata.mjs` and add a row
above. Never derive it from a snapshot, a build, git history or a review of sources.

## What the test checks

- The sitemap is exactly `sitemapUrls()`; every URL is a built, indexable page with a matching canonical, and no
  indexable page is left out.
- Against the baseline `tools/fixtures/seo/sitemap-paths-2026-12-01.txt` (the 2,695 URLs published before this
  change), a URL may leave the sitemap only while its address still answers with a redirect, a retired page or a
  noindex page. New pages are allowed.
- `<lastmod>` appears exactly on the pages of this policy, each a valid W3C date (`YYYY-MM-DD`) equal to its source
  and to the date the page states; no other page carries the snapshot date.
