export const REPORTS_LIVE_OPEN = true;

export const REPORT_PRICE = Object.freeze({ currency: 'usd', unitAmount: 100000, display: 'US$1,000' });
export const REPORT_DEADLINE_SECONDS = 24 * 3600;

// Shown before payment, wherever a report can be ordered.
export const BEFORE_PAYMENT = 'US$1,000 · one-off payment · no subscription required. First submit your company information for review, without payment. Once we confirm it is sufficient, we email a payment link. Your PDF report is due within 24 hours of confirmed payment.';

export const INVESTMENT_THESIS_ID = 'investment-thesis';
export const INVESTMENT_THESIS_PRICE = Object.freeze({ currency: 'usd', unitAmount: 10000, display: 'US$100' });
export const INVESTMENT_THESIS_DELIVERY_HOURS = 72;
export const INVESTMENT_THESIS_BEFORE_PAYMENT = `US$100 · one-off payment · no subscription required. After payment, submit a private brief for one listed company in Investment. We will email your PDF within ${INVESTMENT_THESIS_DELIVERY_HOURS} hours of receiving the completed brief.`;
export const INVESTMENT_THESIS_LIMITS = 'Company research for general information. The company and research question define the brief. The report excludes personalised investment recommendations.';

export const REPORT_SERVICES = Object.freeze([
  {
    id: 'humanoid-adoption-assessment',
    category: 'deployments',
    name: 'Robot integration diagnostic',
    summary: 'Which of your tasks are worth testing with robots, which robot approaches suit them (including alternatives to humanoids), the constraints, economics based on your inputs, and a practical plan for a pilot and next steps.',
    // What is delivered (2 Dec 2026): the PDF together with the private Deployment Planner from the same release.
    delivery: 'Delivered as a private PDF report together with your private Deployment Planner, populated from the same professional release. No subscription needed.',
  },
  {
    id: 'component-manufacturing-study',
    category: 'components',
    name: 'Industrial diversification report',
    summary: 'A map of your capabilities, prioritised opportunities in the robotics supply chain, potential buyers or partners where the evidence supports them, qualification gaps, scenarios based on your inputs, and a roadmap to validate them.',
  },
]);
export const INVESTMENT_THESIS = Object.freeze({
  id: INVESTMENT_THESIS_ID,
  category: 'investment',
  name: 'Investment thesis on demand',
  summary: 'A research report on one listed company. We synthesise the investment theses we can verify or build an original thesis from primary sources. The PDF covers the business, robotics exposure, financials, valuation scenarios and the evidence that would change the conclusion.',
});

export const ORDER_SERVICES = Object.freeze([...REPORT_SERVICES, INVESTMENT_THESIS]);
export const REPORT_SERVICES_BY_ID = new Map(ORDER_SERVICES.map((s) => [s.id, s]));

// Industrial diversification package (Javier, 16 Dec 2026): EUR 1,000 per company, one-off, report delivered within
// 7 days of confirmed payment, after the company information has been reviewed. Only new orders use these terms: an
// order already created in USD keeps its stored amount, currency and 24-hour deadline. Checkout stays closed (price
// mismatch) until the configured Stripe price for this service is a one-time EUR 1,000 price exclusive of tax (Javier, 17 Dec 2026: the price is before taxes); payment also stays closed
// behind DIVERSIFICATION_PAYMENT_OPEN. No tax rate is stated or calculated here.
export const DIVERSIFICATION_ID = 'component-manufacturing-study';
export const DIVERSIFICATION_PRICE = Object.freeze({ currency: 'eur', unitAmount: 100000, display: 'EUR 1,000', tax: 'excluding applicable taxes' });
export const DIVERSIFICATION_DELIVERY_HOURS = 7 * 24;
export const DIVERSIFICATION_BEFORE_PAYMENT = 'EUR 1,000 per company, excluding applicable taxes · one-off payment · no subscription required. Only for businesses in mainland Spain and the Balearic Islands. We email a questionnaire first. Once we receive your answers we start work and invoice you for payment by bank transfer. We deliver the report within 7 days of receiving your completed questionnaire.';

export const reportPrice = (id) => id === INVESTMENT_THESIS_ID ? INVESTMENT_THESIS_PRICE : id === DIVERSIFICATION_ID ? DIVERSIFICATION_PRICE : REPORT_PRICE;
// currency: the stored currency of an existing order, so legacy USD diversification orders keep their 24 hours.
export const reportDeliveryHours = (id, currency) => id === INVESTMENT_THESIS_ID ? INVESTMENT_THESIS_DELIVERY_HOURS
  : id === DIVERSIFICATION_ID && (currency ?? DIVERSIFICATION_PRICE.currency) === DIVERSIFICATION_PRICE.currency ? DIVERSIFICATION_DELIVERY_HOURS
  : REPORT_DEADLINE_SECONDS / 3600;
export const deliveryPeriod = (hours) => hours > 24 && hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`;
export const beforePayment = (id) => id === DIVERSIFICATION_ID ? DIVERSIFICATION_BEFORE_PAYMENT : BEFORE_PAYMENT;

// Report format shown with the offer.
export const REPORT_LIMITS = 'A private PDF report.';

// Returns an empty list only when the Stripe price matches the configured service.
// Diversification payment gate (Codex review of 653168d0, 17 Dec 2026). The package is only paid for once its
// deliverables are validated, the EUR price is exclusive of tax and the webhook checks the base amount separately from
// the total. Until a reviewed code change sets this to true, the server refuses approval emails and checkout for this
// service whatever the configured price; earlier orders and the other reports are untouched.
export const DIVERSIFICATION_PAYMENT_OPEN = false;
export const DIVERSIFICATION_PAYMENT_CLOSED = 'diversification_payment_closed';
// Tests exercise the price, tax and webhook checks behind the gate by opening it in memory. No server module calls the
// setter (tools/test-diversification and server/test/diversification-gate.test.js check it), so no request, header,
// environment variable or configuration can open payment.
let paymentOpen = DIVERSIFICATION_PAYMENT_OPEN;
export const diversificationPaymentOpen = () => paymentOpen;
export function setDiversificationPaymentOpenForTests(open) { paymentOpen = open === true; }

export function checkReportPrice(price, { mode, service }) {
  const expected = reportPrice(service);
  const problems = [];
  if (!price) return ['price not found'];
  if (price.active !== true) problems.push('price is not active');
  if (price.type !== 'one_time') problems.push(`type is ${price.type}, expected one_time`);
  if (price.currency !== expected.currency) problems.push(`currency is ${price.currency}, expected ${expected.currency}`);
  if (price.unit_amount !== expected.unitAmount) problems.push(`unit_amount is ${price.unit_amount}, expected ${expected.unitAmount}`);
  if (service === DIVERSIFICATION_ID && price.tax_behavior !== 'exclusive') problems.push(`tax_behavior is ${price.tax_behavior}, expected exclusive`);
  if (price.livemode !== (mode === 'live')) problems.push(`price livemode is ${price.livemode}, key mode is ${mode}`);
  return problems;
}
