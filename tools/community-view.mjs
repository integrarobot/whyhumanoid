export function communityBody() {
  return `<article class="entity contact-page">
<p class="kicker">Integrarobot community</p><h1>Your community gift</h1>
<p class="lede">As a member of the Integrarobot community, you are invited to 12 months of full Why Humanoid? data access.</p>
<p>Explore complete deployment evidence, use the catalogue with your agents through the API, MCP or command line, and work on your own Deployment Planner. <a href="/subscribe/">See what full access includes</a>.</p>
<p><strong>No card. No payment. No automatic renewal.</strong> Your 12 months start when you activate the gift. Personalised company reports are separate.</p>
<div id="community" aria-busy="true">
<p id="community-status" role="status" aria-live="polite">Checking your sign-in…</p>
<form id="community-login" hidden><label for="community-email">Email</label>
<input id="community-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="community-email-help">
<p id="community-email-help">Use the address that received Javier’s invitation. We will email you a secure sign-in link.</p>
<button type="submit">Email my sign-in link</button></form>
<button id="community-confirm" type="button" hidden>Continue sign-in</button>
<p id="community-account" hidden></p>
<button id="community-activate" type="button" hidden>Activate my 12 free months</button>
<p id="community-open" hidden><a href="/app/">Open Why Humanoid?</a></p>
<button id="community-signout" type="button" hidden>Use another email</button>
</div>
<noscript><p>Enable JavaScript to verify your email and activate your gift.</p></noscript>
<p>Activation does not subscribe you to a newsletter. <a href="/contact/">Contact Javier</a> if your invitation uses another email address. <a href="/privacy/">Privacy</a>.</p>
</article>`;
}
