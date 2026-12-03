# Humanoid Funding Tracker: data contract and import

Public section on `/investment/#funding-history`. It holds selected verified funding events for ten humanoid makers.
It is not a full market total or a full company fundraising total. Each event is recorded as its dated sources state it.

- Data: `data/investment/funding-events.json`. Write it only with `tools/funding-import.mjs`.
- Validator: `tools/funding-tracker.mjs`. Run `node tools/funding-tracker.mjs --check`. The same validator runs in `build-pages` and `check-public`.
- View: `tools/funding-tracker-view.mjs`, with `assets/funding-tracker.js` and `assets/funding-tracker.css`.
- Tests: `node --no-warnings --test tools/test-funding-tracker.mjs` (in CI) and `node tools/verify-funding-tracker.mjs [--base <url>] [--shots <dir>]` (browser).
- Synthetic fixtures for tests only: `tools/fixtures/funding-tracker/`. They are never published.
- Reviewed input of 3 Dec 2026, kept as provenance: `ops/funding/2026-12-03-reviewed-input.json`.

## Dataset (`schema_version` 1)

Unknown and missing fields are refused at every level. The file is written in canonical form: keys in the order below, issuers sorted by id and events sorted by `event_id`.

### Top level

| Field | Value |
|---|---|
| `schema_version` | `1` |
| `title` | Text. |
| `scope_note` | Text. It is shown above the table. |
| `reviewed_on` | `YYYY-MM-DD`. It is `null` only while there are no events, and never earlier than an event's `reviewed_on`. |
| `issuers` | An object keyed by `issuer_id`. |
| `events` | An array of events. |

### Issuer

The `issuer_id` is a lowercase slug, and every issuer is used by at least one event.

| Field | Value |
|---|---|
| `name` | Text. |
| `company_path` | `/companies/<issuer_id>/` when that page exists, otherwise `null`. |
| `catalogue_path` | A current `/humanoids/<slug>/` page, or `null`. |

### Event

| Field | Value |
|---|---|
| `event_id` | `fund-<issuer_id>-<date>-<n>`. The date is the event's `announced_on` or `closed_on` in compact form: `YYYYMMDD`, `YYYYMM` at month precision or `YYYYqN` at quarter precision. `n` counts from 1 for events of the same maker on the same date. |
| `issuer_id` | Must resolve to an issuer. |
| `announced_on`, `closed_on` | A date in the form its precision allows (see `date_precision`), or `null`. At least one is required. |
| `date_precision` | `day` (`YYYY-MM-DD`), `month` (`YYYY-MM`) or `quarter` (`YYYY-Qn`). A day or month the source does not give is never added. |
| `date_basis` | Short text saying which source date the event date is, for example "Press-release dateline" or "Signature date; public release 2024-03-13". |
| `milestones` | `[{label, date, date_precision}]`, or `[]`. Dated facts that are not the event date, such as a listing date. |
| `event_type` | `primary_equity`, `commitment`, `secondary`, `debt`, `grant`, `ipo`, `de_spac`, `acquisition`, `estimate` or `other`. Readers see `grant` as "Public contribution". |
| `stage_label` | The source's own wording, or `null`. |
| `status` | `closed`, `announced`, `committed`, `pending`, `terminated` or `reported`, as publicly verified. |
| `amount` | A positive number in units of `currency`, or `null` when undisclosed. Never `0` for unknown. |
| `currency` | An ISO 4217 code when there is an amount, otherwise `null`. |
| `amount_qualifier` | `exact`, `at_least`, `up_to` or `approximately`. It is required with an amount and `null` without one. |
| `amount_basis` | `incremental`, `cumulative` or `null`. It is `null` without an amount. |
| `amount_text` | The source's wording of the amount, or `null`. |
| `rollup_key` | A slug that groups one verified cash tranche with the cumulative updates that restate it, or `null`. At most one event per key counts, so each verified tranche counts once. All events with the same key belong to one maker. |
| `counts_in_primary_cash` | `true` or `false`. See the counting rule below. |
| `valuation` | `{amount, currency, basis, text}` or `null`. `basis` is `pre_money`, `post_money`, `implied` or `null`. Give an amount, a text or both. The valuation is context only and never enters a total. |
| `investors` | `[{name, role}]`, where `role` is `lead`, `participant` or `null`. Only names the sources give. May be empty. |
| `sources` | At least one `{url, publisher, published_on, locator, title}`. The `url` is https without credentials. `published_on` is `YYYY-MM-DD`. `locator` and `title` are text or `null`. The first source is the primary document. |
| `notes` | Text or `null`. Figures in notes never enter a chart or total. |
| `related_paths` | Exact current internal page paths, such as `/news/<edition>/<NN>/`, or `[]`. |
| `reviewed_on` | `YYYY-MM-DD`. |

