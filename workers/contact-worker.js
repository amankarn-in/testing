const MAX_BODY_BYTES = 24_000;
const RETENTION_MS = 7 * 24 * 60 * 60_000;
const MAX_SUBMISSION_AGE_MS = 24 * 60 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

function cors(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-expose-headers': 'retry-after',
    vary: 'Origin'
  };
}

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sendEmail(binding, message) {
  let timeout;
  try {
    // Email acceptance cannot be cancelled. A timeout remains uncertain, never auto-retried.
    return await Promise.race([
      binding.send(message),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Email timeout')), 10_000); })
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty body');
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const limits = { name: 120, email: 160, subject: 180, message: 4000, requestId: 36, timestamp: 40 };
  const data = {};
  for (const [field, max] of Object.entries(limits)) {
    if (typeof body[field] !== 'string') return null;
    const value = body[field].trim();
    if (!value || value.length > max || value.includes('\0')) return null;
    data[field] = value;
  }
  if (!UUID.test(data.requestId)) return null;
  if ([data.name, data.email, data.subject].some((value) => /[\r\n]/.test(value))) return null;
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(data.email)) return null;
  const age = Date.now() - Date.parse(data.timestamp);
  if (!Number.isFinite(age) || age < -5 * 60_000 || age > MAX_SUBMISSION_AGE_MS) return null;
  return data;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/contact') return json({ error: 'Not found.' }, 404);
    const origin = request.headers.get('origin');
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim());
    if (!origin || !allowed.includes(origin)) return json({ error: 'Origin not allowed.' }, 403);
    const headers = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { ...headers, allow: 'POST, OPTIONS' });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'JSON is required.' }, 415, headers);
    }
    try {
      const key = await digest(request.headers.get('cf-connecting-ip') ?? 'unknown');
      const { success } = await env.CONTACT_RATE_LIMIT.limit({ key });
      if (!success) return json({ error: 'Please wait before sending again.', retryable: true }, 429, { ...headers, 'retry-after': '60' });
      let body;
      try {
        body = await readBody(request);
      } catch {
        return json({ error: 'Invalid JSON.' }, 400, headers);
      }
      if (body === null) return json({ error: 'Invalid or oversized request.' }, 400, headers);
      // A filled trap receives the same response without creating a submission.
      if (typeof body.company === 'string' && body.company.trim()) return json({ ok: true, status: 'accepted' }, 200, headers);
      const payload = validate(body);
      if (!payload) return json({ error: 'Check your message fields and submit again.' }, 400, headers);
      const id = env.CONTACT_SUBMISSIONS.idFromName(payload.requestId);
      const result = await env.CONTACT_SUBMISSIONS.get(id).fetch(new Request('https://submission/contact', {
        method: 'POST', body: JSON.stringify(payload)
      }));
      return new Response(result.body, { status: result.status, headers: { ...Object.fromEntries(result.headers), ...headers } });
    } catch {
      console.log(JSON.stringify({ event: 'contact.submit', status: 'unavailable' }));
      return json({ error: 'Unable to confirm receipt. Retry or email dev@amankarn.in.', retryable: true }, 503, headers);
    }
  }
};

export class ContactSubmission {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const payload = await request.json();
    const fingerprint = await digest(JSON.stringify(payload));
    // Serialize the read/send/write sequence for this request across concurrent calls.
    return this.ctx.blockConcurrencyWhile(async () => {
      const previous = await this.ctx.storage.get('submission');
      if (previous && previous.fingerprint !== fingerprint) return json({ error: 'Request ID already used for another message.' }, 409);
      if (previous?.status === 'accepted') {
        console.log(JSON.stringify({ event: 'contact.submit', requestId: payload.requestId, status: 'duplicate' }));
        return json({ ok: true, status: 'duplicate', requestId: payload.requestId });
      }
      if (previous?.status === 'sending' || previous?.status === 'uncertain') {
        return json({ error: 'Delivery is awaiting confirmation. Please email dev@amankarn.in.', retryable: false }, 409);
      }
      await this.ctx.storage.setAlarm(Date.now() + RETENTION_MS);
      // Persist before calling Email Sending. A crash must not silently resend.
      await this.ctx.storage.put('submission', { fingerprint, status: 'sending' });
      let result;
      try {
        result = await sendEmail(this.env.EMAIL, {
          from: this.env.CONTACT_FROM,
          to: this.env.CONTACT_TO,
          replyTo: payload.email,
          subject: `[amankarn.in] ${payload.subject}`,
          text: `Name: ${payload.name}\nEmail: ${payload.email}\nRequest: ${payload.requestId}\nSubmitted: ${payload.timestamp}\n\n${payload.message}`
        });
      } catch (error) {
        // These explicit rejections occur before acceptance and may be retried.
        const retryable = ['E_RATE_LIMIT_EXCEEDED', 'E_DAILY_LIMIT_EXCEEDED', 'E_EMAIL_SENDING_NOT_READY'].includes(error?.code);
        const status = retryable ? 'rejected' : 'uncertain';
        await this.ctx.storage.put('submission', { fingerprint, status });
        console.log(JSON.stringify({ event: 'contact.submit', requestId: payload.requestId, status }));
        return json({ error: 'Unable to confirm delivery. Please retry later or email dev@amankarn.in.', retryable }, 503);
      }
      // If persistence fails after acceptance, the durable 'sending' marker prevents a second send.
      await this.ctx.storage.put('submission', { fingerprint, status: 'accepted', messageId: result.messageId });
      console.log(JSON.stringify({ event: 'contact.submit', requestId: payload.requestId, status: 'accepted', messageId: result.messageId }));
      return json({ ok: true, status: 'accepted', requestId: payload.requestId });
    });
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
