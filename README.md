# Linux Lab — Living Study Guide

[![Automated checks](https://github.com/cuzzaintit321/linux-lab/actions/workflows/validate.yml/badge.svg)](https://github.com/cuzzaintit321/linux-lab/actions/workflows/validate.yml)

Private study notebook with source-linked draft review, approval/edit/merge/discard, searchable library, flashcards, self-rated quizzes, progress tracking, and JSON backup/restore.

## Engineering overview

A study-data workflow that converts submitted notes into reviewable draft records before flashcards enter the approved knowledge library. The hosted identity and D1 persistence boundaries are essential; source portability requires explicit adaptation rather than merely copying the UI.

**Source map**

- [`app`](app) — Application routes.
- [`db`](db) — Data access.
- [`drizzle`](drizzle) — Database schemas and migrations.
- [`HOSTING-README.md`](HOSTING-README.md) — Hosting requirements.
- [`worker`](worker) — Deployment runtime.

## Current version
Draft generation is extractive and rule-based. No AI provider is connected. Paste notes or upload .txt/.md files, then review the drafts before approving them.

## Technology and hosting
React, TypeScript, Vinext, Cloudflare Workers, Drizzle and D1. Authentication uses ChatGPT Sites identity headers and sign-in routes. This source requires its hosting services; opening a TSX file will not launch the app.

The original private hosted app is at:
https://linux-lab-jason-study.crisp-fig-2052.chatgpt.site

## Development
Node 22.13 or newer is required. Install dependencies with pnpm install, then pnpm dev. The database schema is in db/schema.ts and migrations are in drizzle/. See HOSTING-README.md for the original runtime and migration instructions.

## Using Replit or another host
Import this source as a starting point. Ask the platform agent to replace ChatGPT Sites authentication with the host's own server-verified authentication, adapt Cloudflare D1 access to its supported database, and replace the Vinext/Sites build configuration as necessary. Keep API authorization and per-user data isolation. The current project is not a ready-to-run Replit deployment.

No user notebook data, API keys, repository credentials, node_modules, or build output is included. Use Download backup inside the live app to export your study records separately.

## Commercial Licensing

Original proprietary material is reserved to Jason Paul Edwards. Commercial use, redistribution, resale and white-label licensing require prior written authorization and agreed licensing fees, except where existing licenses, applicable law or GitHub terms permit otherwise. Third-party materials retain their respective licenses.

For pricing and licensing inquiries, visit [jasonpauledwards.com](https://jasonpauledwards.com/). See [LICENSE](LICENSE) for applicable terms.

## automated validation

[CI workflow](https://github.com/cuzzaintit321/linux-lab/actions/workflows/validate.yml): TypeScript, ESLint and application build; hosted identity and D1 require integration checks.
