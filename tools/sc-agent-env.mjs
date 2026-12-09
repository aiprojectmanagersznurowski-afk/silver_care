#!/usr/bin/env node
/**
 * sc-agent-env — `.env.local` worktree agenta auto-issue z lokalnego Supabase (SEC-DEV-TARGET-GUARD, #375).
 *
 * Wynik `supabase status -o env` trafia najpierw do pliku tymczasowego. `.env.local` jest podmieniany
 * dopiero, gdy CLI zakończyło się sukcesem, wszystkie wymagane zmienne są obecne, a adresy API i bazy
 * wskazują cel z SYNTHETIC_TARGETS. Nieudana próba nie zostawia pliku, który kolejna uznałaby za gotowy
 * (uwaga z review #433). Ścieżkę CLI można podmienić przez SUPABASE_BIN (atrapa w testach).
 */
import { execFileSync } from 'node:child_process'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertSyntheticTarget } from './lib/synthetic-target.mjs'

const REQUIRED = ['NEXT_PUBLIC_SUPABASE_URL', 'DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
const OVERRIDES = [
  'api.url=NEXT_PUBLIC_SUPABASE_URL', 'db.url=DATABASE_URL',
  'auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY', 'auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY',
]
// Syntetyczna sól jak w CI (ci.yml), żeby testy hashujące PESEL działały lokalnie.
const SYNTHETIC_SALT = 'PESEL_HASH_SALT=ci-test-salt-32-chars-long-secret'

function fail(message) {
  console.error(`sc-agent-env: ${message}`)
  process.exit(1)
}

let output
try {
  const args = ['status', '-o', 'env', ...OVERRIDES.flatMap((o) => ['--override-name', o])]
  output = execFileSync(process.env.SUPABASE_BIN || 'supabase', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
} catch {
  fail('lokalny Supabase nie działa (uruchom `supabase start`); .env.local nie został zmieniony.')
}

const values = {}
for (const line of output.split('\n')) {
  const match = line.match(/^([A-Z_][A-Z0-9_]*)=(?:"(.*)"|(.*))$/)
  if (match) values[match[1]] = match[2] ?? match[3]
}
const missing = REQUIRED.filter((name) => !values[name])
if (missing.length) fail(`brak zmiennych ${missing.join(', ')} w wyniku supabase status; .env.local nie został zmieniony.`)

try {
  assertSyntheticTarget({ apiUrl: values.NEXT_PUBLIC_SUPABASE_URL, dbUrl: values.DATABASE_URL })
} catch (err) {
  fail(`${err.message} .env.local nie został zmieniony.`)
}

const target = join(process.cwd(), '.env.local')
const temp = `${target}.tmp-${process.pid}`
try {
  writeFileSync(temp, `${REQUIRED.map((name) => `${name}="${values[name]}"`).join('\n')}\n${SYNTHETIC_SALT}\n`, { mode: 0o600 })
  renameSync(temp, target)
} catch {
  rmSync(temp, { force: true })
  fail('nie udało się zapisać .env.local.')
}
console.log('sc-agent-env: .env.local utworzony z lokalnego Supabase.')
