import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * @REQ: SEC-DEV-TARGET-GUARD
 *
 * #375 krok 2: wspólne punkty wejścia sprawdzają cel przed pierwszym połączeniem.
 * - tests/db: globalSetup Vitesta przy TEST_DB=true (83 pliki łączą się z DATABASE_URL),
 * - E2E: scripts/setup-e2e-users.mjs, uruchamiany przez e2e/global-setup.ts przed wszystkimi specyfikacjami.
 * Zdalne adresy w teście używają domeny .invalid, która nigdy się nie rozwiązuje.
 */
const ROOT = resolve(__dirname, '../..')
const LOCAL_API = 'http://127.0.0.1:54321'
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const REMOTE_API = 'https://projekt-zdalny.invalid'
const REMOTE_DB = 'postgresql://postgres:TajneHaslo123@baza-zdalna.invalid:6543/postgres'

function runSetupE2EUsers(env: Record<string, string>) {
  try {
    execFileSync(process.execPath, ['scripts/setup-e2e-users.mjs'], {
      cwd: ROOT, encoding: 'utf8', timeout: 20000, stdio: 'pipe',
      env: { PATH: process.env.PATH ?? '', SUPABASE_SERVICE_ROLE_KEY: 'syntetyczny-klucz', ...env },
    })
    return { code: 0, output: '' }
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, output: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

describe('Punkty wejścia testów i E2E sprawdzają cel (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('Vitest dla tests/db ma globalSetup z kontrolą celu @REQ: SEC-DEV-TARGET-GUARD', async () => {
    vi.stubEnv('TEST_DB', 'true')
    const { default: config } = await import('../../vitest.config.mjs')
    expect(config.test?.globalSetup).toContain('tools/lib/db-test-target-guard.mjs')
  })

  it('globalSetup odmawia dla zdalnej bazy i przepuszcza lokalną @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const { default: setup } = await import('../../tools/lib/db-test-target-guard.mjs')
    vi.stubEnv('DATABASE_URL', REMOTE_DB)
    expect(() => setup()).toThrow('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
    vi.stubEnv('DATABASE_URL', '')
    expect(() => setup()).toThrow('SYNTHETIC_TARGET_REFUSED: missing_db')
    vi.stubEnv('DATABASE_URL', LOCAL_DB)
    expect(() => setup()).not.toThrow()
  })

  it('setup-e2e-users odmawia dla zdalnego API przed połączeniem i bez hasła w komunikacie @REQ: SEC-DEV-TARGET-GUARD', () => {
    const result = runSetupE2EUsers({ NEXT_PUBLIC_SUPABASE_URL: REMOTE_API, DATABASE_URL: LOCAL_DB })
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
  })

  it('setup-e2e-users odmawia dla zdalnej bazy @REQ: SEC-DEV-TARGET-GUARD', () => {
    const result = runSetupE2EUsers({ NEXT_PUBLIC_SUPABASE_URL: LOCAL_API, DATABASE_URL: REMOTE_DB })
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
    expect(result.output).not.toContain('TajneHaslo123')
  })
})

/**
 * Uwaga z review #431: Playwright uruchamia webServer przed globalSetup, a skrypt kont i serwer aplikacji
 * czytały adres Supabase w różnej kolejności. Jeden zestaw adresów powstaje w konfiguracji Playwrighta
 * (ładowanej przed serwerem), a rozbieżne ustawienia kończą się odmową przed startem czegokolwiek.
 */
describe('Jeden zestaw adresów dla E2E (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('resolveE2ETarget odmawia przy rozbieżnych SUPABASE_URL i NEXT_PUBLIC_SUPABASE_URL @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const { resolveE2ETarget } = await import('../../tools/lib/e2e-target.mjs')
    expect(() => resolveE2ETarget({ SUPABASE_URL: LOCAL_API, NEXT_PUBLIC_SUPABASE_URL: REMOTE_API, DATABASE_URL: LOCAL_DB }))
      .toThrow('SYNTHETIC_TARGET_REFUSED: inconsistent_api')
  })

  it('resolveE2ETarget odmawia dla adresu aplikacji spoza lokalnych hostów @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const { resolveE2ETarget } = await import('../../tools/lib/e2e-target.mjs')
    expect(() => resolveE2ETarget({ SUPABASE_URL: LOCAL_API, DATABASE_URL: LOCAL_DB, PLAYWRIGHT_BASE_URL: 'https://staging.invalid' }))
      .toThrow('SYNTHETIC_TARGET_REFUSED: base_url_not_allowed')
  })

  it('resolveE2ETarget zwraca jeden zestaw adresów dla lokalnego celu @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const { resolveE2ETarget } = await import('../../tools/lib/e2e-target.mjs')
    expect(resolveE2ETarget({ NEXT_PUBLIC_SUPABASE_URL: LOCAL_API, DATABASE_URL: LOCAL_DB, SUPABASE_ANON_KEY: 'syntetyczny-anon' }))
      .toEqual({ apiUrl: LOCAL_API, anonKey: 'syntetyczny-anon', dbUrl: LOCAL_DB, baseUrl: 'http://localhost:3001' })
  })

  it('konfiguracja Playwrighta odmawia przed startem serwera przy rozbieżnych adresach @REQ: SEC-DEV-TARGET-GUARD', async () => {
    vi.stubEnv('SUPABASE_URL', REMOTE_API)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', LOCAL_API)
    vi.stubEnv('DATABASE_URL', LOCAL_DB)
    await expect(import('../../playwright.config.ts')).rejects.toThrow('SYNTHETIC_TARGET_REFUSED')
  })

  it('serwer aplikacji dostaje te same adresy, które sprawdzono @REQ: SEC-DEV-TARGET-GUARD', async () => {
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', LOCAL_API)
    vi.stubEnv('DATABASE_URL', LOCAL_DB)
    const { default: config } = await import('../../playwright.config.ts')
    const server = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer
    expect(server?.env?.NEXT_PUBLIC_SUPABASE_URL).toBe(LOCAL_API)
    expect(server?.env?.SUPABASE_URL).toBe(LOCAL_API)
    expect(server?.env?.DATABASE_URL).toBe(LOCAL_DB)
  })

  it('setup-e2e-users odmawia przy rozbieżnych adresach API @REQ: SEC-DEV-TARGET-GUARD', () => {
    const result = runSetupE2EUsers({ SUPABASE_URL: REMOTE_API, NEXT_PUBLIC_SUPABASE_URL: LOCAL_API, DATABASE_URL: LOCAL_DB })
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: inconsistent_api')
  })
})
