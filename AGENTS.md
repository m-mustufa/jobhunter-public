# AGENTS.md — jobhunter-public

## What this is
A single-user job-search agent that can be deployed for anyone. It collects jobs from employer career sites and LinkedIn's public search, scores them against the user's profile, and tailors a CV and cover letter per job with Claude. Everything personal (profile, CV, search rules, employers, preferences, Claude key and model) is defined by the user in **Settings** and stored server-side. Nothing about one person, one country or one industry is hardcoded.

Stack: Next.js 14 (App Router) + TypeScript + Tailwind, Claude API, Vercel + Vercel Blob. Tests: vitest.

## Commands
- `npm run dev` — local dev server
- `npx tsc --noEmit` — typecheck
- `npm test` — vitest (all tests must pass)
- `npm run build` — production build
- `npm run lint` — no ESLint config yet; do not rely on it

## Folder layout
- `app/` — pages (`page.tsx` list, `profile/`, `employers/`, `applied/`, `login/`) and API routes (`app/api/**`)
- `lib/` — logic: `analyzeJob.ts` (tailoring + validation), `freeJobs/` (career-site adapters, criteria, sources), `linkedin*.ts`, `jobRecommendation.ts`, `*.server.ts` (Blob storage)
- `middleware.ts` — password gate; `lib/siteAuth.ts`, `lib/loginThrottle.ts`
- `tests/` — vitest tests, fixtures in `tests/fixtures/`

## Product rules (settings-driven)
1. **No personal or regional data in code.** No real names, emails, phone numbers, companies, countries or cities as defaults. Placeholders only (Jane Doe, jane@example.com, +00 000 000 000). A region preset (such as a country's employer list) is allowed only as an optional, clearly labelled preset the user can choose or ignore.
2. **User settings drive behaviour:** target titles, excluded titles (junior etc.), locations, max job age, employers, LinkedIn keywords and location, CV format and template, tone and style, Claude model. Code reads them from the settings store; env vars are only defaults.
3. **Scheduled sync (cron) must read the same settings** as the interactive app.
4. **Anti-fabrication guardrails are fixed.** The tailoring prompt's evidence rules and the validators in `lib/analyzeJob.ts` (`toValidatedAnalysis`, `evidenceGuardIssues`) are never configurable and never loosened. Users may change tone and style only.
5. **Claude API key:** stored server-side only (private Blob or env var). Never sent to the browser; settings show a masked value (`sk-…1234`). Never logged. Env var `ANTHROPIC_API_KEY` is the fallback.
6. **Employers:** a user can add an employer only on a supported platform (oracle, workday, smartrecruiters, lever, greenhouse, phenom, workable, eightfold, successfactors). A new platform needs a new adapter plus tests.

## Safety rules
- No secrets in commits: never commit `.env*`, API keys, tokens, or real CVs. `.env.example` holds placeholders only.
- No commit or push without the user's explicit yes. Work on a branch per task; never commit directly to `main`.
- Do not copy data from the original client project (`jobhunter`): no CVs, names, contact details, or git history.
- `SITE_PASSWORD` is required in production (middleware answers 503 without it) and must be set for Preview and Production.
- Never delete or weaken an existing test to make a change pass.

## Before every push
`npx tsc --noEmit`, `npm test`, `npm run build` — all green. Say honestly which ones were run.
