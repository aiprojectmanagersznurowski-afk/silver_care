/**
 * Środowisko agenta auto-issue (SEC-DEV-TARGET-GUARD, #375, AC4). Agent nie dostaje `.env.local`
 * z głównego repozytorium (klucz service_role i adres bazy mogą wskazywać staging albo produkcję).
 * Zmienne powstają z lokalnego Supabase, jedynego celu z SYNTHETIC_TARGETS.
 */
export const AGENT_ENV_RULE =
  'Never copy, read or print `.env.local` from the main repository or any secret outside the local Supabase stack. '
  + 'Scripts and tests refuse non-local targets with SYNTHETIC_TARGET_REFUSED: if you see it, stop and report BLOCKED instead of changing the target.';

export const AGENT_ENV_BOOTSTRAP =
  'Never copy or read `.env.local` from the main repository. Create the worktree environment only with '
  + '`node tools/sc-agent-env.mjs`: it reads the local Supabase stack, checks SYNTHETIC_TARGETS and replaces '
  + '`.env.local` only after success. If it fails (local stack not running), skip DB and E2E tests and report it.';
