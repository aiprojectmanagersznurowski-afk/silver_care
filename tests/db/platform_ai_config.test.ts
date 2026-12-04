import { randomUUID } from 'node:crypto'
import { PLATFORM_AI_CONFIG } from '@silvercare/contracts/src/generated/integration'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

// @REQ: SUP-GLOBAL-AI-CONFIG
// @REQ: SUP-IMPERSONATION
// @REQ: SEC-MFA-STAFF
// @REQ: SEC-AUDIT-APPEND-ONLY
// @REQ: SEC-NO-PII-LOGS

const sql = postgres(process.env.DATABASE_URL!, { prepare: false })
type Tx = postgres.TransactionSql
const rolledBack = Symbol('rolled back')
const rootUser = randomUUID()
const sessionId = randomUUID()

afterAll(() => sql.end())

async function transaction(run: (tx: Tx) => Promise<void>) {
  await sql.begin(async (tx) => {
    await run(tx)
    throw rolledBack
  }).catch((error: unknown) => {
    if (error !== rolledBack) throw error
  })
}

async function asUser(
  tx: Tx,
  role: string,
  organizationId: string | null,
  user = rootUser,
  claims: Record<string, unknown> = {},
) {
  await tx`SET LOCAL ROLE authenticated`
  await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
    sub: user,
    role: 'authenticated',
    aal: 'aal2',
    session_id: sessionId,
    app_metadata: { role, organization_id: organizationId },
    ...claims,
  })}, true)`
}

async function createOrg(tx: Tx) {
  const [org] = await tx`INSERT INTO public.organizations (name) VALUES ('Test globalnej konfiguracji AI') RETURNING id`
  return org.id as string
}

async function createUser(tx: Tx, id = randomUUID()) {
  await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
    VALUES (${id}, 'authenticated', 'authenticated', '{}'::jsonb)`
  return id
}

async function denied(tx: Tx, statement: (savepoint: Tx) => PromiseLike<unknown>, code = '42501', message?: string) {
  await expect(tx.savepoint(async (savepoint) => statement(savepoint))).rejects.toMatchObject(
    message ? { code, message } : { code },
  )
}

