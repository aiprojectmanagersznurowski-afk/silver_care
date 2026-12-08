import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { SHIFT_TASK_POLICY } from '@silvercare/contracts/src/generated/facility'
import { readVoiceQueueReadiness } from '@/lib/platform-ai-runtime'
import { createAdminClient } from '@/lib/supabase/admin'
import { processNextVoiceAssignmentPart } from '@/lib/voice-assignment-worker'
import { processNextVoiceCapture } from '@/lib/voice-capture-worker'
import { processNextSelectedVoiceOperationalReport, processNextVoiceProjection } from '@/lib/voice-projection-worker'
import { processNextOperationalReport, removeExpiredVoiceStorage } from '@/lib/voice-maintenance-worker'

export const runtime = 'nodejs'
export const maxDuration = 120
const digest = (key: string) => createHash('sha256').update(key).digest()

/** @REQ: NUR-SHIFT-CLOSURE — the existing HTTPS scheduler also prepares due handovers. */
async function refreshDueShiftHandovers() {
  const { data, error } = await createAdminClient().rpc('refresh_due_shift_handovers', {
    p_buffer_minutes: SHIFT_TASK_POLICY.closure.syncBufferMinutes,
  })
  if (error) throw new Error('SHIFT_HANDOVER_REFRESH_FAILED')
  return data > 0 ? 'processed' : 'idle'
}

/** #434: etap bez konfiguracji nie pobiera zadań, więc nie zużywa prób. Ślad bez treści i bez PII. */
async function skipStage(stage: 'TRANSCRIBE' | 'REDACT') {
  console.warn(`[VOICE-QUEUE-CONFIG] stage=${stage} reason=CONFIGURATION_MISSING`)
  return 'skipped' as const
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const supplied = request.headers.get('authorization') ?? ''
  if (!secret || !timingSafeEqual(digest(supplied), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 })
  }
  try {
    const ready = await readVoiceQueueReadiness()
    const [capture, part, projection, selectedWeb, operational, retention, handover] = await Promise.allSettled([
      ready.transcribe ? processNextVoiceCapture() : skipStage('TRANSCRIBE'),
      ready.transcribe ? processNextVoiceAssignmentPart() : skipStage('TRANSCRIBE'),
      ready.redact ? processNextVoiceProjection() : skipStage('REDACT'),
      ready.redact ? processNextSelectedVoiceOperationalReport() : skipStage('REDACT'),
      processNextOperationalReport(),
      removeExpiredVoiceStorage(),
      refreshDueShiftHandovers(),
    ])
    const status = (result: typeof capture) => result.status === 'fulfilled' ? result.value : 'failed'
    const result = {
      capture: status(capture),
      part: status(part),
      projection: status(projection),
      selectedWeb: status(selectedWeb),
      operational: status(operational),
      retention: status(retention),
      handover: status(handover),
    }
    return NextResponse.json(result, { status: Object.values(result).includes('failed') ? 503 : 200 })
  } catch {
    return NextResponse.json({ error: 'VOICE_PROCESSING_UNAVAILABLE' }, { status: 503 })
  }
}
