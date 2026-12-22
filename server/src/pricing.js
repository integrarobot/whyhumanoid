// The data subscription plan: US$100 per year, billed annually, no free trial (Javier, 24 Nov 2026: the currency
// changes from EUR to USD, not the interval). Since 22 Dec 2026 Deployments and Components are free in full
// (server/src/access/matrix.js) and no new subscription is sold (LIVE_SALES_OPEN below); existing subscriptions keep
// their Planner and agent access, contract and renewal. Checkout is refused unless the Stripe price behind
// STRIPE_PRICE_ID matches this exactly. Subscriptions bought at the former EUR 100 per year price keep their contract,
// currency and renewal price: their price ids are listed in STRIPE_LEGACY_PRICE_IDS so the webhook keeps granting and
// ending their access (billing.js). They are never migrated, cancelled or charged by this code.

import { SUBSCRIPTION } from './access/matrix.js';

// Javier authorised reopening new data-subscription sales at US$100 per year on 24 Nov 2026, once the new format was
// published and verified and a matching live USD price existed. All three held on 24 Nov 2026 (site and Worker
// verified, live price price_1UfGNgAcMngkWs5CkdCMYC1j in server/wrangler.toml), so live checkout is open. Setting this
// back to false closes new live sales (checkout answers 503 'offer_in_review') without touching existing subscriptions,
// the webhook, the billing portal or Stripe test mode. Custom company reports follow their own switch (orders/services.js).
// Javier, 22 Dec 2026: new data-subscription checkouts stop, because the whole Deployments catalogue is now free.
// Existing subscribers, legacy EUR contracts (STRIPE_LEGACY_PRICE_IDS), renewals, the webhook and the billing portal
// are unaffected; nobody is charged, cancelled, refunded or migrated by this switch.
export const LIVE_SALES_OPEN = false;

// The plan id is kept: existing subscriptions and their records refer to it.
export const PLAN = Object.freeze({
  id: 'deployments-components-annual',
  name: SUBSCRIPTION.name,
  description: 'Deployment Planner and authenticated agent access for existing subscribers. Deployments, Components and all other catalogue categories are free. Not sold to new customers since 22 Dec 2026.',
  currency: 'usd',
  unitAmount: 10000,
  interval: 'year',
  intervalCount: 1,
  display: 'US$100 per year',
  billing: 'Billed annually. No free trial.',
});

// Returns a list of problems; an empty list means the Stripe price matches the plan.
export function checkStripePrice(price, { mode }) {
  const problems = [];
  if (!price) return ['price not found'];
  if (price.active !== true) problems.push('price is not active');
  if (price.type !== 'recurring') problems.push(`type is ${price.type}, expected recurring`);
  if (price.currency !== PLAN.currency) problems.push(`currency is ${price.currency}, expected ${PLAN.currency}`);
  if (price.unit_amount !== PLAN.unitAmount) problems.push(`unit_amount is ${price.unit_amount}, expected ${PLAN.unitAmount}`);
  if (price.recurring?.interval !== PLAN.interval) problems.push(`interval is ${price.recurring?.interval}, expected ${PLAN.interval}`);
  if ((price.recurring?.interval_count ?? 1) !== PLAN.intervalCount) problems.push(`interval_count is ${price.recurring?.interval_count}, expected 1`);
  if (price.recurring?.usage_type && price.recurring.usage_type !== 'licensed') problems.push('price is metered');
  if (price.livemode !== (mode === 'live')) problems.push(`price livemode is ${price.livemode}, key mode is ${mode}`);
  // No free trial (Javier, 16 Nov 2026).
  if (Number(price.recurring?.trial_period_days ?? 0) > 0) problems.push(`price has a ${price.recurring.trial_period_days}-day trial`);
  return problems;
}
