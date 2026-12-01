import { HttpError, json, readJson } from './http.js';
import { normaliseEmail } from './auth.js';
import { sha256Hex } from './crypto.js';
import { SUPPORT_EMAIL } from './support.js';

const field = (value, min, max) => {
  if (typeof value !== 'string') throw new HttpError(400, 'invalid_contact');
  const text = value.trim();
  if (text.length < min || text.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new HttpError(400, 'invalid_contact');
  return text;
};

// Reuse the expiring counter table, with a separate namespace. No message, email or raw IP is stored here.
async function limit(db, key, now, max) {
  const hour = Math.floor(now / 3600);
  const expires = (hour + 1) * 3600;
  const row = await db.prepare(`INSERT INTO usage_counters (credential, window, count, expires_at) VALUES (?, ?, 1, ?)
    ON CONFLICT (credential, window) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, `contact:${hour}`, expires).first();
  if (Number(row.count) > max) {
    const error = new HttpError(429, 'contact_rate_limited');
    error.retryAfter = expires - now;
    throw error;
  }
}

export async function submitContact(request, { db, config, mailer, now }) {
  if (!config.allowedOrigins.includes(request.headers.get('origin'))) throw new HttpError(403, 'origin_not_allowed');
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'json_required');
  const body = await readJson(request, 24_000);
  // Bots filling this visually hidden field never reach the provider.
  if (body.website) return json(200, { ok: true });
  const name = field(body.name, 1, 100);
  const email = normaliseEmail(body.email);
  const subject = field(body.subject, 1, 120);
  const message = field(body.message, 10, 5000);
  if (/[\r\n]/.test(name + subject + email)) throw new HttpError(400, 'invalid_contact');
  if (!mailer?.configured) throw new HttpError(503, 'contact_unavailable');
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) throw new HttpError(503, 'contact_unavailable');
  // Hour-specific fingerprints cannot be used to link visits across hours.
  await limit(db, `contact:ip:${await sha256Hex(`${Math.floor(now / 3600)}:${ip}`)}`, now, 5);
  await limit(db, 'contact:all', now, 60);
  await db.prepare('DELETE FROM usage_counters WHERE window LIKE ? AND expires_at < ?').bind('contact:%', now).run();
  try {
    await mailer.send({
      to: SUPPORT_EMAIL,
      replyTo: email,
      subject: `[Why Humanoid? contact] ${subject}`,
      text: `New message from the Why Humanoid? contact form.\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}`,
    });
  } catch {
    throw new HttpError(502, 'contact_delivery_failed');
  }
  // Only confirm after the provider has accepted the message.
  return json(200, { ok: true });
}
