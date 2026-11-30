# Why Humanoid? Wiki: implementation architecture

Updated: 2026-11-30, Europe/Madrid.

Status: implementation brief, not a deployed feature.

## Governing decision

Javier clarified the request on 2026-11-30: **Wikipedia article structure inside the existing website**. His subsequent visual correction on the same date requires **a black background and all styles consistent with the current Why Humanoid? website**. This later instruction governs the visual design. Build a static, public encyclopedia of robotics concepts at `https://whyhumanoid.com/wiki/`, starting with humanoid actuation. Keep the product in English.

Use the current website generator and hosting. MediaWiki, a PHP server, a new database, an extra hosting subscription and a `/w/` endpoint are outside this clarified scope. Do not describe the result as running Wikipedia or MediaWiki software. It reproduces the article reading structure, using Why Humanoid? branding and original implementation.

Codex coordinates content, evidence and acceptance. Claude owns website implementation and publication under the existing branch, PR, CI and production verification process. This document authorizes neither a new commercial offer nor changes to catalogue access.

## Verified fit with the current repository

The repository default-branch source was read on 2026-11-30. The existing `tools/build-pages.mjs` builds public HTML from public inputs and supports `--check`; it already assembles specialist view modules and maintains generated directories, sitemap and page registry. The current file content SHA observed through GitHub was `8e2c85d099f6f9c78c6811ea580fc63f5ace2960`.

The current CI verifies deterministic generated pages, public-data boundaries and browser rendering. The project serves the public site with GitHub Pages; the separate Cloudflare Worker supplies premium/API functions. A static wiki fits the public-site path without changing that Worker.

