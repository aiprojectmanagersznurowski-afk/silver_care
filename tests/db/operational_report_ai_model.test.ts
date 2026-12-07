import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'
import { PROVIDERS } from '../../contracts/integration.contract.mjs'

/**
 * @REQ: SEC-AI-LLM-EGRESS
 *
 * ADR-024 (2026-12-07): raporty operacyjne generuje Groq. record_generated_operational_report
 * przyjmowała wyłącznie dawną listę modeli „-eu”, więc raport z groq/<model> padałby na
 * INVALID_REPORT_AI_MODEL. Lista dozwolonych modeli w bazie odpowiada PROVIDERS.GROQ.allowedModels.LLM.
 */
const database = new URL(process.env.DATABASE_URL!)
if (!['127.0.0.1', 'localhost'].includes(database.hostname) || database.port !== '54322'
  || database.username !== 'postgres' || database.pathname !== '/postgres') {
  throw new Error('Operational report tests require the local Supabase test database')
}
const sql = postgres(database.toString(), { prepare: false })
afterAll(() => sql.end())

const groq = PROVIDERS.find((provider: { id: string }) => provider.id === 'GROQ') as { allowedModels: { LLM: string[] } }

async function allowed(model: string) {
  const [row] = await sql`SELECT private.is_allowed_report_ai_model(${model}) AS ok`
  return row.ok as boolean
}

describe('Model AI raportu operacyjnego (@REQ: SEC-AI-LLM-EGRESS)', () => {
  it('przyjmuje modele Groq z kontraktu @REQ: SEC-AI-LLM-EGRESS', async () => {
    for (const model of groq.allowedModels.LLM) expect(await allowed(`groq/${model}`), model).toBe(true)
  })

  it('odrzuca dawne nazwy „-eu”, modele spoza kontraktu i nazwę bez dostawcy @REQ: SEC-AI-LLM-EGRESS', async () => {
    for (const model of ['mistral-small-eu', 'mistral-large-eu', 'groq/compound-beta', 'groq/openai/gpt-oss-120b',
      'llama-3.3-70b-versatile', 'rule-based-no-data-v1', '']) {
      expect(await allowed(model), model).toBe(false)
    }
  })

  it('record_generated_operational_report korzysta ze wspólnej listy modeli @REQ: SEC-AI-LLM-EGRESS', async () => {
    const [row] = await sql`SELECT pg_get_functiondef('public.record_generated_operational_report(text,text,text,text,text,text,text,text,text)'::regprocedure) AS def`
    expect(row.def).toContain('private.is_allowed_report_ai_model(p_ai_model)')
    expect(row.def).not.toContain('mistral-small-eu')
  })
})
