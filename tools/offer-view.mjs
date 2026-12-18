// The two premium paths (Javier, 24 Nov 2026), in one place for the home page, Deployments, Components and /subscribe/:
//   A. Full data access: one data subscription, US$100 per year billed annually, no free trial (server/src/pricing.js).
//      Research and data, not a personalised recommendation.
//   B. Custom company reports: Integrarobot's analysis and judgement for one company, EUR 1,000 plus VAT each as a one-off payment,
//      separate from the subscription, no subscription prerequisite. Ordering opens with REPORTS_LIVE_OPEN
//      (server/src/orders/services.js); before that the block says "Not available to order yet". The wording before
//      payment (BEFORE_PAYMENT) is always shown with the reports.
// Whether new subscriptions can be bought is LIVE_SALES_OPEN (open since 24 Nov 2026); when false the subscription says it opens soon.

import { SERVICES, SUBSCRIPTION } from '../server/src/access/matrix.js';
import { LIVE_SALES_OPEN, PLAN } from '../server/src/pricing.js';
import { BEFORE_PAYMENT, REPORT_LIMITS, REPORTS_LIVE_OPEN } from '../server/src/orders/services.js';
import { SUPPORT_EMAIL } from '../server/src/support.js';
import { DELIVERY as DV_DELIVERY, PATHS as DV_PATHS, PRICE as DV_PRICE } from './diversification/offer.mjs';

// Industrial diversification package (WH-DIVERSIFICATION-ES-20261216, revision 3, draft): EUR 1,000 per company and
// seven days from receipt of the completed questionnaire. The wording before payment (BEFORE_PAYMENT) now names the report it applies to.
const DIVERSIFICATION_ID = 'component-manufacturing-study';
export const reportPriceText = (s) => (s.id === DIVERSIFICATION_ID ? `${DV_PRICE.display.en} per company, ${DV_PRICE.tax.en}` : 'EUR 1,000 plus VAT');
export const DIVERSIFICATION_NOTE = `Industrial diversification package: ${DV_PRICE.display.en} per company, ${DV_PRICE.tax.en}, one-off, with review of your information before payment. ${DV_DELIVERY.en} <a href="${DV_PATHS.en}">See the package</a>.`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const OFFER_PRICE = PLAN.display; // 'US$100 per year'
// Shared by the home-page card and the category/subscription offer blocks.
export const SUBSCRIPTION_NOTE = 'Access to research, data and planning tools. It does not include a personalised recommendation.';
export const subscriptionBenefitsHtml = () => `<li>Complete <a href="/deployments/">Deployments</a>: every case with its sites, tasks, timeline, metrics, claims and evidence.</li>
<li>The <a href="/planner/">Deployment Planner</a>: plan tasks, review video evidence, compare options and prepare your pilot.</li>
<li>The same catalogue access for your agents, at no extra cost: the <a href="/agents/">API, an MCP server and a command-line tool</a>, within fair-use limits.</li>`;
export const subscriptionAction = () => (LIVE_SALES_OPEN
  ? '<a class="op-btn" href="/planner/">Explore Planner</a>'
  : '<span class="op-soon">New subscriptions open soon</span> <a class="op-link" href="/planner/">What the subscription includes</a>');

// `focus`: 'deployments' or 'components' names the report that goes with the page; null shows both.
export function offerHtml({ focus = null, heading = 'Two ways to go further', level = 2, id = 'offer', showTrialNote = true } = {}) {
  const reports = SERVICES.filter((s) => !focus || s.category === focus);
  const h = `h${level}`;
  return `<section class="offer" id="${esc(id)}" aria-labelledby="${esc(id)}-h">
<${h} class="offer-h" id="${esc(id)}-h">${esc(heading)}</${h}>
<div class="op-grid">
<article class="op op-data" aria-labelledby="${esc(id)}-a">
<p class="op-k">Planner · Do it yourself</p>
<h3 class="op-t" id="${esc(id)}-a">Your research, your plan, your agents.</h3>
<p class="op-price"><b>US$100</b> per year <span>billed annually${showTrialNote ? ' · no free trial' : ''}</span></p>
<ul class="op-list">
${subscriptionBenefitsHtml()}
</ul>
<p class="op-note">${SUBSCRIPTION_NOTE}</p>
<p class="op-act">${subscriptionAction()}</p>
</article>
<article class="op op-reports" aria-labelledby="${esc(id)}-b">
<p class="op-k">Reports · Let us do the research</p>
<h3 class="op-t" id="${esc(id)}-b">Your question, our analysis.</h3>
<p class="op-price">${reports.map((s) => `<b>${esc(reportPriceText(s))}</b> ${s.id === DIVERSIFICATION_ID ? 'industrial diversification' : 'integration diagnostic'}`).join(' · ')} <span>one-off payment · no subscription needed</span></p>
<ul class="op-list">${reports.map((s) => `<li><b>${esc(s.name)}</b> (${esc(reportPriceText(s))}): ${esc(s.summary)}</li>`).join('')}</ul>
${reports.some((s) => s.id !== DIVERSIFICATION_ID) ? `<p class="op-note">Robot integration diagnostic: <b>${esc(BEFORE_PAYMENT)}</b> ${esc(REPORT_LIMITS)} Not included in the subscription.</p>` : ''}${reports.some((s) => s.id === DIVERSIFICATION_ID) ? `<p class="op-note">${DIVERSIFICATION_NOTE}</p>` : ''}
<p class="op-act">${REPORTS_LIVE_OPEN ? '<a class="op-btn" href="/reports/">Explore Reports</a>' : '<span class="op-na">Not available to order yet</span>'} <a class="op-link" href="/reports/#process">How reports work</a></p>
</article>
</div>
</section>`;
}

// One short line for places where the full block would be repetitive.
export const offerLine = () => `<p class="offer-line"><a href="/planner/"><b>Planner, data and agent access</b></a>, ${esc(OFFER_PRICE)}, billed annually · <a href="/reports/"><b>Reports prepared for your company</b></a>, EUR 1,000 plus VAT for the integration diagnostic and ${esc(DV_PRICE.display.en)} per company, ${esc(DV_PRICE.tax.en)}, for the diversification package, one-off by bank transfer${REPORTS_LIVE_OPEN ? '' : ', not available to order yet'}</p>`;
export { BEFORE_PAYMENT, REPORT_LIMITS, REPORTS_LIVE_OPEN, SUPPORT_EMAIL };
export { SUBSCRIPTION };
