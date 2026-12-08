import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { featureSnapshot } from '../helpers/feature-snapshot.test.fixture'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

vi.mock('@/lib/rate-limiter', () => ({
  checkRateLimit: vi.fn().mockReturnValue({ allowed: true, retryAfterSeconds: 0 }),
}))

import { createClient } from '@/lib/supabase/server'
import { setPlatformAiConfigTestOverride } from '@/lib/platform-ai-config'
import { POST } from '../../apps/web/src/app/api/voice/transcribe/route'

const residentId = 'c17c419d-f28a-42b9-bd4d-bda951177633'
const draftId = '8748d565-199a-48a5-bdac-991f0d978503'

function residentQuery(found = true) {
  return { select: () => ({ match: () => ({ is: () => ({
    maybeSingle: async () => ({ data: found ? { id: residentId } : null, error: null }),
  }) }) }) }
}

/**
 * @REQ: VOICE-DRAFT-ISOLATION
 * @REQ: VOICE-ZERO-GUESSING
 * @REQ: VOICE-FOLLOWUP
 * @REQ: VOICE-OFFLINE
 *
 * Test kontraktu endpointu /api/voice/transcribe dla 3 kształtów żądania:
 * 1. Z resident_id -> notatka o podopiecznym (tworzy nowy szkic w voice_draft_notes).
 * 2. Bez resident_id -> wiadomość na czacie / import placówki (czysta transkrypcja bez tworzenia rekordu).
 * 3. Z draft_id i client_uuid -> uzupełnienie istniejącego szkicu / deduplikacja offline.
 */

