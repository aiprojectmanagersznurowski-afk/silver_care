import { describe, it, expect } from 'vitest';
import {
  evaluateWipLimit,
  summarizeAuthorPrs,
  findOrphanAutoBranches,
  decideWorktreeCleanup,
  detectIssuePrCollisions,
  resolveBaseBranchFromPr,
  buildPrCreateSpec,
} from '../../tools/lib/auto-issue-stack.mjs';

describe('Auto-Issue Stack, WIP & Worktree Cleanup (@REQ: INFRA-EU-REGION)', () => {
  it('enforces WIP limit at >= 2 open PRs unless overrideWip is set @REQ: INFRA-EU-REGION', () => {
    const onePr = [{ number: 10, title: 'PR 1', headRefName: 'feat/1', baseRefName: 'staging', files: [] }];
    const twoPrs = [...onePr, { number: 11, title: 'PR 2', headRefName: 'feat/2', baseRefName: 'staging', files: [] }];

    expect(evaluateWipLimit(onePr)).toMatchObject({
      count: 1,
      wipLimitReached: false,
      blocked: false,
    });
    expect(evaluateWipLimit(twoPrs)).toMatchObject({
      count: 2,
      wipLimitReached: true,
      blocked: true,
    });
    expect(evaluateWipLimit(twoPrs, { overrideWip: true })).toMatchObject({
      count: 2,
      wipLimitReached: true,
      blocked: false,
    });
  });

  it('highlights PRs touching contracts/ or supabase/migrations/ and finds orphan auto/* branches @REQ: INFRA-EU-REGION', () => {
    const prs = [
      {
        number: 461,
        title: 'Cron',
        headRefName: 'auto/issue-393-cron',
        baseRefName: 'staging',
        files: [{ path: 'apps/web/src/app/api/cron/route.ts' }, { path: 'supabase/migrations/20261210_cron.sql' }],
      },
      {
        number: 460,
        title: 'Docs',
        headRefName: 'chore/docs',
        baseRefName: 'staging',
        files: [{ path: 'contracts/roles.contract.mjs' }],
      },
    ];
    const summary = summarizeAuthorPrs(prs);
    expect(summary[0]).toMatchObject({ number: 461, fileCount: 2, touchesMigrations: true, touchesContracts: false });
    expect(summary[1]).toMatchObject({ number: 460, fileCount: 1, touchesMigrations: false, touchesContracts: true });

    const orphans = findOrphanAutoBranches(['auto/issue-393-cron', 'auto/issue-123-old'], prs);
    expect(orphans).toEqual(['auto/issue-123-old']);
  });

  it('detects heuristic file collisions between an issue and open PRs @REQ: INFRA-EU-REGION', () => {
    const issue = {
      number: 463,
      title: 'Update tools/sc-auto-queue.mjs',
      body: 'Zmiany w tools/sc-auto-queue.mjs oraz .github/workflows/ci.yml',
    };
    const prs = [
      {
        number: 460,
        title: 'CI tweak',
        files: [{ path: '.github/workflows/ci.yml' }, { path: 'README.md' }],
      },
    ];
    const result = detectIssuePrCollisions(issue, prs);
    expect(result.heuristic).toBe(true);
    expect(result.disclaimer).toMatch(/heurystyk/i);
    expect(result.collisions).toEqual([
      { prNumber: 460, prTitle: 'CI tweak', matchedPaths: ['.github/workflows/ci.yml'] },
    ]);
  });

  it('resolves stacked base branch from open PR and blocks closed/merged depends_on_pr @REQ: INFRA-EU-REGION', () => {
    expect(resolveBaseBranchFromPr({ dependsOnPr: null, defaultBase: 'staging' })).toEqual({
      ok: true,
      baseBranch: 'staging',
      dependsOnPr: null,
    });

    expect(
      resolveBaseBranchFromPr({
        dependsOnPr: 461,
        prInfo: { number: 461, state: 'OPEN', headRefName: 'fix/infra-cron-393' },
      }),
    ).toEqual({
      ok: true,
      baseBranch: 'fix/infra-cron-393',
      dependsOnPr: 461,
    });

    const closed = resolveBaseBranchFromPr({
      dependsOnPr: 450,
      prInfo: { number: 450, state: 'MERGED', headRefName: 'feat/old' },
    });
    expect(closed.ok).toBe(false);
    expect(closed.status).toBe('BLOCKED');
  });

  it('composes gh pr create spec with Depends on #<pr> when stacked @REQ: INFRA-EU-REGION', () => {
    const spec = buildPrCreateSpec({
      issue: { number: 463, title: 'Stack support' },
      baseBranch: 'fix/infra-cron-393',
      branch: 'auto/issue-463-stack-support',
      reviewer: 'aiprojectmanagersznurowski-afk',
      refinedSpec: 'Uzgodniono',
      verifySummary: 'OK',
      planVerdict: { verdict: 'APPROVED', summary: 'ok' },
      codeVerdict: { verdict: 'APPROVED', summary: 'ok' },
      dependsOnPr: 461,
    });
    expect(spec.base).toBe('fix/infra-cron-393');
    expect(spec.body).toContain('Closes #463');
    expect(spec.body).toContain('Depends on #461');
  });

  it('decides worktree cleanup safely for registered worktrees, runtime shares, and failures @REQ: INFRA-EU-REGION', () => {
    const porcelain = [
      'worktree /repo',
      'HEAD abc123',
      'branch refs/heads/staging',
      '',
      'worktree /repo/.worktrees/wt-463',
      'HEAD def456',
      'branch refs/heads/auto/issue-463-stack',
      '',
    ].join('\n');

    expect(
      decideWorktreeCleanup({
        wtPath: '/repo/.worktrees/wt-463',
        mainRoot: '/repo',
        porcelainOutput: porcelain,
        succeeded: true,
      }),
    ).toMatchObject({ action: 'remove', reason: 'registered_worktree' });

    expect(
      decideWorktreeCleanup({
        wtPath: '/tmp/runtime-share-wt',
        mainRoot: '/repo',
        porcelainOutput: porcelain,
        succeeded: true,
      }),
    ).toMatchObject({ action: 'skip', reason: 'unregistered_runtime_share' });

    expect(
      decideWorktreeCleanup({
        wtPath: '/repo/.worktrees/wt-463',
        mainRoot: '/repo',
        porcelainOutput: porcelain,
        succeeded: false,
      }),
    ).toMatchObject({ action: 'keep', reason: 'workflow_failed' });
  });
});
