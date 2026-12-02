# Commercial offers: master contract 1.0.0 and procedure

Javier, 2 Dec 2026. How a customer can get robot work done, offer by offer: buy the equipment, rent it, subscribe to robots
as a service, or pay for a robot-delivered service. Codex researches and writes the master; Claude builds and publishes
after Codex review. Free, like every category other than Deployments and Components; no pricing, subscription or
entitlement change. Not a brokerage: no checkout, contact submission, quotation or scoring.

## Where it lives

| What | Where |
|---|---|
| Authoritative data | Four optional native tabs of the master workbook (titles below) |
| Reader, validator, snapshot | `server/src/offers/contract.js` (portable), `server/src/offers/atlas.js` (Node hash) |
| Service (find, get, compare, changes) | `server/src/offers/service.js`, shared by HTTP, MCP, CLI and pages |
| Public snapshot | `data/commercial-offers/atlas.json` (non-draft versions, counts, `content_sha256`) |
| Exporter | `tools/export-offers.mjs` |
| Pages | `/offers/` and `/offers/<slug>/` (`tools/offers-view.mjs`, `assets/offers.css`, `assets/offers.js`) |
| API | `GET /v1/offers`, `/v1/offers/<id>`, `/v1/offers/compare`, `/v1/offers/changes`, `/v1/atlases/commercial-offers` |
| MCP | `find_offers`, `get_offer`, `compare_offers`, `offer_changes`; `get_atlas` with `commercial-offers` |
| CLI | `node agents/whyhumanoid.mjs offers | offer | compare-offers | offer-changes` |
| Readbacks (release input, not a second master) | Current: `ops/commercial-offers/2026-12-02-batch4/publication-master-batch.json`, named by `publication-receipt.json` in that folder (fourth batch, its six versions stamped after their verified first publication). Historical, kept unchanged and still tested: `2026-12-02-batch4/master-batch.json` with `master-readback-receipt.json` (fourth batch as reviewed); `initial-master-batch.json` and `publication-master-batch.json` with `first-publication-receipt.json` (first release); `2026-12-02-batch2/` (second batch and its publication); `2026-12-02-batch3/` (third batch, its v1 publication, the delivery handoff revisions and their final publication, `publication-master-batch.json` with `publication-receipt.json`). `schema.json`, `README.md` |
| Tests | `tools/test-offers.mjs` (synthetic fixtures in `tools/fixtures/commercial-offers/`, never published), `server/test/offers.test.js` |

The API and MCP read the published snapshot through `fetchPublic` and validate its shape, records and hash before any
use (same pattern as Other Robots). There is no D1 table and no import: publishing a new batch is a Pages release.

## Tabs and headers (exact, lowercase snake_case)

- **Commercial Offers** (36): `offer_id, offer_version_id, title, provider_ref, provider_name, provider_url, modality, modality_label, offer_status, task_ref, task_description, sector, environment, deliverable, acceptance_criteria, model_refs, model_scope, configuration_notes, territories, territory_basis, customer_eligibility, site_requirements, customer_inputs, minimum_term_months, exit_terms, asset_ownership_terms, commercial_link_refs, enquiry_url, valid_from, valid_to, recorded_at, last_checked_at, review_due_at, first_published_at, review_state, limitations`
- **Offer Charges** (21): `charge_id, offer_version_id, charge_kind, description, price_status, amount, amount_max, currency, billing_unit, unit_definition, billing_period, included_quantity, minimum_billable_quantity, minimum_charge_amount, tier_conditions, tax_basis, refundable, refund_conditions, applies_when, covers_responsibility_ids, limitations`
- **Offer Responsibilities** (12): `responsibility_id, offer_version_id, activity, party_role, party_ref, inclusion_status, scope_notes, commitment_kind, commitment_value, commitment_unit, commitment_conditions, limitations`
- **Offer Evidence** (19): `evidence_id, offer_version_id, subject_type, subject_id, field_name, claim_text, support_relation, source_url, source_locator, source_publisher, source_role, source_publication_date, observed_at, checked_at, claim_scope, evidence_kind, related_record_refs, supersedes_evidence_id, limitations`

All four tabs or none: a workbook without them stays valid everywhere else and nothing is written.

## Values

- **Cells.** Literal values; an empty cell is `null`. JSON arrays in `model_refs`, `territories`, `site_requirements`,
  `customer_inputs`, `commercial_link_refs`, `covers_responsibility_ids`, `related_record_refs`. Numbers without units
  or separators. `refundable` is `true`, `false` or empty. Dates are ISO text (native date types reformat them).
- **Ids.** `off_<slug>`, `ofv_<slug>_v<n>` (same slug, versions v1, v2... without gaps), `och_`, `orp_`, `oev_`. A
  version is immutable; a revision is a new version and earlier versions stay. Children reference one version and
  only records of that version.
- **Provider.** `other_provider:OR-P-*` or `integrator:int_*` must resolve and agree on name and website host;
  `organisation_url:<https homepage>` equals `provider_url`. One provider_ref, one name and URL everywhere.
- **Models.** `model_refs` entries `{kind: other_robot_model|humanoid, id, scope: exact_model|model_family, note?}`
  resolve to published records (a humanoid id is the catalogue id). `model_scope` agrees: `exact_model` needs exact
  refs; `model_family` a family ref; `undisclosed`/`unknown` none, with `configuration_notes` saying what the source says.
