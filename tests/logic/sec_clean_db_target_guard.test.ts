import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { describeAccount } from '../../tools/lib/clean-db-report.mjs'

/**
 * @REQ: SEC-DEV-TARGET-GUARD
 *
 * #375 krok 3: tools/sc-clean-db.mjs sprawdza cel przed połączeniem, a raport (dry-run i wykonanie)
 * opisuje konta identyfikatorem, rolą i placówką, bez adresu e-mail. Dane w teście są syntetyczne,
 * a zdalne adresy używają domeny .invalid, która się nie rozwiązuje.
 */
const ROOT = resolve(__dirname, '../..')
const EMAIL = 'osoba.syntetyczna@example.test'

function runCleanDb(env: Record<string, string>) {
  try {
    execFileSync(process.execPath, ['tools/sc-clean-db.mjs'], {
      cwd: ROOT, encoding: 'utf8', timeout: 20000, stdio: 'pipe',
      env: { PATH: process.env.PATH ?? '', SUPABASE_SERVICE_ROLE_KEY: 'syntetyczny-klucz', ...env },
    })
    return { code: 0, output: '' }
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, output: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

describe('sc-clean-db: cel syntetyczny i raport bez e-maili (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  it('opis konta zawiera identyfikator, rolę i placówkę, bez adresu e-mail @REQ: SEC-DEV-TARGET-GUARD', () => {
    const line = describeAccount({
      id: '11111111-1111-4111-8111-111111111111', email: EMAIL,
      app_metadata: { role: 'nurse', organization_id: '22222222-2222-4222-8222-222222222222' },
    })
    expect(line).toContain('11111111-1111-4111-8111-111111111111')
    expect(line).toContain('nurse')
    expect(line).toContain('22222222-2222-4222-8222-222222222222')
    expect(line).not.toContain(EMAIL)
  })

  it('opis konta bez metadanych ma wartości zastępcze @REQ: SEC-DEV-TARGET-GUARD', () => {
    const line = describeAccount({ id: '33333333-3333-4333-8333-333333333333', email: EMAIL })
    expect(line).toContain('brak roli')
    expect(line).not.toContain(EMAIL)
  })

  it('metadane spoza znanych ról i UUID zamienia na stałą etykietę @REQ: SEC-DEV-TARGET-GUARD', () => {
    const line = describeAccount({
      id: '44444444-4444-4444-8444-444444444444', email: EMAIL,
      user_metadata: { role: EMAIL, organization_id: 'Jan Kowalski, ul. Syntetyczna 1' },
    })
    expect(line).toContain('44444444-4444-4444-8444-444444444444')
    expect(line).toContain('rola: nieznana')
    expect(line).toContain('org: nieznana')
    expect(line).not.toContain(EMAIL)
    expect(line).not.toContain('Kowalski')
    expect(describeAccount({ id: 'nie-uuid <osoba@example.test>' })).not.toContain('osoba@example.test')
  })

  it('odmawia dla zdalnej bazy przed połączeniem @REQ: SEC-DEV-TARGET-GUARD', () => {
    const result = runCleanDb({
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      DATABASE_URL: 'postgresql://postgres:TajneHaslo123@baza-zdalna.invalid:6543/postgres',
    })
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
    expect(result.output).not.toContain('TajneHaslo123')
  })

  it('odmawia dla zdalnego API przed połączeniem @REQ: SEC-DEV-TARGET-GUARD', () => {
    const result = runCleanDb({
      NEXT_PUBLIC_SUPABASE_URL: 'https://projekt-zdalny.invalid',
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    })
    expect(result.code).not.toBe(0)
    expect(result.output).toContain('SYNTHETIC_TARGET_REFUSED: host_not_allowed')
  })
})
