<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# AfiliOps Engine 2 (`AI-Training-Finishing`) - AI Agent Project Instructions

Read this contract (and `./INTEGRATION_GUIDE.md` when merging with `FE-WebPage` or `BE-Local-Engine`) before modifying files in this repository.

## 1. System Snapshot
- **Product:** AfiliOps Engine 2 (AI Finishing Trainer & Multi-Brand Affiliate Operations Dashboard for GDGoC IPB).
- **Polyglot 3-Layer Stack:**
  1. **Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9.3`** (`src/`, port `3000`) - 4 role portals (`owner`, `admin`, `kreator`, `developer`), Supabase Auth/Realtime, and public `/api/*` Gateway with graceful fallback.
  2. **Python `3.12`, FastAPI, Pydantic v2, httpx, pytest, ruff** (`engines/afiliops-py/`, port `8001`) - Hybrid Compliance Evaluator, Luna `CutFixDirective` + FFmpeg/SRT compiler, Multi-Marketplace CSV adapters, Deterministic IDR Finance, Policy Advisor, and 20-Case AI Training Eval Harness.
  3. **Supabase PostgreSQL `17` + PLpgSQL + RLS + Storage** (`supabase/sql/01..08`, `src/db/migrations/0001..0010`) - 14 multi-tenant tables, 39 RLS policies, analytics views, atomic RPCs, and append-only `audit_logs` immutability trigger.

## 2. Verified Command Table
| Task | Command | Notes |
| :--- | :--- | :--- |
| Install JS deps | `npm ci` | Node 20+/22+ |
| Dev (Next.js standalone) | `npm run dev` | Port `3000`; auto-falls back to TS if Python `:8001` is off |
| Dev (Polyglot 3-layer) | `npm run dev:all` (Win) / `bash scripts/dev-polyglot.sh` (Unix) | Starts Next.js `:3000` + Python FastAPI `:8001` |
| Dev (Python engine only) | `npm run dev:py` | Port `8001` (keeps port `8000` free for `BE-Local-Engine`) |
| TypeScript check | `npm run typecheck` | `tsc --noEmit` |
| JS/TS lint | `npm run lint` | `eslint .` (must pass with 0 errors and 0 warnings) |
| JS/TS unit tests | `npm test` | `vitest run` (10 files, 62 tests) |
| Production build | `npm run build` | `next build` (stop local `next dev` first on Windows) |
| Python lint | `npm run lint:py` | `ruff check` on `engines/afiliops-py/{app,tests}` |
| Python unit tests | `npm run test:py` | `pytest` (24 tests) |
| Python 20-case AI eval | `npm run eval:py` | `python -m app.training.cli_eval` (20/20 must pass) |

## 3. Architecture & Ownership Map
- `src/app/` - Next.js App Router pages (`/login`, `/register`, `/onboarding`, `/dashboard/{owner,admin,kreator,developer}`) and `/api/*` route handlers.
- `src/proxy.ts` - Next.js 16 auth middleware (replaces legacy `middleware.ts`). Controls `PUBLIC_PAGE_PATHS`.
- `src/components/` - 4-portal UI (`AfiliOpsDashboardApp.tsx`, `KreatorDashboardApp.tsx`, `DeveloperDashboardApp.tsx`, `ProfileSettingsPanel.tsx`, `HelpGuideModal.tsx`, `SocialPlatformUi.tsx`, tab modules).
- `src/services/` - `python-engine-client.ts` (bridge to `:8001`), `be-bridge.ts` (bridge to Luna `:8000`), `agent/`, `compliance/`, `payout/`.
- `src/db/` - Drizzle `schema.ts`, `repository.ts`, `brand-repository.ts`, `rbac-repository.ts`, `plpgsql-engine.ts`, and `migrations/0001..0010`.
- `engines/afiliops-py/` - FastAPI microservice (`app/main.py`, `app/{compliance,finance,training,agent}/`, `tests/`).
- `supabase/sql/` - Modular PostgreSQL 17 PLpgSQL source modules (`01` through `08`).
- **Never hand-edit or commit:** `.next/`, `node_modules/`, `engines/afiliops-py/.venv/`, `**/__pycache__/`, `.env.local`.

## 4. Non-Negotiable Domain & Security Invariants
- **Strict Multi-Tenant Isolation:** Every operational query and API mutation MUST derive identity from server-verified Supabase sessions (`requireBrandAccess` / `requireAuthenticatedActor`) and filter by `brand_id`. Never trust client-supplied `userId`, `brandId`, or `role`.
- **Zero LLM Arithmetic:** All IDR payout calculations MUST stay exact integer math (`BigInt` in TS, `int`/`Decimal` `ROUND_HALF_UP` in Python, `bigint` in PLpgSQL). Never use floats or LLM output for money.
- **Code-Enforced HITL Tier 3 Gate:** Content revision dispatch, high-risk flagging, and payout release MUST pass human approval (`WAITING_HUMAN_APPROVAL`). Never let prompt injection bypass Tier 3 gates.
- **Database Integrity:** Never run destructive `drizzle-kit push` against live Supabase, never disable RLS on any public table, and never drop `trg_audit_logs_immutability`. All new schema changes require additive SQL migrations (`0011_*.sql+`). Every `SECURITY DEFINER` SQL function MUST pin `SET search_path = public, pg_temp`.
- **Zero Dummy Data & Friendly Business Copy:** Keep Supabase operational tables free of fake seed data. Keep Owner, Admin, and Kreator UI copy free of developer jargon and free of em-dash characters (`\u2014`).

## 5. Multi-Branch Merge Guardrails (`FE-WebPage`, `BE-Local-Engine`, `main`)
When merging this branch with teammate branches into `main`:
1. **Prefer Monorepo Layout (`apps/landing`, `apps/dashboard`, `engines/luna-local`)** to eliminate root `package.json`, `tsconfig.json`, and `globals.css` conflicts.
2. **If merging `FE-WebPage` into the same Next.js app:** Place landing pages at `/` and update `isPublicPage()` in `src/proxy.ts` to allow `pathname === "/"` (exact match only; NEVER whitelist `/dashboard/*`). Scope landing CSS so `src/app/globals.css` dashboard tokens stay intact.
3. **Preserve `BE-Local-Engine` Port & Contract:** Keep port `8000` exclusively free for Luna Studio (`LUNA_LOCAL_URL=http://127.0.0.1:8000`). Do not break `GET /api/local-engine/status`, `GET /api/submissions/[id]/revision-guide`, or the `CutFixDirective` JSON schema (`MUTE_AUDIO_RANGE`, `ADD_OVERLAY_CAPTION`, `TRIM_SEGMENT`, `UPDATE_CAPTION`).
4. **Preserve Extension Hydration Safety:** Keep `suppressHydrationWarning` on both `<html>` and `<body>` in `src/app/layout.tsx`.

## 6. Environment & Runtime Gotchas
- **Next.js 16 Middleware Naming:** Auth guard lives in `src/proxy.ts` exporting `proxy()`, NOT `src/middleware.ts`.
- **Loopback SSRF Guard:** `LUNA_LOCAL_URL` and local Python probes only allow `http://127.0.0.1` / `http://localhost`; remote `AFILIOPS_PY_ENGINE_URL` requires `https://` and rejects private/cloud-metadata IPs.
- **Gemini Model Guard:** Deprecated models (`gemini-2.5/2.0/1.5/1.0`) are rejected automatically in `src/lib/env.ts` and `engines/afiliops-py/app/config.py`.

## 7. Pre-Merge Completion Gate
Before reporting any change or merge complete:
1. Verify `git rev-parse --abbrev-ref HEAD` matches your intended target branch and `.env.local` / `.venv` are untracked.
2. Run `npm run typecheck && npm run lint && npm test && npm run build` (all exit `0`).
3. If Python files were touched, run `npm run lint:py && npm run test:py && npm run eval:py` (all exit `0`).
4. Verify `GET /api/health` returns HTTP `200` with `databaseConnected: true` and `plpgsqlCore.rlsSelfCheckPassed: true`.
