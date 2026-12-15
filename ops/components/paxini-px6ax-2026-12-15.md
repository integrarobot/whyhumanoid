# CMP-TAC-005 (PaXini PX6AX GEN4): back into the master

The site and the API have published CMP-TAC-005 since November 2026, but the Components tab has no row for it. Plan `WP-20261215-paxini-components-01` adds the row with the same ID and with its figures read again in the original sources on 15 December 2026.

## Where the row goes

The product table ends at row 391. Row 392 is empty and row 393 starts the CATALOGUE NOTES block. The reader (`server/src/components/catalogue.js`) takes the first empty row as the end of the product table, so that empty row must stay.

| Layout tested in memory | Products read | Notes read | Related software |
|---|---:|---:|---:|
| Write on the empty row 392, nothing inserted | 416 (25 note rows read as products) | 0 | 1 |
| Insert one sheet row at 392, then write on it | 391 | 24 | 1 |

The second layout is the one to use: insert one blank row above the current row 392, extend the table to row 392 and write the plan there. The empty row moves to 393 and the notes start at 394. No product changes row or ID.

## What changes in the published record

- The sensing principle of GEN4 is recorded as not established. The site description in the metadata of paxini.com mentions a 6D Hall-array technology and names GEN3, not GEN4.
- No robot or hand is recorded as a confirmed user of GEN4.
- Model sizes, CNY prices, limits and supply voltage come from the maker page and the official store.
- All performance figures remain maker claims. No third-party certification was found.

## Sources and dates

The eight cited pages were read at 2026-12-15T16:10:55Z. The copies stay outside Git.

| Source | SHA256, first 16 characters | What it supports |
|---|---|---|
| Maker page | `e56d9aaa7b720163` | GEN4 specifications and sizes. It does not state a sensing principle |
| PaXini home page, metadata | `6bac515b926508e8` | 6D Hall-array technology for the range; names GEN3, not GEN4 |
| Official store | `083c93bbad85d799` | Model codes and CNY prices |
| TorqueMicro, distributor | `a88a77fce66cb955` | Repeats the maker's figures |
| Growbotics, directory | `2d2dec0146ad3f62` | A "$" range with no currency or model, kept in the notes only |
| Launch article | `1a07fe95a7b2fc09` | 18 August 2026 and 1.9 mm |
| DexH13 page | `45d71646bbdb28cc` | 1,140 units; it names ITPU GEN2, so no use of GEN4 is inferred |
| Community driver | `0d4a872225707bce` | GEN3 only |

## Written and read back

Codex wrote the 44 cells on 15 December 2026 after inserting one row at 392. A separate export at 16:23Z shows 391 products with 391 distinct IDs, an empty row 393 and the notes from row 394, with no difference from the plan. The product page and `data/preview/hardware.json` now come from that row.
