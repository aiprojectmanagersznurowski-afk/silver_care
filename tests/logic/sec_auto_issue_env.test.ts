import { describe, expect, it } from 'vitest'
import { AGENT_ENV_BOOTSTRAP, AGENT_ENV_RULE } from '../../tools/lib/auto-issue-core.mjs'

/**
 * @REQ: SEC-DEV-TARGET-GUARD
 *
 * #375 krok 4 (AC4): automat auto-issue nie kopiuje `.env.local` (z kluczem service_role i adresem
 * bazy, które mogą wskazywać staging albo produkcję) do worktree agenta. Środowisko agenta powstaje
 * z lokalnego Supabase (`supabase status -o env`), czyli z celu z SYNTHETIC_TARGETS.
 */
describe('auto-issue: środowisko agenta tylko z lokalnego Supabase (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  it('instrukcja przygotowania nie kopiuje ani nie czyta .env.local z głównego repozytorium @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(AGENT_ENV_BOOTSTRAP).not.toMatch(/copy\s+`?\.env\.local/i)
    expect(AGENT_ENV_BOOTSTRAP).not.toContain('git-common-dir')
    expect(AGENT_ENV_BOOTSTRAP).toMatch(/never copy or read `\.env\.local` from the main repository/i)
  })

  it('środowisko powstaje z lokalnego Supabase pod nazwami zmiennych aplikacji @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(AGENT_ENV_BOOTSTRAP).toContain('supabase status -o env')
    for (const mapping of [
      'api.url=NEXT_PUBLIC_SUPABASE_URL',
      'db.url=DATABASE_URL',
      'auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY',
    ]) {
      expect(AGENT_ENV_BOOTSTRAP).toContain(mapping)
    }
  })

  it('stała reguła dla agenta zakazuje sekretów spoza lokalnego Supabase @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(AGENT_ENV_RULE).toMatch(/never copy, read or print `\.env\.local`/i)
    expect(AGENT_ENV_RULE).toContain('SYNTHETIC_TARGET_REFUSED')
  })
})
