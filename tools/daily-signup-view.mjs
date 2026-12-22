// Why Humanoid? Daily signup (2 Dec 2026): the double opt-in form at the top of /news/, above the illustrative sample
// (tools/daily-preview-view.mjs), its compact band on the home page, and the two static noindex pages of the flow: /news/check-your-inbox/ (where the
// no-JavaScript form lands) and /news/confirm/ (the confirmation link's page; the token travels in the #fragment and
// assets/daily-confirm.js posts it). The consent label is CONSENT_TEXT from the Worker (server/src/newsletter/consent.js),
// so what the reader ticks is what the server records. The form posts to the site's own origin (/v1/* is routed to the
// Worker), which keeps it inside the enforced CSP (form-action and connect-src 'self'). Neither page is in the sitemap.
import {
  CHECK_INBOX_PATH, CONFIRM_API_PATH, CONFIRM_PATH, CONSENT_TEXT, CONSENT_VERSION, SUBSCRIBE_API_PATH,
} from '../server/src/newsletter/consent.js';
import { SUPPORT_EMAIL } from '../server/src/support.js';
import { esc } from './editorial-view.mjs';

export const SIGNUP_ID = 'daily-signup';
export { CHECK_INBOX_PATH, CONFIRM_PATH };

// The fields are shared by both variants, so the consent, the honeypot and the post stay identical wherever the form is.
// variant 'home' (2 Dec 2026): the compact band on the home page, after the hero and its charts and right before the
// statistics (index.html, tools/build-site.mjs), with its own heading and a link to the sample on /news/. The copy sits in
// .ds-copy, left of the form on wide screens and above it on phones; the DOM order is the reading and focus order. Each
// page carries one form, so the IDs stay unique within it.
export const SAMPLE_HREF = '/news/#daily-briefing';

const fields = (actions) => `<label class="ds-label" for="ds-email">Email</label>
<input id="ds-email" name="email" type="email" autocomplete="email" maxlength="254" required>
<div class="ds-consent"><input id="ds-consent" name="consent" type="checkbox" value="yes" required><label for="ds-consent">${esc(CONSENT_TEXT)}</label></div>
<input type="hidden" name="consent_version" value="${esc(CONSENT_VERSION)}">
<div class="ds-trap" aria-hidden="true"><label for="ds-website">Leave this field empty</label><input id="ds-website" name="website" tabindex="-1" autocomplete="off"></div>
${actions}
<p class="ds-note">We will email you a link to confirm. You are only added to the list once you click it. Read our <a href="/privacy/">privacy information</a>.</p>
<p class="ds-status" id="ds-status" role="status" aria-live="polite" tabindex="-1"></p>`;

const submit = (text = 'Subscribe') => `<button class="ds-submit" id="ds-submit" type="submit">${text}</button>`;

export function renderDailySignup({ variant = 'news' } = {}) {
  if (variant === 'home') {
    return `<section class="ds ds-home" id="${SIGNUP_ID}" aria-labelledby="ds-h">
<div class="ds-copy">
<p class="ds-eyebrow">Why Humanoid? Daily</p>
<h2 id="ds-h">Robotics, in your inbox.</h2>
<p class="ds-about">A source-linked briefing on humanoid robotics and physical AI. Free, Monday to Friday at 14:00, Madrid time.</p>
<p class="ds-about"><strong>Get the free PDF guide <em>Humanoid Robots: The Opportunity</em>.</strong> Confirm your subscription and we’ll email you a download link.</p>
</div>
<form class="ds-form" id="ds-form" method="post" action="${SUBSCRIBE_API_PATH}">
${fields(`<div class="ds-actions">${submit('Subscribe free')}<a class="ds-sample" href="${SAMPLE_HREF}">Read the latest briefing</a></div>`)}
</form>
</section>`;
  }
  if (variant !== 'news') throw new Error(`renderDailySignup: unknown variant ${variant}`);
  return `<section class="ds" id="${SIGNUP_ID}" aria-labelledby="ds-h">
<p class="ds-eyebrow">Email briefing</p>
<h2 id="ds-h">Get Why Humanoid? Daily</h2>
<p class="ds-about">A short email on humanoid robots and physical AI, with the source of every story. Free, Monday to Friday at 14:00, Madrid time.</p>
<p class="ds-about"><strong>Get the free PDF guide <em>Humanoid Robots: The Opportunity</em>.</strong> Confirm your subscription and we’ll email you a download link.</p>
<form class="ds-form" id="ds-form" method="post" action="${SUBSCRIBE_API_PATH}">
${fields(submit())}
</form>
</section>`;
}

const back = '<p><a href="/news/">Back to the news</a></p>';

export function checkInboxBody() {
  return `<article class="entity ds-page">
<p class="kicker">Why Humanoid? Daily</p>
<h1>Check your inbox</h1>
<p class="lede">We have sent an email to the address you entered. Open the link in it within 48 hours to confirm your subscription.</p>
<p>Until you confirm, you are not on the list and nothing else is sent to you. If the email does not arrive within a few minutes, check your spam folder, or go back and sign up again.</p>
<p>Help: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
${back}
</article>`;
}

export function confirmBody() {
  return `<article class="entity ds-page">
<p class="kicker">Why Humanoid? Daily</p>
<h1>Confirm your subscription</h1>
<div class="ds-confirm" id="dc" data-endpoint="${CONFIRM_API_PATH}">
<p class="lede" id="dc-intro">Press the button to confirm that you want to receive Why Humanoid? Daily.</p>
<button class="ds-submit" id="dc-confirm" type="button" disabled>Confirm subscription</button>
<p class="ds-status" id="dc-status" role="status" aria-live="polite" tabindex="-1"></p>
</div>
<noscript><p>Confirming needs JavaScript. If you cannot enable it, write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> and we will help.</p></noscript>
${back}
</article>`;
}
