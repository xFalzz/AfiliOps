import { NextResponse } from "next/server";
import { listUserCampaignApplications } from "@/db/brand-repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    enforceRateLimit(request, "account-export");
    const { actor } = await requireAuthenticatedActor();
    const applications = await listUserCampaignApplications(actor.id);

    const payload = {
      exportedAt: new Date().toISOString(),
      platform: "AfiliOps Multi-Brand",
      account: {
        id: actor.id,
        email: actor.email,
        displayName: actor.displayName,
        role: actor.role,
        isPlatformDeveloper: actor.isPlatformDeveloper,
        phone: actor.phone,
        bio: actor.bio,
        timezone: actor.timezone,
        avatarUrl: actor.avatarUrl,
        creatorHandle: actor.creatorHandle,
        socialAccounts: actor.socialAccounts,
        payoutAccount: actor.payoutAccount,
        notificationPreferences: actor.notificationPreferences,
        createdAt: actor.createdAt,
        lastSignInAt: actor.lastSignInAt,
        emailConfirmedAt: actor.emailConfirmedAt,
      },
      brandMemberships: actor.memberships,
      campaignApplications: applications,
    };

    const dateTag = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="afiliops-data-akun-${dateTag}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
