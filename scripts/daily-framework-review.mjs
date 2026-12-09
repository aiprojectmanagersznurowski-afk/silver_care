#!/usr/bin/env node
/**
 * Daily Framework Review & Upgrade Script
 * Reviews core framework dependencies, applies compatible upgrades on a PR branch
 * targeting `staging` after passing verification, or opens a critical-priority
 * GitHub issue when a conflict or verification failure blocks an upgrade.
 */
import { execSync, spawnSync } from 'node:child_process';

const DRY_RUN = process.argv.includes('--dry-run');
const verifyIdx = process.argv.indexOf('--verify-cmd');
const VERIFY_CMD = verifyIdx !== -1 && process.argv[verifyIdx + 1]
  ? process.argv[verifyIdx + 1]
  : 'bash scripts/verify.sh --full';

const FRAMEWORK_GROUPS = [
  { name: 'nextjs', packages: ['next', 'eslint-config-next'] },
  { name: 'react', packages: ['react', 'react-dom', '@types/react', '@types/react-dom'] },
  { name: 'tailwindcss', packages: ['tailwindcss', '@tailwindcss/postcss', 'tailwind-merge'] },
  { name: 'ui-kit', packages: ['@base-ui/react', 'shadcn', 'lucide-react'] },
  { name: 'supabase', packages: ['@supabase/supabase-js', '@supabase/ssr'] },
  { name: 'vitest', packages: ['vitest', '@vitest/coverage-v8'] },
  { name: 'playwright', packages: ['@playwright/test'] },
  { name: 'typescript', packages: ['typescript'] },
  { name: 'eslint', packages: ['eslint'] },
];

