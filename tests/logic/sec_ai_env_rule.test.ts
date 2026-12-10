import { describe, expect, it } from 'vitest'
import { AI_ENV } from '../../contracts/integration.contract.mjs'
import { checkWrite, kkConfig } from '../../tools/guard-core.mjs'

/**
 * @REQ: SEC-AI-LLM-EGRESS
 *
 * ADR-024 (2026-12-07): konfiguracja AI to sześć zmiennych z AI_ENV.vars. Nazwy z AI_ENV.retired
 * (Mistral, tryb demo Groq, osobne tokeny VPS, REPORT_LLM_MODEL) nie mogą wrócić do kodu aplikacji —
 * REPORT_LLM_MODEL zapisywał w raporcie nazwę modelu, który go nie wygenerował.
 */
const FILE = 'apps/web/src/lib/example.ts'
const RULE = 'ai-env-allowlist'

const blocked = (code: string, file = FILE) => {
  const res = checkWrite(file, code)
  return res.blocked && res.rule === RULE
}

describe('Reguła ai-env-allowlist (@REQ: SEC-AI-LLM-EGRESS)', () => {
  it('reguła istnieje i jest blokująca @REQ: SEC-AI-LLM-EGRESS', () => {
    const rule = kkConfig.forbiddenPatterns.find((p: { id: string }) => p.id === RULE)
    expect(rule).toBeDefined()
    expect(rule.severity).not.toBe('warn')
  })

  it('blokuje każdą wycofaną zmienną z AI_ENV.retired w kodzie aplikacji @REQ: SEC-AI-LLM-EGRESS', () => {
    for (const name of AI_ENV.retired) {
      expect(blocked(`const value = process.env.${name}`), name).toBe(true)
      expect(blocked(`const value = process.env['${name}']`), name).toBe(true)
    }
  })

  it('blokuje dawny zapis modelu raportu z #429 @REQ: SEC-AI-LLM-EGRESS', () => {
    expect(blocked("const REPORT_LLM_MODEL = process.env.REPORT_LLM_MODEL || process.env.EU_LLM_MODEL || 'mistralai/mistral-small'")).toBe(true)
  })

  it('przepuszcza zmienne z AI_ENV.vars @REQ: SEC-AI-LLM-EGRESS', () => {
    for (const { name } of AI_ENV.vars) {
      expect(blocked(`const value = process.env.${name}`), name).toBe(false)
    }
  })

  it('nie dotyczy testów ani dokumentacji @REQ: SEC-AI-LLM-EGRESS', () => {
    expect(blocked('vi.stubEnv("EU_LLM_API_KEY", undefined)', 'tests/logic/example.test.ts')).toBe(false)
    expect(blocked('EU_LLM_API_KEY', 'docs/architecture/example.md')).toBe(false)
  })
})
