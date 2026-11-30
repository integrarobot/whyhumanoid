# Why Humanoid? Wiki package for Claude

Prepared on 2026-11-30. Status: reviewed preparation and local prototype; not a website release.

Javier selected Wikipedia article structure inside the current website and confirmed that Claude retains implementation and publishing ownership. This package is prepared for that existing implementation workflow.

## Visual correction, 2026-11-30

Javier's subsequent instruction requires a black background and all styles consistent with Why Humanoid?. The encyclopedia keeps its contents, infobox, article sections and numbered references while adopting the site's native palette, typography, controls, spacing, frame, header and footer throughout. This instruction governs the revised brief and local prototype.

The owning reference is the product's `assets/pages.css`: ink background `#0B0C0E`, warm text `#EAE6DD`, amber `#F0A23B`, native muted/border variants, Instrument Sans, Instrument Serif and JetBrains Mono, with the existing type scale and 1,380 px frame. The [implementation brief](implementation-brief.md#visual-correction-from-javier-2026-11-30) and [architecture](architecture.md#visual-correction-from-javier-2026-11-30) contain the detailed mapping. This update changes the package and preview; Claude remains responsible for implementation and publication.

## Contents

- `implementation-brief.md`: confirmed scope, initial URLs, editorial contract and acceptance.
- `architecture.md`: integration with the current static generator, navigation, sitemap and public guards.
- `articles.en.json`: ten original English concept articles with source-linked leads, infoboxes, sections and related concepts.
- `review.md`: independent technical review, corrections and remaining limitations.
- `preview/`: portable local prototype with the official Why Humanoid? logo, original schematics, numbered references and working navigation.
- `preview/verification.json`: link, citation and DOM behavior checks; explicitly separate from visual and production verification.

## Review the prototype

```sh
node preview/build.mjs articles.en.json
python3 -m http.server 8765 --bind 127.0.0.1 --directory preview/site
```

Open `http://127.0.0.1:8765/wiki/`. The generated local files also use relative links. The prototype is marked as not published and noindex; Claude must integrate the actual shared website shell and publication metadata, rather than deploying this preview directory unchanged.

Source provenance: the topic map follows Cern Basher's [actuator article](https://x.com/CernBasher/status/2126545405399679111), read through an extensive search-indexed unofficial mirror after direct X access returned 403. Technical explanations use independently written prose and primary references. The access limitation is retained in the source metadata; exact correspondence with the original version is not claimed.

No protected article text or images, private catalogue data, credentials or workbook identifiers are included. This is a conceptual encyclopedia tranche, separate from the catalogue's authoritative data and access controls.

## Handoff status

The computer-use runtime could not open the existing Claude session because of a filesystem permission parser error involving a literal question mark in the workspace path. There is no observed submitted message or receipt from Claude. Javier chose to keep the division of work and leave the packet for Claude. A repository branch or draft PR containing these files is a reviewable package, not evidence of implementation, delivery to the session or publication.
