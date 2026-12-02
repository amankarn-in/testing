# Combined local release

The current changes are prepared locally for one later deployment.

## Implemented

- Cloudflare Email Sending Worker with durable submission state, rate limiting,
  input validation, and local email simulation.
- Blog and docs search, filters, tag routes, reading time, optional updated dates,
  tables of contents, related reading, and code copying.
- Client-side Mermaid with diagram text sources and loading-failure fallback.
- Django BookStore repository write-up with direct source references.
- Data engineering page and runnable synthetic ERP reporting lab with download,
  guide, article, and pipeline recovery tests.

## Content to finish

The FastAPI service and Odoo module case studies remain drafts until actual
project details and publishable evidence are provided. The Django write-up is
based on public source inspection; the application has not been run as part of
this portfolio work. Existing integration write-ups still need screenshots and
measured outcomes where available.

## Before the combined deployment

1. Configure Cloudflare Email Sending and verify the sender domain and inbox.
2. Deploy the Worker and confirm delivery to `dev@amankarn.in`.
3. Set `PUBLIC_CONTACT_PROXY_URL` to the deployed endpoint in GitHub variables.
4. Review the published case-study content and keep incomplete files as drafts.
5. Run the checks below, then commit and push the release when ready.

```sh
nvm use
npm ci
npm run test:contact
npm run test:labs
npm run worker:check
npm run check
npm run build
```

See `PUBLISHING.md` for local contact simulation and manual Markdown publishing.
