# Security Policy

## Supported Versions

Security fixes are applied to the `main` branch of this repository.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities, authentication bypasses, or data-isolation issues.

Instead, report vulnerabilities privately through:

- **GitHub Private Vulnerability Reporting** on `cuzzaintit321/linux-lab` (Security tab -> Report a vulnerability), or
- The owner's contact page at [jasonpauledwards.com](https://jasonpauledwards.com/).

Include:

1. A description of the vulnerability and affected file paths or endpoints.
2. Reproduction steps or a minimal proof of concept.
3. Expected vs. observed behavior and potential impact.

We aim to acknowledge reports within 48 hours and coordinate remediation before public disclosure.

## Security Architecture & Controls

- **Server-Verified Authentication & Per-User Data Isolation**: Protected routes (`app/page.tsx`, `app/api/notebook/route.ts`) verify ChatGPT Sites identity headers (`oai-authenticated-user-id`, `oai-authenticated-user-email`) on every request via `app/chatgpt-auth.ts` and `lib/auth-utils.ts`. There is no shared/default fallback user. All Cloudflare D1 queries in `notebooks` are parameterized with Drizzle ORM and scoped exclusively to the authenticated `userId`. Client-supplied owner/user identifiers are rejected.
- **CSRF & Request Validation**: Mutating requests (`PUT /api/notebook`) enforce same-origin validation (`Origin`, `Referer`, `Sec-Fetch-Site`), strict `application/json` content-type checks, bounded streaming payload limits (2 MB UTF-8), strict Zod schema validation (`lib/notebook-schema.ts`), and recursive prototype-pollution key rejection (`__proto__`, `constructor`, `prototype`).
- **XSS & Link Sanitization**: React views render no `innerHTML` or `dangerouslySetInnerHTML`. Optional external source reference links are strictly validated (`http:` / `https:` schemes only, no embedded credentials, no `javascript:` / `data:` / `vbscript:`) and rendered with `rel="noopener noreferrer"`.
- **Security Headers & Cache Discipline**: `worker/index.ts`, `next.config.ts`, and `lib/notebook-api.ts` enforce `Cache-Control: private, no-store` on private API and SSR HTML responses, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`.
- **Error Handling**: Server route failures return generic error messages (`500`) without exposing database errors, SQL fragments, or stack traces.
