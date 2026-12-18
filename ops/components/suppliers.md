# Component suppliers

The optional native tab `Component Suppliers` supplements the product catalogue. A supplier is never a hardware record, and profiles do not change product counts or imply a robot supply relationship. Its exact thirteen headers are `HEADERS` in `tools/component-suppliers.mjs`. Supplier IDs are stable `csp_` identifiers. `AREAS`, `NAMED_PRODUCTS`, `COMPONENT_IDS` and `SOURCES` are strict JSON lists; other cells are strings. Sources have only `url`, `title`, `locator` and `kind` (`association_profile` or `manufacturer_webpage`). All URLs use public HTTPS.

Only `published` records reach the public snapshot. Draft records are validated but excluded. Named ranges require a manufacturer source; catalogue product links must resolve to already published physical products. A source review establishes only its attributed offering, not availability, performance, qualification or a customer installation.

## Potential suppliers of custom parts

When the evidence comes from the manufacturer alone, use `custom_manufacturing` and start `HUMANOID_SCOPE` with `Potential supplier for humanoid robots.` Describe the possible application conditionally and state the actual evidence and its limits separately. Leave `NAMED_PRODUCTS` and `COMPONENT_IDS` as empty lists. Cite at least two distinct pages on the manufacturer's HTTPS site using `manufacturer_webpage`. Tracking parameters and anchors do not count as separate pages.

The directory counts these profiles separately from records sourced through `association_profile`. The source of a profile makes no claim about membership elsewhere. A sponsored competition project does not establish a humanoid supply contract.

## Publication

Export the live native source to a private workbook JSON, then run:

```
node tools/component-suppliers.mjs --from <private export> --exported-at <ISO>
node tools/component-suppliers.mjs --check --from <private export>
node tools/build-pages.mjs
node tools/build-site.mjs
node --test tools/test-component-suppliers.mjs
```

`data/components/suppliers.json` is the public projection. The Components overview links every profile, and `/components/suppliers/` includes the full evidence and stable per-supplier anchors without JavaScript. This feature is static web content; it does not change D1, the Worker, API/MCP, access, pricing, the physical products or existing company identities. No production import is needed. Publish by reviewed PR, green CI, merge, Pages and public content verification.
