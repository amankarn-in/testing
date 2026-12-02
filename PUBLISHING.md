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

## Contact

The contact page always offers email, GitHub, and LinkedIn. The form is enabled
only when the public build variable `PUBLIC_CONTACT_PROXY_URL` is configured.
Set the GitHub repository variable of that name to the deployed Worker endpoint
after testing its delivery. Rebuild to change the published endpoint.

`CONTACT_API_ENDPOINT` and `CONTACT_API_KEY` belong only in the Worker's
environment. Do not put secrets in any `PUBLIC_` variable or Markdown file.

The checked-in Worker examples require their own deployment and configuration.
The GitHub Pages workflow deploys the static website only.
