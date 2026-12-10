/**
 * Pure helpers for PR stack handling, WIP limits, collision heuristics, and worktree cleanup.
 * No filesystem or process I/O — safe to test directly in Vitest.
 */

export const DEFAULT_WIP_LIMIT = 2;

function normalizePath(p = '') {
  return String(p || '').replace(/\/+$/, '');
}

function extractPrFiles(pr = {}) {
  const raw = Array.isArray(pr.files) ? pr.files : [];
  return raw
    .map((f) => (typeof f === 'string' ? f : f?.path || ''))
    .filter(Boolean);
}

export function evaluateWipLimit(authorOpenPrs = [], { limit = DEFAULT_WIP_LIMIT, overrideWip = false } = {}) {
  const count = Array.isArray(authorOpenPrs) ? authorOpenPrs.length : 0;
  const wipLimitReached = count >= limit;
  const blocked = wipLimitReached && !overrideWip;
  const warning = wipLimitReached
    ? `Osiągnięto limit WIP (${count}/${limit} otwartych PR-ów). ${overrideWip ? 'Kontynuacja przez --override-wip.' : 'Scal lub zamknij jeden z PR-ów albo użyj --override-wip za zgodą człowieka.'}`
    : null;
  return { count, limit, wipLimitReached, overrideWip: Boolean(overrideWip), blocked, warning };
}

export function summarizeAuthorPrs(authorOpenPrs = []) {
  return (authorOpenPrs || []).map((pr) => {
    const files = extractPrFiles(pr);
    const touchesContracts = files.some(
      (f) => f.startsWith('contracts/') || f.startsWith('packages/contracts/src/generated/'),
    );
    const touchesMigrations = files.some((f) => f.startsWith('supabase/migrations/'));
    return {
      number: Number(pr.number),
      title: String(pr.title || ''),
      headRefName: String(pr.headRefName || ''),
      baseRefName: String(pr.baseRefName || ''),
      fileCount: files.length,
      files,
      touchesContracts,
      touchesMigrations,
    };
  });
}

export function findOrphanAutoBranches(localAutoBranches = [], openPrs = []) {
  const activeHeads = new Set((openPrs || []).map((pr) => pr.headRefName).filter(Boolean));
  return (localAutoBranches || []).filter((b) => b.startsWith('auto/') && !activeHeads.has(b));
}

export function parseWorktreeListPorcelain(porcelainOutput = '', mainRoot = '') {
  const normMain = normalizePath(mainRoot);
  const entries = [];
  let current = null;
  for (const rawLine of String(porcelainOutput || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (current) { entries.push(current); current = null; }
      continue;
    }
    if (line.startsWith('worktree ')) {
      current = { path: normalizePath(line.slice('worktree '.length).trim()), branch: '', isMain: false };
    } else if (current && line.startsWith('branch ')) {
      current.branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
    }
  }
  if (current) entries.push(current);
  return entries.map((e, idx) => ({
    ...e,
    isMain: normMain ? e.path === normMain : idx === 0,
  }));
}

export function decideWorktreeCleanup({ wtPath = '', mainRoot = '', porcelainOutput = '', succeeded = false } = {}) {
  const normWt = normalizePath(wtPath);
  const normMain = normalizePath(mainRoot);
  if (!succeeded) {
    return { action: 'keep', reason: 'workflow_failed', wtPath: normWt };
  }
  if (!normWt || (normMain && normWt === normMain)) {
    return { action: 'skip', reason: 'main_worktree', wtPath: normWt };
  }
  const registered = parseWorktreeListPorcelain(porcelainOutput, normMain);
  const match = registered.find((e) => e.path === normWt && !e.isMain);
  if (match) {
    return { action: 'remove', reason: 'registered_worktree', wtPath: normWt };
  }
  return { action: 'skip', reason: 'unregistered_runtime_share', wtPath: normWt };
}

const PATH_CANDIDATE_RE = /(?:^|[\s`('"[])((?:\.?[A-Za-z0-9_-]+\/)+[A-Za-z0-9_.*-]+)/g;

export function extractIssuePathCandidates(issue = {}) {
  const text = `${issue.title || ''}\n${issue.body || ''}`;
  const found = new Set();
  for (const m of text.matchAll(PATH_CANDIDATE_RE)) {
    const p = m[1].replace(/[),.;:`'"]+$/, '');
    if (p && !p.startsWith('http://') && !p.startsWith('https://')) found.add(p);
  }
  return [...found];
}

export function detectIssuePrCollisions(issue = {}, authorOpenPrs = []) {
  const candidates = extractIssuePathCandidates(issue);
  const collisions = [];
  for (const pr of authorOpenPrs || []) {
    const prFiles = extractPrFiles(pr);
    const matched = new Set();
    for (const cand of candidates) {
      for (const f of prFiles) {
        if (f === cand || f.startsWith(`${cand.replace(/\/+$/, '')}/`) || cand.startsWith(`${f}/`)) {
          matched.add(f);
        }
      }
    }
    if (matched.size > 0) {
      collisions.push({
        prNumber: Number(pr.number),
        prTitle: String(pr.title || ''),
        matchedPaths: [...matched],
      });
    }
  }
  return {
    heuristic: true,
    disclaimer: 'Heurystyka na podstawie ścieżek w treści issue — nie stanowi gwarancji braku konfliktów.',
    candidates,
    collisions,
  };
}

export function resolveBaseBranchFromPr({ dependsOnPr = null, prInfo = null, defaultBase = 'staging' } = {}) {
  if (dependsOnPr === null || dependsOnPr === undefined || dependsOnPr === '') {
    return { ok: true, baseBranch: defaultBase, dependsOnPr: null };
  }
  const num = Number(dependsOnPr);
  if (!Number.isInteger(num) || num <= 0) {
    return { ok: false, status: 'BLOCKED', reason: `Niepoprawny numer PR w depends_on_pr: ${dependsOnPr}` };
  }
  if (!prInfo || typeof prInfo !== 'object') {
    return { ok: false, status: 'BLOCKED', reason: `Nie znaleziono PR #${num}.` };
  }
  if (prInfo.state !== 'OPEN' || !prInfo.headRefName) {
    return {
      ok: false,
      status: 'BLOCKED',
      reason: `PR #${num} nie jest otwarty (status: ${prInfo.state || 'UNKNOWN'}) — nie można oprzeć na nim stosu.`,
    };
  }
  return { ok: true, baseBranch: prInfo.headRefName, dependsOnPr: num };
}

export function buildPrCreateSpec({
  issue,
  baseBranch = 'staging',
  branch,
  reviewer,
  refinedSpec = '',
  verifySummary = '',
  planVerdict = {},
  codeVerdict = {},
  dependsOnPr = null,
}) {
  const title = `[#${issue.number}] ${issue.title}`.slice(0, 120);
  const sections = [`Closes #${issue.number}`];
  if (dependsOnPr) sections.push(`Depends on #${dependsOnPr}`);
  sections.push(
    '',
    '## Weryfikacja i bramki',
    `- \`bash scripts/verify.sh --full\`: ${verifySummary}`,
    `- Codex \`plan-review\`: \`${planVerdict.verdict || ''}\` — ${planVerdict.summary || ''}`,
    `- Codex \`code-review\`: \`${codeVerdict.verdict || ''}\` — ${codeVerdict.summary || ''}`,
  );
  if (refinedSpec) sections.push('', '## Uzgodniony refinement', refinedSpec);
  return {
    title,
    base: baseBranch,
    head: branch,
    reviewer,
    body: `${sections.join('\n')}\n`,
  };
}
