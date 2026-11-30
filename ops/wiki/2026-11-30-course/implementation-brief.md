# Wiki course expansion

Updated: 2026-11-30. Owner: Claude implements and publishes; Codex prepares original content, coordinates and independently verifies.

Javier asked to review the humanoid robotics course presentations and begin adding Wiki concepts. He expressly authorized Codex to write the definitions. The product stays in English and retains the native Why Humanoid? dark design and encyclopedia article structure.

## First increment

Add 18 reviewed concept articles to the 10 already published. Retain every existing article and source field without editorial changes, and preserve the original reviewed packet under ops/wiki/2026-11-30/. The new complete reviewed corpus and its SHA will be supplied with the content receipt.

The18 new slugs are:

- humanoid-robot
- degrees-of-freedom
- end-effector
- computer-vision
- inertial-measurement-unit
- lidar
- slam
- bipedal-locomotion
- center-of-mass
- support-polygon
- physical-ai
- teleoperation
- imitation-learning
- reinforcement-learning
- sim-to-real-transfer
- domain-randomization
- vision-language-action-model
- world-model

Register four additional Wiki categories, keeping the two existing identities stable: Robot mechanics, Perception and sensing, Locomotion and control, and Robot learning. Humanoid robotics remains the broad cross-cutting category; its description must cover the expanded collection. Expected publication: 28 articles, 6 categories and 35 public Wiki routes including the index.

## Content and provenance

The course determines topic selection. The definitions and explanations are original and cite accessible public technical sources. Course slide URLs, IDs, transcripts, speaker notes, extracted source files and images are private local research material and must not enter the public repository or website.

Every lead, infobox row and paragraph retains the supplied citations. Maintain all contextual concept links and related-article links. Keep technical distinctions explicit: mechanical freedom versus actuator count; specific force versus position; vision versus broader perception; static support criteria versus dynamic balance; teleoperation versus autonomy; demonstrations versus rewards; a VLA policy versus low-level control; learned world models versus graphics engines; and randomization versus a guarantee of transfer.

The source file may be renamed to a general Wiki name if that is the smallest coherent implementation, but preserve the old packet and its history. Do not rewrite the initial 10 articles or invent model-specific performance claims.

## Integration

Start from the latest main and take only the new reviewed packet. Other project work is concurrent. Preserve all unrelated changes, including permanent URLs and recent imports.

Update the Wiki index title, lead, scope, search hints, category descriptions, metadata and agent-discovery summary so the site describes the broader robotics collection. Preserve the initial actuator collection attribution as history; do not imply that its seed article supports the new course-derived topics. Do not publish private course references in that provenance block.

Continue using the native renderer and CSS. No visual redesign is requested. Append new routes to the permanent registry, regenerate the sitemap and llms entries, and preserve all current routes. Wiki category navigation is separate from the catalogue navigation.

Update content snapshot expectations and the reviewed hash in tests. Preserve strict validation and escaping; do not weaken invalid-reference, reserved-ID or unavailable-link tests. Tests must cover all 28 articles and 35 routes. Any negative fixture that becomes a valid concept must use a deliberately nonexistent slug instead.

This is a static Wiki release. No catalogue import, Worker deployment, payment change, access change, API or MCP feature is required.

## Review and publication

Create an implementation PR, run required checks and report its exact head for Codex review. Publish after review acceptance and successful CI on that head, using the normal Pages workflow. Javier has authorized adding the concepts to the Wiki; no separate routine approval is pending.

Codex will verify all 35 live routes against the reviewed corpus, content and citation integrity, existing-article preservation, index/category coverage, search and reset behavior, representative new pages at 390 and 1366 pixels, printing, sitemap and discovery.

After public verification, create the required delivery closeout, validate it and integrate it into main. Report its ID and informe. Confirmation fields remain with their actual recipients.
