# AGENTE in robot integration diagnostics

Updated: 2026-12-01. Owner: Integrarobot. Applies to future Robot integration diagnostic reports. Revision 3, authorised by Javier on 1 December 2026: revision 2 after the AI operating system review, plus the required three-provider integration options section.

Public explanation: [Deployments: AGENTE](https://whyhumanoid.com/deployments/#agente). Origin: [Javier Martín's AGENTE framework](https://www.integrarobot.com/p/agente-un-framework-para-usar-la), including its six-stage infographic. This is our working method for analysis and pilot planning. The diagnostic delivers a company-specific decision and test plan; it does not itself execute a physical pilot or establish that a robot has been deployed.

Use the customer's submitted brief, report language and approved Why Humanoid? PDF template. For new company requests, collect and review the private intake before offering payment. Once approved, email the private payment link; confirmed payment starts the 24-hour PDF delivery period. Preserve original terms for legacy orders. Do not start a physical test or contact a third party merely because this method calls for a plan. The six stages order the work, while reviewed outcomes feed back into the context and, where needed, the goal.

## The six report outputs

| Stage | Apply it to the client's decision | Include in the report |
| --- | --- | --- |
| A: Align the goal | Define the business decision, decision owner, baseline, target and acceptance criteria. Map the full process and relevant dependencies so a local improvement does not simply move a bottleneck. Compare meaningful alternatives without presupposing a humanoid is best. | Decision brief and success criteria: scope, current performance, expected value, alternatives and assumptions. |
| G: Gather context | Build shared context from the workflow, environment, task variability, people, systems, rules, exceptions and past decisions. Use relevant Deployments cases with their sources, dates, robot version and conditions. Assign owners and validity to context items; show gaps. | Process map and reviewed context: known facts, client statements, source claims, assumptions, discrepancies and open questions. Explain limits when transferring evidence from another site. |
| E: Equip the agent | Select useful tools, analytical models, skills, simulators and connections to existing systems. Keep company knowledge portable and models or suppliers replaceable where possible. Specify access, allowed actions, approval limits and the point where people receive or act on results. | Tool, connection and access plan, candidate approaches and unresolved dependencies. Do not claim a tool was run if only proposed. |
| N: Navigate in loops | Plan an explicit act, observe and correct cycle. Define events and thresholds that trigger review. Record changes between versions and stop conditions: success, resource limit, lack of progress, insufficient evidence or human review. | Test plan with review triggers: hypothesis, baseline, permitted change, setting, acceptance criteria, reviewer and stop conditions. Separate simulation, proposed physical tests and observed results. |
| T: Tie agents together | Coordinate people, systems and agents across the relevant functions. Specify who proposes, reviews, approves, executes, stops and answers for each decision and handoff. Use several agents only when useful. | Responsibilities and handoff map, including a named human decision owner or an explicit role still to be assigned. A report need not use multiple agents to apply this stage. |
| E: Evaluate and evolve | Compare accepted results and total costs with the baseline under matching conditions. Decide whether to proceed, change or stop. Turn reviewed findings into proposed context, rule, test or procedure updates with an owner. | Value scorecard and next decision, including cost per accepted task where estimable and a reviewed learning record. Unmeasured costs or savings remain assumptions or scenarios. |

## Shared context and two different maps

The knowledge map describes how the business works: processes, tasks, machines or systems, constraints, definitions, exceptions and their relationships. The work map assigns responsibilities and routes decisions or actions between people, systems and agents. Keep these maps distinct even if they refer to the same process.

Start with the smallest context needed for the decision. A simple versioned process map and rule register may be enough; a full enterprise ontology or new platform is not a prerequisite. Leave source data in its existing system where practical and reference it through authorised connections.

For each material context item, record its definition or value, source, applicable site or task, operating conditions, date or version, review status, validity and accountable owner. Mark missing information explicitly. Keep the customer's private context within the agreed permissions; public deployment evidence and private customer information remain separate. Do not reuse private information across clients.

## Events, decisions and bounded loops

Distinguish the agent's analysis loop from the improvement loop for the operating process. A better text response is not evidence that a physical robot performs better. Event-driven management does not remove physical-system controls or justify delegating new authority to an agent.

For each proposed test or operational change, record:

- The question or hypothesis, baseline and expected result, with assumptions identified.
- The signal or event that starts the cycle, its threshold, measurement window and evidence source.
- The action permitted, its limits and the setting: analysis, simulation, bench test, supervised pilot or operation.
- Who proposes, checks, authorises, executes and can stop the action; identify the human accountable for the decision.
- The result, quality or acceptance check, interventions and incidents, with comparable conditions.
- What changed between versions, who reviewed it and the resulting go/change/stop decision.

If a responsible person or an authority boundary is unknown, record it as a prerequisite to resolve. Do not invent a named owner. Revisions triggered by exceptions complement any required checks and reviews; they do not automatically replace them.

## Cost per accepted task

Use a common period, task scope, currency, operating conditions and acceptance definition for the candidate and the baseline:

`Cost per accepted task = attributable costs for the period / tasks meeting the acceptance criteria in that period`.

Include the relevant robot rental or allocated depreciation, integration cost allocation, software and AI usage, energy, operation, maintenance, supervision and additional incident costs. State the allocation basis, asset life or utilisation assumptions and which costs are measured, quoted or estimated. Do not mix the full asset purchase price with a period's operating costs without an explicit allocation.

Do not count the same person, repair, rejected task or downtime cost twice. Report lost-output opportunity cost separately from cash and allocated costs, and explain any scenario that combines them. If downtime already reduces accepted output, do not automatically add the sales value of that missing output to the numerator.

If accepted output is zero or unknown, the ratio is not estimable. State the gap and the pilot measurement needed rather than dividing by zero, filling the denominator or importing another site's result. Use transparent ranges where inputs support them; do not promise returns. Compare quality and interventions alongside cost, not cost alone.

## Reviewed learning and feedback

Each material finding should have a source, date, operating conditions, owner and review status. Record the change it supports in a rule, data item, test, procedure or decision, and what remains uncertain. Preserve the prior version and the reason for the change. A saved conversation alone does not establish learning and does not imply model retraining.

Return the finding to G, Gather context. Revisit A, Align the goal, if it changes the business question, scope or target. A failed test can be useful evidence; keep its limits and conditions. In a planning-only diagnostic, deliver a proposed learning record and explain what will be completed after a test, rather than inventing outcomes.

## Integration options: three providers

Required in every Robot integration diagnostic from 1 December 2026 (authorised by Javier). The final section of the report presents three case-specific integration options and one preferred option. It applies to the integration diagnostic only: the Industrial diversification report may reuse the same ecosystem evidence, but this three-provider rule does not apply to it.

Use the public [Integrators](https://whyhumanoid.com/integrators/) evidence (catalogue, capability statements, project dossiers) and the private case. Keep the shortlist in the private report and order environment with its source cut-off date and reviewer. Never publish customer data, the brief or the shortlist. Work from the reusable [shortlist worksheet](integrator-shortlist/worksheet-template.md); `node tools/integrator-shortlist.mjs --case <private case> --out <outside the repository>` drafts it with the gates applied.

### Another robot class

The three providers must fit the technology and task the diagnostic recommends. If AGENTE recommends another robot class (a conventional industrial robot, an AMR or a cobot) rather than a humanoid, choose three providers for that technology: never force three humanoid providers. The public Integrators directory and `tools/integrator-shortlist.mjs` cover the humanoid Integrators directory only. For another robot class, build the shortlist by a separately sourced manual or wider search before payment, explain the scope of that search in the report, and apply the same territory, role, compatibility, evidence and disclosure checks. A provider listed in the directory as "humanoid scope unconfirmed" is not ineligible for a conventional-robot project for that reason. The directory's humanoid admission rule does not change.

### Eligibility gates first

Apply the gates before any comparative judgement. A provider is an option only if all pass:

1. Catalogue status: a humanoid-specific provider. The requested specialist exception and providers whose humanoid scope is unconfirmed are never options.
2. Scope and role: when the client needs a lead, lead or OEM-led delivery documented or offered by a linked source. OEM-led delivery is named as such and never presented as an independent system integrator: integration by a provider whose reviewed Roles cell states OEM-led reads as OEM-led. A specialist is a complement unless the evidence shows it can lead. If the client leads integration, specialists qualify for their service. Conflicting role evidence (an offer to lead contradicted by a documented specialist role in a project for this task) is resolved first.
3. Site service coverage: a source names the site's country as a service territory. A headquarters, a project location, a "documented case only" statement, a regional statement ("Europe", "North America") or "worldwide" is not coverage of this country: it is a question to resolve with a source.
4. Platform compatibility: when the platform is constrained, a source names it without a roadmap, evaluation or reference-only qualifier.
5. Services: the services needed are stated; a gap is recorded as a dependency or a complement.

### Each option states

Scope, role and task; site service coverage and its source; platform compatibility; one or two relevant documented cases, or an explicit gap; support; dependencies; commercial unknowns (price kind and amount as published, availability, lead time); sources with locators and dates; and the next step.

A documented case is a demonstration, trial, pilot or deployment. Announced or planned work is listed apart as planned, whoever reports it, and never counts as a delivered case. Confidence is high, medium or low, explained in words. High needs documented lead or OEM-led delivery, the site country named for the service and the task documented at pilot or deployment, or by a partner or customer. Medium covers provider-only documentation, a demonstration or trial, coverage only from the catalogue cell, or a service gap. Low covers offers without documented delivery or no documented case. No numeric scores.

### What the section never does

- No regional quotas and no universal best companies: the options fit this site, task and platform.
- A project shared by several providers is one project; two options that rely on it are not independent evidence.
- Conflicts of interest and sponsorship are recorded separately for every provider considered and never change eligibility or order.
- Prices of different kinds (assessment, event rental, package, subscription, project) are never compared as if they were the same thing.

### Fewer than three defensible options

Resolve before payment: look for sources for the open gates or widen the search. Otherwise agree a changed scope with the client in writing before payment and record it in the worksheet. Never fill the list with providers that did not pass the gates. The review, approval and payment flow and the 24-hour delivery from confirmed payment are unchanged.

### Postpone or stop

If the recommendation is to postpone or stop, the three options address prerequisites (process stabilisation, assessment, safety, data) rather than trigger a robot purchase.

### Supplier contact

Supplier replies, quotes and availability are a separate phase after the report. Contact suppliers only with the client's consent, and never disclose the private brief without it.

## Final review and private delivery

Give a clear recommendation, including postponing robot integration when evidence or prerequisites are insufficient. Increase physical autonomy through information, design, simulation, bench tests, a supervised pilot and deployment only as the evidence supports it.

Before producing the final PDF, confirm that all six outputs are present or marked with a specific unresolved gap, and that the integration options section has three options and one preferred (or a recorded, client-agreed scope change). Check the baseline and decision owner, context provenance and validity, access boundaries, review triggers and stop conditions, responsibilities, cost basis and the feedback path. Keep observed results, statements by the client or vendor, our inference and proposed tests distinct. Simulated results do not establish physical performance, and deployment elsewhere does not establish feasibility at this site.

The report delivers analysis and a plan under the existing service and deadline. Its completion does not mean a pilot has been executed or a robot deployed. Review every PDF page and deliver through the existing private order process.

## Method reference

This revision draws on Asutosh Padhi, Brian Elliott, Daniel Swan, Kim Baroudy and Vik Sohoni, *The AI operating system: A new way for CEOs to run the enterprise*, QuantumBlack, AI by McKinsey, October 2026, especially pages 4-8 and 11-12. Its ideas on shared context, decision rights, reusable knowledge and full costs are adapted here to robot integration. Its anonymous cases, productivity claims and rollout timings are not evidence of AGENTE results or promises to customers. AGENTE remains Integrarobot's working method rather than a claim that an enterprise software platform has been installed.

[Operator procedure](informes-a-medida.md)

## Information collection and sufficiency review

Use the versioned integration intake (`GET /v1/reports/questionnaire/humanoid-adoption-assessment?intake=1`). It covers all six outputs above, plus rules and exceptions, source owners and dates, authorised process evidence, tool permissions, team readiness, decision rights, simulation hypotheses, review triggers, economic assumptions and learning gaps. The original process-first article is [A method for integrating robots](https://www.integrarobot.com/p/un-metodo-para-integrar-robots).

Read the full submission emailed to support and its private operator record. Check that the actual end-to-end process, candidate tasks, baseline, operating constraints, desired decision and responsible team are understandable. Unknowns can support a bounded recommendation or a measurement plan; they cannot support an invented ROI or validated robot performance. Ask for clarification if they prevent a useful report. Photos and videos are optional, subject to permission; never require a physical pilot before preparing the diagnostic.

Approve only the reviewed revision. Approval emails the payment link. Asking for more information reopens the draft; resubmission creates a new immutable revision requiring another review. Distinguish a process model from a robot simulation with validated physical inputs. Document the expected test before proposing a simulator or robot purchase. The report plans work; it does not certify or execute a deployment.