describe('Kontrakt endpointu /api/voice/transcribe (3 kształty żądania)', () => {
  const originalEnvKey = process.env.GROQ_API_KEY
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.GROQ_API_KEY = 'test-groq-api-key'
    setPlatformAiConfigTestOverride({ sttProvider: 'groq', autoFallbackEnabled: false })

    // Mock fetch dla zewnętrznego Groq Whisper STT API (verbose_json z czasami segmentów)
    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json({
        segments: [
          { start: 0.0, end: 2.8, text: 'Senior zjadł pełny obiad i odpoczywał w ogrodzie.' },
        ],
      }),
    )
  })

  afterEach(() => {
    setPlatformAiConfigTestOverride(null)
    process.env.GROQ_API_KEY = originalEnvKey
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it.each([
    ['family', 'aal2'],
    ['nurse', 'aal1'],
  ])('odrzuca rolę %s przy sesji %s przed wysłaniem audio @REQ: SEC-MFA-STAFF', async (role, aal) => {
    vi.mocked(createClient).mockResolvedValueOnce({
      rpc: vi.fn(async (name: string) => name === 'staff_mfa_satisfied'
        ? { data: false, error: null } : featureSnapshot()),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'staff-gate', app_metadata: { role, organization_id: 'org-a' } } } }),
        getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: 'staff-gate', aal } } }),
      },
    } as unknown as Awaited<ReturnType<typeof createClient>>)
    const form = new FormData()
    form.append('file', new Blob(['synthetic'], { type: 'audio/webm' }), 'recording.webm')
    const response = await POST(new Request('http://localhost/api/voice/transcribe', { method: 'POST', body: form }))
    expect(response.status).toBe(403)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('odrzuca podopiecznego spoza zakresu przed przesłaniem nagrania @REQ: ORG-ISOLATION', async () => {
    vi.mocked(createClient).mockResolvedValueOnce({
      rpc: async () => featureSnapshot(),
      auth: {
        getUser: async () => ({ data: { user: { id: 'staff-gate', app_metadata: { role: 'nurse', organization_id: 'org-a' } } } }),
        getClaims: async () => ({ data: { claims: { sub: 'staff-gate', aal: 'aal2' } } }),
      },
      from: (table: string) => table === 'residents' ? residentQuery(false) : {},
    } as unknown as Awaited<ReturnType<typeof createClient>>)
    const form = new FormData()
    form.set('file', new File(['synthetic'], 'recording.webm', { type: 'audio/webm' }))
    form.set('resident_id', residentId)
    const response = await POST(new Request('http://localhost/api/voice/transcribe', { method: 'POST', body: form }))
    expect(response.status).toBe(403)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('Kształt 1: żądanie z resident_id tworzy nowy szkic w voice_draft_notes i zwraca draftId @REQ: VOICE-DRAFT-ISOLATION', async () => {
    const mockInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: { id: 'draft-uuid-new-123' }, error: null }),
      }),
    })

    vi.mocked(createClient).mockResolvedValueOnce({
      rpc: async () => featureSnapshot(),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'nurse-uuid-456', app_metadata: { role: 'nurse', organization_id: 'org-a' } } }, error: null }),
        getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: 'nurse-uuid-456', aal: 'aal2' } }, error: null }),
      },
      from: vi.fn((table: string) => {
        if (table === 'voice_draft_notes') {
          return { insert: mockInsert }
        }
        return residentQuery()
      }),
    } as unknown as Awaited<ReturnType<typeof createClient>>)

    const formData = new FormData()
    formData.append('file', new Blob(['fake-audio-bytes'], { type: 'audio/webm' }), 'recording.webm')
    formData.append('resident_id', residentId)
    formData.append('client_uuid', 'client-offline-uuid-111')

    const req = new Request('http://localhost:3000/api/voice/transcribe', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-jwt-token' },
      body: formData,
    })

    const res = await POST(req)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.draftId).toBe('draft-uuid-new-123')
    expect(json.text).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')
    expect(json.transcript).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')
    expect(json.newChunk).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')

    // Weryfikacja zapisu do bazy z resident_id, nurse_id i client_uuid
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        resident_id: residentId,
        nurse_id: 'nurse-uuid-456',
        transcript: 'Senior zjadł pełny obiad i odpoczywał w ogrodzie.',
        client_uuid: 'client-offline-uuid-111',
      })
    )
  })

  it('Kształt 2: żądanie bez resident_id zwraca czysty transkrypt bez tworzenia rekordu szkicu @REQ: VOICE-ZERO-GUESSING', async () => {
    const mockFrom = vi.fn(() => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }))

    vi.mocked(createClient).mockResolvedValueOnce({
      rpc: async () => featureSnapshot(),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'nurse-uuid-456', app_metadata: { role: 'nurse', organization_id: 'org-a' } } }, error: null }),
        getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: 'nurse-uuid-456', aal: 'aal2' } }, error: null }),
      },
      from: mockFrom,
    } as unknown as Awaited<ReturnType<typeof createClient>>)

    const formData = new FormData()
    formData.append('file', new Blob(['fake-audio-bytes'], { type: 'audio/mp4' }), 'message.mp4')
    formData.append('purpose', 'staff_message')
    // brak resident_id!

    const req = new Request('http://localhost:3000/api/voice/transcribe', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-jwt-token' },
      body: formData,
    })

    const res = await POST(req)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.text).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')
    expect(json.transcript).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')
    expect(json.draftId).toBeUndefined()

    // Czat sprawdza flagę i nie tworzy szkicu.
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('Kształt 3: żądanie z draft_id pobiera stary transkrypt, dopisuje uzupełnienie i aktualizuje szkic @REQ: VOICE-FOLLOWUP @REQ: VOICE-OFFLINE', async () => {
    const existingDraftText = 'Senior zjadł śniadanie o 08:30.'
    const mockUpdate = vi.fn().mockReturnValue({
      match: () => ({ neq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: draftId }, error: null }) }) }) }),
    })
    const mockSelect = vi.fn().mockReturnValue({
      match: () => ({ neq: () => ({ maybeSingle: async () => ({ data: { transcript: existingDraftText }, error: null }) }) }),
    })

    vi.mocked(createClient).mockResolvedValueOnce({
      rpc: async () => featureSnapshot(),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'nurse-uuid-456', app_metadata: { role: 'nurse', organization_id: 'org-a' } } }, error: null }),
        getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: 'nurse-uuid-456', aal: 'aal2' } }, error: null }),
      },
      from: vi.fn((table: string) => {
        if (table === 'voice_draft_notes') {
          return {
            select: mockSelect,
            update: mockUpdate,
          }
        }
        return residentQuery()
      }),
    } as unknown as Awaited<ReturnType<typeof createClient>>)

    const formData = new FormData()
    formData.append('file', new Blob(['fake-audio-bytes'], { type: 'audio/webm' }), 'followup.webm')
    formData.append('resident_id', residentId)
    formData.append('draft_id', draftId)
    formData.append('client_uuid', 'client-offline-uuid-222')

    const req = new Request('http://localhost:3000/api/voice/transcribe', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-jwt-token' },
      body: formData,
    })

    const res = await POST(req)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.draftId).toBe(draftId)
    expect(json.newChunk).toBe('Senior zjadł pełny obiad i odpoczywał w ogrodzie.')
    expect(json.text).toContain('Senior zjadł śniadanie o 08:30.')
    expect(json.text).toContain('[UZUPEŁNIENIE:] Senior zjadł pełny obiad i odpoczywał w ogrodzie.')

    // Weryfikacja aktualizacji istniejącego rekordu
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        transcript: `${existingDraftText}\n\n[UZUPEŁNIENIE:] Senior zjadł pełny obiad i odpoczywał w ogrodzie.`,
        status: 'DRAFT',
        followup_question: null,
      })
    )
  })
})
