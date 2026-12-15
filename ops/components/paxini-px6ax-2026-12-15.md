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

- The sensing principle is no longer an inference: PaXini describes its tactile range as a 6D Hall-array technology. Its GEN4 page does not repeat that statement.
- Model sizes, CNY prices, limits and supply voltage come from the maker page, the official store and one distributor.
- All performance figures remain maker claims. No third-party certification was found.
