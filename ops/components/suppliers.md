# Component suppliers

The optional native tab `Component Suppliers` supplements the product catalogue. A supplier is never a hardware record, and profiles do not change product counts or imply a robot supply relationship. Its exact thirteen headers are `HEADERS` in `tools/component-suppliers.mjs`. Supplier IDs are stable `csp_` identifiers. `AREAS`, `NAMED_PRODUCTS`, `COMPONENT_IDS` and `SOURCES` are strict JSON lists; other cells are strings. Sources have only `url`, `title`, `locator` and `kind` (`association_profile` or `manufacturer_webpage`). All URLs use public HTTPS.

Only `published` records reach the public snapshot. Draft records are validated but excluded. Named ranges require a manufacturer source; catalogue product links must resolve to already published physical products. A source review establishes only its attributed offering, not availability, performance, qualification or a customer installation.

Export the live native source to a private workbook JSON, then run:

```
node tools/component-suppliers.mjs --from <private export> --exported-at <ISO>
node tools/component-suppliers.mjs --check --from <private export>
node tools/build-pages.mjs
node tools/build-site.mjs
node --test tools/test-component-suppliers.mjs
```

`data/components/suppliers.json` is the public projection. The Components overview links every profile, and `/components/suppliers/` includes the full evidence and stable per-supplier anchors without JavaScript. This feature is static web content; it does not change D1, the Worker, API/MCP, access, pricing, the physical products or existing company identities. No production import is needed. Publish by reviewed PR, green CI, merge, Pages and public content verification.
