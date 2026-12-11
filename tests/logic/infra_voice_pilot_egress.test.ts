import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { POST as transcribe } from '@/app/api/voice/transcribe/route'
import { callLlmCompletion } from '@/lib/llm-client'
import { featureSnapshot } from '../helpers/feature-snapshot.test.fixture'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/rate-limiter', () => ({ checkRateLimit: () => ({ allowed: true }) }))

const messages = [{ role: 'user', content: 'Syntetyczna notatka o spacerze.' }] as const
const groqChat = 'https://api.groq.com/openai/v1/chat/completions'

function mockStaffSession() {
  vi.mocked(createClient).mockResolvedValueOnce({
    rpc: async () => featureSnapshot(),
    auth: {
      getUser: async () => ({ data: { user: { id: 'nurse-fixture', app_metadata: { role: 'nurse', organization_id: 'org-fixture' } } } }),
      getClaims: async () => ({ data: { claims: { sub: 'nurse-fixture', aal: 'aal2' } } }),
    },
  } as unknown as Awaited<ReturnType<typeof createClient>>)
}

describe('Dostawcy głosu w pilotażu z danymi rzeczywistymi', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    fetchSpy.mockReset()
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    vi.stubEnv('GROQ_API_KEY', 'synthetic-groq-key')
    vi.stubEnv('GROQ_LLM_MODEL', undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('blokuje starszą transkrypcję Groq przed odczytem audio @REQ: INFRA-GROQ-TRANSCRIPTION', async () => {
    mockStaffSession()
    const form = new FormData()
    form.set('file', new Blob(['synthetic-audio'], { type: 'audio/webm' }), 'fixture.webm')
    const request = new Request('http://localhost/api/voice/transcribe', { method: 'POST', body: form })

    const response = await transcribe(request)

    expect(response.status).toBe(503)
    expect(request.bodyUsed).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('bez VOICE_DATA_MODE starsza transkrypcja odmawia przed odczytem audio @REQ: SEC-AI-LLM-EGRESS', async () => {
    vi.stubEnv('VOICE_DATA_MODE', undefined)
    // Pełna konfiguracja STT: jedyną przyczyną odmowy może być brak trybu danych.
    vi.stubEnv('VOICE_PRIVATE_STT_URL', 'https://stt.example.test/v1/private/stt')
    vi.stubEnv('VOICE_PRIVATE_TOKEN', 'synthetic-token')
    mockStaffSession()
    const form = new FormData()
    form.set('file', new Blob(['synthetic-audio'], { type: 'audio/webm' }), 'fixture.webm')
    const request = new Request('http://localhost/api/voice/transcribe', { method: 'POST', body: form })

    const response = await transcribe(request)

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: expect.stringContaining('VOICE_DATA_MODE') })
    expect(request.bodyUsed).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('w trybie real model językowy działa w Groq, wyłącznie na adresie z AI_EGRESS @REQ: INFRA-GROQ-TRANSCRIPTION @REQ: SEC-AI-LLM-EGRESS', async () => {
    fetchSpy.mockResolvedValue(Response.json({ choices: [{ message: { content: 'Odpowiedź Groq' } }] }))

    await expect(callLlmCompletion([...messages])).resolves.toEqual({
      text: 'Odpowiedź Groq', model: 'groq/llama-3.3-70b-versatile',
    })
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(groqChat, expect.objectContaining({
      body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages, temperature: 0.1, max_tokens: 600 }),
      redirect: 'error',
    }))
  })
})
