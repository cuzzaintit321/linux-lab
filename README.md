# Linux Lab — Living Study Guide

[![Validate](https://github.com/cuzzaintit321/linux-lab/actions/workflows/validate.yml/badge.svg)](https://github.com/cuzzaintit321/linux-lab/actions/workflows/validate.yml)

Private study notebook with source-linked draft review, approval/edit/merge/discard, searchable library, flashcards, self-rated quizzes, progress tracking, optional `http:`/`https:` reference links, and schema-validated JSON backup/restore.

## Current version

Draft generation is extractive and rule-based (`extractDraftCards` in [`lib/notebook-utils.ts`](lib/notebook-utils.ts)). No AI provider is connected. Paste notes or upload `.txt`/`.md` files, then review the drafts before approving them into your library.

## Technology and hosting

Built with **React 19**, **TypeScript**, **Vinext**, **Cloudflare Workers**, **Drizzle ORM**, and **Cloudflare D1**. Authentication uses ChatGPT Sites identity headers and sign-in routes (`oai-authenticated-user-id` / `oai-authenticated-user-email`). This source requires its hosting services; opening a TSX file will not launch the app.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the end-to-end architecture, data flow, and security boundaries, and [`HOSTING-README.md`](HOSTING-README.md) for runtime and D1 migration details.

The original private hosted app is at:
<https://linux-lab-jason-study.crisp-fig-2052.chatgpt.site>

## Development

- **Requirements**: Node.js `>=22.13.0` and `pnpm@11.25.0`.
- **Optional environment overrides**: Copy [`.env.example`](.env.example) only if you need to adjust local Wrangler/Miniflare flags (no API keys or secrets are required).
- **Database schema**: Defined in [`db/schema.ts`](db/schema.ts) with SQL migrations in [`drizzle/`](drizzle/).

### Install & run locally

```bash
pnpm install --frozen-lockfile
pnpm dev
```

### Automated tests & validation

```bash
pnpm test                # Unit & security tests (node --test)
pnpm exec tsc --noEmit   # Strict TypeScript type-checking
pnpm lint                # ESLint (Next.js core-web-vitals + TypeScript)
pnpm build               # Production Vinext + Cloudflare Worker build
```

All checks above run on every push and pull request in [`.github/workflows/validate.yml`](.github/workflows/validate.yml).

## Security & Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture and security boundaries
- [`SECURITY.md`](SECURITY.md) — Vulnerability disclosure policy and security controls
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Development workflow and security invariants
- [`CHANGELOG.md`](CHANGELOG.md) — Release history
- [`HOSTING-README.md`](HOSTING-README.md) — Sites lifecycle, local D1 migrations, and preview tooling

## Using Replit or another host

Import this source as a starting point. Ask the platform agent to replace ChatGPT Sites authentication with the host's own server-verified authentication, adapt Cloudflare D1 access to its supported database, and replace the Vinext/Sites build configuration as necessary. Keep strict API authorization, CSRF checks, schema validation, and per-user data isolation. The current project is not a ready-to-run Replit deployment.

No user notebook data, API keys, repository credentials, `node_modules`, or build output is included. Use **Download backup** inside the live app to export your study records separately.

## Commercial Licensing

Original proprietary material is reserved to Jason Paul Edwards. Commercial use, redistribution, resale and white-label licensing require prior written authorization and agreed licensing fees, except where existing licenses, applicable law or GitHub terms permit otherwise. Third-party materials retain their respective licenses.

For pricing and licensing inquiries, visit [jasonpauledwards.com](https://jasonpauledwards.com/). See [`LICENSE`](LICENSE) for applicable terms.
