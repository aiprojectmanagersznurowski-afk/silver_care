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
