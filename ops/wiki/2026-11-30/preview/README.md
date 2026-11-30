# Why Humanoid? Wiki local preview

Status: review artifact only. No product repository, hosting, production data, DNS or deployed page has been changed by this preview.

This prototype demonstrates the article structure Javier selected: a Wikipedia-like article with a lead, contents, infobox, sections, numbered references, backlinks, related concepts and categories. It uses original CSS and original schematic SVG drawings, not MediaWiki or Wikimedia branding. It is an independent local artifact for Claude's integration into the existing Why Humanoid? website.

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