describe('@REQ: SUP-GLOBAL-AI-CONFIG', () => {
  it('posiada pojedynczy wiersz domyślny w platform_ai_config i nie przechowuje żadnych kolumn sekretów @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    const rows = await sql`SELECT * FROM public.platform_ai_config`
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: true,
      stt_provider: PLATFORM_AI_CONFIG.defaults.sttProvider,
      redaction_provider: PLATFORM_AI_CONFIG.defaults.redactionProvider,
      llm_provider: PLATFORM_AI_CONFIG.defaults.llmProvider,
      auto_fallback_enabled: PLATFORM_AI_CONFIG.defaults.autoFallbackEnabled,
    })

    const columns = await sql`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'platform_ai_config'
    `
    const names = columns.map((c) => String(c.column_name))
    for (const forbidden of ['api_key', 'token', 'secret', 'password']) {
      expect(names.some((name) => name.includes(forbidden))).toBe(false)
    }
  })

  it('egzekwuje RLS oraz RPC_ONLY: blokuje bezpośredni zapis i dostęp ról innych niż super_admin z MFA @REQ: SUP-GLOBAL-AI-CONFIG @REQ: SEC-MFA-STAFF', () => transaction(async (tx) => {
    const org = await createOrg(tx)
    await createUser(tx, rootUser)

    await asUser(tx, 'super_admin', null)
    const visibleToSuperAdmin = await tx`SELECT id, stt_provider, llm_provider FROM public.platform_ai_config`
    expect(visibleToSuperAdmin).toHaveLength(1)

    for (const role of ['super_admin', 'org_admin', 'nurse', 'legal_guardian', 'family']) {
      await asUser(tx, role, role === 'super_admin' ? null : org)
      await denied(tx, (sp) => sp`INSERT INTO public.platform_ai_config (id, stt_provider, redaction_provider, llm_provider)
        VALUES (false, 'groq', 'deterministic_only', 'mistral_eu')`)
      await denied(tx, (sp) => sp`UPDATE public.platform_ai_config SET auto_fallback_enabled = true WHERE id = true`)
      await denied(tx, (sp) => sp`DELETE FROM public.platform_ai_config WHERE id = true`)

      if (role !== 'super_admin') {
        const rows = await tx`SELECT id FROM public.platform_ai_config`
        expect(rows).toHaveLength(0)
        await denied(
          tx,
          (sp) => sp`SELECT public.set_platform_ai_config('groq', 'deterministic_only', 'mistral_eu', false, NULL, NULL)`,
          '42501',
          'PLATFORM_AI_CONFIG_AUTHORIZATION_REQUIRED',
        )
      }
    }

    await asUser(tx, 'super_admin', null, rootUser, { aal: 'aal1' })
    expect(await tx`SELECT id FROM public.platform_ai_config`).toHaveLength(0)
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('groq', 'deterministic_only', 'mistral_eu', false, NULL, NULL)`,
      '42501',
      'PLATFORM_AI_CONFIG_AUTHORIZATION_REQUIRED',
    )
  }))

  it('odrzuca zapis w trybie aktywnej impersonacji w bazie oraz przy claimie impersonator_id @REQ: SUP-GLOBAL-AI-CONFIG @REQ: SUP-IMPERSONATION', () => transaction(async (tx) => {
    const org = await createOrg(tx)
    await createUser(tx, rootUser)
    const targetAdmin = await createUser(tx)

    await asUser(tx, 'super_admin', null)
    await tx`SELECT public.log_impersonation_start(${targetAdmin}, ${org})`
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('groq', 'deterministic_only', 'mistral_eu', false, NULL, NULL)`,
      '42501',
      'PLATFORM_AI_CONFIG_IMPERSONATION_BLOCKED',
    )
    await tx`SELECT public.log_impersonation_stop(${targetAdmin}, ${org})`

    await asUser(tx, 'super_admin', null, rootUser, { impersonator_id: targetAdmin })
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('groq', 'deterministic_only', 'mistral_eu', false, NULL, NULL)`,
      '42501',
      'PLATFORM_AI_CONFIG_IMPERSONATION_BLOCKED',
    )
  }))

  it('waliduje spójność kombinacji dostawców i zapisuje niemutowalny wpis PLATFORM_AI_CONFIG_UPDATED w audit_logs bez PII @REQ: SUP-GLOBAL-AI-CONFIG @REQ: SEC-AUDIT-APPEND-ONLY @REQ: SEC-NO-PII-LOGS', () => transaction(async (tx) => {
    await createUser(tx, rootUser)
    await asUser(tx, 'super_admin', null)

    // Dostawca główny == dostawca zapasowy -> odrzucenie
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('groq', 'private_vps', 'mistral_eu', true, 'groq', NULL)`,
      '22023',
      'PLATFORM_AI_CONFIG_INVALID',
    )
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('private_vps', 'private_vps', 'mistral_eu', true, 'groq', 'mistral_eu')`,
      '22023',
      'PLATFORM_AI_CONFIG_INVALID',
    )
    await denied(
      tx,
      (sp) => sp`SELECT public.set_platform_ai_config('unknown_stt', 'private_vps', 'mistral_eu', false, NULL, NULL)`,
      '22023',
      'PLATFORM_AI_CONFIG_INVALID',
    )

    const [updated] = await tx`
      SELECT * FROM public.set_platform_ai_config(
        'private_vps',
        'deterministic_only',
        'private_vps',
        true,
        'groq',
        'mistral_eu'
      )
    `
    expect(updated).toMatchObject({
      id: true,
      stt_provider: 'private_vps',
      redaction_provider: 'deterministic_only',
      llm_provider: 'private_vps',
      auto_fallback_enabled: true,
      stt_fallback_provider: 'groq',
      llm_fallback_provider: 'mistral_eu',
      updated_by: rootUser,
    })

    await tx`RESET ROLE`
    const audits = await tx`
      SELECT id, action, performed_by, payload
      FROM public.audit_logs
      WHERE action = ${PLATFORM_AI_CONFIG.auditAction} AND performed_by = ${rootUser}
      ORDER BY created_at DESC
    `
    expect(audits).toHaveLength(1)
    expect(audits[0].payload).toMatchObject({
      previous: {
        stt_provider: 'private_vps',
        redaction_provider: 'private_vps',
        llm_provider: 'mistral_eu',
        auto_fallback_enabled: false,
      },
      next: {
        stt_provider: 'private_vps',
        redaction_provider: 'deterministic_only',
        llm_provider: 'private_vps',
        auto_fallback_enabled: true,
        stt_fallback_provider: 'groq',
        llm_fallback_provider: 'mistral_eu',
      },
    })
    const serialized = JSON.stringify(audits[0].payload)
    expect(serialized).not.toContain('token')
    expect(serialized).not.toContain('api_key')

    await asUser(tx, 'super_admin', null)
    await denied(tx, (sp) => sp`DELETE FROM public.audit_logs WHERE id = ${audits[0].id}`)
  }))
})
