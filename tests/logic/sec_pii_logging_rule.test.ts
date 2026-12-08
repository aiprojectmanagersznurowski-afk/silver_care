import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { checkWrite, kkConfig } from '../../tools/guard-core.mjs'

/**
 * @REQ: SEC-NO-PII-LOGS
 *
 * #380: AC3 „Bramka blokuje logowanie zmiennych o nazwach wskazujących na dane osobowe”.
 * Reguła adr008-pii-logging przepuściła logi z #376: adres w ${adminEmail} (przedrostek
 * camelCase) i link w ${inviteUrl} (nośnik dostępu spoza listy). Logowanie samych
 * identyfikatorów (residentId, invitation_id, tokenId) i skrótów (token_hash) jest dozwolone.
 */
const FILE = 'apps/web/src/lib/example.ts'
const RULE = 'adr008-pii-logging'

const blocked = (code: string) => {
  const res = checkWrite(FILE, code)
  return res.blocked && res.rule === RULE
}

describe('Reguła adr008-pii-logging (@REQ: SEC-NO-PII-LOGS)', () => {
  it('reguła istnieje i jest blokująca @REQ: SEC-NO-PII-LOGS', () => {
    const rule = kkConfig.forbiddenPatterns.find((p: { id: string }) => p.id === RULE)
    expect(rule).toBeDefined()
    expect(rule.severity).not.toBe('warn')
  })

  it('blokuje logi zaproszeń sprzed poprawki #376 @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked('console.log(`[ADMIN_INVITE] E-mail z zaproszeniem wysłany pomyślnie do ${adminEmail}`)')).toBe(true)
    expect(blocked('console.log(`[MOCK EMAIL] Brak EMAIL_PROVIDER_KEY. Link zaproszenia administratora: ${inviteUrl}`)')).toBe(true)
  })

  it('blokuje dane osobowe z przedrostkiem camelCase i snake_case @REQ: SEC-NO-PII-LOGS', () => {
    for (const name of ['adminEmail', 'userPhone', 'residentFullName', 'admin_email', 'contact_phone', 'staffLastName']) {
      expect(blocked(`console.error('x', ${name})`), name).toBe(true)
    }
  })

  it('blokuje linki i tokeny zaproszeń @REQ: SEC-NO-PII-LOGS', () => {
    for (const name of ['inviteUrl', 'invite_url', 'registerUrl', 'actionLink', 'action_link', 'token', 'magicToken', 'reset_token']) {
      expect(blocked(`console.info('x', ${name})`), name).toBe(true)
    }
  })

  it('przepuszcza identyfikatory, skróty i kody techniczne @REQ: SEC-NO-PII-LOGS', () => {
    for (const code of [
      "console.log('x', residentId)",
      "console.log('x', resident_id)",
      "console.log('x', invitation_id)",
      "console.log('x', tokenId)",
      "console.log('x', token_hash)",
      "console.error('[ADMIN_INVITE] mail_provider_rejected status', providerStatus)",
      "console.info('[ADMIN_INVITE] sent')",
    ]) {
      expect(blocked(code), code).toBe(false)
    }
  })

  // Review #386 (Darek, 2026-12-04): analiza obejmuje argumenty całego wywołania, nie tekst do pierwszego „)”.
  it('zagnieżdżone wywołanie przed danymi osobowymi nie ucina analizy @REQ: SEC-NO-PII-LOGS', () => {
    for (const code of [
      "console.error('x', errorCodeForLog(err), adminEmail)",
      "console.warn('x', fn(a, g(b)), user.phone)",
      "console.info('x', String(count), `link: ${inviteUrl}`)",
    ]) {
      expect(blocked(code), code).toBe(true)
    }
  })

  it('nawias w tekście nie ucina analizy @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked("console.error('nie udało się (krok 2)', adminEmail)")).toBe(true)
    expect(blocked("console.error(')', token)")).toBe(true)
  })

  it('wywołanie w wielu liniach i klucz w nawiasach @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked("console.log(\n  '[X]',\n  compute(a),\n  payload['email'],\n)")).toBe(true)
  })

  it('wywołanie z zagnieżdżeniem bez danych osobowych przechodzi @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked("console.error('[ADMIN_INVITE] unexpected', errorCodeForLog(err), residentId)")).toBe(false)
  })

  it('nie dotyczy testów @REQ: SEC-NO-PII-LOGS', () => {
    expect(checkWrite('tests/logic/example.test.ts', "console.log('x', adminEmail)").blocked).toBe(false)
  })
})

// Review #386 (Darek, P1): hook Claude .claude/hooks/guard-forbidden.mjs to drugi konsument reguł. Próba przez
// rzeczywisty punkt wejścia: JSON na stdin jak z Claude Code, kod wyjścia 2 = zapis zablokowany.
describe('Hook guard-forbidden stosuje regułę jak guard-core (@REQ: SEC-NO-PII-LOGS)', () => {
  const runHook = (content: string) =>
    spawnSync(process.execPath, ['.claude/hooks/guard-forbidden.mjs'], {
      input: JSON.stringify({ tool_input: { file_path: FILE, content } }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() },
      encoding: 'utf8',
    })

  it('przepuszcza nazwę pola poza logiem @REQ: SEC-NO-PII-LOGS', () => {
    const res = runHook("const adminEmail = form.email\nawait sendInvite(adminEmail, inviteUrl, token)\n")
    expect(res.status, res.stderr).toBe(0)
  })

  it('blokuje zapis danych osobowych do logu, także po zagnieżdżonym wywołaniu @REQ: SEC-NO-PII-LOGS', () => {
    const res = runHook("console.error('[X]', errorCodeForLog(err), adminEmail)\n")
    expect(res.status).toBe(2)
    expect(res.stderr).toContain(RULE)
  })
})
