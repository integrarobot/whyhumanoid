# Why Humanoid? Daily: sending each edition

Why Humanoid? Daily is an English email sent on weekdays at 14:00 Europe/Madrid through Resend Broadcasts. Sending an
edition is a content operation: no Worker deploy, no D1, no PR and no Git change per edition. This document describes
the sender and its procedure (Javier, 2 Dec 2026).

- Edition contract: `tools/daily-edition-model.mjs` (pure, no I/O).
- Email template: `tools/daily-edition-render.mjs`.
- CLI: `tools/daily-send.mjs` (`validate`, `preview`, `draft`, `schedule`, `status`).
- Tests: `node --no-warnings --test tools/test-daily-send.mjs` (in CI; an in-memory fake Resend, no network).

It is independent of the double opt-in signup (a separate PR with its own D1 tables): the sender reads no D1, has no
migration, does not touch the Worker and does not depend on that branch. The signup is the only contact writer. This
sender never calls a contacts endpoint (`POST /contacts` is an upsert), never reads, writes or prints a subscriber
address, and never sends to a real recipient in tests.

Out of scope: publishing editions on the web, the Worker, D1, the signup, the scheduled task and the heartbeat check
(Codex creates those afterwards), and sending the first real edition.

## Roles

1. **Codex** gathers the private intake (outside the repository; it never enters Git) and hands over one reviewed
   "ready edition" JSON per day.
2. **The CLI** validates it, renders it, freezes the exact bytes in the private directory `WH_DAILY_DIR`, creates the
   broadcast draft, reads it back, and schedules it for 14:00 that day.
3. **Codex** wraps the commands (the key goes from the Keychain into the child process environment) and checks
   `status`.

**No real edition is sent** until a genuinely reviewed edition exists and an explicit live command (Javier or Codex)
is given for that first send. Neither the tests nor this PR send anything.

## The ready edition, version 1

A strict JSON object: no unknown field. Every field is required except `intro`, `glance`, `intake_id`,
`editorial_note`, `product_update` and `lead_media`.

An optional `editorial_note` is one first-party editorial announcement, separate from the six
sector-news topics and their story/catalogue counts. It contains exactly `title`, `summary`, `url`
and `link_label`. Text follows the same escaping/injection rules; the summary is at most1,000
characters and its public HTTPS CTA may point outside whyhumanoid (for example to Product Hunt).
Credentials and signed-access query parameters are refused. The note appears once after the intro,
before the glance and news, with a matching linked block in the sent News projection. The final
`product_update` remains last before the footer. Content and URL are included in the frozen digest
and provider readback. Editions without a note retain identical email and public-render bytes.

The private editorial entry point matches the exact note to an approved request. Dated announcements
may require a separate live-event receipt before ready, draft or schedule; a scheduled event is not
active. Status and truthful recording of sent historical editions remain available. No key, audience,
calendar, contact endpoint or send time changes for editorial notes;14:00 Europe/Madrid remains the
weekday send time. An optional-field capability alone does not establish approval, activation or a send.

```json
{
  "format": "wh-daily-edition",
  "version": 1,
  "edition_id": "wh-daily-2026-12-03",
  "date": "2026-12-03",
  "subject": "Short English subject line",
  "preheader": "One line shown after the subject in the inbox.",
  "intro": "Optional short paragraph under the edition heading.",
  "glance": ["Optional at-a-glance line.", "Up to three of them."],
  "review": { "status": "reviewed", "reviewer": "Codex", "reviewed_at": "2026-12-03T09:40:00Z" },
  "lead": { "id": "news_0123456789abcdef0123", "intake_id": "news_0123456789abcdef0123", "title": "Lead title", "summary": "One paragraph from the sources.", "sources": ["https://source.example-publisher.org/article"] },
  "stories": [
    { "id": "story-slug", "intake_id": "news_89abcdef0123456789ab", "topic": "funding", "title": "Story title", "summary": "One paragraph from the sources.", "sources": ["https://source.example-publisher.org/other"] }
  ]
}
```

(An illustrative shape with invented sources: it is not an edition and is never sent.)

Rules. Validation is all or none: every problem is returned with its location, and nothing is written if there is
any.

- `date` is YYYY-MM-DD in Europe/Madrid, a weekday, and `edition_id` is exactly `wh-daily-<date>`.
- `review.status` must be `reviewed`, with `reviewer` and `reviewed_at` (an ISO instant with a zone) from the edition
  day or the day before, never in the future. An unreviewed edition is refused.
