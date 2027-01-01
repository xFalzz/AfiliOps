<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Mandatory Changelog Policy (apps/landing/changelogs.txt)

On branch `FE-WebPage`, every addition, update, modification, rename, or deletion inside `apps/landing/` **must** be recorded at the top of `apps/landing/changelogs.txt` (directly beneath the `================================================================================` separator line) before finishing the task or committing.

### Entry Format

```text
[YYYY-MM-DD HH:mm WIB] [ADDED|UPDATED|CHANGED|REMOVED] Judul singkat
- Branch   : FE-WebPage
- Sumber   : AI Agent
- File     :
  * [ADDED|UPDATED|CHANGED|REMOVED] apps/landing/path/to/file
- Ringkasan: Penjelasan singkat apa yang berubah dan alasannya.
```

### Rules

- Use **reverse-chronological order** (newest entry on top).
- Combine multiple categories with `/` in the header tag when applicable (e.g., `[ADDED/UPDATED]`).
- When committing changes, stage `apps/landing/changelogs.txt` together with the modified files so the local Git `pre-commit` hook detects it and skips generating a duplicate automatic entry.
- To install the local `pre-commit` hook on a fresh clone, run:
  `node apps/landing/scripts/update-changelog.mjs --install-hook`