function run(cmd, opts = {}) {
  const res = spawnSync(cmd, {
    shell: true,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    ...opts,
  });
  return {
    ok: res.status === 0,
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

function getOutdatedMap() {
  const res = run('pnpm -r outdated --format json');
  const raw = res.stdout.trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function isOutdated(entry) {
  if (!entry || !entry.latest) return false;
  const current = entry.current || entry.wanted;
  return Boolean(current && current !== entry.latest);
}

function restoreCleanState() {
  run('git checkout -- .');
  run('pnpm install --frozen-lockfile --prefer-offline');
}

function tail(text, lines = 40) {
  return text.trim().split('\n').slice(-lines).join('\n');
}

function ensureCriticalLabel() {
  run(
    'gh label create "priorytet:krytyczny" --color "b60205" --description "Krytyczny priorytet (automatyczna eskalacja)" --force'
  );
}

function createConflictIssue(conflict) {
  const search = `[CRITICAL][INFRA] Konflikt aktualizacji frameworków: ${conflict.group}`;
  const existing = run(
    `gh issue list --state open --label "priorytet:krytyczny" --search ${JSON.stringify(search)} --json number,title`
  );
  if (existing.ok) {
    const parsed = JSON.parse(existing.stdout || '[]');
    if (parsed.some((i) => i.title.includes(conflict.group))) {
      console.log(`Issue already open for ${conflict.group}, skipping duplicate.`);
      return;
    }
  }

  const pkgLines = conflict.packages
    .map((p) => `- \`${p.name}\`: \`${p.from}\` → \`${p.to}\``)
    .join('\n');
  const body = [
    '## Wykryty konflikt podczas automatycznego przeglądu frameworków',
    '',
    `**Grupa:** \`${conflict.group}\``,
    `**Etap błędu:** ${conflict.stage}`,
    '',
    '### Pakiety',
    pkgLines,
    '',
    '### Szczegóły błędu',
    '```',
    tail(conflict.error, 50),
    '```',
    '',
    '_Wygenerowano automatycznie przez Daily Framework Review._',
  ].join('\n');

  const res = spawnSync(
    'gh',
    [
      'issue',
      'create',
      '--title',
      search,
      '--label',
      'priorytet:krytyczny,domena:INFRA',
      '--body',
      body,
    ],
    { encoding: 'utf8' }
  );
  if (res.status !== 0) {
    console.error(`Failed to create issue for ${conflict.group}:`, res.stderr);
  } else {
    console.log(`Created critical issue for ${conflict.group}: ${res.stdout.trim()}`);
  }
}

function openOrUpdatePr(upgraded) {
  const branch = 'chore/daily-framework-updates';
  const pushRes = run(`git push -f origin HEAD:${branch}`);
  if (!pushRes.ok) {
    console.error('Failed to push update branch:', pushRes.stderr);
    return;
  }

  const summary = upgraded
    .flatMap((u) => u.packages.map((p) => `- \`${p.name}\`: \`${p.from}\` → \`${p.to}\``))
    .join('\n');
  const body = [
    '## Codzienna aktualizacja frameworków',
    '',
    'Poniższe pakiety przeszły aktualizację oraz pełną bramkę weryfikacyjną (`verify.sh --full`):',
    '',
    summary,
    '',
    '_Wygenerowano automatycznie przez Daily Framework Review._',
  ].join('\n');

  const existing = run(
    `gh pr list --head ${branch} --base staging --state open --json number,url`
  );
  const prs = existing.ok ? JSON.parse(existing.stdout || '[]') : [];
  if (prs.length > 0) {
    spawnSync('gh', ['pr', 'edit', String(prs[0].number), '--body', body], { encoding: 'utf8' });
    console.log(`Updated existing PR #${prs[0].number}: ${prs[0].url}`);
  } else {
    const res = spawnSync(
      'gh',
      [
        'pr',
        'create',
        '--base',
        'staging',
        '--head',
        branch,
        '--title',
        'chore(deps): codzienna aktualizacja frameworków',
        '--body',
        body,
      ],
      { encoding: 'utf8' }
    );
    console.log(res.status === 0 ? `Opened PR: ${res.stdout.trim()}` : `PR failed: ${res.stderr}`);
  }
}

async function main() {
  console.log(`Starting Daily Framework Review (dryRun=${DRY_RUN})...`);
  const outdated = getOutdatedMap();
  const upgraded = [];
  const conflicts = [];

  for (const group of FRAMEWORK_GROUPS) {
    const targets = group.packages
      .map((name) => ({ name, info: outdated[name] }))
      .filter((item) => isOutdated(item.info));

    if (targets.length === 0) continue;

    const pkgSpecs = targets.map((t) => `${t.name}@latest`).join(' ');
    const pkgSummary = targets.map((t) => ({
      name: t.name,
      from: t.info.current || t.info.wanted,
      to: t.info.latest,
    }));

    console.log(`\nChecking group [${group.name}]: ${pkgSpecs}`);
    const upd = run(`pnpm -r update ${pkgSpecs}`);
    if (!upd.ok) {
      console.warn(`Conflict during pnpm update for [${group.name}]`);
      conflicts.push({
        group: group.name,
        stage: 'pnpm update / peer dependency resolution',
        packages: pkgSummary,
        error: `${upd.stdout}\n${upd.stderr}`,
      });
      restoreCleanState();
      continue;
    }

    const ver = run(VERIFY_CMD);
    if (!ver.ok) {
      console.warn(`Verification failed for [${group.name}]`);
      conflicts.push({
        group: group.name,
        stage: `verification (${VERIFY_CMD})`,
        packages: pkgSummary,
        error: `${ver.stdout}\n${ver.stderr}`,
      });
      restoreCleanState();
      continue;
    }

    console.log(`Group [${group.name}] upgraded and verified cleanly.`);
    upgraded.push({ group: group.name, packages: pkgSummary });
    if (!DRY_RUN) {
      run('git add -A');
      run(`git commit -m "chore(deps): update ${group.name} frameworks"`);
    }
  }

  console.log('\n=== SUMMARY ===');
  console.log('Upgraded:', JSON.stringify(upgraded, null, 2));
  console.log('Conflicts:', JSON.stringify(conflicts.map((c) => ({ group: c.group, stage: c.stage, packages: c.packages })), null, 2));

  if (DRY_RUN) {
    restoreCleanState();
    return;
  }

  if (upgraded.length > 0) openOrUpdatePr(upgraded);
  if (conflicts.length > 0) {
    ensureCriticalLabel();
    for (const conflict of conflicts) createConflictIssue(conflict);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
