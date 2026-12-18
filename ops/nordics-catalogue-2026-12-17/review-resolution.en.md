# PR 952: correction after the read-only review

Updated 18 December 2026. This correction changes code, tests and the public handoff only. The content plan and private payload are deliberately not rebased without a native preparation. Their original basis and hashes remain historical.

| Finding | Resolution |
|---|---|
| F1 | The matching state.json handoff is awaiting_preparation. preparation-handoff.json declares the conditional Components A:AS insertion, recorded/expected block positions, Software target frame, grid capacity, native metadata receipt, rebase and pre-write gates. No preparation receipt exists and no write is approved. The parser rejects a notes/software marker absorbed into physical products; preflight validates simulated products and related software, the CLI simulate command applies that gate, and readback validates the resulting block. Fixed diagnostics do not reveal an unpublished note. No. 391 is a display ordinal, not sheet row 393 or the product count. |
| F2 | DATASETS resolves both Components datasets to free. Updated only stale HMAC documentation/comments; access policy is unchanged. Regression checks retain Deployments/internal-column protection. |
| F3 | The handoff names the existing software-other-robots scope, exact-ID component-links-products path for CMP-ULS-001, and separate static Other Robots Atlas export. Future D1 operations require scoped dry runs and real quota/queue checks; static export is not a D1 import. All are deferred. |
| F4 | The regression now pins the entire eight-task list, including cultivate in its intended position. |
| F5 | The master contract's main task list now includes cultivate with the appendix's meaning and limitations. |
| F6 | An offline comparison of the already-captured private basis and proposal confirms every prior MTS source is retained (two to four), platforms/project evidence are identical, and all prior limitations remain except the superseded website-not-verified wording. The Fermator and territory caveats remain. Only the sanitised result is public in review-confirmations.json. This is not a current native readback; that remains mandatory before any future write. |
| F7 | Reopened the original LinkedIn article on 18 December: its header explicitly says Published Dec 17, 2026. That supports the unchanged publication date independently of the review date. The exact URL/locator is in review-confirmations.json. |

The recorded positions may have changed through concurrent work. No one should execute this historical content plan directly: reread the current native metadata, perform and check an authorised preparation, rebase the unwritten plan and payload, and only then seek promotion to awaiting_write through the normal workflow. This PR authorises none of those native or production actions.


## Non-blocking follow-up N1 from the second review

The second read-only review approved commit d311f49cd4 and considered F1–F7 resolved within the stated scope. It also identified a pre-existing, non-blocking gap: without the separator between notes and related software, the software marker/header/entries could be consumed as notes.

This follow-up closes that gap in the same parser with a fixed-text error when RELATED SOFTWARE appears inside the notes loop. Two synthetic regressions reproduce the previous silent absorption and require both direct import parsing and workbook preflight/readback to reject it without disclosing note text. The contract now names the two guarded block boundaries precisely. This changes neither valid block layouts nor access, plan values, native preparation or publication status.


## Authorised incorporation continuation, 18 December 2026

Javier subsequently authorised incorporation of the sixteen reviewed candidates through the normal native and publication workflow. NestAI remains excluded; existing 1X and Trener identities remain untouched. Native preparation is now performed and read back, with its sanitised evidence in `native-preparation-receipt.json`. The unwritten plan is rebased against that prepared master: 46 operations, 615 cells, same candidate/source identities. Components uses row 443 after concurrent product additions, preserves separator 444 and notes/software blocks; models start at 206, cases at 32 and Software list/enrichment at 194/212. All original native values/metadata are preserved; separately documented live quote recalculations do not expand the strict write-plan exception. No content has been written, imported or published yet. Earlier review sections above remain historical. Same-head independent review, CI, main-plan binding and fresh native preflight still gate the write; production imports additionally require the real quota/queue checks.
