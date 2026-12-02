import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import worker, { ContactSubmission } from './contact-worker.js';

function payload() {
  return { requestId: randomUUID(), name: 'Test Sender', email: 'sender@example.com', subject: 'Integration inquiry', message: 'First line\nSecond line', timestamp: new Date().toISOString() };
}

function fixture(send = async () => ({ messageId: 'test-message' })) {
  const objects = new Map();
  const deliveries = [];
  const env = {
    ALLOWED_ORIGINS: 'https://amankarn.in', CONTACT_FROM: 'contact@amankarn.in', CONTACT_TO: 'dev@amankarn.in',
    CONTACT_RATE_LIMIT: { limit: async () => ({ success: true }) },
    EMAIL: { send: async (message) => { deliveries.push(message); return send(message); } }
  };
  function createObject(id) {
    const saved = objects.get(id);
    const records = saved?.records ?? new Map();
    let queue = Promise.resolve();
    const ctx = {
      storage: {
        get: async (key) => structuredClone(records.get(key)),
        put: async (key, value) => { records.set(key, structuredClone(value)); },
        setAlarm: async () => {}, deleteAll: async () => records.clear()
      },
      blockConcurrencyWhile: (fn) => {
        const current = queue.then(fn);
        queue = current.catch(() => {});
        return current;
      }
    };
    const object = new ContactSubmission(ctx, env);
    objects.set(id, { records, object });
    return object;
  }
  env.CONTACT_SUBMISSIONS = {
    idFromName: (name) => name,
    get: (id) => objects.get(id)?.object ?? createObject(id)
  };
  return { env, deliveries, objects, restart: createObject };
}

function submit(env, data = payload(), options = {}) {
  return worker.fetch(new Request('https://contact.example/contact', {
    method: 'POST', headers: { origin: 'https://amankarn.in', 'content-type': 'application/json', ...options.headers },
    body: options.body ?? JSON.stringify(data)
  }), env);
}

test('accepts email with fixed addresses, Reply-To and preserved line breaks', async () => {
  const f = fixture();
  const response = await submit(f.env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'accepted');
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://amankarn.in');
  assert.equal(f.deliveries[0].to, 'dev@amankarn.in');
  assert.equal(f.deliveries[0].from, 'contact@amankarn.in');
  assert.equal(f.deliveries[0].replyTo, 'sender@example.com');
  assert.match(f.deliveries[0].text, /First line\nSecond line/);
});

test('concurrent requests and object restarts do not send duplicates', async () => {
  const f = fixture(); const data = payload();
  const results = await Promise.all([submit(f.env, data), submit(f.env, data)]);
  assert.deepEqual(await Promise.all(results.map(async (r) => (await r.json()).status)), ['accepted', 'duplicate']);
  f.restart(data.requestId);
  assert.equal((await (await submit(f.env, data)).json()).status, 'duplicate');
  assert.equal(f.deliveries.length, 1);
});

test('rejects reuse of a request ID with changed content', async () => {
  const f = fixture(); const data = payload();
  await submit(f.env, data);
  assert.equal((await submit(f.env, { ...data, message: 'Changed' })).status, 409);
  assert.equal(f.deliveries.length, 1);
});

test('ambiguous send failures cannot automatically resend', async () => {
  const f = fixture(async () => { throw new Error('Lost transport response'); }); const data = payload();
  assert.equal((await submit(f.env, data)).status, 503);
  f.restart(data.requestId);
  const retry = await submit(f.env, data);
  assert.equal(retry.status, 409);
  assert.equal((await retry.json()).retryable, false);
  assert.equal(f.deliveries.length, 1);
});

test('explicit pre-acceptance rate rejection can be retried', async () => {
  let attempts = 0;
  const f = fixture(async () => { if (++attempts === 1) throw Object.assign(new Error('Limited'), { code: 'E_RATE_LIMIT_EXCEEDED' }); return { messageId: 'ok' }; });
  const data = payload();
  assert.equal((await submit(f.env, data)).status, 503);
  assert.equal((await submit(f.env, data)).status, 200);
});

test('rejects invalid, empty, overlong and header-injection fields', async () => {
  const f = fixture();
  for (const changed of [{ name: '' }, { email: 'invalid' }, { subject: 'x\r\nBcc: bad@example.com' }, { message: 'x'.repeat(4001) }, { requestId: 'not-a-uuid' }, { timestamp: 'invalid' }, { timestamp: '2000-01-01' }]) {
    assert.equal((await submit(f.env, { ...payload(), ...changed })).status, 400);
  }
  assert.equal(f.deliveries.length, 0);
});

test('rejects invalid JSON, excessive body size, and content types', async () => {
  const f = fixture();
  assert.equal((await submit(f.env, null, { body: '{' })).status, 400);
  assert.equal((await submit(f.env, null, { body: 'x'.repeat(25_000) })).status, 400);
  assert.equal((await submit(f.env, payload(), { headers: { 'content-type': 'text/plain' } })).status, 415);
});

test('origin checks, preflight and method restrictions are enforced', async () => {
  const f = fixture();
  assert.equal((await submit(f.env, payload(), { headers: { origin: 'https://untrusted.example' } })).status, 403);
  const preflight = await worker.fetch(new Request('https://contact.example/contact', { method: 'OPTIONS', headers: { origin: 'https://amankarn.in' } }), f.env);
  assert.equal(preflight.status, 204);
  assert.equal((await worker.fetch(new Request('https://contact.example/contact', { headers: { origin: 'https://amankarn.in' } }), f.env)).status, 405);
});

test('rate limits return a retry hint and honeypots never send', async () => {
  const f = fixture();
  assert.equal((await submit(f.env, { company: 'Spam' })).status, 200);
  assert.equal(f.deliveries.length, 0);
  f.env.CONTACT_RATE_LIMIT.limit = async () => ({ success: false });
  const limited = await submit(f.env);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
});

test('a persisted sending marker after interruption prevents another send', async () => {
  const f = fixture(); const data = payload();
  await submit(f.env, data);
  const record = f.objects.get(data.requestId).records.get('submission');
  record.status = 'sending';
  f.restart(data.requestId);
  assert.equal((await submit(f.env, data)).status, 409);
  assert.equal(f.deliveries.length, 1);
});
