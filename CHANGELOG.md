# Changelog

All notable changes to **Linux Lab** are documented in this file.

## [Unreleased]

### Security
- Eliminated `dangerouslySetInnerHTML` in `components/ui/chart.tsx` (`ChartStyle`) and added strict CSS identifier/color validation.
- Hardened `PUT /api/notebook` (`lib/notebook-api.ts`, `lib/notebook-schema.ts`) with same-origin CSRF checks (`Origin`, `Referer`, `Sec-Fetch-Site`), `application/json` content-type enforcement, bounded UTF-8 streaming payload size checks, strict Zod schema validation, and recursive prototype-pollution key rejection (`__proto__`, `constructor`, `prototype`).
- Added strict external source URL validation (`sanitizeExternalUrl`, allowing `http:`/`https:` only and blocking `javascript:`/`data:`/`vbscript:`/credentialed URLs) and `rel="noopener noreferrer"` on external source links.
- Hardened `app/chatgpt-auth.ts` / `lib/auth-utils.ts` header validation and redirect path checks against `/\\` and control-character bypasses.
- Added security response headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `Cache-Control: private, no-store`) in `worker/index.ts`, `next.config.ts`, and `lib/notebook-api.ts`.
- Wrapped D1 reads/writes in `try/catch` to return generic `500` responses without leaking database errors.

### Fixed
- Fixed first-run notebook initialization when a newly authenticated user has no saved D1 row yet (`GET /api/notebook` now returns an empty notebook instead of `null`, and `app/notebook.tsx` safely handles `null` payloads).
- Improved client reliability in `app/notebook.tsx` with `AbortController` fetch cleanup, `beforeunload` warning while saves are pending, and delayed `URL.revokeObjectURL` after backup export.

### Added
- Automated unit and security test suite (`tests/*.test.ts`, `scripts/run-tests.mjs`, `tsconfig.test.json`) wired to `pnpm test` and `.github/workflows/validate.yml`.
- Accessibility and SEO improvements: skip-to-content link, `:focus-visible` outlines, ARIA landmarks/live regions/progressbars/modal keyboard (`Escape`) support, user-derived workspace initials, and richer Next.js metadata/viewport tags.
- Project documentation: `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `.env.example`, `docs/ARCHITECTURE.md`, and updated `README.md`.

## [0.1.0] - 2026-12-14

### Added
- Initial release of Linux Lab on TypeScript, React 19, Vinext, Cloudflare Workers, Drizzle ORM, and D1.
- Extractive rule-based draft generation, review queue (approve/edit/merge/discard), searchable library, flashcards, self-rated quick quiz, progress dashboard, and JSON backup/restore.
- CI validation workflow (`.github/workflows/validate.yml`) and runtime validation guards.
