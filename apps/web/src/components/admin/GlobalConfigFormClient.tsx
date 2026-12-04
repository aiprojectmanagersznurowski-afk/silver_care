'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { savePlatformAiConfigAction } from '@/actions/global-config'
import { FeatureFlagsMfa } from '@/components/admin/FeatureFlagsMfa'
import { ListEmpty, ListError, ListLoading } from '@/components/patterns/ListState'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import type {
  LlmFallbackProvider, LlmProvider, PlatformAiConfigRecord,
  PlatformAiEnvDiagnostics, RedactionProvider, SttFallbackProvider, SttProvider,
} from '@/lib/platform-ai-config'

const selectClassName =
  'min-h-touch w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50'

interface GlobalConfigFormProps {
  initialConfig: PlatformAiConfigRecord | null
  diagnostics: PlatformAiEnvDiagnostics
  isImpersonating?: boolean
  mfaSatisfied?: boolean
  needsMfaVerification?: boolean
  loadError?: string | null
}

export function GlobalConfigFormClient({
  initialConfig, diagnostics, isImpersonating = false,
  mfaSatisfied = true, needsMfaVerification = false, loadError,
}: GlobalConfigFormProps) {
  const [sttProvider, setSttProvider] = useState<SttProvider>(initialConfig?.sttProvider ?? 'private_vps')
  const [redactionProvider, setRedactionProvider] = useState<RedactionProvider>(initialConfig?.redactionProvider ?? 'private_vps')
  const [llmProvider, setLlmProvider] = useState<LlmProvider>(initialConfig?.llmProvider ?? 'mistral_eu')
  const [autoFallbackEnabled, setAutoFallbackEnabled] = useState(initialConfig?.autoFallbackEnabled ?? false)
  const [sttFallbackProvider, setSttFallbackProvider] = useState<SttFallbackProvider | ''>(initialConfig?.sttFallbackProvider ?? '')
  const [llmFallbackProvider, setLlmFallbackProvider] = useState<LlmFallbackProvider | ''>(initialConfig?.llmFallbackProvider ?? '')
  const [savedNotice, setSavedNotice] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [pending, startTransition] = useTransition()

  if (loadError) return <ListError title="Nie udało się wczytać konfiguracji globalnej" description={loadError} />
  if (!initialConfig) {
    return (
      <ListEmpty
        title="Brak rekordu konfiguracji globalnej"
        description="W bazie nie znaleziono wiersza startowego platform_ai_config. Zastosuj migrację bazy danych."
      />
    )
  }

  const formLocked = isImpersonating || !mfaSatisfied || pending
  const groqDemoBlockedReason = diagnostics.voiceRealDataPilot
    ? 'Opcja Groq Demo (ADR-015) jest wyłączona, ponieważ aktywny jest tryb pilotażu na danych rzeczywistych (VOICE_REAL_DATA_PILOT=true).'
    : 'Opcja Groq Demo (ADR-015) wymaga jawnego ustawienia zmiennej serwerowej ALLOW_DEMO_GROQ_FALLBACK=true.'

  function handleSttChange(next: SttProvider) {
    setSttProvider(next)
    if (sttFallbackProvider === next) setSttFallbackProvider('')
  }

  function handleLlmChange(next: LlmProvider) {
    setLlmProvider(next)
    if (llmFallbackProvider === next) setLlmFallbackProvider('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavedNotice('')
    setSubmitError('')
    startTransition(async () => {
      const response = await savePlatformAiConfigAction({
        sttProvider,
        redactionProvider,
        llmProvider,
        autoFallbackEnabled,
        sttFallbackProvider: sttFallbackProvider || null,
        llmFallbackProvider: llmFallbackProvider || null,
      })
      if (!response.success) {
        setSubmitError(response.error || 'Nie udało się zapisać konfiguracji globalnej.')
        return
      }
      setSavedNotice('Zapisano konfigurację globalną dostawców AI.')
    })
  }

  return (
    <div className="space-y-6">
      {!mfaSatisfied && !isImpersonating && (
        <FeatureFlagsMfa
          needsVerification={needsMfaVerification}
          description="Potwierdź drugi składnik uwierzytelniania, aby zmienić globalną konfigurację dostawców AI."
        />
      )}

      {isImpersonating && (
        <div role="status" className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground">
          Edycja konfiguracji globalnej jest zablokowana podczas aktywnej sesji impersonacji.
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold">Wybór dostawców AI i polityka zapasowa</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Aktywni dostawcy potoku głosowego i raportowego. Klucze API i tokeny pozostają wyłącznie w zmiennych środowiskowych serwera.
              </CardDescription>
            </div>
            <StatusBadge tone={autoFallbackEnabled ? 'brand' : 'neutral'}>
              {autoFallbackEnabled ? 'Auto-fallback aktywny' : 'Auto-fallback wyłączony'}
            </StatusBadge>
          </div>
        </CardHeader>
        <CardContent>
          {pending && <ListLoading label="Zapisywanie konfiguracji globalnej…" rows={1} />}
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-foreground">Dostawca transkrypcji (STT)</span>
                <select
                  className={selectClassName}
                  value={sttProvider}
                  disabled={formLocked}
                  onChange={(e) => handleSttChange(e.target.value as SttProvider)}
                >
                  <option value="private_vps">VPS UpCloud (private)</option>
                  <option value="groq">Groq (Whisper)</option>
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-foreground">Dostawca redakcji PII i danych medycznych</span>
                <select
                  className={selectClassName}
                  value={redactionProvider}
                  disabled={formLocked}
                  onChange={(e) => setRedactionProvider(e.target.value as RedactionProvider)}
                >
                  <option value="private_vps">VPS UpCloud (Qwen + regex)</option>
                  <option value="deterministic_only">Tylko deterministyczna (lokalna)</option>
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-foreground">Dostawca modelu językowego (LLM)</span>
                <select
                  className={selectClassName}
                  value={llmProvider}
                  disabled={formLocked}
                  onChange={(e) => handleLlmChange(e.target.value as LlmProvider)}
                >
                  <option value="private_vps">VPS UpCloud (Qwen)</option>
                  <option value="mistral_eu">Mistral EU (EOG)</option>
                  <option value="groq_demo" disabled={!diagnostics.groqDemoAllowed}>
                    Groq Demo (ADR-015)
                  </option>
                </select>
              </label>
            </div>

            {!diagnostics.groqDemoAllowed && (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {groqDemoBlockedReason}
              </p>
            )}

            <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
              <div className="flex min-h-touch items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <span id="auto-fallback-label" className="text-sm font-medium text-foreground">
                    Automatyczny fallback przy awarii VPS
                  </span>
                  <p className="text-xs text-muted-foreground">
                    Przełącza wyłącznie przy błędach dostępności (timeout, sieć, HTTP 5xx). Etap redakcji nigdy nie jest pomijany.
                  </p>
                </div>
                <Switch
                  aria-labelledby="auto-fallback-label"
                  checked={autoFallbackEnabled}
                  disabled={formLocked}
                  onCheckedChange={(checked) => setAutoFallbackEnabled(Boolean(checked))}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-foreground">Zapasowy dostawca STT</span>
                  <select
                    className={selectClassName}
                    value={sttFallbackProvider}
                    disabled={formLocked || !autoFallbackEnabled || sttProvider === 'groq'}
                    onChange={(e) => setSttFallbackProvider(e.target.value as SttFallbackProvider | '')}
                  >
                    <option value="">Brak</option>
                    {sttProvider !== 'groq' && <option value="groq">Groq (Whisper)</option>}
                  </select>
                </label>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-foreground">Zapasowy dostawca LLM</span>
                  <select
                    className={selectClassName}
                    value={llmFallbackProvider}
                    disabled={formLocked || !autoFallbackEnabled}
                    onChange={(e) => setLlmFallbackProvider(e.target.value as LlmFallbackProvider | '')}
                  >
                    <option value="">Brak</option>
                    {llmProvider !== 'mistral_eu' && <option value="mistral_eu">Mistral EU (EOG)</option>}
                    {llmProvider !== 'groq_demo' && (
                      <option value="groq_demo" disabled={!diagnostics.groqDemoAllowed}>
                        Groq Demo (ADR-015)
                      </option>
                    )}
                  </select>
                </label>
              </div>
            </div>

            {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
            {savedNotice && <p role="status" className="text-sm font-medium text-foreground">{savedNotice}</p>}

            <div className="flex justify-end">
              <Button type="submit" className="min-h-touch" disabled={formLocked}>Zapisz konfigurację</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
