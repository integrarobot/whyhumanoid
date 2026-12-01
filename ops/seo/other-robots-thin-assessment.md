# Other Robots: thin legacy pages (assessment, 1 Dec 2026)

Operational note. Word counts and identity checks were taken read-only on `main` at 76bd5094; the template and
meta description counts were rechecked on 1 Dec 2026 after the News headlines (5af52022) and Benchmarks results
(PR 373) merged. Since 76bd5094 the `/other-robots/` pages changed only by the `BreadcrumbList` JSON-LD added in
`<head>`, outside the counted text. Nothing in this note changes a page, the atlas or the master.

**The thin-profile issue is not fixed. No enrichment is published.** This note records the measurement, the causes
and a proposed plan; the pilot below is not implemented.

## Method

Every `other-robots/**/index.html`. Words are tokens containing a letter or digit in the text of `<main>`, excluding
the breadcrumb, scripts and styles; header, category navigation and footer are outside `<main>`. Redirect and noindex
pages are counted apart.

Codex's audit baseline (550 pages under 80 words, median 42) **included** the breadcrumb. This count (554 under 80)
**excludes** it, so the two figures differ by method, not by a change in the pages.

## Counts

| Group | Pages | Under 80 words | Median | Range |
|---|---|---|---|---|
| Legacy entry pages `/other-robots/<slug>/` | 555 | 554 | 33 | 31 to 81 |
| Atlas pages (models, families, cases, providers, workflows, archive) | 79 | 0 | 315 | 200 to 7,686 |
| Landing `/other-robots/` | 1 | 0 | 3,752 | |
| Indexable total | 635 | 554 | 34 | |
| Redirects (moves of 27 Nov 2026) | 9 | not indexable | | |

Legacy distribution: 30 to 39 words, 483 pages; 40 to 49, 58; 50 to 59, 5; 60 to 79, 8; 80 or more, 1
(`/other-robots/hello-robot/`, 81).

## Main cause: near-duplication, not length

- 469 of the 555 entries are Robotheca listings whose whole description is a template: "Open-source robot listed on
  Robotheca. Type: <type>. Level: <level>." There are 22 type and level combinations; the largest groups are
  Wheeled/Intermediate (49 identical descriptions) and Other/Advanced (37). A handful add a recorded cost. Their
  problem is that many pages say the same thing, not their word count.
- The fuller legacy pages are the six that show a "Researched models" sentence (71 to 81 words) and entries with long
  recorded descriptions.

## Repeated names in meta descriptions

`otherRobotPage` in `tools/build-pages.mjs` writes `<label>: <description>`, and many recorded descriptions already
start with the label, so the name appears twice (for example "Aethon: Aethon: autonomous mobile robots ..."). The
assessment reported 33 such descriptions. A recount on the current build gives 24 with the exact
"Name: Name:" pattern and 52 where the description starts with the same name followed by any non-alphanumeric
character; the figure depends on the matching rule, the cause is the same. Cosmetic; a separate generator fix.

## Identity findings

Atlas `data/other-robots/atlas.json`: 64 models, 23 cases, 20 providers, 47 links, 7 families, 4 scenarios. Only exact
identity was counted (a reviewed `canonical_catalogue_url` or `legacy_name`, or exact normalised name equality);
website host, maker name and description mentions only listed candidates.

- Same robot model or version: **0**. No atlas model has `canonical_catalogue_url` set and no legacy name equals an
  atlas model name. The atlas covers commercial specialised robots; the legacy list is mostly makers and DIY or
  educational projects.
- Reviewed maker-level links: **6 legacy pages, 7 models**, through `legacy_name` and the reviewed `related_page`
  links OR-L-017 to OR-L-022 ("Legacy company-level Other Robots entry for the manufacturer"):
  `/other-robots/hello-robot/` (Stretch 3, Stretch 4), `/robotnik/` (RB-KAIROS+), `/franka/` (Franka Research 3),
  `/aethon/` (T3), `/bear/` (Servi Plus), `/keybotic/` (Keyper). These are maker entries, never the model's page.
