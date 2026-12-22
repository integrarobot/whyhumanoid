// Access to premium data is decided here and nowhere else.
// A subscription grants access only while Stripe reports it active AND its paid period has not ended.
// There is no free trial (Javier, 16 Nov 2026): a trialing, incomplete, past_due, unpaid or canceled subscription
// gives no access. Cancelled-at-period-end keeps access until that date.

import { SUBSCRIPTION } from './access/matrix.js';
import { communityState } from './community/access.js';
import { isInternalEmail } from './access/internal.js';

// The one subscription product (server/src/access/matrix.js). Since 22 Dec 2026 Deployments and Components are free
// to everyone; existing subscriptions keep this entitlement (Planner and agent access) unchanged.
export const PRODUCT = SUBSCRIPTION.product;
const ACTIVE_STATUSES = new Set(['active']);

export async function getEntitlement(db, accountId, product = PRODUCT) {
  return db
    .prepare(
      `SELECT status, current_period_end, cancel_at_period_end, stripe_subscription_id
         FROM entitlements WHERE account_id = ? AND product = ?`,
    )
    .bind(accountId, product)
    .first();
}

export function hasAccess(entitlement, now) {
  return Boolean(
    entitlement && ACTIVE_STATUSES.has(entitlement.status) && Number(entitlement.current_period_end) > now,
  );
}

// The one access decision for an account (3 Dec 2026), used by every premium path: browser sessions, agent API keys,
// MCP, search, full rows, relations, task plans, the Planner's own cases and the assistant's catalogue scope.
//   - 'internal': the signed-in address is named exactly in INTERNAL_ACCESS_EMAILS (server/src/access/internal.js);
//   - 'subscription': an active, unexpired Stripe subscription (hasAccess above);
//   - 'none': neither.
// account: { accountId, email } as authenticate() returns it, or null. Never changes any stored record.
export async function accessOf(db, config, account, now) {
  if (!account) return { active: false, source: 'none', entitlement: null };
  const entitlement = await getEntitlement(db, account.accountId);
  if (isInternalEmail(config, account.email)) return { active: true, source: 'internal', entitlement };
  const active = hasAccess(entitlement, now);
  const community = await communityState(db, config, account, now);
  return { active: active || community.active, source: active ? 'subscription' : community.active ? 'community' : 'none', entitlement, community };
}

// The same decision from an account id alone (the address is read from the account).
export async function accessOfAccountId(db, config, accountId, now) {
  const row = accountId ? await db.prepare('SELECT id, email FROM accounts WHERE id = ?').bind(accountId).first() : null;
  return accessOf(db, config, row ? { accountId: row.id, email: row.email } : null, now);
}

// Whether the owner of this account has internal access (for the Planner rights of the account's own cases).
export async function isInternalAccountId(db, config, accountId) {
  if (!config?.internalAccessEmails?.length || !accountId) return false;
  const row = await db.prepare('SELECT email FROM accounts WHERE id = ?').bind(accountId).first();
  return Boolean(row && isInternalEmail(config, row.email));
}

// What the account screen shows. A Stripe subscription keeps its own status, period end and cancellation; internal
// access says so and carries no period, renewal or price, with any subscription the account also holds described apart.
// access: the result of accessOf.
export function describeAccess(access, now) {
  if (access?.source === 'internal') {
    return { active: true, status: 'internal', source: 'internal', ...(access.entitlement ? { subscription: describeSubscription(access.entitlement, now) } : {}) };
  }
  if (access?.source === 'community') return { active: true, status: 'community', source: 'community', activated_at: access.community.activated_at, current_period_end: access.community.expires_at, auto_renews: false, ...(access.entitlement ? { subscription: describeSubscription(access.entitlement, now) } : {}) };
  const subscription = describeSubscription(access?.entitlement ?? null, now);
  return access?.community?.activated_at ? { ...subscription, community: access.community } : subscription;
}
function describeSubscription(entitlement, now) {
  if (!entitlement) return { active: false, status: 'none', source: 'none' };
  const active = hasAccess(entitlement, now);
  return {
    active,
    status: entitlement.status,
    source: active ? 'subscription' : 'none',
    current_period_end: Number(entitlement.current_period_end),
    cancel_at_period_end: Boolean(Number(entitlement.cancel_at_period_end)),
  };
}

// Upsert guarded by event time so an older Stripe event can never overwrite a newer state.
export async function upsertStripeEntitlement(db, row) {
  const result = await db
    .prepare(
      `INSERT INTO entitlements
         (account_id, product, source, stripe_subscription_id, status, current_period_end,
          cancel_at_period_end, last_event_created, updated_at)
       VALUES (?, ?, 'stripe', ?, ?, ?, ?, ?, ?)
       ON CONFLICT (account_id, product) DO UPDATE SET
         stripe_subscription_id = excluded.stripe_subscription_id,
         status = excluded.status,
         current_period_end = excluded.current_period_end,
         cancel_at_period_end = excluded.cancel_at_period_end,
         last_event_created = excluded.last_event_created,
         updated_at = excluded.updated_at
       WHERE excluded.last_event_created >= entitlements.last_event_created`,
    )
    .bind(
      row.accountId,
      row.product ?? PRODUCT,
      row.subscriptionId,
      row.status,
      row.currentPeriodEnd,
      row.cancelAtPeriodEnd ? 1 : 0,
      row.eventCreated,
      row.now,
    )
    .run();
  return Boolean(result?.meta?.changes);
}