- One lead story and at least one story under a topic (24 at most). The lead appears once: no `id` or title repeats
  between the lead and the stories.
- Story ids: a lowercase slug, or a private intake queue id, `news_` plus 20 lowercase hex characters. The optional
  `intake_id` (same format) keeps the provenance link to the exact intake item; it is unique in the edition and, when
  the story id is itself an intake id, equal to it.
- Six fixed topics, in this order; only populated topics are rendered: `research` (Research & Models), `industry`
  (Industry & Products), `funding` (Funding & Deals), `deployments` (Deployments & Operations), `hardware` (Hardware &
  Infrastructure) and `policy` (Policy & Geopolitics). The first five are the sections of the reviewed `/news/` mockup
  (`tools/daily-preview-view.mjs`); Policy & Geopolitics is the approved sixth theme of the handoff and the private
  queue (the mockup had no Policy stories, which did not remove the theme). Safety and standards stories go under
  Policy when relevant.
- Each story: `title` (160 characters at most), `summary` (one paragraph, 1,200; the lead's, 2,000) and one to four
  `sources`. Facts come from the sources only. `intro` is at most 400 characters; `glance` is one to three lines of at
  most 160.
- Sources: https, a public host with a domain (no IP, port, `localhost`, Google Docs or Drive), no credentials, no
  quotes or spaces, no repeats.
- Anywhere in the content, keys included, `{{` and `}}` are refused, so a story can never inject provider merge
  variables. Texts (subject, preheader, intro, glance and stories) also refuse HTML markup, entities, Markdown link or
  image syntax, web or email addresses, line breaks, repeated spaces, and control, zero-width or bidirectional
  characters.
- Refused as a sample: the illustrative mockup (`editorial/daily-preview.json`, by path and by shape), any object with
  a `sample` field, a subject or intro that reads as a pilot or sample, and an edition whose sources are mostly the
  mockup's.
- `validate` and `preview` accept today's edition or a future one (it can be prepared the day before); `draft` and
  `schedule` accept only today's. A past edition is never sent.

## The template

- The visual identity Javier approved in the `/news/` mockup (`tools/daily-preview-view.mjs`,
  `assets/daily-preview.css`), translated to email: ink background (`#0B0C0E` page, `#111316` paper), bone text,
  amber rules and links, neon lead and at-a-glance labels, the neon rule beside the lead, numbered sections with a
  short amber rule, an amber rule under the masthead and above the footer. Colours the site mixes with `color-mix`
  are given as their solid equivalents on ink.
- Serif headline with email-safe fallbacks (`Georgia, 'Times New Roman', Times, serif`), mono labels with system
  fallbacks; no webfont. The logo is the same PNG,
  `https://whyhumanoid.com/assets/whyhumanoid-icon-256.png`, never an SVG.
- Edition heading above the lead, as in the mockup: the kicker "Robotics & Physical AI Daily", the subject as the
  headline, the date, a count ("N developments") and a reading time computed from the words (about 200 a minute),
  then the optional intro and the optional "Today at a glance" box.
- Email safe: tables, `bgcolor` and inline CSS only; no `<style>`, script, class or SVG. Checked with Playwright at 390
  and 640 px: no horizontal overflow, smallest text 11 px (labels), body 16 px.
- Everything is escaped. No "View this edition online" link: editions are not published on the web.
- The only provider placeholder, exactly `{{{RESEND_UNSUBSCRIBE_URL}}}`, is written by the template footer, once in
  the HTML and once in the text; the renderer checks that nothing like it appears above the footer.
- Deterministic: the same edition gives the same bytes. The content digest is the SHA-256 of the edition's canonical
  JSON (sorted keys), the HTML and the text, each preceded by its length.
- The broadcast's own deterministic name: `wh-daily-<date>-<first 12 hex characters of the digest>`.

## Configuration (environment only)

| Variable | Use |
|---|---|
| `NEWSLETTER_RESEND_API_KEY` | The dedicated newsletter key. Environment only: never an argument, never logged, never written to disk, redacted from any output. Required by `draft`, `schedule` and `status` (not by the `--dry-run` rehearsals). |
| `NEWSLETTER_SEGMENT_ID` | Resend segment. |
| `NEWSLETTER_TOPIC_ID` | Resend topic. **Required**: without it nothing is sent; the audience is never broadened to the whole segment. |
| `NEWSLETTER_FROM` | Sender, `Name <address>` or an address. |
| `WH_DAILY_DIR` | Private editions directory, an absolute path. Refused inside the repository or any Git work tree, if owned by another user, or if others can read or write it. |

The API host is fixed at `https://api.resend.com` (tests inject `fetch`). Setting `NEWSLETTER_API_HOST` is refused,
not ignored. Segment, topic and sender never come from edition content, and the CLI refuses options such as
`--api-key`, `--topic`, `--segment`, `--from` or `--host`.

## Private directory

```
$WH_DAILY_DIR/                 0700
  2026-12-03/                  0700, one directory per date
    edition.json               0600, frozen canonical JSON
    email.html                 0600
    email.txt                  0600
    manifest.json              0600, digest, broadcast name, subject and the SHA-256 of each file
    ledger.json                0600, state and call history
    .lock                      0600, only while a command runs
    superseded-<digest12>/     a copy replaced with preview --replace (before any provider call)
```

Atomic writes (temporary file, `fsync`, `rename`), one lock per date (an exclusive `.lock`; one left by a process
that no longer exists on the same machine is removed automatically), and explicit 0600 and 0700 modes. The directory
never goes to Git or to a shared copy.

Later steps use exactly the frozen bytes. Before each step the CLI checks the SHA-256 of each file, the canonical form
of the JSON, that the renderer still produces the same HTML and text, and the manifest digest. If anything changed,
the command stops (exit 3) without calling the provider. A different edition for a frozen day is refused;
`preview --replace` replaces it only if no provider call has ever been made for that day.

## Commands

```sh
node tools/daily-send.mjs validate <edition.json>            # no network, writes nothing
node tools/daily-send.mjs preview  <edition.json> [--replace] # no network; freezes into WH_DAILY_DIR/<date>/
node tools/daily-send.mjs draft    [<edition.json>] [--dry-run] [--confirm-no-broadcast]
node tools/daily-send.mjs schedule [--dry-run]
node tools/daily-send.mjs status   [--date YYYY-MM-DD]
```

Each command writes one JSON object to standard output (and a summary to standard error when it fails). Exit codes:
0 done, 1 refused (validation, configuration, time or a definite provider rejection), 2 usage, 3 needs a person
(unknown outcome, duplicate, altered frozen copy, or a provider copy that does not equal the frozen edition).

- `draft` freezes the edition when given the file (or uses today's frozen edition) and creates the draft:
  `POST /broadcasts` with `{segment_id, topic_id, from, subject, preview_text, html, text, name, send: false}`, where
  `preview_text` is the edition's preheader. It stores the returned id, then reads the draft back (below).
- `schedule` schedules that stored id and no other: it reads it back first, then sends
  `POST /broadcasts/{id}/send` with `{scheduled_at}`, the absolute ISO instant of 14:00 today in Europe/Madrid.
- `--dry-run` prints the exact requests (method, URL, headers with the key redacted, full body) with no network call
  and no write. It does not need the key.
- `status` reads the ledger and, when there is an id, `GET /broadcasts/{id}`. It distinguishes `not_frozen`,
  `not_created`, `draft`, `scheduled`, `sending` and `sent`, and always reports `delivery: "not established"`: "sent"
  is not delivery, and this tool does not read per-recipient delivery. It does not write to the ledger.

### Exact readback

The provider draft is read back with `GET /broadcasts/{id}` and must equal the immutable frozen content and the
configuration exactly, field by field and byte for byte: `id` (the stored id), `name`, `segment_id`, `topic_id`,
`from`, `subject`, `preview_text`, `html` and `text`. Any field missing or different fails closed: the day becomes
`blocked` and nothing is scheduled. The readback runs right after `draft` creates the draft, when `draft` is run again
on a stored draft, during reconciliation, and before every `schedule`, so a draft edited in the Resend dashboard after
the freeze is never sent. A read that does not succeed changes no state and stops with exit 3. There is no loose or
normalised comparison.

### Send time

14:00 Europe/Madrid on the edition day, computed with `Intl` (never a fixed offset): 13:00 UTC in winter (CET) and
12:00 UTC in summer (CEST). The tests cover the last Sundays of March and October in 2026 and 2027, the weekdays
around them and the transition weekends. Refused: weekends, invalid dates, editions that are not today's, and any
`draft` or `schedule` less than 10 minutes before 14:00 (`SCHEDULE_LEAD_MINUTES`) or later.

## Ledger (`ledger.json`)

One ledger per date and digest. The intent is written **before** every provider call (including the readbacks and
reconciliation reads), and the result after it. Provider error messages are stored truncated, with the key redacted
and without addresses.

| State | Meaning | Next step |
|---|---|---|
| `frozen` | Frozen, no calls. | `draft`. |
| `draft_intent` | Intent written; the process ended before the response was known. | `draft` reconciles. |
| `draft_unknown` | Timeout, network error, 5xx, 408, 409 or a response without an id. | `draft` reconciles. |
| `draft_rejected` | Definite rejection (4xx); nothing was created. | Fix the cause and run `draft` again. |
| `draft_stored` | Draft created and id stored; readback not yet confirmed. | `draft` (or `schedule`) reads it back. |
| `draft_created` | Draft created and read back equal to the frozen edition. | `schedule`. |
| `schedule_intent` / `schedule_unknown` | Scheduling with an unknown outcome. | `schedule` reads the broadcast back. |
| `schedule_rejected` | Definite rejection; still a draft. | Fix and run `schedule` again. |
| `scheduled` | Scheduled for 14:00. | `status`. |
| `blocked` | Duplicate, or a provider copy that does not equal the frozen edition and configuration. | A person resolves it. |

Reconciling a doubtful draft: `draft` lists the broadcasts (`GET /broadcasts?limit=100`, then `after=<last id>` while
`has_more`) and matches items by exact name, which already carries the date and the digest. Every listed item must
have an id and a name; any item without either fails closed (exit 3, nothing created). The list omits `topic_id` and
the content, so a single candidate is then read back in full (exact readback above) before it is adopted. Two or more
candidates block the day. With none, or if the list fails, the command stops with exit 3 and **never creates a second
broadcast**. Only a person who has checked the Resend dashboard and found no such broadcast may repeat the creation
with `draft --confirm-no-broadcast`. Codex never passes that option automatically.

Doubtful scheduling: `schedule` reads the stored id back. If it is already scheduled for the same instant, it records
that; if it is still a draft and it is not yet late, it repeats the send on that same id; otherwise it stops.

## Codex wrapper (Keychain to the child process environment)

The key goes from the Keychain into the environment of a single child process, as an assignment in front of the
command (not an argument, which would show in the process list), with no `export` and never written to a file:

```sh
NEWSLETTER_RESEND_API_KEY="$(security find-generic-password -s '<Keychain item>' -w)" \
NEWSLETTER_SEGMENT_ID='<segment>' NEWSLETTER_TOPIC_ID='<topic>' NEWSLETTER_FROM='<Name <address>>' \
WH_DAILY_DIR="$HOME/<private directory outside Git>" \
node tools/daily-send.mjs draft "<path to the reviewed edition>"
```

Daily sequence: `validate` and `preview` (visual check of `email.html` and `email.txt`), `draft --dry-run`, `draft`,
`schedule --dry-run`, `schedule` and `status`. An exit 3 is escalated to a person; it is not retried in a loop. The
real segment, topic and Keychain item identifiers are never written to Git.

## What is verified and what is not

Verified offline (tests, in-memory fake Resend): validation and its refusals, topics, intake ids, the template and its
identity, the placeholder only in the footer, escaping, determinism, winter and summer times and the transition weeks,
freezing and detection of altered bytes, intent before every call, the exact readback after drafting, during
reconciliation and before scheduling (edited body, subject, sender or preview refused; a same-name draft with changed
content refused; list items without an id or name refused), reconciliation without a second `POST`, stops on a
duplicate or an unknown outcome, scheduling on the stored id, key privacy, 0600 and 0700 modes, refusal of a
directory inside the repository, rehearsals without network, and no contacts call.

Verified by Codex in Resend's official documentation (2 Dec 2026): creation takes `segment_id` and an optional
`topic_id` (always present here), `html`, `text` and the `{{{RESEND_UNSUBSCRIBE_URL}}}` placeholder; draft first,
then `POST /broadcasts/{id}/send` with an absolute `scheduled_at`.

Verified by Codex in a live probe against owned TEST resources, no email sent (2 Dec 2026):

- `POST /broadcasts` returns 200 `{id, object}`; the draft is created with `send: false` explicitly.
- `GET /broadcasts/{id}` returns `name`, `segment_id`, `topic_id`, `from`, `subject`, `html`, `text` and
  `preview_text` byte for byte, plus `id`, `status`, `created_at`, `scheduled_at`, `sent_at`, `reply_to`,
  `audience_id` and `object`. That is what makes the strict readback possible.
- `GET /broadcasts?limit=…` returns `{object, data, has_more}`; each item carries `name` but omits `topic_id`;
  `after=<id>` is accepted.

Still needs live verification (Codex), before the first real send:

- **The `scheduled_at` format.** Sending to the empty TEST segment returned 422 ("no contacts"), so the accepted format
  is not yet established. The CLI sends an ISO instant with milliseconds (`2026-12-03T13:00:00.000Z`); Codex will test
  it with one synthetic contact.
- The status values seen after scheduling and sending (`scheduled`, `queued` or `sending`, `sent`) and the format of
  `scheduled_at` returned by `GET /broadcasts/{id}`, which `schedule` compares when it reconciles a doubtful schedule.
- The real error codes of the send endpoint (4xx, 409, 429).
- Any live check uses only a draft that is not scheduled, or an internal test segment, never subscribers.

## Never

- Create, import or update contacts, or call any contacts endpoint.
- Write or print subscriber addresses, or the key.
- Send to a real recipient in tests.
- Make a purchase, add a provider or add a cron (the scheduled task is Codex's, separately).
- Put the private intake, frozen editions, the ledger, real segment or topic ids, or the Keychain item in Git.


## Product updates (Javier, 14 December 2026)

An optional `product_update` object carries `title`, `summary` (up to 1,000 characters), `url` and `link_label`. It renders as **What’s new in whyhumanoid**, after all news topics and before the footer in both email parts and the sent edition on News. The URL must be a public HTTPS page on whyhumanoid.com, without query or fragment. Content is plain text, reviewed with the edition, frozen and covered by the same digest/readback protections.

This is a product status note, separate from the six news topics, news intake IDs and development count. It contributes to reading time. Use it when a substantive change is shipped and publicly verified; omit it when there is no new update. Say what readers can do, why it is useful and link to it. Plans and work in progress must not be presented as shipped. The first prepared item is the Asimov 1 browser lab, using its public release and capability evidence. A subsequent editorial correction from Javier takes precedence before freezing. The December14 campaign was already scheduled when this request arrived and must not be rewritten or resent. Historical editions without this field retain their exact renderer output and digest.

## Lead media (Javier, 21 December 2026)

From the edition of 22 December 2026, the leading story carries a relevant image or video. The optional top-level `lead_media` object holds it, with exactly these fields:

```json
"lead_media": {
  "type": "video",
  "image_url": "https://pbs.twimg.com/amplify_video_thumb/<id>/img/<name>.jpg",
  "url": "https://x.com/<account>/status/<id>",
  "alt": "What the image shows, in plain words.",
  "credit": "Name of the source",
  "credit_url": "https://x.com/<account>/status/<id>",
  "width": 2000,
  "height": 720
}
```

The field is optional in the contract because earlier editions do not have it: they keep their normalised JSON, HTML, text and digest byte for byte, and `RENDERER_VERSION` stays at 2 because it is part of every digest. The sender therefore does **not** refuse an edition without media. Having it is part of the editorial review.

**Email compatibility.** Email clients commonly drop or block `<video>`, `<iframe>` and scripts. A video is therefore its official still, linked to the video, with a **Watch the video** text link below. An image links to its source, with **View the original image**. There is no player, autoplay, widget or drawn play button: the source image is shown unaltered. Width and height attributes size it for Outlook; elsewhere the inline style scales it to the column with its own proportions (531 px wide and 640 px high at most, never enlarged). When a client blocks remote images, the alt text, the link and the credit stay readable. The plain-text part carries the same description, link and credit.

**News** shows the same linked still, link and credit in the lead of the sent edition, at `/news/` and on its permanent page. It needs no CSP change (`img-src` already allows https images) and no stylesheet change. The story's own News page and the archives stay text only.

Rules, checked with the rest of the edition:

- Accepted images, JPEG or PNG only: X images and video stills (`pbs.twimg.com`), YouTube stills (`i.ytimg.com`, video only) and reviewed files already published under `https://whyhumanoid.com/assets/`. Another origin needs a reviewed code change.
- An X image must link to an X post, and a YouTube still to that same video. The contract cannot know that an X image belongs to the linked post: the reviewer checks it.
- All three addresses are https and in canonical form, without credentials, fragment or query. The only query accepted is a YouTube video's own `?v=<id>`, so remove `?s=20`, `utm_` and similar.
- `alt` (300 characters at most) and `credit` (80) are plain text. `width` and `height` are the image's real size, 200 to 8,192 px a side, with a width to height ratio between 0.5 and 4.

The media belongs to the lead: it is not a story or a seventh topic and changes neither the development count nor the reading time. It is frozen, covered by the digest and compared in the provider readback like the rest of the email, and only a `sent` receipt projects it to News. The bytes of a remote image are outside the digest: its host could change or remove it later. The reviewer opens the image and the link before freezing, and confirms that the alt text claims no more than the source does.
