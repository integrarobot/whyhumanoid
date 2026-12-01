import { SUPPORT_EMAIL } from '../server/src/support.js';

export function contactBody(apiOrigin) {
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Why Humanoid?</a> / Contact</nav>
<article class="entity contact-page">
<p class="kicker">Contact</p>
<h1>Talk to Javier</h1>
<p class="lede">Questions about the catalogue, a correction or a project in mind? Send a message to Javier Martín at Integrarobot.</p>
<form id="contact-form" data-endpoint="${apiOrigin}/v1/contact">
<div class="contact-row"><div><label for="contact-name">Name</label><input id="contact-name" name="name" autocomplete="name" maxlength="100" required></div>
<div><label for="contact-email">Email</label><input id="contact-email" name="email" type="email" autocomplete="email" maxlength="254" required></div></div>
<label for="contact-subject">Subject</label><input id="contact-subject" name="subject" maxlength="120" required>
<label for="contact-message">Message</label><textarea id="contact-message" name="message" rows="8" minlength="10" maxlength="5000" required aria-describedby="message-help"></textarea>
<p id="message-help" class="contact-note">10 to 5,000 characters. Please do not include passwords or payment details.</p>
<div class="contact-trap" aria-hidden="true"><label for="contact-website">Leave this field empty</label><input id="contact-website" name="website" tabindex="-1" autocomplete="off"></div>
<p class="contact-note">Your details will be used to reply to your enquiry. Read our <a href="/privacy/">privacy information</a>.</p>
<button id="contact-submit" type="submit" disabled>Send message</button>
<p id="contact-status" role="status" aria-live="polite" tabindex="-1"></p>
</form>
<noscript><p>Enable JavaScript to send the form, or email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p></noscript>
<p class="contact-alternative">You can also email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
</article>`;
}
