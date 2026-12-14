# Simulation-based robot evaluation: R2 review

Reviewed on 14 December 2026 against the supplied R2 entry and eight source records. The entry retains its content-review date of 13 December. This packet appends one article and eight source identities to the complete preceding corpus. All 32 earlier articles and 80 earlier sources are unchanged field for field; the previous packet and its SHA-256 remain checked in the regression suite. The canonical source and this combined packet have SHA-256 `8507a7e969b1c3dc0630edd0508a5064dd45ae79494792be8d8befe2427deed1`.

## Evidence and limits

- [GenSim](https://proceedings.iclr.cc/paper_files/paper/2024/hash/143ea4a156ef64f32d4d905206cf32e1-Abstract-Conference.html) and [Eureka](https://arxiv.org/abs/2310.12931v2) support task generation and reward-code iteration within existing simulators. Neither establishes that an LLM replaces a physics engine or validates deployment.
- [SIMPLER](https://proceedings.mlr.press/v270/li25c.html) supports paired simulation and physical evaluation, including the authors' reported scope of more than 1,500 evaluations across two embodiments and eight task families. The article keeps that scope and does not generalise it to all simulators or robots.
- [Physics-IQ Verified](https://arxiv.org/abs/2606.18943v1) concerns generated video against physical-video references. It is not a robot task-completion test.
- [Galli et al., section 4.2 and Figure 14](https://www.mdpi.com/2075-1702/14/8/884#sec4dot2-machines-14-00884) support the distinction between declared completion and independent inspection in a preliminary 30-cycle laboratory assembly study. The palletising passage is explicitly an example, without a measured palletising error rate.
- [Suhail Doshi](https://x.com/Suhail/status/2132146878385160535) is a prediction, cited only from the opening paragraphs visible in the official embed. No claim is made to have read the complete post.
- [Eric Li's official embed](https://platform.twitter.com/embed/Tweet.html?id=2131808004307886342) distinguishes the reported one-day industrial scene from the older quoted Blender scene. Re-reading the post and sampling the clip around 3:18 on 14 December confirmed the tooling and circuit-board view. The post provides no measured robot performance or sim-to-real validation.
- [RoboSimReady](https://arxiv.org/abs/2612.00957v1) is an independent preprint about simulation-asset readiness, including contact and interaction checks. It does not evaluate Eric Li's video or a physical deployment.

The article reuses the existing Peng, V-JEPA 2 and world-model sources without changing them. Its six related concepts resolve to existing articles. No catalogue record, benchmark, commercial term or access rule is added or changed.

## Validation and release boundary

The existing Wiki regression tests check the complete earlier corpus, the new citation backlinks, the category, the permanent address, the sitemap, llms.txt and search by the new alias. Seven Wiki tests and seven CSP tests pass locally, as do the generated-page check, public-data guard and CSP check. The real-browser verifier passes 159 of 159 checks, including the new article at 320, 390, 768 and 1366 pixels, its alias and all eight paragraphs and eleven references without JavaScript. Its stale fixed count is updated from 31 to 33. A hidden local-browser read also confirms the exact article route, citation return and alias result.

This is a review candidate: a PR and passing CI do not establish publication. Normal approval is required before merging, followed by Pages completion and a public readback of the exact route.
