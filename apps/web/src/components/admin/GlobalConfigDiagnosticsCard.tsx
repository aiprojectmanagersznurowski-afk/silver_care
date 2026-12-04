'use client'

import { useState, useTransition } from 'react'
import { checkPrivateVpsConnectionAction } from '@/actions/global-config'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { PlatformAiEnvDiagnostics, PrivateVpsHealthStatus } from '@/lib/platform-ai-config'

const ENV_ROWS: ReadonlyArray<{
  key: keyof Pick<
    PlatformAiEnvDiagnostics,
    'voicePrivateSttUrl' | 'voicePrivateRedactUrl' | 'voicePrivateSttToken' | 'mistralApiKey' | 'groqApiKey'
  >
  envName: string
  purpose: string
}> = [
  { key: 'voicePrivateSttUrl', envName: 'VOICE_PRIVATE_STT_URL', purpose: 'Prywatny endpoint STT (faster-whisper)' },
  { key: 'voicePrivateRedactUrl', envName: 'VOICE_PRIVATE_REDACT_URL', purpose: 'Prywatny endpoint redakcji tekstu' },
  { key: 'voicePrivateSttToken', envName: 'VOICE_PRIVATE_STT_TOKEN', purpose: 'Token uwierzytelniający prywatnego VPS' },
  { key: 'mistralApiKey', envName: 'MISTRAL_API_KEY', purpose: 'Klucz chmurowego modelu Mistral w EOG' },
  { key: 'groqApiKey', envName: 'GROQ_API_KEY', purpose: 'Klucz transkrypcji Whisper oraz trybu demo Groq' },
]

export function GlobalConfigDiagnosticsCard({
  diagnostics,
  disabled = false,
}: {
  diagnostics: PlatformAiEnvDiagnostics
  disabled?: boolean
}) {
  const [health, setHealth] = useState<PrivateVpsHealthStatus | null>(null)
  const [pending, startTransition] = useTransition()

  function handleHealthCheck() {
    startTransition(async () => {
      const result = await checkPrivateVpsConnectionAction()
      setHealth(result)
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Diagnostyka środowiska i połączenia z VPS</CardTitle>
        <CardDescription className="text-sm text-muted-foreground">
          Obecność wymaganych zmiennych środowiskowych serwera (bez ujawniania kluczy i tokenów) oraz test dostępności prywatnego VPS w EOG.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <ul className="divide-y divide-border rounded-lg border border-border">
          {ENV_ROWS.map((row) => {
            const configured = diagnostics[row.key]
            return (
              <li key={row.envName} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-foreground">{row.envName}</div>
                  <div className="text-xs text-muted-foreground">{row.purpose}</div>
                </div>
                <StatusBadge tone={configured ? 'brand' : 'neutral'}>
                  {configured ? 'Skonfigurowano' : 'Brak konfiguracji'}
                </StatusBadge>
              </li>
            )
          })}
        </ul>

        <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-foreground">Test połączenia z prywatnym VPS</div>
              <div className="text-xs text-muted-foreground">
                Żądanie diagnostyczne do endpointu /health jest wykonywane wyłącznie po stronie serwera.
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-touch"
              disabled={pending || disabled}
              onClick={handleHealthCheck}
            >
              {pending ? 'Sprawdzanie połączenia…' : 'Sprawdź połączenie z VPS'}
            </Button>
          </div>

          {health && (
            <div
              data-testid="vps-health-result"
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3 py-2 text-sm"
            >
              <StatusBadge tone={health.ok ? 'brand' : 'neutral'}>
                {health.ok ? `Połączono (HTTP ${health.status})` : 'Niedostępny'}
              </StatusBadge>
              <span className="text-xs text-muted-foreground">Opóźnienie: {health.latencyMs} ms</span>
              {health.error && <span className="text-xs text-foreground">{health.error}</span>}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
