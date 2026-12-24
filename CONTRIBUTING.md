# Contributing to Linux Lab

Thank you for your interest in improving **Linux Lab**. Note that original proprietary material in this repository is governed by [LICENSE](LICENSE); third-party components retain their respective licenses.

## Local Development Setup

1. **Prerequisites**:
   - Node.js `>=22.13.0` (tested on Node 22 / 24)
   - `pnpm@11.25.0` (matching `packageManager` in `package.json`)
2. **Install dependencies**:
   ```bash
   pnpm install --frozen-lockfile
   ```
3. **Run local validation checks**:
   ```bash
   pnpm test
   pnpm exec tsc --noEmit
   pnpm lint
   pnpm build
   ```
4. **Start the local development server**:
   ```bash
   pnpm dev
   ```
   In portable local development, `/signin-with-chatgpt?return_to=/` simulates a loopback development session via `scripts/vite/sites-vite-plugin.ts`.

## Coding & Security Guidelines

- **Type Safety**: Keep TypeScript strict mode (`strict: true`) passing with zero `any` escapes.
- **No Unsafe DOM Sinks**: Never introduce `innerHTML`, `outerHTML`, `document.write`, or `dangerouslySetInnerHTML`.
- **Strict Input & URL Validation**: Validate untrusted inputs at API and import boundaries with `lib/notebook-schema.ts` and `lib/notebook-utils.ts` (`sanitizeExternalUrl`).
- **Auth & User Isolation**: Never trust client-supplied user IDs or introduce default fallback accounts in production routes. Always scope database operations by `user.userId` from `getChatGPTUser()`.
- **Tests Required**: Add or update unit and security tests in `tests/` for all behavioral and security changes.

## Pull Request Process

1. Branch from `main` using a descriptive branch name.
2. Keep changes focused and well-tested; never commit secrets, `.env*`, `node_modules/`, `.wrangler/`, `.sites-runtime/`, or `dist/`.
3. Verify all checks in `.github/workflows/validate.yml` pass before requesting review.
