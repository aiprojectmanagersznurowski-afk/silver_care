'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { savePlatformAiConfigAction } from '@/actions/global-config'
import { FeatureFlagsMfa } from '@/components/admin/FeatureFlagsMfa'
import { ListEmpty, ListError, ListLoading } from '@/components/patterns/ListState'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import type { PlatformAiConfigRecord, SttProvider } from '@/lib/platform-ai-config'

const selectClassName =
  'min-h-touch w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50'

interface GlobalConfigFormProps {
  initialConfig: PlatformAiConfigRecord | null
  isImpersonating?: boolean
  mfaSatisfied?: boolean
  needsMfaVerification?: boolean
  loadError?: string | null
}

export function GlobalConfigFormClient({
  initialConfig,
  isImpersonating = false,
  mfaSatisfied = true,
  needsMfaVerification = false,
  loadError,
}: GlobalConfigFormProps) {
  const [sttProvider, setSttProvider] = useState<SttProvider>(initialConfig?.sttProvider ?? 'private_vps')
  const [autoFallbackEnabled, setAutoFallbackEnabled] = useState(initialConfig?.autoFallbackEnabled ?? false)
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavedNotice('')
    setSubmitError('')
    startTransition(async () => {
      const response = await savePlatformAiConfigAction({
        sttProvider,
        autoFallbackEnabled,
      })
      if (!response.success) {
        setSubmitError(response.error || 'Nie udało się zapisać konfiguracji globalnej.')
        return
      }
      setSavedNotice('Zapisano konfigurację globalną transkrypcji STT.')
    })
  }

  return (
    <div className="space-y-6">
      {!mfaSatisfied && !isImpersonating && (
        <FeatureFlagsMfa
          needsVerification={needsMfaVerification}
          description="Potwierdź drugi składnik uwierzytelniania, aby zmienić globalną konfigurację transkrypcji STT."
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
              <CardTitle className="text-base font-semibold">Transkrypcja STT i bezpieczna redakcja</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Wybór dostawcy transkrypcji audio z zachowaniem czasów segmentów oraz automatycznego przełączania awaryjnego. Etap redakcji działa zawsze w trybie bezpiecznego zatrzymania przed LLM.
              </CardDescription>
            </div>
            <StatusBadge tone={autoFallbackEnabled ? 'brand' : 'neutral'}>
              {autoFallbackEnabled ? 'Fallback aktywny' : 'Fallback wyłączony'}
            </StatusBadge>
          </div>
        </CardHeader>
        <CardContent>
          {pending && <ListLoading label="Zapisywanie konfiguracji globalnej…" rows={1} />}
          <form className="space-y-5" onSubmit={handleSubmit}>
            <label className="block max-w-md space-y-1.5 text-sm">
              <span className="font-medium text-foreground">Dostawca transkrypcji (STT)</span>
              <select
                className={selectClassName}
                value={sttProvider}
                disabled={formLocked}
                onChange={(e) => setSttProvider(e.target.value as SttProvider)}
              >
                <option value="private_vps">UpCloud</option>
                <option value="groq">Groq</option>
              </select>
            </label>

            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <div className="flex min-h-touch items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <span id="auto-fallback-label" className="text-sm font-medium text-foreground">
                    Automatyczny fallback do Groq
                  </span>
                  <p className="text-xs text-muted-foreground">
                    Gdy wybrano UpCloud, przełącza na Groq (verbose_json) wyłącznie po błędzie sieci, przekroczeniu czasu lub odpowiedzi HTTP 5xx. Błąd konfiguracji, 4xx oraz błąd redakcji zatrzymują próbę.
                  </p>
                </div>
                <Switch
                  aria-labelledby="auto-fallback-label"
                  checked={autoFallbackEnabled}
                  disabled={formLocked}
                  onCheckedChange={(checked) => setAutoFallbackEnabled(Boolean(checked))}
                />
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
