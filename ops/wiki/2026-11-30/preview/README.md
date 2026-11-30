# Why Humanoid? Wiki local preview

Status: review artifact only. No product repository, hosting, production data, DNS or deployed page has been changed by this preview.

This prototype demonstrates the article structure Javier selected: an encyclopedia article with a lead, contents, infobox, sections, numbered references, backlinks, related concepts and categories. It uses original CSS, the approved Why Humanoid? identity and original schematic SVG drawings. It is an independent local artifact for Claude's integration into the existing Why Humanoid? website.

## Visual correction, 2026-11-30

Javier's subsequent instruction requires a black background and all styles consistent with the current Why Humanoid? website. The revised prototype applies the native `assets/pages.css` design: ink page background `#0B0C0E`, warm text `#EAE6DD`, amber `#F0A23B` and the site's existing muted, panel, border, link and focus roles. It uses Instrument Sans for body and controls, Instrument Serif for display/panel/card titles, and JetBrains Mono for section headings, labels, captions and navigation, with the native type scale, 1,380 px frame and responsive gutter.

This treatment covers the reading page, contents, infobox, search, categories, references and schematics. Wikipedia informs the article arrangement, and Why Humanoid? supplies the visual design. See the [implementation brief](../implementation-brief.md#visual-correction-from-javier-2026-11-30) and [architecture](../architecture.md#visual-correction-from-javier-2026-11-30). Claude retains implementation and publication ownership.

## Build and open

Requires Node.js 22 or newer; no packages are needed.

```sh
node build.mjs ../articles.en.json
python3 -m http.server 8765 --directory site
```

Open `http://127.0.0.1:8765/wiki/`. Article and category links are relative and also work when the generated HTML files are opened directly. Search filters the collection locally; every article remains reachable without JavaScript. Print uses the browser print dialog. Mobile contents use native `details` and `summary`.

`build.mjs` validates article and section slugs, references, related articles, source URLs and content blocks before generating files. Only escaped text and explicit `[[slug|label]]` links are accepted; arbitrary source HTML is never rendered. Source URLs must use HTTPS without embedded credentials. Inputs and generated files are local preview material, not a second master catalogue.

## Verification limit

Run `node verify.mjs` to check generated links and citation targets. It also exercises search and the mobile contents with jsdom when its explicitly configured path is available. Visual browser verification and production verification are separate acceptance checks; a generated preview does not establish that either has passed.

Claude should integrate the content source, build checks, site navigation, canonical URLs, sitemap and the existing public guard in the product repository, preserve the established ownership model, and verify desktop and mobile production behavior before closing the delivery.
