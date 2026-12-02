# Publishing content

Use Node 24 for local development (`nvm use` reads `.nvmrc`), then install
the locked dependencies with `npm ci`. Deployment uses Node 24 and runs
`npm run check` before building; type errors prevent publication.

Collection schemas live in `src/content.config.ts`.

Create blog posts in `src/content/blog/` as Markdown files with a lowercase,
hyphenated filename. The filename becomes `/blog/<filename>/`.

```yaml
---
title: "Your article title"
description: "A short summary of the article."
pubDate: 2026-12-02
tags: [Odoo, Python]
draft: true
featured: false
---
```

Write the article below the frontmatter. Preview with `npm run dev`.
Draft posts are excluded from routes, listings, and RSS, including local previews.
Set `draft: false` locally to preview the page before publishing.

Run `npm run check` and `npm run build`, then commit the article and manually
push to `main`. The GitHub Pages workflow builds and publishes the static site.
Check that deployment succeeds before sharing the article URL.

Documentation uses `src/content/docs/` and additionally supports `category`.
Projects use `src/content/projects/` with `title`, `description`, `systems`,
`order`, and optional `draft`. New published projects appear on `/projects/`.

Set optional `updatedDate` on articles and docs only when the content changes.
Reading time, tables of contents, related reading, and blog tag pages are
generated automatically. Blog and docs search runs locally in the browser.

Projects can set `kind: "Engineering lab"` to appear on `/data-engineering/`.
An optional `artifact` path under `/downloads/` adds a source download button.
The two `*-draft.md` case studies remain excluded until actual project
details and publishable evidence have been added.

## Local release checks

Run `npm run test:contact`, `npm run test:labs`, `npm run worker:check`,
`npm run check`, and `npm run build` before the combined release.

The ERP reporting lab lives in `examples/erp-pipeline/`. After changing its
code or fixtures, run `npm run package:labs` to refresh the checked-in download.
It uses Python 3.10+ and standard-library SQLite. CI runs the lab tests.

To preview the complete contact form without a Cloudflare login, run
`npm run worker:dev` and `npm run dev:contact` in separate terminals. Open the
printed local Astro URL. Wrangler simulates email locally and prints the
saved message location; this does not deliver to the inbox. Keep production
email configuration and the final combined deployment for the later setup.

## Contact

The contact page always offers email, GitHub, and LinkedIn. The form is enabled
only when the public build variable `PUBLIC_CONTACT_PROXY_URL` is configured.
Set the GitHub repository variable of that name to the deployed Worker endpoint
after testing its delivery. Rebuild to change the published endpoint.

The Worker sends through Cloudflare's native `EMAIL` binding. Sender and recipient
are configured in `workers/contact-proxy/wrangler.toml`. This implementation
does not use `CONTACT_API_ENDPOINT` or `CONTACT_API_KEY`.

See `workers/CONTACT.md` for setup, delivery checks, and retry behavior.
The Pages workflow validates the Worker but deploys the static website only.