Text fields are trimmed, non-empty and free of `<`, `>` and control characters.

### Counting rule

`counts_in_primary_cash: true` is accepted only when all of these hold:

- `event_type` is `primary_equity`;
- `status` is `closed`;
- there is an `amount` and a `currency`;
- `amount_basis` is `incremental`;
- `amount_qualifier` is `exact` or `at_least`;
- no other event with the same `rollup_key` is counted.

Cumulative announcements such as "the round now totals X" are kept and never counted. A tranche that the source dates separately takes its own `rollup_key`, together with the cumulative update that restates it.

## Quarterly totals

- Totals are grouped by currency and calendar quarter of `closed_on`, or of `announced_on` when there is no closing date.
- Only counted events are summed.
- Currencies are never converted or merged. Each currency is its own series on its own scale.
- A total that includes an `at_least` amount reads "at least".
- Each bar lists exactly its contributing events. The totals table gives the quarter, currency, total and event ids.
- Commitments, estimates, secondary sales, debt, grants and public contributions, IPOs, de-SPAC transactions, acquisitions, other events and primary equity that does not meet the rule are listed apart with the reason. They are never summed.

## Import

```
node tools/funding-import.mjs <input.csv|input.json> --dry-run
node tools/funding-import.mjs <input.csv|input.json>
```

- Records merge by `issuer_id` and `event_id`. A new id is added and an identical one is left alone, so a second run changes nothing.
- A changed existing record is refused unless `--accept-change` is given.
- The merged dataset is validated in full before anything is written. Every internal path must be a current page of the checkout: no redirect or retired address.
- `--target <file>` writes elsewhere. The tests use it.
- The dataset's `reviewed_on` becomes the latest event `reviewed_on`, unless it is already later.
- Amounts are in units. A figure given in millions is converted with `millionsToUnits` (`tools/funding-tracker.mjs`), which uses decimal strings, never floating-point multiplication.

### JSON input

Either `{"issuers": {...}, "events": [...]}` in the canonical shape, or a bare array of events whose issuers are already published.

### CSV input

One row per event. These 44 headers are required, in any order, with no other column except the optional `investors_role_not_stated`.

```
event_id,issuer_id,issuer_name,issuer_company_path,issuer_catalogue_path,announced_on,closed_on,date_precision,date_basis,milestones,event_type,stage_label,status,amount,currency,amount_qualifier,amount_basis,amount_text,rollup_key,counts_in_primary_cash,valuation_amount,valuation_currency,valuation_basis,valuation_text,lead_investors,participant_investors,source1_url,source1_publisher,source1_published_on,source1_locator,source1_title,source2_url,source2_publisher,source2_published_on,source2_locator,source2_title,source3_url,source3_publisher,source3_published_on,source3_locator,source3_title,notes,related_paths,reviewed_on
```

- An empty cell is `null`.
- `amount` and `valuation_amount` are plain numbers in units, without separators, symbols or suffixes.
- `counts_in_primary_cash` is `true` or `false`.
- `lead_investors`, `participant_investors`, `investors_role_not_stated` and `related_paths` are `;`-separated. Investors keep their order: leads, then participants, then role not stated.
- `milestones` is `;`-separated, with each entry as `date|precision|label`.
- A source block whose five cells are all empty is skipped. `source1_*` is the primary document.
- The issuer columns must agree across the rows of one maker.
- Example: `tools/fixtures/funding-tracker/pilots-ab.csv` (synthetic).
