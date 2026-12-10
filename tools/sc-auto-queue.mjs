#!/usr/bin/env node
/**
 * sc-auto-queue — pre-flight queue, WIP & PR stack checker for Darek.
 * Usage: node tools/sc-auto-queue.mjs [--assignee @me] [--base <branch>] [--issue <nr>] [--override-wip] [--include-codex] [--json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildQueueReport, parseStoriesMarkdown } from './lib/auto-issue-core.mjs';
import {
  decideWorktreeCleanup,
  detectIssuePrCollisions,
  evaluateWipLimit,
  findOrphanAutoBranches,
  parseWorktreeListPorcelain,
  summarizeAuthorPrs,
} from './lib/auto-issue-stack.mjs';

const ROOT = process.env.SC_PROJECT_DIR || join(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  let assignee = '@me', baseOverride = null, issueNumber = null;
  let includeCodex = false, asJson = false, overrideWip = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--assignee' && argv[i + 1]) assignee = argv[++i];
    else if (argv[i] === '--base' && argv[i + 1]) baseOverride = argv[++i];
    else if (argv[i] === '--issue' && argv[i + 1]) issueNumber = Number(argv[++i]);
    else if (argv[i] === '--override-wip') overrideWip = true;
    else if (argv[i] === '--include-codex') includeCodex = true;
    else if (argv[i] === '--json') asJson = true;
  }
  return { assignee, baseOverride, issueNumber, overrideWip, includeCodex, asJson };
}

function safeExec(cmd, args) {
  try { return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  catch { return ''; }
}

function isContractWindowOpen() {
  try {
    const p = join(ROOT, '.claude/state/contract-window.json');
    if (!existsSync(p)) return false;
    const w = JSON.parse(readFileSync(p, 'utf8'));
    return Boolean(w.open && (!w.expiresAt || Date.parse(w.expiresAt) > Date.now()));
  } catch { return false; }
}

function runCodexHealthcheck() {
  const res = spawnSync(process.execPath, [join(ROOT, 'tools/sc-codex-gate.mjs'), 'healthcheck', '--json'], {
    cwd: ROOT, encoding: 'utf8', timeout: 50000,
  });
  try { return JSON.parse((res.stdout || '').trim()); }
  catch { return { ok: false, error: (res.stderr || res.stdout || `exit ${res.status}`).trim().slice(-300) }; }
}

function formatStoriesCell(item) {
  if (item.matchedStories.length) return item.matchedStories.map((s) => `${s.id} (${s.statusEmoji || '?'})`).join(', ');
  if (item.storyRefs.length) return item.storyRefs.map((id) => `${id} (brak w spec)`).join(', ');
  return 'brak powiązanego story';
}

function appendPrAndCleanupMarkdown(lines, data) {
  lines.push(`### Twoje otwarte PR-y (${data.authorPrs.length}/${data.wip.limit})`);
  if (data.wip.warning) lines.push(`> ⚠️ **${data.wip.warning}**`);
  if (!data.authorPrs.length) {
    lines.push('_Brak otwartych PR-ów autora._');
  } else {
    for (const pr of data.authorPrs) {
      const tags = [pr.touchesContracts ? 'contracts/' : '', pr.touchesMigrations ? 'supabase/migrations/' : ''].filter(Boolean);
      const tagNote = tags.length ? ` · ⚠️ **dotyka: ${tags.join(', ')}**` : '';
      lines.push(`- #${pr.number} ${pr.title} (baza: \`${pr.baseRefName || '?'}\`, plików: ${pr.fileCount}${tagNote})`);
    }
  }
  if (data.orphanAutoBranches.length) {
    lines.push('', `**Gałęzie \`auto/*\` bez otwartego PR-a:** ${data.orphanAutoBranches.map((b) => `\`${b}\``).join(', ')}`);
  }
  if (data.worktreesToCleanup.length) {
    lines.push(`**Worktree do sprzątnięcia:** ${data.worktreesToCleanup.map((w) => `\`${w.path}\``).join(', ')}`);
  }
  if (data.collisionCheck) {
    lines.push('', `### Potencjalne kolizje dla #${data.collisionCheck.issueNumber} (heurystyka)`);
    lines.push(`_${data.collisionCheck.disclaimer}_`);
    if (!data.collisionCheck.collisions.length) lines.push('- Brak wykrytego nakładania ścieżek z otwartymi PR-ami.');
    for (const c of data.collisionCheck.collisions) {
      lines.push(`- Potencjalna kolizja z PR #${c.prNumber} (${c.prTitle}): ${c.matchedPaths.map((p) => `\`${p}\``).join(', ')}`);
    }
  }
  lines.push('');
}

function formatMarkdown(data) {
  const lines = [];
  if (data.codex) {
    const c = data.codex;
    lines.push(c.ok ? `**Codex lokalny:** OK (${c.version}, ${c.latencyMs}ms, max rund: ${c.maxRounds})` : `**Codex lokalny:** BŁĄD — ${c.error || 'nie odpowiada'}`);
  }
  const totalAssigned = data.ready.length + data.needsContract.length + data.excluded.length;
  lines.push(`**Gałąź bazowa:** \`${data.baseBranch}\` · **Okno kontraktowe:** ${data.contractWindowOpen ? 'OTWARTE' : 'zamknięte'} · **Wszystkie zadania przypisane do Ciebie:** ${totalAssigned}`);
  lines.push('');
  appendPrAndCleanupMarkdown(lines, data);

  lines.push(`### READY techniczne (${data.ready.length})`);
  if (!data.ready.length) lines.push('_Brak gotowych technicznych issues bez blokerów._');
  else {
    lines.push('| # | Tytuł | Story & Status | Priorytet / Etykiety | Uwagi |', '| :--- | :--- | :--- | :--- | :--- |');
    for (const item of data.ready) {
      lines.push(`| #${item.number} | ${item.title.replace(/\|/g, '\\|')} | ${formatStoriesCell(item)} | ${item.labels.join(', ') || '—'} | ${item.needsVerification ? '⚠️ do-weryfikacji' : 'gotowe'} |`);
    }
  }
  if (data.needsContract.length) {
    lines.push('', `### Wymagają okna kontraktowego (${data.needsContract.length})`);
    for (const item of data.needsContract) lines.push(`- #${item.number} ${item.title} — ${formatStoriesCell(item)} (${item.reason})`);
  }
  if (data.excluded.length) {
    lines.push('', `### Pozostałe przypisane — biznes / spike / otwarty PR (${data.excluded.length})`);
    for (const item of data.excluded) lines.push(`- #${item.number} ${item.title} — [${item.category}] ${item.reason}`);
  }
  lines.push('', data.recommended ? `**Rekomendacja na start:** #${data.recommended.number} — ${data.recommended.title}` : '**Rekomendacja na start:** brak kandydatów READY.');
  return lines.join('\n');
}

const { assignee, baseOverride, issueNumber, overrideWip, includeCodex, asJson } = parseArgs(process.argv.slice(2));
const codex = includeCodex ? runCodexHealthcheck() : null;
const baseBranch = baseOverride || 'staging';
const contractWindowOpen = isContractWindowOpen();

const issuesRaw = execFileSync('gh', ['issue', 'list', '--assignee', assignee, '--state', 'open', '--limit', '100', '--json', 'number,title,body,labels,url,createdAt'], { cwd: ROOT, encoding: 'utf8' });
const prsRaw = execFileSync('gh', ['pr', 'list', '--state', 'open', '--limit', '50', '--json', 'number,title,headRefName,body,url'], { cwd: ROOT, encoding: 'utf8' });
const authorPrsRaw = safeExec('gh', ['pr', 'list', '--author', '@me', '--state', 'open', '--json', 'number,title,headRefName,baseRefName,files']) || '[]';
const authorOpenPrs = JSON.parse(authorPrsRaw);
const authorPrs = summarizeAuthorPrs(authorOpenPrs);
const wip = evaluateWipLimit(authorOpenPrs, { overrideWip });

const localAutoBranches = safeExec('git', ['for-each-ref', '--format=%(refname:short)', 'refs/heads/auto/*']).split(/\r?\n/).filter(Boolean);
const openPrs = JSON.parse(prsRaw);
const orphanAutoBranches = findOrphanAutoBranches(localAutoBranches, openPrs);
const porcelain = safeExec('git', ['worktree', 'list', '--porcelain']);
const worktreesToCleanup = parseWorktreeListPorcelain(porcelain, ROOT).filter((w) => decideWorktreeCleanup({ wtPath: w.path, mainRoot: ROOT, porcelainOutput: porcelain, succeeded: true }).action === 'remove');

let collisionCheck = null;
if (Number.isInteger(issueNumber) && issueNumber > 0) {
  const issueJson = safeExec('gh', ['issue', 'view', String(issueNumber), '--json', 'number,title,body']);
  const issueObj = issueJson ? JSON.parse(issueJson) : { number: issueNumber, title: '', body: '' };
  collisionCheck = { issueNumber, ...detectIssuePrCollisions(issueObj, authorOpenPrs) };
}

const storiesPath = join(ROOT, 'docs/KANONICZNA_SPECYFIKACJA_USER_STORIES.md');
const storiesMap = parseStoriesMarkdown(existsSync(storiesPath) ? readFileSync(storiesPath, 'utf8') : '');
const report = buildQueueReport({ issues: JSON.parse(issuesRaw), openPrs, storiesMap, contractWindowOpen });

const output = {
  ...(codex ? { codex } : {}),
  baseBranch,
  contractWindowOpen,
  wipLimitReached: wip.wipLimitReached,
  wip,
  authorPrs,
  orphanAutoBranches,
  worktreesToCleanup,
  ...(collisionCheck ? { collisionCheck } : {}),
  ...report,
};
console.log(asJson ? JSON.stringify(output, null, 2) : formatMarkdown(output));
if (codex && !codex.ok) process.exit(1);
