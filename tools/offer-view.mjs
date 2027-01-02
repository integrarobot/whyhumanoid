// Public catalogue, private planning, two one-off reports. Existing subscription contracts remain in place.
import { SERVICES, SUBSCRIPTION } from '../server/src/access/matrix.js';
import { LIVE_SALES_OPEN, PLAN } from '../server/src/pricing.js';
import { REPORT_LIMITS, REPORTS_LIVE_OPEN } from '../server/src/orders/services.js';
import { SUPPORT_EMAIL } from '../server/src/support.js';
import { DELIVERY as DV_DELIVERY, PATHS as DV_PATHS, PRICE as DV_PRICE } from './diversification/offer.mjs';

// The postcode restriction belongs to the English form. Account and payment terms stay in the server.
export const PUBLIC_REPORT_TERMS = 'EUR 1,000 plus VAT per company · one-off payment by bank transfer · no subscription required. We email the questionnaire and invoice you when you return it. We deliver within 7 days of receiving your completed questionnaire. The initial enquiry carries no charge and does not start the delivery period. We clarify special tax arrangements by email.';
const DIVERSIFICATION_ID = 'component-manufacturing-study';
export const reportPriceText = (s) => (s.id === DIVERSIFICATION_ID ? `${DV_PRICE.display.en} per company, ${DV_PRICE.tax.en}` : 'EUR 1,000 plus VAT');
export const DIVERSIFICATION_NOTE = `Industrial diversification package: ${DV_PRICE.display.en} per company, ${DV_PRICE.tax.en}, one-off payment by bank transfer. We invoice you when we receive your completed questionnaire. ${DV_DELIVERY.en} <a href="${DV_PATHS.en}">See the package</a>.`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const OFFER_PRICE = PLAN.display; // 'US$100 per year'
// Shared by the home-page card and the category/subscription offer blocks.
export const SUBSCRIPTION_NOTE = 'Access to research, data and planning tools. It does not include a personalised recommendation.';
export const subscriptionBenefitsHtml = () => `<li>Complete <a href="/deployments/">Deployments</a>: every case with its sites, tasks, timeline, metrics, claims and evidence.</li>
<li>The <a href="/planner/">Deployment Planner</a>: plan tasks, review video evidence, compare options and prepare your pilot.</li>
<li>The same catalogue access for your agents, at no extra cost: the <a href="/agents/">API, an MCP server and a command-line tool</a>, within fair-use limits.</li>`;
export const subscriptionAction = () => '<a class="op-btn" href="/planner/">Explore Planner</a>';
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
<p class="op-price">Free catalogue · No key needed</p>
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
${reports.some((s) => s.id !== DIVERSIFICATION_ID) ? `<p class="op-note">Robot integration diagnostic: <b>${esc(PUBLIC_REPORT_TERMS)}</b> ${esc(REPORT_LIMITS)}</p>` : ''}${reports.some((s) => s.id === DIVERSIFICATION_ID) ? `<p class="op-note">${DIVERSIFICATION_NOTE}</p>` : ''}
<p class="op-act">${REPORTS_LIVE_OPEN ? '<a class="op-btn" href="/reports/">Explore Reports</a>' : '<span class="op-na">Not available to order yet</span>'} <a class="op-link" href="/reports/#process">How reports work</a></p>
</article>
</div>
</section>`;
}

// One short line for places where the full block would be repetitive.
export const offerLine = () => `<p class="offer-line"><a href="/planner/"><b>Private Planner</b></a> · <a href="/agents/">Free catalogue access for agents</a> · <a href="/reports/"><b>Reports prepared for your company</b></a>, EUR 1,000 plus VAT for the integration diagnostic and ${esc(DV_PRICE.display.en)} per company, ${esc(DV_PRICE.tax.en)}, for the diversification package, one-off by bank transfer${REPORTS_LIVE_OPEN ? '' : ', not available to order yet'}</p>`;
export { REPORT_LIMITS, REPORTS_LIVE_OPEN, SUPPORT_EMAIL };
export { SUBSCRIPTION };
