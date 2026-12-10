import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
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

  it('przygotowanie środowiska idzie przez skrypt sc-agent-env, a nie przekierowanie do .env.local @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(AGENT_ENV_BOOTSTRAP).toContain('node tools/sc-agent-env.mjs')
    expect(AGENT_ENV_BOOTSTRAP).not.toContain('> .env.local')
  })

  it('stała reguła dla agenta zakazuje sekretów spoza lokalnego Supabase @REQ: SEC-DEV-TARGET-GUARD', () => {
    expect(AGENT_ENV_RULE).toMatch(/never copy, read or print `\.env\.local`/i)
    expect(AGENT_ENV_RULE).toContain('SYNTHETIC_TARGET_REFUSED')
  })
})

/**
 * Uwaga z review #433: nieudany `supabase status` nie może zostawić `.env.local`, który kolejna próba
 * uzna za gotową konfigurację. Atrapa CLI (SUPABASE_BIN) symuluje wyłączony i działający stos.
 */
const ROOT = resolve(__dirname, '../..')
const LOCAL_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"',
  'DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY="syntetyczny-anon"',
  'SUPABASE_SERVICE_ROLE_KEY="syntetyczny-service"',
].join('\n')

function fakeCli(dir: string, mode: 'fail' | 'ok' | 'remote') {
  const bin = join(dir, `supabase-${mode}.sh`)
  const body = mode === 'fail'
    ? 'echo "supabase local development setup is not running." >&2; exit 1'
    : mode === 'ok'
      ? `cat <<'ENV'\n${LOCAL_ENV}\nENV`
      : `cat <<'ENV'\n${LOCAL_ENV.replace('127.0.0.1:54322', 'baza-zdalna.invalid:6543')}\nENV`
  writeFileSync(bin, `#!/bin/sh\n${body}\n`)
  chmodSync(bin, 0o755)
  return bin
}

function runAgentEnv(cwd: string, bin: string) {
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools/sc-agent-env.mjs')], {
      cwd, encoding: 'utf8', stdio: 'pipe', timeout: 20000, env: { PATH: process.env.PATH ?? '', SUPABASE_BIN: bin },
    })
    return 0
  } catch (err) {
    return (err as { status?: number }).status ?? 1
  }
}

describe('sc-agent-env: .env.local agenta powstaje tylko po udanym odczycie lokalnego stosu (@REQ: SEC-DEV-TARGET-GUARD)', () => {
  it('wyłączony stos kończy się błędem bez tworzenia .env.local, a ponowna próba po starcie stosu się udaje @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sc-agent-env-'))
    try {
      expect(runAgentEnv(dir, fakeCli(dir, 'fail'))).not.toBe(0)
      expect(existsSync(join(dir, '.env.local'))).toBe(false)
      expect(runAgentEnv(dir, fakeCli(dir, 'ok'))).toBe(0)
      const env = await readFile(join(dir, '.env.local'), 'utf8')
      expect(env).toContain('DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"')
      expect(env).toContain('PESEL_HASH_SALT=')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('niekompletny .env.local z wcześniejszej próby jest zastępowany, a nie traktowany jako gotowy @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sc-agent-env-'))
    try {
      writeFileSync(join(dir, '.env.local'), '')
      expect(runAgentEnv(dir, fakeCli(dir, 'ok'))).toBe(0)
      expect(await readFile(join(dir, '.env.local'), 'utf8')).toContain('SUPABASE_SERVICE_ROLE_KEY=')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('wynik wskazujący zdalną bazę jest odrzucany i nie zmienia .env.local @REQ: SEC-DEV-TARGET-GUARD', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sc-agent-env-'))
    try {
      writeFileSync(join(dir, '.env.local'), 'POPRZEDNI=1\n')
      expect(runAgentEnv(dir, fakeCli(dir, 'remote'))).not.toBe(0)
      expect(await readFile(join(dir, '.env.local'), 'utf8')).toBe('POPRZEDNI=1\n')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
