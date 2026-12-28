# Polyglot 3-Layer (TypeScript + Python FastAPI + PLpgSQL) Implementation Plan

**Goal:** Build and wire a live Python 3.12 FastAPI AI/Compliance/Finance/Training engine (`engines/afiliops-py`, port `8001`) and a modular Supabase PostgreSQL 17 PLpgSQL Core (`supabase/sql/` + migration `0008_plpgsql_core_engine.sql`), bridged cleanly behind Next.js `/api/*` with zero breaking changes.

**Architecture:** Three cohesive runtime layers: Next.js TypeScript UI/Gateway (`:3000`), Python FastAPI compute & AI training engine (`:8001`), and live Supabase PLpgSQL stored procedures/views/triggers.

**Tech Stack:** TypeScript 5.9, Next.js 16.5, Python 3.12, FastAPI, Pydantic v2, httpx, pytest, ruff, Supabase PostgreSQL 17 PLpgSQL.

**Spec:** `docs/superpowers/specs/2026-12-29-polyglot-ts-python-sql-design.md`

## Global Constraints
- Strictly commit on `AI-Training-Finishing` only.
- Port allocation: Next.js `:3000`, Python Engine `:8001`, Luna `BE-Local-Engine` reserved `:8000`.
- Zero floating-point drift on IDR calculations (`int` + `Decimal` `ROUND_HALF_UP` in Python, `bigint` in SQL & TS).
- All existing 58 Vitest tests must remain green alongside new Python `pytest` and SQL verification checks.
- Zero em-dash (`\u2014`) in prose or code.

## Review Focus
- Python engine offline or slow (> 2500 ms): Next.js client must time out safely and fall back cleanly to local TypeScript logic with zero 500 errors.
- Malicious CSV formulas (`=cmd|...`, `+SUM`, `-2+3`, `@HYPERLINK`) and prompt injection in captions: both Python and TypeScript layers must neutralize identically.
- Brand Exception Memory bypass attempt (pattern < 6 chars): Python evaluator must reject short patterns identically to TypeScript.
- Multi-tenant isolation in PLpgSQL RPCs: every `SECURITY DEFINER` function must pin `SET search_path = public, pg_temp` and filter strictly by `brand_id`.
- Append-only `audit_logs` immutability trigger: must block `UPDATE`/`DELETE` cleanly without blocking normal `INSERT` operations.

---

### Task 1: Runtime Setup & Python FastAPI Core Package (`engines/afiliops-py`)
- Install Python 3.12 + `uv` via `winget`, create `.venv`, install `fastapi`, `uvicorn[standard]`, `pydantic`, `httpx`, `pytest`, `ruff`.
- Author `pyproject.toml`, `requirements.txt`, `app/config.py`, `app/models.py`, `app/security.py`.

### Task 2: Python Hybrid Compliance, Luna CutFixDirective & Gemini Modules
- Author `app/compliance/rulebooks.py`, `app/compliance/evaluator.py`, `app/compliance/gemini_client.py`.
- Verify exact parity with TypeScript rulebooks, penalties (`45/18/6`), Brand Exception Memory (`>= 6` chars), and Luna `CutFixDirective` operations.

### Task 3: Python Deterministic Finance, CSV Parser, Anomaly Detector & Training Eval Suite
- Author `app/finance/money.py`, `app/finance/csv_parser.py`, `app/finance/anomaly_detector.py`, `app/finance/calculator.py`.
- Author `app/training/eval_suite.py` (20+ deterministic eval cases), `app/training/dataset_exporter.py` (anonymized JSONL), `app/training/cli_eval.py`, and `app/main.py` FastAPI router.
- Write comprehensive `pytest` suites under `engines/afiliops-py/tests/` and verify 100% pass + `ruff check` exit 0.

### Task 4: Supabase PostgreSQL 17 PLpgSQL Core (`supabase/sql/` + Live Migration `0008`)
- Author modular SQL files: `01_rls_and_tenant_helpers.sql`, `02_analytics_and_health_views.sql`, `03_finance_and_payout_procedures.sql`, `04_hitl_and_audit_integrity.sql`.
- Consolidate into `src/db/migrations/0008_plpgsql_core_engine.sql`, apply live via `supabase_mcp -> apply_migration`, and verify via `execute_sql`.

### Task 5: Next.js Polyglot Bridge, PLpgSQL Client, Dev Scripts & Developer Console
- Add `getPythonEngineEnv` to `src/lib/env.ts` and `.env.example`.
- Author `src/services/python-engine-client.ts` and `src/db/plpgsql-engine.ts`.
- Wire `db-orchestrator.ts`, `/api/health`, `/api/portal/developer`, and `DeveloperDashboardApp.tsx` (live 3-layer stack status + Python engine probe + Python eval trigger).
- Add `scripts/dev-polyglot.ps1`, `scripts/dev-polyglot.sh`, `vercel.services.example.json`, and `package.json` scripts (`dev:py`, `dev:all`, `test:py`, `test:all`).
- Add `tests/polyglot-engine-bridge.test.ts` verifying delegation, fallback, and schema parity.

### Task 6: Full Verification Gate, Live Polyglot Chrome QA & Commit
- Run `pytest`, `ruff check`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Start BOTH Python FastAPI (`:8001`) AND Next.js (`:3000`) live, verify `/api/health` shows `pythonEngine.available: true` and `plpgsqlCore.enabled: true`, verify live Chrome QA, write `anti-slop/audit-011-2026-12-29.md`, and commit on `AI-Training-Finishing`.
