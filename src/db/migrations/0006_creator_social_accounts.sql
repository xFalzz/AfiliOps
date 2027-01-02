-- Multi-platform social media accounts for creators & affiliators
-- Stores verified JSONB arrays: [{ platform, username, handle, url }]

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS social_accounts jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.creators
  ADD COLUMN IF NOT EXISTS social_accounts jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.campaign_applications
  ADD COLUMN IF NOT EXISTS social_accounts jsonb NOT NULL DEFAULT '[]'::jsonb;
