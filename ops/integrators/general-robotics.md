# General robotics providers in Integrators

Status: proposed on 24 December 2026, code only. No provider uses it yet, so the published snapshot is unchanged. Activation needs Codex's review and a free workbook writer turn.

## What changes

- One new `CATALOG STATUS` value: `General robotics provider; no humanoid scope established` (class `general`, evidence group `general_robotics`). The native tabs keep their 26, 15 and 16 columns.
- `HUMANOID PLATFORMS`, `HUMANOID CLAIM STATUS` and `HUMANOID PROJECT` must say "Not established" or "Not established in reviewed sources" (case insensitive, optional "the" before "reviewed", optional final period) for that status, or the import fails. A provider with humanoid evidence has another status.
- `counts` and `coverage` in `data/integrators/atlas.json` leave these providers out, so earlier figures keep their meaning. `counts.general` holds their providers, projects and capabilities. `providers`, `projects` and `source.rows` hold everything. A project with a general participant carries `scope: "general"` and is counted once, also when a listed exception takes part. If a humanoid provider takes part, the export stops until a person reviews it.
- `SERVICE COVERAGE` gives a territory only when a clause holds nothing but country or region names and words such as "all of" or "stated by the provider". An address, an installation, a part of a country or an exclusion gives none. The same rule reads the territory of their linked statements. Other statuses are read as before.
- The page lists them in their own block. Filters and the comparison of up to three work as for the rest. They never enter a humanoid shortlist, the selection proposal, robot pages, the Spain answer or the evolution chart.

## Kinds of provider

Read from the existing cells, with no new vocabulary: "Independent system integrator" and a lead delivery; "Manufacturer; OEM-led delivery…" for a maker of its own systems; "Distributor"; a named specialist (software, vision, a sector). Never add "integrator" to a manufacturer or distributor without a source that states it.

## A maker already in Other Robots

Add `integrator_provider_id` to its entry in `tools/other-robots-makers.json`, in the same release as its Integrators row. It keeps the company id, page and address. Without the declaration the build stops at the duplicate. The websites must match.

## Release order

1. Review and merge the code. Deploy the Worker first: the current one refuses the new status and would fail the import.
2. Open every cited page. Recompute the plan's rows from a fresh workbook read. Only the designated writer for the verified turn writes and supplies the receipt.
3. Fresh readback; `export-database --only integrators`, `export-integrator-evidence`, the reviewed group and basis in `tools/integrators-review.json`, `reviewedSites` in `tools/integrators-view.mjs` for published sites, the maker link when it applies, and the eight criteria of each provider in `tools/integrator-decision-review.json`.
4. Build, checks, one scoped `integrators` import with a dry run first, then web, API and MCP verification.

Rollback before the import: revert the code. After it: remove the rows from the workbook and re-import before going back to a Worker that does not know the status.

## Tests

`tools/test-integrators-general.mjs` (run by `tools/test-integrators.mjs` in CI) and `server/test/integrators.test.js`, with fictional rows only.
