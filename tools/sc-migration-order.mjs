#!/usr/bin/env node
/**
 * sc-migration-order — sprawdza, czy nowe migracje w PR mają timestamp > najnowszego na origin/staging.
 * Użycie: node tools/sc-migration-order.mjs [--base origin/staging]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RENAME_MESSAGE = 'Przemianuj migrację na nowszy timestamp (rebase na aktualny staging)';

export function parseMigrationTimestamp(filePath = '') {
  const name = basename(String(filePath));
  const m = /^(\d+)_.*\.sql$/.exec(name);
  if (!m) return null;
  return { file: String(filePath), name, timestampStr: m[1], timestamp: BigInt(m[1]) };
}

export function checkMigrationOrder({ baseFiles = [], headFiles = [], newFiles = null } = {}) {
  const baseParsed = baseFiles.map(parseMigrationTimestamp).filter(Boolean);
  let latestBase = null;
  for (const item of baseParsed) {
    if (!latestBase || item.timestamp > latestBase.timestamp) latestBase = item;
  }

  const baseSet = new Set(baseFiles);
  const candidates = Array.isArray(newFiles)
    ? newFiles
    : headFiles.filter((f) => !baseSet.has(f));
  const sqlCandidates = candidates.filter((f) => String(f).endsWith('.sql'));

  if (sqlCandidates.length === 0) {
    return { ok: true, latestBase, newMigrations: [], violations: [] };
  }

  const violations = [];
  const newMigrations = [];
  for (const file of sqlCandidates) {
    const parsed = parseMigrationTimestamp(file);
    if (!parsed) {
      violations.push({ file, reason: 'Brak numerycznego timestampu w nazwie migracji' });
      continue;
    }
    newMigrations.push(parsed);
    if (latestBase && parsed.timestamp <= latestBase.timestamp) {
      violations.push({
        file,
        timestampStr: parsed.timestampStr,
        latestBaseTimestampStr: latestBase.timestampStr,
        reason: `${parsed.timestampStr} <= ${latestBase.timestampStr}`,
      });
    }
  }

  if (violations.length > 0) {
    return { ok: false, message: RENAME_MESSAGE, latestBase, newMigrations, violations };
  }
  return { ok: true, latestBase, newMigrations, violations: [] };
}

export function hasStackedPrDatabaseCondition(ifExpr = '') {
  const s = String(ifExpr || '');
  return (
    s.includes("github.event_name == 'pull_request'") &&
    s.includes("github.base_ref == 'main'") &&
    s.includes("github.head_ref == 'staging'") &&
    !s.includes("github.base_ref == 'staging'")
  );
}

export function hasMigrationOrderStepInDbPromotion(path = join(ROOT, '.github/workflows/db-promotion.yml')) {
  const yaml = readFileSync(path, 'utf8');
  return yaml.includes('tools/sc-migration-order.mjs');
}

function parseBaseArg(argv) {
  const idx = argv.indexOf('--base');
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : 'origin/staging';
}

function gitLines(args) {
  const out = execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const baseRef = parseBaseArg(process.argv.slice(2));
  const baseFiles = gitLines(['ls-tree', '-r', '--name-only', baseRef, '--', 'supabase/migrations'])
    .filter((f) => f.endsWith('.sql'));
  const committedAdded = gitLines(['diff', '--name-only', '--diff-filter=A', baseRef, '--', 'supabase/migrations'])
    .filter((f) => f.endsWith('.sql'));
  const untracked = gitLines(['ls-files', '--others', '--exclude-standard', '--', 'supabase/migrations'])
    .filter((f) => f.endsWith('.sql'));
  const newFiles = [...new Set([...committedAdded, ...untracked])];

  const result = checkMigrationOrder({ baseFiles, newFiles });
  if (!result.ok) {
    console.error(`::error::${result.message}`);
    for (const v of result.violations) {
      console.error(`  ✗ ${v.file}: ${v.reason}`);
    }
    process.exit(1);
  }
  const latestNote = result.latestBase ? ` (najnowsza na ${baseRef}: ${result.latestBase.timestampStr})` : '';
  console.log(`  ✓ Kolejność migracji poprawna: ${result.newMigrations.length} nowych migracji${latestNote}`);
}