- **Task.** `task_ref` is a reviewed task id `task_<slug>_v<n>` (added for the first batch: industrial rounds,
  confined-space mapping, asset-integrity inspection, aerial surface mapping and outdoor patrol are different tasks
  and are never equated); `task_description` is the source's wording.
- **Territory.** ISO 3166-1 alpha-2 codes, or `region:eu`, `region:europe`, `region:north_america`,
  `region:worldwide` when the source states the region. `territory_basis`: `provider_stated`,
  `manufacturer_partner_stated`, `documented_projects` (a project country, never coverage) or `not_established` (no
  territories).
- **Vocabularies.** As in `contract.js`: modality, offer status, review state, model scope, territory basis, charge kind,
  price status, billing unit, billing period (empty means not established), tax basis, activity, party role,
  inclusion, commitment kind (`availability_marketing_guarantee` added for the first batch: a marketing statement,
  never a measurement), subject type, support relation, source role, evidence kind.
- **Charges.** `fixed`/`from`/`range` have an amount (a range also `amount_max` above it); every other status has none.
  An amount needs its currency; a source may state a currency without an amount. Accepted units need
  `unit_definition`. A refundable deposit is `refundable: true`. An included responsibility is covered by one charge at
  most. A minimum is a floor, never another fee.
- **Evidence.** Every version, every charge (its amount when priced), every responsibility whose inclusion is known and
  every commitment has a source row. `not_disclosed` needs a `research_observation` naming what was read.
  `field_name` is a field of the subject or `*`. A commitment is never supported by a `measured_result`; a provider's
  own figure is a `provider_claim`. `source_role` says who publishes the source, even for a research observation.
  Supersession stays within one offer, without cycles.
- **Dates.** Source publication and validity, research recording (`recorded_at`, may carry a time) and checks, and
  product publication are distinct. `first_published_at` stays empty until Codex verifies a live release; then it is
  stamped once and never changes. Nothing is after the export time.
- **Review.** `draft` never reaches a reader; `reviewed` and `published` do.

## Export and release

1. Codex writes and rereads the four tabs, then exports the workbook (exact tab titles -> rows with the header first)
   outside Git, or commits a sanitised readback as for the first batch.
2. `node --no-warnings tools/export-offers.mjs --from <export.json> --exported-at <ISO time of the export>` validates
   against the committed public data (Other Robots, Integrators, catalogue, commercial links, Deployments pages) and
   against the committed snapshot: a published version cannot change (except `first_published_at` stamped once,
   `last_checked_at`, `review_due_at`, reviewed -> published, and added evidence) or disappear.
3. `node tools/build-pages.mjs`, `node tools/build-site.mjs`, the tests, a PR, Codex review of the exact head, CI,
   merge, Pages. No Worker deployment is needed for a new batch: the Worker reads the published file.
4. After Codex verifies the release live, it may stamp `first_published_at` in the master and export again. The first
   release was stamped on 2 Dec 2026 (`2026-12-02T07:44:58Z`, all 13 versions, reviewed -> published); the receipt
   records its basis, and `tools/test-offers.mjs` checks that only those two fields changed.

The daily full-master reconciliation includes these tabs: `export-offers.mjs --check --from <export>` fails when the
workbook and the snapshot differ. Prices are never extracted automatically or guessed: a source without a public price
is a `not_disclosed` charge with its research observation.

## Comparison rules (service.js)

`compare_offers` returns, per offer, technical fit, commercial eligibility, validity at `as_of` (default the snapshot
date: `current`, `expired`, `not_yet_valid` or `no_validity_stated`, which proves neither) and economics:

- `supplier_charges`: what the provider bills for the request, from fixed prices only: known components with their
  basis, typed missing reasons (quote required, starting price only, tiered price, missing request input, unit or
  period not established, minimum term longer than the period...), optional support and refundable deposits apart,
  and a `subtotal`.
- `customer_retained_costs`: activities the customer (or a shared or third party) keeps, as `customer_retained_cost_not_modelled`,
  whether the offer marks them included, optional or excluded (excluded means outside the supplier's package, not free);
  only `not_applicable` leaves an activity out;
  `responsibilities_not_established` for material activities nobody has established. A known customer responsibility is
  never a zero cost.
- `total_customer_cost`: always `null` in version 1; no total-cost engine.

Across the offers, `charge_comparability` holds only when the caller supplied the task and every offer matches it,
every supplier charge set is complete, currency and tax basis agree and are known, rental and RaaS minimum commitments
are known, accepted-output units agree and every offer is valid at `as_of`; only then are subtotals shown.
`decision_comparability` (the total cost of getting the work done) is always false in version 1, with its reasons
(customer costs not modelled, scope differences, acceptance or workload equivalence not established...). Asset
ownership differences are a note. No ranking and no winner. The first batch has no complete public tariff, so even
supplier subtotals never appear.

## Not in this release

Shared search (`/v1/search`, D1 `search_docs`) does not index offers yet: `find_offers` has its own `q`. Economics core
of `/deployments/#economics` is unchanged; it links to `/offers/`.
