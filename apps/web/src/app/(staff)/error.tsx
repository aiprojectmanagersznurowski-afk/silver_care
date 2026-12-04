'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { errorCodeForLog } from '@/lib/log-safe'

export default function StaffError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[STAFF_PANEL] render_failed', errorCodeForLog(error), error.digest)
  }, [error])

  return (
    <div className="flex h-[50vh] flex-col items-center justify-center space-y-4 text-center">
      <h2 className="text-xl font-semibold text-destructive">Wystąpił błąd panelu personelu</h2>
      <p className="text-sm text-text-secondary max-w-sm">
        Nie udało się załadować danych. Odśwież stronę, a jeśli problem będzie się powtarzał, zgłoś to administracji.
      </p>
      <Button onClick={() => reset()} variant="outline">
        Odśwież
      </Button>
    </div>
  )
}
