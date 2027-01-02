"""Code-Enforced Tier 1/2/3 HITL Policy Interceptor in Python."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Literal

ToolTier = Literal["TIER_1", "TIER_2", "TIER_3"]

TOOL_TIERS: dict[str, ToolTier] = {
    "inspect_video_and_subtitles": "TIER_1",
    "load_rulebook_and_exceptions": "TIER_1",
    "evaluate_compliance_rules": "TIER_1",
    "parse_and_clean_affiliate_csv": "TIER_1",
    "calculate_deterministic_payouts": "TIER_1",
    "draft_timestamped_revision": "TIER_2",
    "compile_luna_render_plan": "TIER_2",
    "dispatch_revision_or_rejection": "TIER_3",
    "flag_creator_high_risk": "TIER_3",
    "release_payout_settlement": "TIER_3",
}


def canonical_args_sha256(args: dict[str, object]) -> str:
    """Deterministic SHA-256 fingerprint over sorted JSON tool arguments."""
    encoded = json.dumps(args, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode(
        "utf-8"
    )
    return hashlib.sha256(encoded).hexdigest()


def is_tier_3_tool(tool_name: str) -> bool:
    return TOOL_TIERS.get(tool_name, "TIER_3") == "TIER_3"


@dataclass(frozen=True, slots=True)
class HitlGateDecision:
    tool_name: str
    tier: ToolTier
    intercepted: bool
    args_sha256: str
    reason: str


def evaluate_hitl_policy_gate(
    *,
    tool_name: str,
    proposed_args: dict[str, object],
    force_intercept: bool = False,
) -> HitlGateDecision:
    """Deterministic guard: NO Tier 3 side-effect can bypass human approval."""
    tier = TOOL_TIERS.get(tool_name, "TIER_3")
    digest = canonical_args_sha256(proposed_args)
    must_intercept = (tier == "TIER_3") or force_intercept

    if not must_intercept:
        return HitlGateDecision(
            tool_name=tool_name,
            tier=tier,
            intercepted=False,
            args_sha256=digest,
            reason=f"Tool '{tool_name}' ({tier}) diizinkan berjalan otonom.",
        )

    return HitlGateDecision(
        tool_name=tool_name,
        tier=tier,
        intercepted=True,
        args_sha256=digest,
        reason=(
            f"DICEGAT PYTHON POLICY GATE ({tier}): Aksi '{tool_name}' dihentikan secara "
            "deterministik dan wajib masuk Antrean Persetujuan HITL."
        ),
    )
