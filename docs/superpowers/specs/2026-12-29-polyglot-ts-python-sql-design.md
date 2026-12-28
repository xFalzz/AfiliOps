# AfiliOps Polyglot 3-Layer Architecture Design (Opsi 2)

Date: 2026-12-29
Branch: `AI-Training-Finishing`
Status: Approved by user ("Saya pilih opsi 2")

## 1. Intent & Goals
Redistribute AfiliOps Engine 2 from a ~90% TypeScript codebase into a balanced, production-grade **3-layer polyglot stack** where each language owns the domain it excels at, without disrupting any dashboard workflow, `FE-WebPage` integration contract, or teammate `BE-Local-Engine` (`Luna Local Studio` on port `8000`).

### Layer Ownership
1. **TypeScript / Next.js (`src/`, port `3000`):**
   - Dashboard UI (Owner, Admin, Kreator & Afiliator, Developer Console), Auth & Session Guard, Supabase Realtime client, and single public `/api/*` API Gateway.
   - Delegates compute-heavy AI/Compliance/Finance tasks to Python FastAPI when available, with transparent fallback if a teammate runs only `npm run dev`.
2. **Python 3.12 / FastAPI + Pydantic v2 (`engines/afiliops-py/`, port `8001`):**
   - Hybrid Compliance Evaluator (3 Indonesian UMKM rulebooks, semantic slang regexes, Brand Exception Memory >= 6 chars, penalty scoring, auto-approve vs HITL gate).
   - Luna-compatible `CutFixDirective` & timestamped revision guide builder (aligned with teammate's Python `BE-Local-Engine` on port `8000`).
   - Gemini AI narrative & semantic analyzer with prompt-injection XML fencing (`<UNTRUSTED_CREATOR_CONTENT>`), PII redaction, and anti-deprecated model guard.
   - Deterministic Finance Engine using exact integer/Decimal (`ROUND_HALF_UP`) math, Marketplace CSV parser (PII-minimized, duplicate order filter), Anomaly Detector (`UNAPPROVED_PHASE_A`, `RETURN_SPIKE`, `POSTAL_BURST`), and formula-safe CSV slip exporter.
   - AI Training & Finishing Eval Harness (20+ automated evaluation cases) plus anonymized JSONL training dataset exporter.
3. **PLpgSQL / PostgreSQL 17 (`supabase/sql/` + `src/db/migrations/0008_plpgsql_core_engine.sql`):**
   - Multi-tenant RLS helper functions (`SECURITY DEFINER`, pinned `search_path = public, pg_temp`).
   - Live SQL analytics views (`v_brand_campaign_health`, `v_creator_risk_matrix`) and single-round-trip RPCs (`afiliops_get_campaign_dashboard_metrics`, `afiliops_get_developer_telemetry`, `afiliops_creator_commission_summary`).
   - Exact SQL BPS rounding (`afiliops_mul_bps_round_half_up`), atomic policy threshold recomputation (`afiliops_recompute_campaign_payout_gates`), profile completeness calculator, and append-only `audit_logs` immutability trigger.

## 2. Constraints & Non-Goals
- Keep branch strictly isolated to `AI-Training-Finishing`. Never modify `main`, `FE-WebPage`, or `BE-Local-Engine`.
- Preserve 100% of existing `/api/*` HTTP paths and response JSON shapes.
- Never occupy port `8000` (reserved exclusively for teammate's `BE-Local-Engine` / Luna Studio).
- Keep Supabase operational tables free of dummy data.
- Zero em-dash characters (`\u2014`) in UI copy, docs, and source files.

## 3. Integration & Deployment Posture
- **Local Development:** Single command `npm run dev:all` (`scripts/dev-polyglot.ps1` / `scripts/dev-polyglot.sh`) runs Next.js (`:3000`) + Python FastAPI (`:8001`) side-by-side. Standard `npm run dev` continues to work standalone via automatic fallback.
- **Cloud Deployment:** Ready for Vercel Services (Next.js + Python FastAPI) or independent Python host (Railway/Render/Cloud Run) via `AFILIOPS_PY_ENGINE_URL` + optional shared secret header `X-AfiliOps-Engine-Key`.
- **Observability:** `/api/health` and `Developer Console -> System Health` report live status, version, and RTT latency for all 3 layers plus teammate's Luna companion.
