# Contact delivery

The site stays static on GitHub Pages. A separately deployed Cloudflare Worker
accepts JSON at `/contact` and sends through the native Email Sending binding.
The fixed destination is `dev@amankarn.in`; the sender is `contact@amankarn.in`.
The visitor's validated address is used only as Reply-To.

## Cloudflare setup

1. Onboard `amankarn.in` in Cloudflare Email Sending and verify its sending DNS.
   Preserve existing inbound mail configuration when reviewing DNS changes.
2. Verify `dev@amankarn.in` as a destination in the same Cloudflare account.
3. Run `nvm use`, `npm ci`, and `npx wrangler login`.
4. Run `npm run test:contact` and `npm run worker:check`.
5. Run `npm run worker:deploy`. Use the returned workers.dev URL plus `/contact`.
6. Send a test inquiry with Origin `https://amankarn.in`, then confirm the message
   in the destination inbox and Cloudflare Email Sending's Activity log.
7. Set the GitHub repository variable `PUBLIC_CONTACT_PROXY_URL` to that URL
   and run the Pages deployment. The form stays hidden until this is configured.

`wrangler whoami` identifies the selected account. If multiple accounts are
available, set the intended account ID in the Wrangler configuration before
deploying. Cloudflare login credentials remain in Wrangler's local credential
store. Never commit them or place them in a public build variable.

Email Sending to verified destinations is free on the Workers Free plan.
SQLite Durable Objects also support the Free plan within their usage limits.
This form sends only to the fixed destination and sends no visitor confirmation email.

## Reliability and retention

Each UUID maps to one SQLite-backed Durable Object. The object serializes calls,
stores a payload hash before sending, and returns the previous acceptance for
duplicate requests. Reusing an ID with changed content is rejected. The record
contains a hash, state, and provider message ID, without the message body or email.
Records expire after seven days. New submissions must be at most 24 hours old.

If Email Sending accepts a message but the Worker loses confirmation, the send
is marked uncertain. Retrying will not send another copy. The visitor is directed
to email instead. Check the Activity log and request ID before manual recovery.
Explicit rate or readiness rejections can be retried with the same UUID.

An accepted result means the email provider accepted the message. Inbox delivery
must be confirmed separately; bounces can occur after acceptance.

The rate binding permits five attempts per minute per client IP in each Cloudflare
location. It is an approximate abuse limit, not a globally strict quota. The
honeypot is checked both in the browser and Worker. Origin checks restrict browser
callers but are not bot authentication. Review abuse logs after enabling the form.

Structured logs contain request IDs, states, and provider message IDs only.

The Miniflare `ws` override uses a patched 8.x release because Wrangler's
current dependency pins an affected version. Reassess the override when
updating Wrangler.

## References

- https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
- https://developers.cloudflare.com/email-service/configuration/send-bindings/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
