// What a followed change can affect in an assessment (WH-AGENTS P2, ops/watchlists/README.md, "Decision impact"). One
// vocabulary shared by commercial offers (offer-events.js) and reviewed software events (software-events.js). It points
// at the conclusions to reopen; it never approves, scores, edits a plan or sends anything.
export const SITE = 'https://whyhumanoid.com';

export const DECISIONS = Object.freeze({
  technical_fit: 'Technical fit',
  integration: 'Software interface and integration',
  availability: 'Availability and access',
  commercial_route: 'Supplier and commercial route',
  responsibilities: 'Who does what',
  economics: 'Economics',
  safety: 'Safety review',
});
export const ACTIONS = Object.freeze({
  revisit: 'Revisit the earlier conclusion',
  recheck: 'Recheck against your own case',
  hold: 'Do not rely on this yet',
  no_change: 'Earlier conclusion not affected',
});
export const IMPACT_NOTE = 'These are the parts of an assessment this change can affect. Nothing is approved, no saved plan is changed and nobody is notified: you decide what to update.';

export const impactView = (rows) => rows.map(({ decision, action, reason }) => ({ decision, decision_label: DECISIONS[decision], action, action_label: ACTIONS[action], reason }));