Sources: [page generator](https://github.com/integrarobot/whyhumanoid/blob/main/tools/build-pages.mjs), [CI](https://github.com/integrarobot/whyhumanoid/blob/main/.github/workflows/ci.yml), [Worker configuration](https://github.com/integrarobot/whyhumanoid/blob/main/server/wrangler.toml), [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Re-read the implementation branch before editing because other work is active.

## Article reading structure

Use the recognizable encyclopedic reading arrangement: site header and search, a contents navigation on the left, a main article, and a compact infobox floated or aligned to the upper right of that article. Vector 2022 informs this arrangement. The contents rail is separate from the infobox. At desktop widths, avoid turning the article into a dashboard of cards.

An article contains, in order:

1. Optional short disambiguation note when a term has multiple meanings.
2. Article title, short description and a restrained action row.
3. Lead paragraph defining the concept before specialist detail.
4. Infobox summarizing properties already explained and sourced in the article.
5. Hierarchical body sections with stable heading anchors, inline concept links, examples, equations or comparison tables when they help understanding.
6. See also.
7. Numbered references, with links back to every citation occurrence.
8. Optional further reading or external links, limited to material not already duplicated in the references.
9. Category links and a real content review date.

This follows the reading conventions described in Wikipedia's [article layout guide](https://en.wikipedia.org/wiki/Wikipedia:Manual_of_Style/Layout). The [infobox guide](https://en.wikipedia.org/wiki/Help:Infobox) describes an infobox as a compact summary, usually upper right; the body remains understandable without it. Use these documents to guide structure, without importing their article prose or template code.

## Visual and interaction contract

### Visual correction from Javier, 2026-11-30

Apply the site's native black background, warm text, amber accents, typography, spacing, borders, controls, header and footer throughout the wiki. `assets/pages.css` in the implementation branch is the owning visual source. Reuse its variables and shared components so future site-wide style changes also reach the wiki. Keep wiki-specific layout rules scoped to `.wh-wiki` or an equivalent root.

The inspected site tokens and roles are:

| Native token or role | Required treatment |
|---|---|
| `--ink-0` | `#0B0C0E` for the page background. |
| `--ink-1`, `--ink-2`, `--ink-3` | `#111316`, `#171A1E`, `#20242A` for the site's existing panel and state roles. |
| `--bone` | `#EAE6DD` for primary text; derive muted text from `--bone-2` and `--bone-3`. |
| `--amber`, `--amber-hi` | `#F0A23B`, `#FFBA5E` for native emphasis, article links, hover and focus behavior according to the shared rules. |
| `--line`, `--line-2` | Existing warm text-derived borders at 10% and 22%; reuse the shared variables. |
| `--f-sans` | Instrument Sans for body, lead, tables and controls. |
| `--f-serif` | Instrument Serif for display titles and the existing feature, panel and card title roles. |
| `--f-mono` | JetBrains Mono for section headings, navigation, labels and captions. |
| `--page-max`, `--page-gutter` | `1380px` and `clamp(16px, 4vw, 40px)` for the shared outer frame. |
| Display and introduction | `--fs-display: clamp(40px, 5.6vw, 72px)` and `--fs-intro: clamp(17px, 1.6vw, 21px)`. |
| Body, section and control | `--fs-body: 16px`, `--fs-section: 13px`, `--fs-label: 12px`, `--fs-control: 15px`; use the existing roles and responsive overrides. |

Apply these roles to the contents rail, infobox, search, buttons, category navigation, references, inline citations and schematic SVGs as well as the article. Retain the approved logo and shared website navigation/footer. Source the remaining type sizes, line heights, text transforms, weights, spacing and responsive rules from the current native stylesheet rather than introducing a separate wiki design system.

Within that shared frame, desktop layout should use an approximately 12 to 14 rem contents rail and a readable article measure. The infobox should occupy approximately 17 to 20 rem beside the lead when available space allows, with text wrapping or a grid that gives the body sufficient width. These are layout starting points, not claims of exact Wikipedia pixel dimensions. Preserve the encyclopedic arrangement while applying the site's native typography and visual hierarchy, then verify visually against representative Why Humanoid? pages.

On narrow screens, use one reading column. Place a collapsible Contents control after the lead/header area; place the infobox in normal flow, with no content hidden by default. Tables may scroll within a labeled container; the page itself must not overflow horizontally. Avoid a permanently fixed sidebar or floating infobox at mobile widths.

Only expose working actions. `Read`, `Contents`, `References`, `Print` and a canonical-link action can be implemented with real targets. Do not add cosmetic `Edit`, `Talk`, `History`, account or language tabs without those functions. Browser printing may use `window.print()` and a print stylesheet; do not label it `Download PDF` unless a PDF is actually generated.

Contents links work without JavaScript. An optional IntersectionObserver can highlight the active section; headings must have `scroll-margin-top` so the site header does not obscure them. Every control needs a visible focus state, an accessible name and keyboard behavior. Respect reduced motion.

Vector 2022, documented by [MediaWiki](https://www.mediawiki.org/wiki/Skin:Vector), is a reference for the article arrangement; Why Humanoid?'s current stylesheet governs visual styling. If implementation copies actual third-party code or assets, record the exact upstream files, version and license and preserve required notices. An original scoped layout is sufficient for the user's clarified request. Use the approved Why Humanoid? identity.

## Routes and navigation

| Route | Purpose |
|---|---|
| `/wiki/` | Encyclopedia landing page, search and alphabetical article list grouped by concept family. |
| `/wiki/<stable-slug>/` | One concept article, with canonical URL and complete readable HTML. |
| `/wiki/category/<stable-slug>/` | One category with definition and links to its published articles. |
| `/wiki/#search` | Search entry and fallback link from article navigation. |

Use lowercase ASCII slugs separated by hyphens and trailing slashes. Store canonical slugs explicitly; a title change must not regenerate a different URL. Keep an append-only alias map if a slug changes. Resolve every internal concept and category link at build time. Do not publish links to nonexistent stub articles as though they exist.

Add Wiki as a knowledge/editorial navigation destination alongside Blog, News and Method, preserving the approved catalogue category order. The precise existing navigation component must be reused. Add relevant concept links to existing pages only when the relation is meaningful and the target is published; the initial wiki can ship without changing catalogue data or premium projections.

## Content model and renderer interface

Keep product inputs separate from generated output. The proposed repository source is `knowledge/wiki/actuators.json`, with `wiki/` reserved for generated public HTML in that repository. This is not the local project's Spanish `wiki/` directory, which contains internal coordination, research and decisions and must never be copied wholesale into the public site. Exclude `knowledge/` and generator sources from the Pages artifact through the existing publishing mechanism; a repository path is not an instruction to expose that directory publicly.

Use one normalized public article model. The concrete editorial packet is [articles.en.json](articles.en.json) alongside this document. Its sources are global and sections carry typed blocks with citations. The stable packet uses only `sections[].blocks`; the earlier duplicate `paragraphs` and section-level `sourceIds` fields were removed. Do not revive those duplicate fields or render a paragraph twice. The repository destination is `knowledge/wiki/actuators.json`.

```ts
type Source = {
  id: string;
  title: string;
  author: string;
  url: string;
  published?: string;
  accessed: string;
  kind: string;
  locator?: string;
  accessNote?: string;
};

type Article = {
  id: string;
  slug: string;
  title: string;
  description: string;
  aliases: string[];
  categories: string[];
  reviewedOn: string;
  summary: string;
  summarySourceIds?: string[];
  infobox?: { label: string; value: string; sourceIds: string[] }[];
  sections: {
    id: string;
    title: string;
    level?: 2 | 3;
    blocks: Block[];
  }[];
  relatedSlugs: string[];
};

type Block =
  | { type: 'paragraph'; text: string; citations: string[] }
  | { type: 'list'; ordered: boolean; items: string[]; citations: string[] }
  | { type: 'table'; caption: string; columns: string[]; rows: string[][]; citations: string[] }
  | { type: 'equation'; text: string; explanation: string; citations: string[] }
  | { type: 'note'; text: string; citations: string[] };

type WikiModel = {
  schemaVersion: number;
  language: 'en';
  basePath: '/wiki/';
  seedSourceId: string;
  sources: Source[];
  articles: Article[];
};

readWikiModel(): WikiModel;
validateWiki(model: WikiModel): ValidationResult;
wikiPages(model: WikiModel): Map<string, string>;
wikiUrls(model: WikiModel): string[];
```

The TypeScript here documents the renderer contract and optional extensions, not an installed dependency or executable implementation. Only paragraph blocks are required for the delivered first tranche; do not invent list, table or equation content to satisfy the optional variants. `summary`/`updated`/`category` are retained as legacy packet fields, normalized to description/reviewed date/category identities as needed. Use native ESM JavaScript and the existing repository conventions. The renderer escapes text and attributes, allows safe web links, and does not accept arbitrary executable HTML from imported content. Use explicit concept relationships first; do not autolink ambiguous words. A later inline-node format can add targeted concept links without treating strings as HTML. Preserve equations as accessible text, with units and assumptions; use semantic MathML only if tested in the supported browsers.

Every technical claim needs an adjacent source marker when support is material. Number references by first occurrence, reuse the number for the same source and locator, and emit unique IDs for each citation occurrence. Each bibliography entry links back to all occurrences. This reproduces the footnote behavior explained in [MediaWiki's citation help](https://www.mediawiki.org/wiki/Help:Cite), implemented in the existing static generator rather than through a MediaWiki extension.

## First content tranche and evidence boundaries

The seed link supplied by Javier is [CernBasher's post](https://x.com/CernBasher/status/2126545405399679111). The content research package records whether the underlying article was actually recovered and which concepts were derived from it. A failed retrieval must not be represented as having read the article. Distinguish commentary from papers, manufacturer statements and demonstrated results.

The initial subject family is Actuation. Candidate concepts include actuator, rotary actuation, linear actuation, motor, transmission, mechanical reduction, torque, force, power, backdrivability, stiffness/compliance and series elastic actuation. Publish only the subset supported by the delivered research. Do not assume this candidate list is the article's exact coverage.

Do not import paywalled catalogue details into the encyclopedia. Public general technical explanation and its cited external sources can be published. A universal claim such as one actuator architecture being best for every humanoid requires evidence that is unlikely to exist; explain operating tradeoffs instead. Manufacturer performance figures require model, version, units, conditions and attribution.

## Search and discovery

For the first tranche, generate a small public index containing article ID, title, canonical URL, aliases, description, categories and reviewed date. Search these fields in the browser, with case and accent normalization and visible no-results feedback. Do not advertise full-text search if only these metadata fields are indexed.

The landing page always contains a complete alphabetical list and category navigation in HTML, so the encyclopedia remains usable with JavaScript disabled. Support a query string such as `?q=torque` if the implementation adds a search form to article pages. Include wiki URLs in the existing sitemap and `data/pages.json` or the owning page registry. Use canonical metadata, descriptive page titles, one h1, and Article or TechArticle JSON-LD only for fields actually present. Do not claim wiki integration into the authenticated API/MCP unless separately implemented and verified.

## Suggested repository changes

| File or area | Intended change |
|---|---|
| `knowledge/wiki/actuators.json` | Candidate source-backed article content, sources and explicit identities. |
| `knowledge/wiki/categories.json` or categories in the tranche file | Category identity and navigation. |
| `tools/wiki-model.mjs` | Load, normalize and validate the public model and all references. |
| `tools/wiki-view.mjs` | Render landing page, category pages and articles with scoped templates. |
| `assets/wiki.css` | Encyclopedic layout integrated with native Why Humanoid? tokens, responsive behavior and print rules. |
| `assets/wiki.js` | Progressive enhancement for search, contents and optional appearance controls. |
| `tools/build-pages.mjs` | Register `wiki`, generate pages through `wikiPages`, update sitemap and page registry, and support `--check`. |
| Owning shared navigation module | Add Wiki without changing catalogue order or branding. |
| Existing CI and browser verification | Add wiki validation, build checks and meaningful reader-flow checks. |
| `_config.yml` or owning Pages artifact configuration | Exclude `knowledge/` from the deployed site, retaining generated `wiki/` and required assets. |

Use the existing site's shared brand and footer helpers rather than hardcoding another logo or support identity. Rebuild generated HTML from the updated generator, never edit generated pages by hand. Keep generated output deterministic and remove stale wiki output only within the generator-owned directory.

## Acceptance and handoff checks

1. Build the entire site and run its required checks. A second build/check produces zero differences. Confirm generated wiki URLs appear in the sitemap and page registry.
2. Validate unique IDs/slugs, dates, section anchors, source references and URLs; all concept, See also, category and citation/backlink targets resolve. No internal project notes or reserved catalogue fields enter public outputs.
3. At desktop width, verify contents left, readable article center, infobox upper right, lead before body and numbered references. Compare styling with the current Why Humanoid? pages: native black background, warm text, amber links, approved logo, shared frame, fonts, type roles, controls, spacing and borders. The 2026-11-30 visual correction must be satisfied across every wiki reading component.
4. At 390 px and 768 px, check real reading flow, Contents, infobox, equations and wide tables. No page-level horizontal scrolling, overlaps, clipped text or touch controls obscuring the article.
5. Use keyboard navigation through search, contents, a concept link, a citation and its return link. Check visible focus, heading order, landmark names and document language.
6. From `/wiki/`, search a title and an alias, open an article, follow a related concept, return through a category, and try an empty and unmatched query. Search claims match the actual indexed fields.
7. With JavaScript disabled, article text, section links, references, related concepts and the full landing-page article list remain available.
8. Verify print behavior and optional appearance settings if supplied. No nonfunctional Edit, Talk or History controls. No statement that the site runs MediaWiki.
9. Review the exact PR head and CI, publish through the existing process, wait for Pages deployment, then repeat representative HTTP and browser checks on `https://whyhumanoid.com/wiki/` and the initial article URLs. Only then mark the feature published.

## Status and remaining dependencies

This document is ready for Claude's implementation brief. No wiki runtime, hosting, account, production route, DNS or application configuration has been changed by this architecture work.

A portable local preview is supplied separately in `preview/`, using original CSS and JavaScript. From this packet's directory, build it with `node preview/build.mjs articles.en.json`; its generated output is `preview/site/wiki/`. The preview demonstrates the proposed article layout and navigation; it does not constitute repository integration or production publication. Its validation results are reported by the preview owner.

The old MediaWiki backend investigation is superseded by Javier's clarification. No hosting purchase is needed for this static architecture. Content readiness, successful implementation, CI and production verification remain concrete dependencies; preparing the brief is not proof that `/wiki/` exists publicly.
