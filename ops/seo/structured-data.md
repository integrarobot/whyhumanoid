# Structured data (JSON-LD)

Since 1 Dec 2026. Shared code: `tools/structured-data.mjs`. Generators: `tools/build-site.mjs` (home),
`tools/build-pages.mjs` (`page()`, breadcrumbs), `tools/editorial-view.mjs` (Blog and News), `tools/wiki-view.mjs`
(Wiki). Test: `tools/test-seo-metadata.mjs` (CI).

References: Google's Article structured data
(https://developers.google.com/search/docs/appearance/structured-data/article) and general structured data policies
(https://developers.google.com/search/docs/appearance/structured-data/sd-policies): markup must describe the visible
content of the page it is on, must not mislead, and must not mark up content hidden from readers.

## Types and where they appear (1 Dec 2026)

| Type | Pages | Content |
|---|---|---|
| `WebSite` | 1, the home page only | name "Why Humanoid?", url, `inLanguage` "en", publisher |
| `BreadcrumbList` | 2,739, every page with a visible breadcrumb | the visible trail, in order |
| `BlogPosting` | 121 Blog posts | the English article |
| `NewsArticle` | 787 News item pages | the English item |
| `TechArticle` | 28 Wiki articles | headline, description, citations, `inLanguage`, url and the shared publisher; no date |

No other type is emitted. Never `Product`, `Offer`, ratings, reviews, availability, prices, certifications,
paywall or subscriber fields (`isAccessibleForFree`, `hasPart`), and no search action.

## Publisher identity

One organisation, as About and the footer show it: "Why Humanoid? is made by Integrarobot, founded by Javier
Martín", "Why Humanoid? by Integrarobot". The node is `Organization` "Integrarobot", `@id`
`https://whyhumanoid.com/#integrarobot`, url `https://integrarobot.com`, founder `Person` "Javier Martín", and brand
`Brand` "Why Humanoid?" with the approved logo `https://whyhumanoid.com/assets/whyhumanoid-icon-256.png` (the 256 x 256
raster of `assets/whyhumanoid-logo.svg`, also used by the MCP registry). The logo belongs to the Why Humanoid? brand,
so it sits on the brand, not as Integrarobot's own logo. Articles name the publisher in full and refer to the site
as `isPartOf` `{ "@type": "WebSite", "@id": "https://whyhumanoid.com/#website" }`.

## Breadcrumbs

`page()` reads the breadcrumb that `crumbs()` wrote in the same page (`visibleCrumbs()`) and turns it into the
`BreadcrumbList`: same labels, same links (absolute), the current page last without an item URL. A breadcrumb in any
other markup fails the build, so the list cannot drift from what readers see. The Contact page now uses the shared
breadcrumb (its text is unchanged).

## Articles

- `headline` is the page's H1, from the same variable in the generator: the Blog title, the reviewed News headline
  (`it.title`, `tools/editorial-model.mjs`), the Wiki article title.
- `url` and `mainEntityOfPage` are the canonical URL; `inLanguage` is "en".
- Author as shown: Blog posts and newsletter News items name "By Javier Martín" (`Person`); a News roundup shows no
  personal byline and is credited to its publication, so its author is the Integrarobot organisation. Wiki articles
  show no author and have none.
- Dates only as the page states them, never from import, export, review or build clocks:
  - Blog post: the page shows "First published in Spanish on <date>" and "English translation dated <date>". The
    Spanish original is its own node, `translationOfWork` (`BlogPosting`, `inLanguage` "es", the "Original edition"
    URL, its `datePublished`). The English page carries the translation date as `dateCreated`. It has no
    `datePublished` or `dateModified`, because the page states neither for the English text.
  - News item from a newsletter edition: the same dates; the original edition is `isBasedOn`, because the item is a
    part of that edition rather than a translation of all of it.
  - News item from a roundup: the roundup is published in English and the page shows its date next to the
    publication's name, so that date is `datePublished`. No original is linked on the page, so none is marked up.
  - Wiki article: no date. The page shows "Content checked <date>", which records a review, not a modification, so
    the former `dateModified` was removed; the review date stays visible to readers. No `dateModified` is emitted
    anywhere until a page has a real content-modification record.
- Wiki `citation` lists the article's references, in order.

## Escaping

`jsonLdText()` escapes `<`, `>`, `&`, U+2028 and U+2029 as `\uXXXX` inside the JSON string, so no value can close
the script element, open a comment or break a line in older parsers; `JSON.parse` returns the original value. The
test renders a synthetic title containing `</script>`, `<!--`, `&`, U+2028 and U+2029 and checks that the page keeps
one inert script whose JSON parses back to the same title.

## What the test checks, and what it does not

`tools/test-seo-metadata.mjs` parses every JSON-LD block of every built page and the home page and checks: valid JSON
in canonical escaped form; `@context` schema.org; allowed types only and no forbidden types or fields; `WebSite`
only on the home page; one publisher identity matching About; `BreadcrumbList` exactly where a breadcrumb is visible,
with the same names and links (read with jsdom, independently of the generator's parser); headline equal to the H1;
url equal to the canonical; every date present on the page; no `dateModified` on any article; the original edition
URL equal to the page's link.

These are parsing and shape checks against this policy. They are not Google's Rich Results Test or the Schema
Markup Validator, which cannot run in this repository, and they do not guarantee any search feature.
