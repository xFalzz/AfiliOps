"use client";

import {
  buildSocialProfileUrl,
  extractCleanSocialUsername,
  getSocialPlatformMeta,
  SOCIAL_PLATFORMS,
  type SocialAccountDraft,
  type SocialAccountEntry,
  type SocialPlatformId,
} from "@/lib/social-platforms";

export function SocialPlatformIcon({
  platform,
  size = 16,
}: {
  readonly platform: SocialPlatformId;
  readonly size?: number;
}) {
  switch (platform) {
    case "tiktok_shop":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.59-2.59 2.59 2.59 0 0 1 2.59-2.59c.27 0 .53.04.77.12V9.66a5.7 5.7 0 0 0-.77-.05A5.68 5.68 0 0 0 4.18 15.3 5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.01a7.35 7.35 0 0 0 4.28 1.38V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
        </svg>
      );
    case "instagram_reels":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
          <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case "shopee_video":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 8.5h14l-1.1 11a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8L5 8.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M14.3 12.6c-.4-.4-1.1-.7-2.1-.7-1.1 0-1.9.5-1.9 1.3 0 .8.6 1.2 1.9 1.5 1.4.3 2.2.8 2.2 1.8 0 1-.9 1.7-2.4 1.7-1.1 0-2-.3-2.5-.9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "youtube_shorts":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21.6 7.2a2.75 2.75 0 0 0-1.94-1.95C17.95 4.8 12 4.8 12 4.8s-5.95 0-7.66.45A2.75 2.75 0 0 0 2.4 7.2 28.8 28.8 0 0 0 2 12a28.8 28.8 0 0 0 .4 4.8 2.75 2.75 0 0 0 1.94 1.95c1.71.45 7.66.45 7.66.45s5.95 0 7.66-.45a2.75 2.75 0 0 0 1.94-1.95A28.8 28.8 0 0 0 22 12a28.8 28.8 0 0 0-.4-4.8ZM10 15.2V8.8l5.2 3.2-5.2 3.2Z" />
        </svg>
      );
    case "facebook":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.33-.04-1.56-.14-2.86-.14-2.72 0-4.64 1.66-4.64 4.7v2.8H7v4h3V22h4v-8.5Z" />
        </svg>
      );
    case "x_twitter":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.24 2.25h3.31l-7.23 8.26L22.82 21.75h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
        </svg>
      );
  }
}

interface SocialAccountsPickerProps {
  readonly value: readonly SocialAccountDraft[];
  readonly onChange: (next: SocialAccountDraft[]) => void;
  readonly idPrefix: string;
  readonly compact?: boolean;
  readonly label?: string;
  readonly helperText?: string;
}

