import { requireOrgFeature } from '@/lib/feature-flags'
import { FeatureDisabledState } from '@/components/patterns/FeatureDisabledState'
import { redirect } from 'next/navigation'
import { Settings2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/current-user'
import { getAppRole } from '@/lib/auth/app-role'
import { PageHeader } from '@/components/patterns/PageHeader'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AddShiftDialog } from '@/components/shifts/AddShiftDialog'
import { ShiftActiveToggle } from '@/components/shifts/ShiftActiveToggle'
import { RosterGrid } from '@/components/shifts/RosterGrid'
import type { RosterEntry } from '@/components/shifts/RosterCell'
import { normalizeWeekParam, weekDays } from '@/lib/shifts/roster-week'
import { listShiftStaff } from '@/lib/shifts/shift-staff'
import { formatShiftRange, shiftCountMessage, trimSeconds } from '@/lib/shifts/shift-definitions'

export const dynamic = 'force-dynamic'

/**
 * Zmiany i grafik kierownika placówki (NUR-SHIFT-CONFIG, SC-NUR-12/AC1). Konfiguracja tylko dla kierownika placówki;
 * kontrakt nie daje tego zasobu administratorowi platformy ani bliskim.
 */
export default async function ShiftsPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  if (!(await requireOrgFeature('module_shift_tasks')).allowed) return <FeatureDisabledState />

  const user = await getCurrentUser()
  if (!user || getAppRole(user) !== 'org_admin') redirect('/')

  const supabase = await createClient()
  const { data } = await supabase
    .from('shift_definitions')
    .select('id, name, code, start_time, end_time, is_active, order_index')
    .order('order_index', { ascending: true })

  const definitions = data ?? []
  const activeCount = definitions.filter((d) => d.is_active).length

  const weekStart = normalizeWeekParam((await searchParams).week)
  const days = weekDays(weekStart)
  const orgId = user.app_metadata?.organization_id as string
  const [staff, rosterRes] = await Promise.all([
    listShiftStaff(orgId),
    supabase
      .from('shift_roster')
      .select('id, shift_definition_id, shift_date, user_id, is_shift_lead')
      .gte('shift_date', days[0])
      .lte('shift_date', days[6]),
  ])
  const entriesByCell: Record<string, RosterEntry[]> = {}
  for (const r of rosterRes.data ?? []) {
    const person = staff.find((s) => s.id === r.user_id)
    const key = `${r.shift_definition_id}|${r.shift_date}`
    ;(entriesByCell[key] ??= []).push({ id: r.id, userId: r.user_id, label: person?.label ?? 'Osoba spoza listy', role: person?.role ?? '', isLead: r.is_shift_lead })
  }
  const activeShifts = definitions.filter((d) => d.is_active)

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title="Zmiany i grafik"
        description="Ułóż grafik tygodnia i skonfiguruj zmiany placówki."
        actions={
          <Dialog>
            <DialogTrigger render={<Button variant="outline" className="min-h-touch min-w-touch" />}>
              <Settings2 aria-hidden />
              Konfiguracja zmian
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl [&>[data-slot=dialog-close]]:min-h-touch [&>[data-slot=dialog-close]]:min-w-touch">
              <DialogHeader className="pr-10">
                <DialogTitle>Konfiguracja zmian</DialogTitle>
                <DialogDescription>Ustaw godziny i aktywność zmian w placówce.</DialogDescription>
              </DialogHeader>
              <TableCard
                title="Zmiany placówki"
                actions={<AddShiftDialog />}
                description={<span data-testid="shift-count-hint">{shiftCountMessage(activeCount)}</span>}
              >
                <Table aria-label="Zmiany placówki" className="table-fixed">
                  <TableHeader className="text-muted-foreground">
                    <TableRow>
                      <TableHead scope="col">Zmiana</TableHead>
                      <TableHead scope="col" className="hidden sm:table-cell sm:w-28">Status</TableHead>
                      <TableHead scope="col" className="w-28 text-right">Akcje</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {definitions.map((d) => (
                      <TableRow key={d.id} data-testid="shift-definition-row">
                        <TableCell className="whitespace-normal">
                          <div className="break-words font-medium">{d.name}</div>
                          <div className="text-xs text-muted-foreground">{formatShiftRange(trimSeconds(d.start_time), trimSeconds(d.end_time))}</div>
                          <div className="mt-1 sm:hidden"><StatusBadge tone={d.is_active ? 'brand' : 'neutral'}>{d.is_active ? 'Aktywna' : 'Nieaktywna'}</StatusBadge></div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <StatusBadge tone={d.is_active ? 'brand' : 'neutral'}>{d.is_active ? 'Aktywna' : 'Nieaktywna'}</StatusBadge>
                        </TableCell>
                        <TableCell className="text-right">
                          <ShiftActiveToggle definitionId={d.id} isActive={d.is_active} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {definitions.length === 0 && (
                      <TableStateRow colSpan={3} state="empty" title="Brak zdefiniowanych zmian" />
                    )}
                  </TableBody>
                </Table>
              </TableCard>
            </DialogContent>
          </Dialog>
        }
      />
      {activeShifts.length > 0 ? (
        <RosterGrid weekStart={weekStart} shifts={activeShifts} entriesByCell={entriesByCell} staff={staff} />
      ) : (
        <TableCard title="Grafik tygodnia">
          <Table aria-label="Grafik zmian">
            <TableBody>
              <TableStateRow
                colSpan={1}
                state="empty"
                title="Brak aktywnych zmian"
                description="Dodaj zmianę, aby zacząć układać grafik."
                action={<AddShiftDialog triggerLabel="Dodaj pierwszą zmianę" />}
              />
            </TableBody>
          </Table>
        </TableCard>
      )}
    </div>
  )
}
