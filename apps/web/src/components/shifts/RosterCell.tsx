'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const assigned = new Set(entries.map((entry) => entry.userId))
  const terms = query.toLocaleLowerCase('pl').trim().split(/\s+/)
  const available = staff.filter(({ id, label }) =>
    !assigned.has(id) && terms.every((term) => label.toLocaleLowerCase('pl').includes(term)),
  )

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
      }
      return res
    })

  return (
    <div data-testid={`roster-cell-${date}-${code}`} className="space-y-2">
      <ul aria-label="Obsada zmiany" className="max-h-52 space-y-1 overflow-y-auto">
        {entries.length === 0 && <li className="text-sm text-muted-foreground">Brak obsady</li>}
        {entries.map((e) => (
          <li key={e.id} data-testid="roster-entry" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 break-words font-medium text-foreground">{e.label}</span>
            {e.isLead && <StatusBadge tone="brand">Kierownik zmiany</StatusBadge>}
            {!e.isLead && e.role === 'nurse' && (
              <Button type="button" variant="outline" size="sm" className="min-h-touch" disabled={busy}
                aria-label={`Wyznacz ${e.label} jako kierownika zmiany`} onClick={() => run(() => setShiftLeadAction(e.id))}>
                Wyznacz kierownikiem
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" className="min-h-touch" disabled={busy}
              aria-label={`Usuń ${e.label} z grafiku`} onClick={() => run(() => removeFromRosterAction(e.id))}>
              Usuń
            </Button>
          </li>
        ))}
      </ul>
      <fieldset disabled={busy} className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-medium">Dodaj osoby</legend>
        <Input type="search" aria-label="Szukaj personelu" placeholder="Imię lub nazwisko" value={query} onChange={(event) => setQuery(event.target.value)} />
        {available.length ? (
          <ul className="max-h-40 overflow-y-auto rounded-lg border border-input">
            {available.map(({ id, label }) => (
              <li key={id}>
                <label className="flex min-h-touch cursor-pointer items-center gap-2 px-2 text-sm hover:bg-muted">
                  <input type="checkbox" className="shrink-0 accent-primary" checked={selected.has(id)} onChange={(event) => togglePerson(id, event.target.checked)} />
                  <span className="min-w-0 break-words">{label}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">Brak dostępnych osób.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="text-sm text-muted-foreground">Wybrano: {selected.size}</span>
          <Button type="button" variant="outline" className="min-h-touch" disabled={busy || selected.size === 0} onClick={add}>
            Dodaj do grafiku
          </Button>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
