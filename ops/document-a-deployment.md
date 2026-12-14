# Document a deployment

Javier authorised the public release on 14 December 2026 after reviewing the private preview. This is a scoped, manual research and documentation service for manufacturers and integrators with a demonstrable installation. No new order, payment or intake system is introduced.

## Public surfaces

- `/deployments/document-a-deployment/`: offer, two deliverables, process, editorial boundary and local preparation outline.
- `/deployments/document-a-deployment/example/`: LOXXESS Bor executive example, explicitly not a commissioned case or service customer.
- `/deployments/document-a-deployment/example/evidence.json`: original public-source example record, not a catalogue export or import payload.
- `/deployments/document-a-deployment/preparation.txt`: blank preparation guidance, downloaded without submitting data.
- `/deployments/#document-a-deployment`: entry point and jump link.

The main CTA reaches preparation. A separate link leads to the existing `/contact/` page for a short scoping enquiry, with the subject “Document a deployment”. The contact page, endpoint, privacy text, mail workflow, service orders and Stripe remain unchanged. No enquiry is sent during verification.

Scope and a fixed quote are agreed before commissioned work starts. No new price, delivery deadline or guarantee is published. The fee covers research, verification against agreed evidence and documentation. Listing, rank, endorsement, certification and editorial coverage are not included. Editorial decisions and permissions are assessed separately.

## Evidence and privacy

The LOXXESS example is based on the [operator announcement of 8 December 2026](https://www.loxxess.com/en/press-releases/loxxess-is-testing-humanoid-robotics-for-palletizing-tasks/), checked on 14 December 2026. Its existing public case remains at `/deployments/ubtech-cruzr-s2-loxxess-bor-2026/`; no case, record, evidence grade or metric is added to the catalogue.

The example preserves the separation between Cruzr S2 stacking and MP2000 pallet transport, the dated pilot phase and unknown intervention, autonomy and performance measurements. Source attribution is not an independent performance audit. Unknown quantities remain null and have no inferred denominator. The public JSON is an original documentation example using the same core terms; the private catalogue-shaped working example and internal evidence readback are not published.

No third-party photographs, logos, videos or quotations are reproduced. Commissioned-case and media permissions have not been requested or established. The prospect list, internal effort estimate, commercial validation kit and outreach draft remain outside Git and the site.

## Maintenance and checks

Edit `tools/document-a-deployment-view.mjs` and `assets/document-a-deployment.css`, then run `node tools/build-pages.mjs`. The shared page wrapper supplies the real logo, category and service navigation, footer, canonical metadata and existing browser policy. The new views add no executable browser code or CSP exception. Both HTML routes are included in the sitemap.

Run the existing public-data guard, page build check, CSP tests/check, relevant deployment and service regressions, and `tools/verify-site.mjs`. Verify the live entry, both pages, preparation and JSON download, small and large widths, keyboard/CTA navigation and absence of submissions. The production record must follow real CI, Pages and public verification.

This release makes no master, D1, Worker, API/MCP, newsletter, diagnostic, selector or programme change. Standard site navigation and analytics are inherited; no additional tracking is introduced.

## Email-only operation (Javier, 14 December 2026)

All service management takes place by email: qualification, questions, scope, quote, written acceptance, evidence requests, factual review and delivery. Do not propose calls, video calls, meetings, calendar links or fifteen-minute conversations. Obtain any operator clarification in writing. Existing sent messages retain their historical text; apply this instruction to every new message and response.

Qualify demand through substantive written exchanges. An outbound email, automatic acknowledgement or request for information is not a paid commission. Read the current thread before replying; this update adds no automatic follow-up to silent contacts.

## Sponsored-content proposal (14 December 2026)

Javier raised content sponsorship as a possible positioning. A sponsored case would include a specifically agreed publication with visible sponsor disclosure, sourced claims, limitations and the required material permissions. Publication, distribution, use rights, fee and timing must be agreed in writing before commissioning. The sponsor may review facts and approve their materials; payment does not determine catalogue entries, ranks, recommendations or independent editorial conclusions.

This proposal does not silently replace the published documentation offer or its current publication boundary. No sponsored case has been commissioned or published through this update, no price or channel package is approved, and no new newsletter or social distribution is included. The LOXXESS public-source example remains unsponsored and is not a service customer.
