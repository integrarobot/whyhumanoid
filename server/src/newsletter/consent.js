// Why Humanoid? Daily (2 Dec 2026): the consent a subscriber gives, word for word. The Worker records its version and
// the SHA-256 of this exact text with every request; the site generator (tools/daily-signup-view.mjs) prints the same
// text as the checkbox label, so what the reader ticks is what is recorded. Changing the text needs a new version and
// the new hash below (server/test/newsletter.test.js checks both).

export const NEWSLETTER_LIST = 'daily_en';
export const CONSENT_VERSION = '2026-12-02.1';
export const CONSENT_TEXT = 'Yes, email me Why Humanoid? Daily, the weekday briefing on humanoid robots and physical AI. I can unsubscribe at any time with the link in every email.';
export const CONSENT_TEXT_SHA256 = 'bec4a1d7805a18855e4eb3239c9be073949a66126a04563231a63f12f6b5929a';
// Confirmation links last 48 hours.
export const CONFIRM_TTL_SECONDS = 48 * 3600;
// Where the confirmation link and the no-JavaScript fallback land on the site.
export const CONFIRM_PATH = '/news/confirm/';
export const CHECK_INBOX_PATH = '/news/check-your-inbox/';
export const SUBSCRIBE_API_PATH = '/v1/newsletter/subscribe';
export const CONFIRM_API_PATH = '/v1/newsletter/confirm';