export function SocialAccountsPicker({
  value,
  onChange,
  idPrefix,
  compact = false,
  label = "Pilih Sosial Media yang Digunakan (bisa lebih dari 1)",
  helperText = "Pilih platform aktif Anda lalu isi username atau tempel tautan profil. Owner dan Admin bisa langsung membuka profil Anda dari tautan tersebut.",
}: SocialAccountsPickerProps) {
  const selectedIds = new Set(value.map((v) => v.platform));

  function togglePlatform(platform: SocialPlatformId) {
    if (selectedIds.has(platform)) {
      if (value.length <= 1) return;
      onChange(value.filter((item) => item.platform !== platform));
    } else {
      onChange([...value, { platform, username: "" }]);
    }
  }

  function updateUsername(platform: SocialPlatformId, raw: string) {
    onChange(
      value.map((item) =>
        item.platform === platform ? { ...item, username: raw } : item,
      ),
    );
  }

  function removePlatform(platform: SocialPlatformId) {
    if (value.length <= 1) return;
    onChange(value.filter((item) => item.platform !== platform));
  }

  return (
    <div className="social-picker-wrap">
      <div className="stack-xs">
        <div className="row-between">
          <span className="field-label">{label}</span>
          <span className="text-xs muted mono">{value.length} dipilih</span>
        </div>
        {!compact && <p className="text-xs muted">{helperText}</p>}
      </div>

      <div
        className={`social-platform-grid ${compact ? "is-compact" : ""}`}
        role="group"
        aria-label="Pilih satu atau lebih platform sosial media"
      >
        {SOCIAL_PLATFORMS.map((p) => {
          const active = selectedIds.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              className={`social-chip-toggle is-${p.id} ${active ? "is-active" : ""}`}
              onClick={() => togglePlatform(p.id)}
            >
              <span className={`social-icon-badge is-${p.id}`}>
                <SocialPlatformIcon platform={p.id} size={15} />
              </span>
              <span className="social-chip-name">{p.shortName}</span>
              <span className="social-chip-check" aria-hidden="true">
                {active ? "✓" : "+"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="social-inputs-list">
        {value.map((entry, idx) => {
          const meta = getSocialPlatformMeta(entry.platform);
          const clean = extractCleanSocialUsername(entry.username);
          const previewUrl = clean.length >= 2 ? buildSocialProfileUrl(entry.platform, clean) : null;
          const inputId = `${idPrefix}-${entry.platform}`;
          return (
            <div key={entry.platform} className="social-input-card">
              <div className="social-input-row">
                <label htmlFor={inputId} className="social-input-platform">
                  <span className={`social-icon-badge is-${entry.platform}`}>
                    <SocialPlatformIcon platform={entry.platform} size={15} />
                  </span>
                  <span className="social-input-platform-text">
                    <strong>{meta.name}</strong>
                    {idx === 0 && <span className="social-primary-tag">Utama</span>}
                  </span>
                </label>

                <div className="social-input-field-wrap">
                  <span className="social-url-prefix mono" aria-hidden="true">
                    {meta.urlPrefixDisplay}
                  </span>
                  <input
                    id={inputId}
                    type="text"
                    className="social-username-input mono"
                    placeholder={meta.placeholder}
                    value={entry.username}
                    onChange={(e) => updateUsername(entry.platform, e.target.value)}
                    required={idx === 0}
                  />
                </div>

                {value.length > 1 && (
                  <button
                    type="button"
                    className="social-remove-btn"
                    onClick={() => removePlatform(entry.platform)}
                    aria-label={`Hapus ${meta.name}`}
                    title={`Hapus ${meta.name}`}
                  >
                    ×
                  </button>
                )}
              </div>

              {previewUrl && (
                <div className="social-preview-row">
                  <span className="text-xs muted">Tautan aktif:</span>
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-preview-link mono"
                  >
                    <span>{previewUrl.replace(/^https:\/\/(www\.)?/, "")}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SocialLinksBadges({
  accounts,
  emptyLabel = "Belum ditautkan",
}: {
  readonly accounts: readonly SocialAccountEntry[] | undefined;
  readonly emptyLabel?: string;
}) {
  if (!accounts || accounts.length === 0) {
    return <span className="text-xs muted">{emptyLabel}</span>;
  }

  return (
    <div className="social-links-wrap">
      {accounts.map((acc) => {
        const meta = getSocialPlatformMeta(acc.platform);
        return (
          <a
            key={`${acc.platform}-${acc.username}`}
            href={acc.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`social-link-pill is-${acc.platform}`}
            title={`Buka profil ${meta.name} ${acc.handle} (${acc.url})`}
          >
            <span className={`social-icon-badge is-${acc.platform} is-xs`}>
              <SocialPlatformIcon platform={acc.platform} size={13} />
            </span>
            <span className="social-link-meta">
              <span className="social-link-platform">{meta.shortName}</span>
              <span className="mono">{acc.handle}</span>
            </span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="social-link-ext"
            >
              <path
                d="M7 17L17 7M17 7H9M17 7V15"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        );
      })}
    </div>
  );
}
