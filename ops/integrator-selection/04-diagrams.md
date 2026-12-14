# Integrator selection: specific diagrams

Version 0.1.0, reviewed 2026-12-14. These two views adapt the execution and G0–G5 lifecycle concepts to this agent; they do not reproduce the generic source slides.

The lifecycle image preserves the initial draft-delivery state. Later limited publication authorisation is recorded in [release scope](release-2026-12-14.md); actual use acceptance and measured utility are still pending.

## Execution

![Manual selector, evidence review and native Planner save](diagrams/execution.svg)

The buyer supplies a bounded brief, the deterministic selector reads dated public evidence, and a proposal remains unsaved until the buyer chooses a native Planner case and confirms. Reopening checks evidence fingerprints. Original-page availability and truth still require manual review.

## Development and acceptance lifecycle

![G0–G5 with actual and pending states](diagrams/lifecycle.svg)

G0 is defined, G1 is proposed, G2 has fictional technical evidence. G3 actual installation and G4 owner-accepted use are pending. G5 is an operating proposal. No threshold, savings or pilot acceptance is fabricated.

## Visual source and reproducibility

The diagrams use the original `assets/whyhumanoid-logo.svg` without recreating its mark, brand amber `#F0A23B`, dark `#121212`, the site's background/bone palette, Instrument Serif and Instrument Sans with JetBrains Mono labels. Font outlines preserve the real typography in standalone SVG; text is retained in accessibility labels. The generator is `tools/integrator-selection-diagrams.py`, using the actual approved font files through `--font-dir` and an output path through `--out`. No model-generated brand symbol or alternative palette is used. Generated diagrams require a visual legibility review, not merely a successful build.
