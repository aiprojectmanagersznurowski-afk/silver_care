/**
 * Środowisko agenta auto-issue (SEC-DEV-TARGET-GUARD, #375, AC4). Agent nie dostaje `.env.local`
 * z głównego repozytorium (klucz service_role i adres bazy mogą wskazywać staging albo produkcję).
 * Zmienne powstają z lokalnego Supabase, jedynego celu z SYNTHETIC_TARGETS.
 */
export const AGENT_ENV_RULE =
  'Never copy, read or print `.env.local` from the main repository or any secret outside the local Supabase stack. '
  + 'Scripts and tests refuse non-local targets with SYNTHETIC_TARGET_REFUSED: if you see it, stop and report BLOCKED instead of changing the target.';

export const AGENT_ENV_BOOTSTRAP =
  'Never copy or read `.env.local` from the main repository. If the worktree has no `.env.local`, create it from the local Supabase stack only: '
  + '`supabase status -o env --override-name api.url=NEXT_PUBLIC_SUPABASE_URL --override-name db.url=DATABASE_URL '
  + '--override-name auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY --override-name auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY > .env.local` '
  + 'and append `PESEL_HASH_SALT=ci-test-salt-32-chars-long-secret`. If the local stack is not running, skip DB and E2E tests and report it.';
