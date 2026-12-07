'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ListEmpty } from '@/components/patterns/ListState'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { addToRosterAction, removeFromRosterAction, setShiftLeadAction, type RosterActionResult } from '@/actions/shift-roster'
import type { ShiftStaffOption } from '@/lib/shifts/shift-staff'

export interface RosterEntry {
  id: string
  userId: string
  label: string
  role: string
  isLead: boolean
}

interface RosterCellProps {
  shiftDefinitionId: string
  date: string
  code: string
  entries: RosterEntry[]
  staff: ShiftStaffOption[]
}

/** Jedna komórka grafiku: kto pracuje na zmianie w danym dniu, kto jest kierownikiem zmiany. */
export function RosterCell({ shiftDefinitionId, date, code, entries, staff }: RosterCellProps) {
  const router = useRouter()
  const fieldId = useId()
  const [panel, setPanel] = useState('crew')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const assigned = new Set(entries.map((entry) => entry.userId))
  const available = staff.filter(({ id }) => !assigned.has(id))
  const terms = query.toLocaleLowerCase('pl').trim().split(/\s+/)
  const results = available.filter(({ label }) => terms.every((term) => label.toLocaleLowerCase('pl').includes(term)))
  const selectedPeople = staff.filter(({ id }) => selected.has(id))
  const emptyTitle = results.length > 0 ? null
    : staff.length === 0 ? 'Brak personelu do przypisania'
      : available.length === 0 ? 'Wszyscy z zespołu są już przypisani do tej zmiany'
        : 'Brak wyników dla podanego wyszukiwania'
  const feedback = error && <p role="alert" className="text-sm text-destructive">{error}</p>

  const togglePerson = (id: string, checked: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const run = async (action: () => Promise<RosterActionResult>) => {
    setBusy(true)
    setError(null)
    try {
      const res = await action()
      if (res.error) setError(res.error)
      else router.refresh()
    } catch {
      setError('Nie udało się zapisać grafiku. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      const res = await addToRosterAction({ shiftDefinitionId, shiftDate: date, userIds: [...selected] })
      if (res.success) {
        setSelected(new Set())
        setQuery('')
        setPanel('crew')
      }
      return res
    })

  return (
    <Tabs
      data-testid={`roster-cell-${date}-${code}`}
      value={panel}
      onValueChange={(next) => setPanel(String(next))}
      className="min-w-0"
    >
      <TabsList aria-label="Szczegóły zmiany" className="w-full group-data-horizontal/tabs:h-auto">
        <TabsTrigger value="crew" className="min-h-touch min-w-touch" disabled={busy}>Obsada ({entries.length})</TabsTrigger>
        <TabsTrigger value="assign" className="min-h-touch min-w-touch" disabled={busy}>Dodaj osoby</TabsTrigger>
      </TabsList>
      <TabsContent value="crew" className="space-y-2">
        {feedback}
        {entries.length === 0 ? <ListEmpty title="Brak obsady" framed={false} /> : (
          <ul aria-label="Obsada zmiany" className="divide-y divide-border">
            {entries.map((e) => (
              <li key={e.id} data-testid="roster-entry" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words font-medium">{e.label}</span>
                  {e.isLead && <StatusBadge tone="brand">Kierownik zmiany</StatusBadge>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!e.isLead && e.role === 'nurse' && (
                    <Button type="button" variant="outline" size="sm" className="min-h-touch min-w-touch" disabled={busy}
                      aria-label={`Wyznacz ${e.label} jako kierownika zmiany`} onClick={() => run(() => setShiftLeadAction(e.id))}>
                      Wyznacz kierownikiem
                    </Button>
                  )}
                  <Button type="button" variant="ghost" size="sm" className="min-h-touch min-w-touch" disabled={busy}
                    aria-label={`Usuń ${e.label} z grafiku`} onClick={() => run(() => removeFromRosterAction(e.id))}>
                    Usuń
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
      <TabsContent value="assign" className="space-y-3">
        <div className="sticky top-0 z-10 space-y-2 bg-popover pb-2">
          <div className="grid gap-1">
            <Label htmlFor={fieldId}>Szukaj personelu</Label>
            <Input id={fieldId} type="search" className="min-h-touch min-w-touch" placeholder="Imię lub nazwisko"
              value={query} onChange={(event) => setQuery(event.target.value)} disabled={busy} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-sm text-muted-foreground">Wybrano: {selected.size}</p>
            <Button type="button" variant="ghost" className="min-h-touch min-w-touch" disabled={busy || selected.size === 0}
              onClick={() => setSelected(new Set())}>
              Wyczyść wybór
            </Button>
            <Button type="button" className="min-h-touch min-w-touch" disabled={busy || selected.size === 0} onClick={add}>
              Dodaj do grafiku
            </Button>
          </div>
          {feedback}
        </div>
        {selectedPeople.length > 0 && (
          <div className="space-y-1 rounded-lg bg-muted px-3 py-2">
            <p className="text-sm font-medium">Wybrane osoby</p>
            <ul aria-label="Wybrane osoby" className="space-y-1 text-sm">
              {selectedPeople.map(({ id, label }) => <li key={id} className="break-words">{label}</li>)}
            </ul>
          </div>
        )}
        {emptyTitle ? <ListEmpty title={emptyTitle} framed={false} /> : (
          <ul aria-label="Wyniki wyszukiwania" className="divide-y divide-border rounded-lg border border-border">
            {results.map(({ id, label }) => {
              const checkboxId = `${fieldId}-${id}`
              return (
                <li key={id} className="flex items-center gap-2 px-2 py-1">
                  <Checkbox id={checkboxId} className="min-h-touch min-w-touch" aria-label={label} checked={selected.has(id)}
                    disabled={busy} onCheckedChange={(checked) => togglePerson(id, checked)} />
                  <Label htmlFor={checkboxId} className="min-h-touch min-w-touch flex-1 cursor-pointer break-words font-normal">{label}</Label>
                </li>
              )
            })}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  )
}
