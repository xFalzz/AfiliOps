import type { CampaignRecord, CreatorRecord } from '@/db/schema';
import type { RepositoryBundle } from '@/db/repositories/interfaces';
import { isPgUniqueViolation } from '@/lib/errors';
import {
  DEFAULT_AUTONOMY_POLICY,
  SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
} from '@/services/compliance/rulebooks';
import { buildGoldenSandboxCsv } from '@/services/payout/golden-fixtures';

const SANDBOX_CAMPAIGN_SLUG = 'skincare-glow-q4';

const SANDBOX_CREATORS = [
  {
    handle: '@nadia.glow',
    displayName: 'Nadia Glow Skincare',
    platform: 'tiktok_shop' as const,
    defaultBaseFeeIdr: 150_000n,
    defaultCommissionBps: 1000,
    payoutAccountRef: 'BCA-****4821',
  },
  {
    handle: '@ayu.beauty',
    displayName: 'Ayu Beauty Daily',
    platform: 'shopee_video' as const,
    defaultBaseFeeIdr: 150_000n,
    defaultCommissionBps: 1000,
    payoutAccountRef: 'BRI-****1904',
  },
  {
    handle: '@dina.skin',
    displayName: 'Dina Skin Review',
    platform: 'instagram_reels' as const,
    defaultBaseFeeIdr: 200_000n,
    defaultCommissionBps: 1000,
    payoutAccountRef: 'MANDIRI-****7732',
  },
  {
    handle: '@risky.shop',
    displayName: 'Risky Affiliate Shop',
    platform: 'tiktok_shop' as const,
    defaultBaseFeeIdr: 100_000n,
    defaultCommissionBps: 1000,
    payoutAccountRef: 'BNI-****5510',
  },
] as const;

export interface SandboxSeedResult {
  readonly campaign: CampaignRecord;
  readonly creators: readonly CreatorRecord[];
  readonly goldenCsvOrdersCount: number;
  readonly expectedPreventedLeakageIdr: string;
}

async function ensureSandboxCampaign(repos: RepositoryBundle): Promise<CampaignRecord> {
  const existing = await repos.campaigns.findBySlug(SANDBOX_CAMPAIGN_SLUG);
  if (existing) return existing;
  try {
    return await repos.campaigns.create({
      slug: SANDBOX_CAMPAIGN_SLUG,
      name: 'Serum Pencerah Lokal Q4 2026',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      const concurrent = await repos.campaigns.findBySlug(SANDBOX_CAMPAIGN_SLUG);
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

async function ensureSandboxCreator(
  repos: RepositoryBundle,
  spec: (typeof SANDBOX_CREATORS)[number],
): Promise<CreatorRecord> {
  const existing = await repos.creators.findByHandle(spec.handle);
  if (existing) return existing;
  try {
    return await repos.creators.create(spec);
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      const concurrent = await repos.creators.findByHandle(spec.handle);
      if (concurrent) return concurrent;
    }
    throw error;
  }
}

export async function seedSandboxWorkspace(repos: RepositoryBundle): Promise<SandboxSeedResult> {
  const campaign = await ensureSandboxCampaign(repos);
  const creators: CreatorRecord[] = [];
  for (const spec of SANDBOX_CREATORS) {
    creators.push(await ensureSandboxCreator(repos, spec));
  }

  const golden = buildGoldenSandboxCsv();
  return {
    campaign,
    creators,
    goldenCsvOrdersCount: golden.totalOrders,
    expectedPreventedLeakageIdr: golden.expectedPreventedLeakageIdr.toString(),
  };
}
