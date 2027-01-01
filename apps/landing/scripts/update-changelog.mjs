import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TARGET_BRANCH = "FE-WebPage";
const SCOPE_DIR = "apps/landing";
const CHANGELOG_REL_PATH = "apps/landing/changelogs.txt";
const SEPARATOR =
  "================================================================================";
const CATEGORY_ORDER = ["ADDED", "UPDATED", "CHANGED", "REMOVED"];
const DEFAULT_HEADER = [
  "AfiliOps Landing Page - Changelogs (Branch: FE-WebPage)",
  "Format: [YYYY-MM-DD HH:mm WIB] [ADDED|UPDATED|CHANGED|REMOVED] Judul singkat",
  "Catatan: Setiap pembaruan/perubahan/tambahan/penghapusan pada apps/landing/ wajib dicatat di bagian paling atas di bawah garis pemisah ini.",
  SEPARATOR,
  "",
].join("\n");

const HOOK_SCRIPT = [
  "#!/bin/sh",
  "set -e",
  "",
  'BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)',
  'if [ "$BRANCH" != "FE-WebPage" ]; then',
  "  exit 0",
  "fi",
  "",
  'if [ -f "apps/landing/scripts/update-changelog.mjs" ]; then',
  "  node apps/landing/scripts/update-changelog.mjs --from-staged",
  "fi",
  "",
].join("\n");

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function normalizePath(filePath) {
  return filePath.replace(/\\/g, "/");
}

function formatWibTimestamp(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${formatter.format(date).replace(" 24:", " 00:")} WIB`;
}

function parseStagedEntries(rawOutput) {
  const tokens = rawOutput.split("\0");
  const entries = [];
  let changelogStaged = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const status = tokens[i];
    if (!status) continue;

    if (status.startsWith("R") || status.startsWith("C")) {
      const oldPath = normalizePath(tokens[i + 1] ?? "");
      const newPath = normalizePath(tokens[i + 2] ?? "");
      i += 2;
      if (!oldPath || !newPath) continue;

      if (oldPath === CHANGELOG_REL_PATH || newPath === CHANGELOG_REL_PATH) {
        changelogStaged = true;
      }

      if (status.startsWith("R")) {
        entries.push({
          category: "CHANGED",
          display: `${oldPath} -> ${newPath}`,
        });
      } else {
        entries.push({
          category: "ADDED",
          display: `${newPath} (salinan dari ${oldPath})`,
        });
      }
      continue;
    }

    const filePath = normalizePath(tokens[i + 1] ?? "");
    i += 1;
    if (!filePath) continue;

    if (filePath === CHANGELOG_REL_PATH) {
      changelogStaged = true;
    }

    let category = "CHANGED";
    if (status === "A") {
      category = "ADDED";
    } else if (status === "M") {
      category = "UPDATED";
    } else if (status === "D") {
      category = "REMOVED";
    }

    entries.push({
      category,
      display: filePath,
    });
  }

  return { entries, changelogStaged };
}

function buildEntryText(entries) {
  const counts = {
    ADDED: 0,
    UPDATED: 0,
    CHANGED: 0,
    REMOVED: 0,
  };

  for (const item of entries) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
  }

  const activeCategories = CATEGORY_ORDER.filter((cat) => counts[cat] > 0);
  const categoryTag = activeCategories.join("/");
  const countLabels = activeCategories.map(
    (cat) => `${counts[cat]} ${cat.toLowerCase()}`
  );
  const timestamp = formatWibTimestamp();
  const fileLines = entries.map(
    (item) => `  * [${item.category}] ${item.display}`
  );

  return [
    `[${timestamp}] [${categoryTag}] Pembaruan otomatis pada ${SCOPE_DIR} (${entries.length} file)`,
    `- Branch   : ${TARGET_BRANCH}`,
    "- Sumber   : Git Pre-Commit Hook (Otomatis)",
    "- File     :",
    ...fileLines,
    `- Ringkasan: Pembaruan otomatis tercatat saat commit (${countLabels.join(", ")}).`,
  ].join("\n");
}

function insertEntry(existingContent, entryText) {
  const normalized = existingContent.replace(/\r\n/g, "\n");
  const separatorIndex = normalized.indexOf(SEPARATOR);

  if (separatorIndex === -1) {
    return `${DEFAULT_HEADER}\n${entryText}\n`;
  }

  const insertPos = separatorIndex + SEPARATOR.length;
  const headerPart = normalized.slice(0, insertPos);
  const bodyPart = normalized.slice(insertPos).replace(/^\n+/, "");

  if (!bodyPart) {
    return `${headerPart}\n\n${entryText}\n`;
  }

  return `${headerPart}\n\n${entryText}\n\n${bodyPart.replace(/\n*$/, "\n")}`;
}

function installHook(gitDir) {
  const hooksDir = path.join(gitDir, "hooks");
  const hookPath = path.join(hooksDir, "pre-commit");
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.writeFileSync(hookPath, HOOK_SCRIPT, { encoding: "utf8", mode: 0o755 });
  console.log(`[changelog-hook] Installed pre-commit hook at ${hookPath}`);
}

function handleFromStaged(repoRoot, gitDir, dryRun) {
  const currentBranch = runGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot).trim();
  if (currentBranch !== TARGET_BRANCH) {
    return;
  }

  const skipMarkers = ["MERGE_HEAD", "REBASE_HEAD", "rebase-merge", "rebase-apply"];
  if (skipMarkers.some((marker) => fs.existsSync(path.join(gitDir, marker)))) {
    return;
  }

  const rawDiff = runGit(
    ["diff", "--cached", "--name-status", "-z", "--", SCOPE_DIR],
    repoRoot
  );
  const { entries, changelogStaged } = parseStagedEntries(rawDiff);

  if (changelogStaged) {
    console.log(
      `[changelog-hook] ${CHANGELOG_REL_PATH} already staged; skipping auto-entry.`
    );
    return;
  }

  if (entries.length === 0) {
    return;
  }

  const entryText = buildEntryText(entries);
  if (dryRun) {
    console.log(entryText);
    return;
  }

  const changelogPath = path.join(repoRoot, CHANGELOG_REL_PATH);
  const existing = fs.existsSync(changelogPath)
    ? fs.readFileSync(changelogPath, "utf8")
    : DEFAULT_HEADER;
  const updated = insertEntry(existing, entryText);

  fs.writeFileSync(changelogPath, updated, "utf8");
  runGit(["add", CHANGELOG_REL_PATH], repoRoot);
  console.log(
    `[changelog-hook] Updated and staged ${CHANGELOG_REL_PATH} (${entries.length} file).`
  );
}

function main() {
  const args = new Set(process.argv.slice(2));
  const installFlag = args.has("--install-hook");
  const fromStagedFlag = args.has("--from-staged");
  const dryRunFlag = args.has("--dry-run");

  if (!installFlag && !fromStagedFlag) {
    console.error(
      "Usage: node apps/landing/scripts/update-changelog.mjs [--from-staged [--dry-run] | --install-hook]"
    );
    process.exit(1);
  }

  const repoRoot = runGit(["rev-parse", "--show-toplevel"], process.cwd()).trim();
  const gitDirRaw = runGit(["rev-parse", "--git-dir"], repoRoot).trim();
  const gitDir = path.resolve(repoRoot, gitDirRaw);

  if (installFlag) {
    installHook(gitDir);
  }

  if (fromStagedFlag) {
    handleFromStaged(repoRoot, gitDir, dryRunFlag);
  }
}

main();
