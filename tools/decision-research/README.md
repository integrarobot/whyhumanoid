# Inside Intuitive

Dated research module for whyhumanoid. The English reader starts at [the study](../../research/intuitive-surgical/index.html). The source snapshot is 29 December 2026. Individual registers have different cutoffs.

## What ships

The site generator imports `index.mjs` from [build-pages.mjs](../build-pages.mjs). It emits 16 static chapters, versioned data scripts, source-linked CSV files and JSON study files. Four existing pages include an entry point. The routes enter the regular sitemap. The module uses the existing page wrapper, fonts, logo, content policy and publication path.

The research is independent analysis of public records. It does not read the master workbook, private deployments, account entitlements or a subscription feed. The site uses the existing access rules. The application does not transmit form entries, fetch an external player, contact a hospital, send a procurement request, sign a clinical release or place an order. It loads the full search index on demand. A user can download structured working files and open them again locally. Use institutional codes and non-sensitive inputs. Keep confidential records in the buyer's approved system.

## Reproduce the build

Use the repository's Node toolchain and the locked dependencies in `tools`. From the repository root, run the focused tests before checking the generated output.

```sh
node --test tools/decision-research/test.mjs
node tools/build-pages.mjs --check
node tools/export-public.mjs --check
node tools/check-public.mjs
node --no-warnings tools/check-csp.mjs
node --no-warnings tools/verify-site.mjs
node --no-warnings tools/verify-pages.mjs
```

For an intentional content revision, run `node tools/build-pages.mjs` in a clean development checkout and review the generated diff. Preserve every unrelated page and snapshot. Do not edit the generated HTML, the JavaScript data payloads or the exported CSV files by hand. Keep experiments and unreviewed sources outside the public tree.

## Data ownership

| Inputs | Responsibility |
| --- | --- |
| [kit.mjs](kit.mjs), [index.mjs](index.mjs), [home.mjs](home.mjs), [find.mjs](find.mjs) | Ordered chapters, shared components, output manifest, versioned local data and cross-chapter search. Keep the chapter order and numbering aligned. |
| [references.json](references.json), [library.mjs](library.mjs), [inventory.mjs](inventory.mjs) | Resolved links, sources and collection boundaries. Each collection declares its unit, period and exclusion. The coverage CSV is generated from the same definitions. |
| [programmes.json](programmes.json), [field-evidence.mjs](field-evidence.mjs), [facilities.mjs](facilities.mjs), [case-links.mjs](case-links.mjs) | Source register, observations, metrics, linked histories and derived profiles. Keep market, network, site, contract, study and equipment scope distinct. Review every new order and use match before publication. |
| [markets.mjs](markets.mjs), [korea.json](korea.json), [japan.json](japan.json) | Separate equipment declarations, regional training documents and translated hospital activity. Never sum them as sites. |
| [procurement.mjs](procurement.mjs), [contracts.mjs](contracts.mjs), [distributor.mjs](distributor.mjs), [china.mjs](china.mjs) | TED publications, USAspending award keys, distributor decisions and regional purchase terms. Follow amendments and lot identity. A net award and a gross contract amount can cover the same deal. |
| [buyer.mjs](buyer.mjs), [board-examples.mjs](board-examples.mjs), [supplies.mjs](supplies.mjs) | Product scope, acceptance decisions, three editable exercises and case economics. A proposal, budget and acceptance record serve different purposes. |
| [evidence.mjs](evidence.mjs), [surveillance.mjs](surveillance.mjs), [transfers.mjs](transfers.mjs) | Comparisons, attributed voices and reporting, product safety, passive reporting and US payments. Treat search hits, anecdotes and reported events as different levels of evidence. |
| [media.mjs](media.mjs) | Dated visual register and export. Verify author, model, event, date basis, player owner, licence and privacy before adding an item. Use external links for publisher videos and unlicensed photography. No foreign player or preloading. |
| [investor.mjs](investor.mjs), [operating.mjs](operating.mjs), [capital.mjs](capital.mjs), [outlook.mjs](outlook.mjs), [filing-guide.mjs](filing-guide.mjs) | SEC history, published operating tables, owner cash, filing screens and scenarios. Preserve original periods and restatements. Document each derived series. |
| [model.mjs](model.mjs), [transfer-studies.mjs](transfer-studies.mjs), [workbench.mjs](workbench.mjs) | A shared evidence schema, worked industrial comparisons and an offline editor. The schema and validator share [one implementation](../../assets/decision-research/study-model.js). |
| [Browser assets](../../assets/decision-research) | Styles, local tools and worksheets. The pure calculation and validation functions in `core.js` are shared by tests, the cost calculator and the board record. |

## Refresh an observation

1. Preserve the source snapshot outside this public repository. Capture the canonical URL, source issuer and role, publication date, retrieval date, model, geography, time window, page or table, amendments, declared interests and access limits.
2. Resolve a stable source ID. Add one observation per claim with its scope, kind, status, stage, metric units, period, denominator, next evidence and limitations. Use `null` for an unknown quantity where allowed. A blank is never an inferred zero.
3. Preserve previous observations. Link contradictory accounts and explicit replacements. The validator rejects unknown references and replacement cycles. An episode can hold multiple work steps and an account. Count the accepted job once. The dated editor accepts earlier study formats, then validates the complete updated file.
4. Review the site and family intersection separately from ownership of a specific machine. Match the buyer, location, generation, equipment identifier, contract line and dates before deriving lead times. A hospital's old acceptance cannot close a new procurement.
5. Check every linked history and cross-market row, then update the coverage date, narrative, research register and regression expectations together. The board examples are exercises. Retain the actual commercial and clinical gaps when an observation changes.

## Reconcile a reporting cycle

- Source the latest SEC submissions and the issuer's financial tables. Key each original by accession, form and filing date. Distinguish a structured screen from document analysis and a paper index from an electronic document.
- Reconcile four quarters to the annual totals for flows. Keep closing balances as stocks. Do not add leases twice or subtract every trade-in as a retirement. Retain year-to-date observations, estimate ranges, restatements, withdrawals and rounding differences.
- Align procedure definitions, geographic perimeters and currencies. Explain changes in the legal seller and the mix of leases and sales. Check the share-count date and market-price timestamp. Forecasts are scenarios, never current prices or advice.
- Recheck clinical comparators, trial outcomes, withdrawals, recalls, jurisdiction-specific instructions and follow-up. A report count lacks an exposure denominator. Never convert passive reports to a rate. For public procurement keep the latest known correction and all prior references.
- Use the in-page source register, per-claim locators and external original documents. Query results can change after the cutoff. The public snapshots are sufficient to regenerate this edition without internet access after installing dependencies.

## Regression and rights

Exercise the web build at small and wide widths. Check navigation with keyboard and touch, section fragments, search, CSV downloads, import validation, restoration, print, offline fallbacks, hidden columns, clipping and external requests. Verify every new entry point in the actual page wrapper. Check the public export, content policy, access rules and generated sitemap before requesting release.

Six local photographs show the da Vinci Xi at the Centre hospitalier de Vesoul. A.BourgeoisP made them on 23 September 2023. The 960-pixel Wikimedia renditions are unchanged and carry individual source and [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) links in the gallery and credits. Other photographs and all films stay with their publishers. Video context comes from the publishers' metadata and descriptions. The register does not claim independent frame review, caption certification or a right to republish footage. Exclude identifiable patient imagery and private material. Check the player and consent implications before changing the link-only design.

The downloadable institutional records are selected facts and original summaries. Do not insert private procurement workings, full case narratives, credentials, restricted fields, publisher downloads or hidden user data in this module.
