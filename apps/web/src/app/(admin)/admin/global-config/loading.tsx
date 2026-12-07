import { ListLoading } from '@/components/patterns/ListState'
import { PageHeader } from '@/components/patterns/PageHeader'

export default function GlobalConfigLoading() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Konfiguracja globalna"
        description="Wczytywanie ustawień dostawców AI oraz diagnostyki środowiska…"
      />
      <ListLoading label="Wczytywanie konfiguracji globalnej…" rows={4} />
    </div>
  )
}
