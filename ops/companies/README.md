# Companies: one profile per company, several roles

`/companies/` groups robot makers, component makers and integrators. It reuses the existing company identities and their permanent `/companies/<slug>/` addresses: no second profile, no new identity and no change to the workbook, D1, the Worker, the API, MCP or access. Components and Integrators keep their own entrances.

## Where a role comes from

| Role | Record that establishes it |
| --- | --- |
| Robot maker | A maker with a humanoid record, a documented maker in Other Robots, a maker identity in the manufacturing evidence, or the single maker named in a deployment record |
| Component maker | A product whose reviewed role in `tools/components-makers.json` states manufacture |
| Integrator | An Integrators provider with an integration role, for any kind of robot |

- `tools/company-roles.mjs` holds a closed map of the reviewed product roles. A new role string stops the build until someone decides whether it states manufacture.
- Designer, developer, researcher, seller, supplier, OEM-led delivery, specialist, distributor, maintainer, operator, partner and investor are separate labels. Only the three roles above are filters.
- A label that joins several companies gives none of them the maker role. A humanoid record whose model is not confirmed is shown as planned, not as a maker, in the introduction, title and description too.
- Integrator scope is a separate fact with its own filter: humanoid work or offering documented, other robotics, or humanoid scope not confirmed. Unconfirmed is never read as humanoid. Integrators that only Other Robots records have no company profile yet: the page links them and creates none.
- A maker whose record says it no longer exists is a former component maker, counted and labelled apart. Products are split into those with a classified manufacturer source, those attributed without one, and discontinued ones.
- Country: the company record first. Only without one, the product record of its sole maker or the location a provider states, and the table says which. It is not a factory or a service territory.

Counts are calculated on every build and are the results of the filters. They are never typed.

## Search rule

`assets/companies-core.js` is the single rule for the page and the tests.

- Company words (names, aliases, tickers) and product words are matched apart. The words that remain after the company must all belong to one product, or to one robot.
- With Component maker selected, only products this company is recorded as making count, in the chosen family. So `CMP-VIS-001` returns RealSense and not its designer, and `CMP-TAC-003` returns nobody, because its record names a designer and a seller but no maker.
- Without a role, every recorded association stays searchable.
- Selecting several roles means all of them. Filters live in the address: `q`, `role`, `scope`, `country`, `family`.

## Company page

Roles with the record behind each one; products grouped by role and family with function, selected figures with their conditions, source, check date and limitations; production profiles with their scope; and robots only where a published component relation documents them. A figure is a source claim, not an independent test.

## Checks

```bash
node --no-warnings --test tools/test-companies.mjs
```

```bash
node tools/verify-companies.mjs
```

Both run in CI. After a change to the model, the view or the assets: `node tools/build-pages.mjs`, then `node tools/build-site.mjs`.
