import { isOrgFeatureEnabled } from '@/lib/feature-flags'
import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/api-auth'
import { callLlmCompletion } from '@/lib/llm-client'
import { extractJson } from '@/lib/voice-helpers'
import { NO_FAMILY_REPORT_DATA, VOICE_PROMPT_VERSION } from '@silvercare/contracts/src/prompts'
import { AI_DISCLOSURE_LABEL } from '@silvercare/contracts/src/generated/presentation'
import { 
  redactVoiceTranscript, 
  validateVoiceDraftInput, 
  buildClassifierSystemPrompt,
  buildFamilyReportSystemPrompt,
  buildFamilyReportInput,
  sanitizeReportAndVerifySafety,
  MedicationEvent,
} from '@/lib/voice-redactor'
import { saveProcessedVoiceDraft } from '@/lib/voice-process-persistence'
import { omitVoiceTaskCompletion } from '@/lib/voice-shift-task-completion'
import { SHIFT_TASK_VOICE } from '@silvercare/contracts/src/generated/roles'
import { redactTranscriptPrivately } from '@/lib/platform-ai-runtime'

export const runtime = 'nodejs'

// ADR-024: ai_model to model, który faktycznie wygenerował raport; bez raportu — znacznik reguły „brak danych”.
const NO_REPORT_MODEL = 'rule-based-no-data-v1'

