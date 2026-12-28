"""CLI runner for the 20-case AfiliOps Python AI Finishing Evaluation Suite."""

from __future__ import annotations

import json
import sys

from app.training.eval_suite import run_afiliops_eval_suite


def main() -> int:
    result = run_afiliops_eval_suite()
    if "--json" in sys.argv:
        print(json.dumps(result.model_dump(by_alias=True), indent=2, ensure_ascii=False))
    else:
        print(
            f"AfiliOps Python Eval Suite: {result.passed_cases}/{result.total_cases} "
            f"passed ({result.pass_rate_pct}%)"
        )
        for c in result.cases:
            mark = "PASS" if c.passed else "FAIL"
            print(f"  [{mark}] {c.case_id} ({c.category}): {c.detail}")
    return 0 if result.failed_cases == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
