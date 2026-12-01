# Integrator shortlist worksheet (template)

Private working document for one Robot integration diagnostic. Copy it into the order's private environment; never commit a filled copy, never publish it, and never paste customer information into the public catalogue. Procedure: [AGENTE, Integration options: three providers](../agente-robot-integration.md#integration-options-three-providers).

A draft with the gates already applied can be produced from the public atlas and a private case file kept outside Git:

```bash
node tools/integrator-shortlist.mjs --case <private-case.json> --out <file outside the repository>
```

The tool applies gates and explains confidence. It never scores, ranks or chooses. The reviewer chooses. It reads the humanoid Integrators directory only: for another robot class, set `robot_class` in the case and the tool stops with a routing note.

## Robot class recommended

- Robot class recommended by the diagnostic: humanoid / conventional industrial robot / AMR / cobot / other
- If it is not a humanoid, the three options must fit that technology and task. Build them by a separately sourced manual or wider search before payment, and record its scope here (sources searched, date, criteria). Apply the same territory, role, compatibility, evidence and disclosure checks. "Humanoid scope unconfirmed" in the directory is not a reason to exclude a provider from this search.
- Scope of the search:

## Case

- Order or request reference (private):
- Reviewer (role or name):
- Source cut-off date (YYYY-MM-DD):
- Diagnostic recommendation: proceed / postpone / stop
  - If postpone or stop, the options below address prerequisites (assessment, process or safety work) and must not trigger a robot purchase.
- Site country (and region if relevant):
- Task (from the fixed task list):
- Scope: the client needs a lead integrator / the client leads and needs specialists
- Services needed:
- Platform constraint (required, preferred or open):
- Budget as stated by the client (range or unknown):
- Client consent to contact suppliers: yes / no. Without consent, do not share the brief or any detail that identifies the client.

## Eligibility gates (before any comparison)

Fill one row per candidate considered. A candidate is an option only if every gate passes. An unknown or conflicting gate goes to "To resolve before payment".

| Provider | Catalogue status counted | Scope and role (lead, OEM-led, specialist) | Site service coverage named by a source | Platform compatibility | Services needed stated | Result |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | eligible / complement / to resolve / not an option |

Rules: a headquarters, a project location or a "documented case only" statement is not service coverage. A regional or worldwide statement is a question to resolve for this country. A platform that is only referenced, evaluated or on a roadmap is not compatibility. A specialist is a complement unless the evidence shows it can lead. The requested specialist exception and providers whose humanoid scope is unconfirmed are never options. No regional quotas.

## The three options

Repeat for options 1, 2 and 3.

### Option N: provider name (provider id)

- Scope and role: what this provider would do, and whether it leads, delivers under the robot maker (OEM-led, never presented as an independent system integrator) or complements a lead.
- Task: how its evidence relates to this task.
- Site service coverage and source: the statement, its source, locator and check date. If coverage is regional or unknown, it is not an option.
- Platform compatibility: platform named, evidence stage, and any qualifier.
- Relevant documented cases (one or two, at demonstration, trial, pilot or deployment stage; announced or planned work is listed apart and is not a case): project, stage, role, customer and site where public, results and conditions as the sources state them. A project shared with another option is one project. If none: "Explicit gap: no documented case for this task."
- Support: what is stated about maintenance, spares, response and training.
- Dependencies: other providers, the robot maker, the client's own team, software, safety approval.
- Commercial unknowns: price (and its kind: assessment, event rental, package, subscription or project; amounts of different kinds are never compared), availability, lead time, contract terms.
- Sources and date: every source with its locator, and the source cut-off.
- Confidence: high / medium / low, and why. High needs documented lead or OEM-led delivery, the site country named for this service and the task documented at pilot or deployment, or by a partner or customer. Medium: documented by the provider only, a demonstration or trial, coverage from the catalogue cell only, or a service gap. Low: only offered, or no documented case. Never a number.
- Next step: what the client should ask or verify next (for example, a scoped request for proposal once the client consents).

## Preferred option

- Preferred:
- Why, for this site, task and platform (not in general):
- What would change the choice:

## Complements

Specialists that could support a lead (software, safety, data, training, support), with their evidence. Not counted among the three options.

## To resolve before payment

Open gates (coverage, role conflicts, platform) and how each will be resolved, with the source to look for.

If fewer than three defensible options remain: resolve before payment, or record here the changed scope the client agreed in writing (date and summary). Never fill the list with providers that did not pass the gates.

## Conflicts of interest and sponsorship

Recorded separately for every provider considered: sponsorship, referral fees, commercial relationships with Integrarobot or the reviewer. A disclosure never changes eligibility or order.

## Supplier phase (separate)

Supplier replies, quotes and availability belong to a later phase, only with the client's consent, and do not change the report already delivered without a new review.
