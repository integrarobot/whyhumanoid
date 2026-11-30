# Why Humanoid? Wiki: actuator concepts

Status: ready for implementation planning and source review, not deployed.
Requested and clarified by Javier on 2026-11-30, Europe/Madrid.
Implementation owner: Claude. Coordination and independent acceptance: Codex.

## Confirmed outcome

Add a public robotics concept encyclopedia at `https://whyhumanoid.com/wiki/`, with an initial focus on humanoid robot actuation. Javier chose **Wikipedia article structure integrated into the current website**. His subsequent visual correction on **2026-11-30** requires **a black background and all styles consistent with the current Why Humanoid? website**. This later instruction governs visual design. Use the existing static publishing system, with Claude retaining implementation and publication ownership.

The pages must read as encyclopedia articles: concise definition and lead, a table of contents, a factual infobox, headed explanatory sections, contextual concept links, numbered references, related articles and categories. Apply Why Humanoid?'s native design to every part of that structure. Reuse the approved logo, shared header/footer and existing HTML/CSS conventions. An original renderer can implement the reading arrangement within the current static site.

## Visual correction from Javier, 2026-11-30

`assets/pages.css` on the implementation branch is the visual source of truth. The wiki uses `--ink-0: #0B0C0E` as its page background; `--bone: #EAE6DD` and the existing muted variants for text; `--amber: #F0A23B` and `--amber-hi: #FFBA5E` for the site's link, emphasis, hover and focus roles; and the native ink surfaces and text-derived border variables for panels and separators.

Use Instrument Sans for body, lead, tables and controls, Instrument Serif for the native display/panel/card title roles, and JetBrains Mono for section headings, navigation, labels and captions. Preserve the shared 1,380 px outer frame and `clamp(16px, 4vw, 40px)` gutter. Reuse the current type scale: display `clamp(40px, 5.6vw, 72px)`, intro `clamp(17px, 1.6vw, 21px)`, body 16 px, section headings 13 px, labels 12 px and controls 15 px, together with the site's existing line heights, weights and mobile overrides.

The contents, infobox, search, buttons, categories, source lists, inline references and schematics all follow those native roles. Wikipedia informs article organization; the current Why Humanoid? website governs palette, typography, component treatment and spacing. [Architecture](architecture.md#visual-correction-from-javier-2026-11-30) records the concrete token mapping.

All product copy is in English. The initial coverage is actuation, not an assertion of complete robotics coverage. Every page is free to read without an account or JavaScript.

## Source and editorial contract

Javier supplied Cern Basher's *The Muscles of the Machine: Humanoid Robot Actuators*:
<https://x.com/CernBasher/status/2126545405399679111>.

The direct X reader returned 403. An extensive indexed version of an unofficial article mirror was available through web search, but the mirror could not be opened directly. Treat this as topic selection and secondary context. Do not claim an authenticated or exact version match. Original prose, protected article images and screenshots are not part of the public package.

The packet contains independently written English conceptual articles, checked against primary technical sources. Each reference has its own organization, title, URL and access date. Manufacturer performance or superiority claims remain attributed and qualified. Do not transfer vendor claims to all humanoids. Historical Tesla material does not identify its 2026 actuator architecture or suppliers.

Initial article identities:

1. `/wiki/actuator/`
2. `/wiki/rotary-actuator/`
3. `/wiki/linear-actuator/`
4. `/wiki/mechanical-transmission/`
5. `/wiki/gear-ratio/`
6. `/wiki/strain-wave-gearing/`
7. `/wiki/planetary-gearbox/`
8. `/wiki/planetary-roller-screw/`
9. `/wiki/cycloidal-drive/`
10. `/wiki/backdrivability/`

Backlash and inverted roller screws are substantive sections in the initial release. Create further standalone pages only when their content and references support them. No placeholder articles or links to nonexistent pages.

A reduction trades speed for torque, with efficiency losses; it does not create power. Screw force does not equal a robot's payload. Backlash, compliance and hysteresis are distinct. Backdrivability alone does not establish safe contact. Never infer a supplier or a robot bill of materials from a generic mechanism discussion.

## Implementation in the existing repository

Repository: `integrarobot/whyhumanoid`. The inspected main head was `1510e62450a7a3be99a0e2aaaad46b5503d8e503`; refresh before implementation and preserve concurrent releases. Read the current repository instructions and source, rather than copying older local snapshots.

Extend the canonical page generator and its existing sitemap/build checks, or add a focused wiki renderer invoked by that generator. A source directory such as `knowledge/wiki/` must be excluded from Pages when it contains operational metadata. Publish only the intentional public article representation and any safe search index. Keep schema validation separate from rendering. Escape text, use allowlisted URL protocols and reject duplicate slugs/section IDs, missing citations and broken concept references.

The attached local preview is a review artifact. It is not an implementation in the website repository and has not passed the site's CI or production acceptance. Reuse the checked article content and reading structure, then adapt to the actual shared brand, footer, build, canonical URL and sitemap contracts. Generated pages must remain deterministic and covered by `--check`.

Discoverability belongs in this task: link Wiki from the site's secondary navigation and link the wiki back to the catalogue. Preserve the existing ten category order. Add the public concept URLs to the canonical sitemap and `llms.txt`. A useful Markdown article representation is appropriate if it can share the same validated content without duplicating facts. Do not claim API/MCP wiki support unless implemented and independently tested. General concepts must not expose premium catalogue specifications.

## Reading and interaction

At desktop width, use a persistent contents rail to the left of the article and an infobox floated or aligned to the right of the opening text. At mobile widths, put the contents in a usable native disclosure and stack the infobox. Headings, long technical terms, equations, source URLs and reference lists must not cause horizontal page overflow.

Provide a browsable index with all ten pages and relevant categories. Search, if shown, must filter or find the actual article titles and summaries, have a visible label and clear zero-result state, and leave the full directory reachable without JavaScript. All section, reference and citation-back links must work. Do not show nonfunctional Edit, Talk, View history, language, account, download or other controls copied from Wikipedia.

## Acceptance before publication

- Content review: every technical paragraph and infobox claim has a supporting source; references directly support their claims; equations state their assumptions; primary sources and secondary context are not conflated.
- Build: invalid identifiers, unsafe URLs and unresolved citations fail; generated pages are current, stable and have no stale article routes. Existing public-data and build guards remain green.
- Routes and links: `/wiki/`, the ten direct article URLs and any category/Markdown URLs load independently; internal links and reference anchors resolve; canonical URLs, titles, descriptions, sitemap and discovery links match actual output.
- Browser: read a long article at 320, 390, 768 and desktop widths; check contents, infobox, references, keyboard focus, search and no page overflow. Compare every wiki component with the native black Why Humanoid? palette, fonts, type roles, frame and controls. Confirm article text and links are available with JavaScript disabled.
- Regression: shared navigation/footer, representative catalogue pages and access boundaries remain correct. Run the checks appropriate to touched modules and existing CI.
- Publication: reviewed PR, exact accepted head, green CI, normal Pages deployment, then independent production checks by Codex. Local HTML and a PR are not proof of publication.

Complete the normal delivery record after production verification. If blocked, record the exact outstanding step and evidence without marking the wiki live.

## Current coordination limitation

The computer-use runtime failed to initialize repeatedly. Its diagnostic identifies a filesystem permission parser error for a workspace path containing a literal question mark. No message to the existing Claude Code session was submitted, and no implementation or deployment has been observed. This is a tooling failure, not a pending approval from Javier. Keep the package ready for the existing implementation session; do not invent delivery receipts or start unrelated sessions.