- `/other-robots/pib/` duplicates `/humanoids/pib-pib-65/`: same name and the same address, https://pib.rocks/. Not
  linked today.
- Ambiguous, not counted: `/bear/` with Servi and Servi Mini (same maker, no reviewed link); `/agibot-x1-lingxi-x1/`
  with Humanoids "Agibot X1" (generation not established); `/openarm/` with "Enactic OpenArm 2.0 (arms)" (no version
  in the legacy name); `/mabel/` with Humanoids "Mabel" (different URLs); `/co-bot/` with "Cobot Proxie" (the entry is
  the maker).
- Data gap: OR-M-HELLO-STRETCH-4 has `legacy_name` "Hello robot" but no `related_page` link to
  `/other-robots/hello-robot/` (Stretch 3 has OR-L-018).

## Proposed plan (not implemented)

### Tier A pilot: 6 maker pages, generator only, data already published

Pages: hello-robot, robotnik, franka, aethon, bear and keybotic.

- Add and export `renderLegacyRelated(m, legacyPath)` in `tools/other-robots-view.mjs`. It selects only models whose
  reviewed `LEGACY NAME` resolves to that legacy page, never by host, maker or description; for each it summarises
  fields already in the atlas (version, families, tasks, architecture, availability as the sources state it, control
  mode, website, counts of exact cases and providers, limitations and sources), shows unknown values as unknown, and
  links to the model's own page as the single identity. It returns nothing for every other legacy page.
- In `tools/build-pages.mjs`, `orEntryHtml()` replaces today's one-sentence "Researched models" paragraph with that
  block. URLs, canonicals, titles, descriptions, sitemap and `tools/permalinks.json` stay as they are; the diff is
  limited to the six pages.
- Tests in `tools/test-other-robots.mjs` with the synthetic fixtures: every rendered value equals its atlas field;
  no free text beyond an explicit template allowlist; unknown stays unknown; scope (no model without `LEGACY NAME`, no
  second identity for a model with a canonical page elsewhere); every reviewed `related_page` link has a matching
  `legacy_name`; `build-pages --check` green with unchanged page and sitemap counts; `verify-other-robots.mjs` covers
  the six pages.

Expected effect: about 130 to 250 sourced words across the six pages. It does not change the other 549.

### Tier B: the Pib alias, after a reviewed master change

Codex, after review and with Javier's decision, removes the Pib row from the legacy Other Robots tab of the master.
Then `tools/other-robots-moves.json` gets the move to `/humanoids/pib-pib-65/` and the preview is re-exported and
rebuilt; the old address keeps answering as a redirect. Until that write exists, nothing is linked or redirected by
hand.

### Upstream rows (reviewed master writes, no new research)

- `legacy_name` "Bear" for OR-M-BEAR-SERVI and OR-M-BEAR-SERVI-MINI, if Codex confirms.
- A `related_page` link from OR-M-HELLO-STRETCH-4 to `/other-robots/hello-robot/`.
- `related_page` links from OR-P-HELLO-ROBOT and OR-P-ROBOTNIK to their legacy pages (exact name and host today, no
  reviewed row).
- A review of the five ambiguous candidates above.

### Research cohort: 10 general entries

Entries whose record names a commercial robot that fits an existing atlas family and task. Each would become an atlas
model after research and review, and the legacy page its canonical page only if the entry is that exact model:
`/other-robots/matic/`, `/robust/`, `/cavalla/`, `/ati-motors/`, `/piaggio/`, `/serve/`, `/hiopos/`,
`/ultra-robotics/`, `/roboligent/` and `/ascento/`.

The 469 Robotheca listings are not a research cohort: they are DIY and educational projects outside the atlas
families. Whether they stay, are consolidated or gain structured fields is Javier's editorial decision; no bulk
noindex, deletion or filler.

## Not claimed

The 554 thin pages remain. Tier A would add sourced content to 6 pages, Tier B would resolve 1 duplicate identity
once the master is changed, and the cohort could cover at most 10 more after review. About 537 pages stay as they are
pending Javier's decision. No content is guessed.