export const POST = withAuth(async (req, { supabase, user }) => {
  try {
    const { draftId, editedTranscription } = await req.json()
    if (!draftId) {
      return NextResponse.json({ error: 'Brak draftId' }, { status: 400 })
    }

    // 1. Pobranie i walidacja szkicu (VOICE-ZERO-GUESSING)
    const { data: draft, error: draftError } = await supabase
      .from('voice_draft_notes')
      .select('*')
      .eq('id', draftId)
      .single()

    if (draftError || !draft) {
      return NextResponse.json({ error: 'Nie znaleziono notatki' }, { status: 404 })
    }

    const draftValidation = validateVoiceDraftInput(draft)
    if (!draftValidation.valid) {
      return NextResponse.json({ error: draftValidation.error }, { status: 400 })
    }

    // Ponowienie korzysta z istniejącego raportu i wpisu personelu w granicach RLS.
    if (draft.status === 'PROCESSED') {
      const sourceFilters = [
        `content.cs.${JSON.stringify({ draft_id: draft.id })}`,
        `content.cs.${JSON.stringify({ draft_ids: [draft.id] })}`,
      ]
      const [{ data: existingReport }, { data: existingLog }] = await Promise.all([
        supabase.from('daily_reports').select('content').eq('resident_id', draft.resident_id)
          .or(sourceFilters.join(',')).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('daily_logs').select('data').eq('resident_id', draft.resident_id)
          .eq('nurse_id', user.id).contains('data', { draft_id: draft.id }).maybeSingle(),
      ])

      const content = existingReport?.content as { text?: unknown } | null
      const report = typeof content?.text === 'string' ? content.text : null
      const log = existingLog?.data as {
        medication_event?: MedicationEvent
        medication_alert_requires_confirmation?: boolean
      } | null
      const taskNote = report === null && !existingLog && omitVoiceTaskCompletion(draft.transcript ?? '') === ''

      return NextResponse.json({
        success: true,
        report,
        reportNotice: report === null && existingLog ? 'Notatka dla personelu została już zapisana.' : null,
        taskNote,
        medication_event: log?.medication_event ?? 'none',
        medication_alert_requires_confirmation: log?.medication_alert_requires_confirmation === true,
        idempotent: true,
        message: 'Notatka została już przetworzona (idempotent)',
      })
    }

    const transcription = (typeof editedTranscription === 'string' && editedTranscription.trim() !== '')
      ? editedTranscription.trim()
      : (draft.transcript || '').trim()

    if (!transcription) {
      return NextResponse.json({ error: 'Brak treści transkrypcji do przetworzenia' }, { status: 400 })
    }

    if (typeof editedTranscription === 'string' && editedTranscription.trim() !== '' && editedTranscription !== draft.transcript) {
      await supabase.from('voice_draft_notes').update({ transcript: editedTranscription.trim() }).eq('id', draft.id)
    }

    // 2. Pre-LLM Redaction (ADR-007 & VOICE-MEDICAL-STRIP): Odcięcie PII i parametrów PRZED LLM
    const { cleanedTranscript: redacted, extractedMedical } = redactVoiceTranscript(transcription)
    const remaining = omitVoiceTaskCompletion(redacted)
    const tasksEnabled = remaining !== redacted.trim()
      && await isOrgFeatureEnabled(supabase, user.organizationId, SHIFT_TASK_VOICE.requiredFeatures[1])
    const cleanedTranscript = tasksEnabled ? remaining : redacted
    if (tasksEnabled && !cleanedTranscript && !extractedMedical.length) {
      const { error } = await supabase.from('voice_draft_notes')
        .update({ status: 'PROCESSED', updated_at: new Date().toISOString(), followup_question: null })
        .eq('id', draft.id).eq('nurse_id', user.id).neq('status', 'PROCESSED')
      if (error) return NextResponse.json({ error: 'Nie udało się przetworzyć notatki o zadaniach.' }, { status: 500 })
      return NextResponse.json({ success: true, taskNote: true, report: null })
    }

    let reportInput = ''
    if (cleanedTranscript.trim()) {
      try {
        const privateText = await redactTranscriptPrivately(cleanedTranscript)
        reportInput = redactVoiceTranscript(privateText).cleanedTranscript.trim()
      } catch {
        return NextResponse.json({ error: 'Redakcja nagrania jest chwilowo niedostępna. Szkic został zachowany.' }, { status: 503 })
      }
    }
    const raw1 = reportInput ? (await callLlmCompletion([
      { role: 'system', content: buildClassifierSystemPrompt() },
      { role: 'user', content: reportInput },
    ], 0.1, 800)).text : '{}'
    const classified = extractJson(raw1)

    if (classified._parseError) {
      await supabase.from('voice_draft_notes')
        .update({ status: 'ERROR', followup_question: 'Wystąpił błąd klasyfikacji notatki. Prosimy o ponowne nagranie.' })
        .eq('id', draft.id)

      return NextResponse.json({ 
        success: false, 
        error: 'Nie udało się przetworzyć struktury notatki (błąd techniczny klasyfikatora AI). Ze względów bezpieczeństwa (ADR-007) dane nie zostały przekazane do generatora raportu. Spróbuj zatwierdzić ponownie lub doprecyzuj treść w polu tekstowym.' 
      }, { status: 422 })
    }

    if (
      classified.followup_question &&
      typeof classified.followup_question === 'string' &&
      classified.followup_question.trim() !== '' &&
      classified.followup_question.trim().toLowerCase() !== 'null'
    ) {
      const q = classified.followup_question.trim()
      await supabase.from('voice_draft_notes')
        .update({ status: 'NEEDS_FOLLOWUP', followup_question: q })
        .eq('id', draft.id)

      return NextResponse.json({ success: true, needsFollowup: true, question: q })
    }

    // Struktura medication_event i alerty dla personelu
    const rawMedEvent = classified.medication_event
    const medEvent: MedicationEvent = (rawMedEvent === 'taken' || rawMedEvent === 'refused' || rawMedEvent === 'missed')
      ? rawMedEvent
      : 'none'
    const requiresMedConfirmation = medEvent === 'refused' || medEvent === 'missed'

    // Połączenie parametrów medycznych z deterministycznego filtra do strumienia personelu
    if (extractedMedical.length > 0) {
      const allMed = [...extractedMedical, ...(classified.medical ? [classified.medical] : [])]
      classified.medical = allMed.join('; ')
    }

    const logPayload = {
      ...(classified as unknown as Record<string, unknown>),
      draft_id: draft.id,
      medication_event: medEvent,
      medication_alert_requires_confirmation: requiresMedConfirmation,
    }

    // 3. GENERATE (Krok 2: Raport dla Bliskich) — ETAP REDACT: classified.medical ZOSTANIE POMINIĘTY
    const reportFacts = buildFamilyReportInput(classified)
    const generated = reportFacts
      ? await callLlmCompletion([
        { role: 'system', content: buildFamilyReportSystemPrompt() },
        { role: 'user', content: reportFacts },
      ], 0.4, 600)
      : null
    const raw2 = generated?.text ?? NO_FAMILY_REPORT_DATA

    // Weryfikacja bezpieczeństwa (MDR-NO-INTERPRETATION, AI Act) — dane o lekach należą do strumienia MEDICAL (wyłącznie daily_logs)
    const { reportText: finalText, requiresStaffReview } = sanitizeReportAndVerifySafety(raw2)

    const reportBody = finalText.replaceAll(AI_DISCLOSURE_LABEL, '').trim()
    const hasFamilyReport = Boolean(reportFacts && reportBody && reportBody !== NO_FAMILY_REPORT_DATA)
    const reportContent = {
      text: hasFamilyReport ? finalText : '',
      draft_id: draft.id,
      requires_staff_review: requiresStaffReview,
    }

    // 4. ATOMIC PERSISTENCE (RPC PostgreSQL + rollback kompensacyjny)
    const persistRes = await saveProcessedVoiceDraft(supabase, {
      draftId: draft.id,
      residentId: draft.resident_id,
      nurseId: user.id,
      dailyLogData: logPayload,
      reportContent,
      aiModel: hasFamilyReport && generated ? generated.model : NO_REPORT_MODEL,
      aiPromptVersion: VOICE_PROMPT_VERSION,
      aiGeneratedAt: new Date().toISOString(),
    })

    if (!persistRes.success) {
      return NextResponse.json({ error: persistRes.error || 'Błąd zapisu raportu' }, { status: 500 })
    }

    const reportNotice = !hasFamilyReport
      ? NO_FAMILY_REPORT_DATA
      : persistRes.reportContent === null && !persistRes.reportId
        ? 'Zapisano notatkę dla personelu. Raport dobowy był już edytowany lub opublikowany.'
        : null

    return NextResponse.json({
      success: true,
      report: reportNotice ? null : finalText,
      reportNotice,
      requires_staff_review: !reportNotice && requiresStaffReview,
      medication_event: medEvent,
      medication_alert_requires_confirmation: requiresMedConfirmation,
    })
  } catch {
    return NextResponse.json({ error: 'Nie udało się przetworzyć notatki głosowej.' }, { status: 500 })
  }
}, { roles: ['nurse'], requireOrganization: true, blockImpersonation: true, requiredFeature: 'module_voice_and_reports' })
