import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * @REQ: SEC-DEV-TARGET-GUARD
 *
 * #375 krok 5 (decyzja Michała 2026-12-04, opcja A): każdy skrypt z dostępem do danych odmawia
 * dla celu spoza SYNTHETIC_TARGETS przed połączeniem. Operacje na zdalnych bazach idą przez CI
 * albo panel Supabase. Skrypty stosujące migracje z pominięciem CI są usunięte.
 * Zdalne adresy używają domeny .invalid, która się nie rozwiązuje.
 */
const ROOT = resolve(__dirname, '../..')
const LOCAL_API = 'http://127.0.0.1:54321'
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const REMOTE_API = 'https://projekt-zdalny.invalid'
const REMOTE_DB = 'postgresql://postgres:TajneHaslo123@baza-zdalna.invalid:6543/postgres'

type Target = 'api' | 'db'
const SCRIPTS: { path: string; target: Target; args?: string[] }[] = [
  { path: 'scripts/seed_bi_demo.mjs', target: 'db' },
  { path: 'scripts/seed_demo_messages.mjs', target: 'db' },
  { path: 'tools/sc-check-users.mjs', target: 'api' },
  { path: 'tools/sc-generate-types.mjs', target: 'db' },
  { path: 'scripts/rehash-national-id.mjs', target: 'db' },
  { path: 'scripts/migrate-resident-photos.mjs', target: 'api' },
  { path: 'tools/sc-set-super-admin.mjs', target: 'api', args: ['osoba.syntetyczna@example.test'] },
]

const REMOVED = ['scripts/apply_bi_migrations.mjs', 'scripts/apply_migration_mfa.mjs']

function run(path: string, target: Target, args: string[] = []) {
  const env = target === 'db'
    ? { NEXT_PUBLIC_SUPABASE_URL: LOCAL_API, DATABASE_URL: REMOTE_DB }
    : { NEXT_PUBLIC_SUPABASE_URL: REMOTE_API, DATABASE_URL: LOCAL_DB }
  try {
    execFileSync(process.execPath, [path, ...args], {
      cwd: ROOT, encoding: 'utf8', timeout: 20000, stdio: 'pipe',
      env: { PATH: process.env.PATH ?? '', SUPABASE_SERVICE_ROLE_KEY: 'syntetyczny-klucz', PESEL_HASH_SALT: 'syntetyczna-sol-32-znaki-dlugosci', ...env },
    })
    return { code: 0, output: '' }
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, output: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

describe('Skrypty z dostępem do danych tylko na lokalnym Supabase (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  it.each(SCRIPTS)('$path odmawia dla zdalnego celu przed połączeniem @REQ: SEC-DEV-TARGET-GUARD', ({ path, target, args }) => {
    const result = run(path, target, args)
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
    expect(result.output).not.toContain('TajneHaslo123')
  })

  it('skrypty stosujące migracje z pominięciem CI są usunięte @REQ: SEC-DEV-TARGET-GUARD', () => {
    for (const path of REMOVED) expect(existsSync(resolve(ROOT, path)), path).toBe(false)
  })
})
