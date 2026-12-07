# Deployment Scope: native master contract, version 1

Frozen on 7 December 2026 for WH-PD3-20261207. Validator and vocabulary: `server/src/deployments/scope.js`. Any change to the headers or vocabularies is a new contract version.

## Tab and headers

Optional native tab titled exactly `Deployment Scope`. Row 1 holds these 13 headers, in this order, lowercase snake_case:

| # | Header | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| 1 | `scope_id` | text | yes | `dos_` followed by 12 lowercase hexadecimal characters, unique, never reused. |
| 2 | `deployment_id` | text | yes | An existing Deployments case (`dep_…`). |
| 3 | `element` | vocabulary | yes | `input`, `preparation`, `robot_subtask`, `output_check`, `exception`, `supervision`, `recovery`, `maintenance`, `other`. |
| 4 | `responsibility` | vocabulary | yes | `robot`, `human`, `shared` (robot with human assistance), `unknown` (the source was checked and does not establish who does it). |
| 5 | `statement` | text | yes | What the source states, attributed, at most 1000 characters, no markup. For `unknown`, what the source leaves open. |
| 6 | `conditions` | text | no | Conditions the source attaches (shift, site area, model version), at most 1000 characters. Empty means none stated. |
| 7 | `record_ids` | JSON array | yes | Distinct existing record IDs of the same case, for example `["rec_a","rec_b"]`. At most 50. |
| 8 | `source_url` | http or https URL | yes | Must equal the `source_url` of at least one cited record. Public host only; no credentials, no Google Docs or Drive. HTTP since the compatibility amendment below. |
| 9 | `source_locator` | text | yes | Section, paragraph, page or timestamp, at most 300 characters. |
| 10 | `attribution` | vocabulary | yes | Who makes the statement: `manufacturer`, `customer`, `integrator`, `third_party`, `media`, `not_stated`. |
| 11 | `limitations` | text | yes | What the statement does not establish, at most 1000 characters. |
| 12 | `review_state` | vocabulary | yes | `draft`, `reviewed`, `withdrawn`. Only `reviewed` reaches a reader. |
| 13 | `reviewed_on` | date | when reviewed | `YYYY-MM-DD`, not after the read date. |

Empty rows are ignored. Every other problem (unknown header, wrong order, unknown value, duplicate ID, a record of another case, a source that is not one of the cited records' sources, a missing review date) stops the import; nothing is partially applied.

## Meaning and limits

- One atomic row per scope element; several rows may describe the same element of a case (for example two sources).
- A step with no reviewed row is shown as **not documented**. It is not evidence that people or the robot do it. `unknown` rows record that the cited source was checked and leaves the responsibility open.
- No new rates, costs, intervention frequencies or achieved KPI values are created here: the statement quotes or paraphrases its source, attributed.
- A robot doing one step is never read as an unattended shift or the whole process.

## Access

Every field is subscriber-only (`PUBLIC_FIELDS['deployment-scope']` is empty). No value reaches a public page, public JSON, Git, the search index or an anonymous API response. Anonymous readers and Planner owners without a Deployments subscription see only that the case can be compared in Planner, never the scope rows. Rows stay in D1 (`premium_rows`, dataset `deployment-scope`); nothing is exported to `data/`.

## Import

Scoped import `deployment-scope`, alone, dry run first, then the real run, in TEST and then production. It validates the tab against the Deployments rows D1 serves (record IDs, case and source URL) and replaces only its own rows. Without the tab, the full import and every reader keep working and every step shows as not documented.

## Compatibility amendment, 7 December 2026

Requested by Javier after the data review found a genuine legacy public source whose HTTP page works and whose HTTPS certificate is invalid.

Compatibility boundary:

- Unchanged: contract version 1, the 13 headers and their order, every vocabulary, ID formats, access, import scope and storage. Existing reviewed rows whose `source_url` is a public HTTPS address keep their stored bytes and render exactly as before.
- Widened: `source_url` may also be a public `http:` address. It must still equal, character for character, the `source_url` of at least one cited record of the same case, so a scope row never introduces a source the catalogue does not already cite. The address is never rewritten to `https`, and nothing is fetched with TLS verification disabled.
- Tightened: source-host validation. The version 1 predicate accepted any `https:` host without credentials (except Google Docs and Drive), including local names, private addresses and IPv6 literals; such rows now stop the import. Rejected:
  - any scheme other than `http:` and `https:` (`javascript:`, `data:`, `file:`, `ftp:`…), credentials in the address, Google Docs or Drive, malformed addresses and hosts with an empty label;
  - IPv6 literals;
  - these IPv4 ranges, and only these (`SCOPE_NON_PUBLIC_V4` in the validator): `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4`; IPv4 shorthand (for example `0x7f.1`) is normalised before the check;
  - single-label hosts and the suffixes `localhost`, `local`, `internal`, `intranet`, `lan`, `home`, `corp`, `localdomain` and `home.arpa`.
- A fully qualified name with the terminal DNS root dot (`example.org.`) is validated without that dot, so `localhost.` or `svc.internal.` are rejected while a public `legacy.example.org.` remains valid. Only the check strips the dot; the stored `source_url` keeps its original bytes. No DNS lookup is made.

Readers: the subscriber Deployments case view and the Planner comparison label an HTTP source as **Source (HTTP)**, with the same escaping and `noopener noreferrer`. The label states the transport only; it is not a verification of the source or of its statement.

Out of scope: the Planner's own `work_scope` source links (entered by the user) still require HTTPS, and saved comparisons keep the catalogue records' original provenance.

Checks: `server/test/planner-pd3.test.js` (validator, synthetic rows) and `tools/test-deployment-scope-source.mjs` (rendered app, synthetic rows).
