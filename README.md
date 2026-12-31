# kchitnis.com

Personal site of Kshitij Chitnis — blog, resume, art and music. Built with [Astro](https://astro.build) on the [AstroPaper](https://github.com/satnaing/astro-paper) theme. Every push to `main` deploys to GitHub Pages.

## Quick start

Node 22.12+ required.

```bash
npm install
npm run dev      # http://localhost:4321 (binds to LAN too)
npm run build    # astro check + build + pagefind index → dist/
npm run preview  # serve dist/
```

On the Pi, run the dev server in the background: `npx astro dev --background` (also `astro dev status|logs|stop`).

## Dependencies

CI installs with **pnpm** (12.6.0, see `.github/workflows/`); npm works locally too. Keep both lockfiles in sync after any dependency change:

```bash
pnpm install                    # pnpm-lock.yaml — this is what CI uses
npm update --package-lock-only  # package-lock.json
```

Two pins — don't bump blindly:

- `pagefind` / `@pagefind/default-ui` `1.5.0` — newer releases crashed on this Pi (jemalloc, 16K pages). Retest on the Pi before bumping.
- `typescript` `6.0.3` — `astro check` and typescript-eslint don't support TS 7 yet.

Everything else: `pnpm update -L`, re-pin those two, then rehearse CI from a clean copy before pushing:

```bash
mkdir -p /tmp/rehearse && git archive HEAD | tar -x -C /tmp/rehearse
cd /tmp/rehearse && pnpm install --frozen-lockfile && pnpm run lint && pnpm run format:check && pnpm run build
```

## Layout

```
public/                static files served at the site root (CNAME, favicons, js/, pagefind/)
src/
  assets/              icons, images (hero, about, art, posts)
  components/          Header, Footer, Card, ...
  content/pages/       about.mdx, resume.md, art.mdx, music.md
  content/posts/       blog posts
  layouts/             Layout.astro, PostLayout.astro
  pages/               routes: home, /posts, /art, /music, /about, /search, /404,
                       rss.xml, og images, llms.txt
  styles/              theme.css (colors), global.css, typography.css
  utils/og-card.ts     build-time social card generator
astro-paper.config.ts  site settings: title, URL, socials, posts per page, features
astro.config.ts        integrations, fonts, shiki, redirects
.github/workflows/     ci.yml (PRs) + deploy.yml (main → gh-pages)
```

Content folders starting with `_` are dropped from URLs.

## Where to change things

- Site title, URL, socials, features, posts per page — `astro-paper.config.ts`
- Colors — `src/styles/theme.css`; fonts + code theme — `astro.config.ts`
- Nav links — `src/components/Header.astro`
- Footer text — `src/i18n/lang/en.ts`
- About / resume / art / music — `src/content/pages/`
- Homepage intro + hero — `src/pages/index.astro`
- Old `/blogs/*` links redirect via `redirects` in `astro.config.ts`

## Writing a post

Add `src/content/posts/my-post.md` (or `.mdx`); the filename becomes the URL (`/posts/my-post/`). `slug:` overrides it, `draft: true` hides it.

```yaml
---
title: "Post title" # required — renders as the page h1, so start body headings at ##
description: "One-line summary" # required
pubDatetime: 2026-09-25T10:00:00+05:30
tags: ["security"]
featured: false
draft: false
---
```

- Put `## Table of contents` after the intro — `remark-toc` fills it at build time.
- Images: `src/assets/images/posts/`, referenced as `![alt](@/assets/images/posts/pic.png)` (optimized). `public/` is served raw. Real alt text required.
- Verbatim code: `<!-- prettier-ignore -->` above the fence, or prettier will reformat it.

## Deployment

Push to `main` → `deploy.yml` (pnpm 12.6.0, Node 26): lint → format check → build → publish `dist/` to `gh-pages`. PRs run `ci.yml` only. The deploy pushes with the repo `TOKEN` secret — a `GITHUB_TOKEN` push doesn't trigger a Pages rebuild.

Rollback: `git push --force origin zola-final:gh-pages` restores the last pre-Astro build.

Theme docs: <https://astro-paper.pages.dev/>. Notes for agents working in the repo: `AGENTS.md`.
