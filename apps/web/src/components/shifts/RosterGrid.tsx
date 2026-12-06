'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { RosterCell, type RosterEntry } from '@/components/shifts/RosterCell'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDayLabel, formatWeekLabel, shiftWeek, weekDays } from '@/lib/shifts/roster-week'
import { formatShiftRange, trimSeconds } from '@/lib/shifts/shift-definitions'
import type { ShiftStaffOption } from '@/lib/shifts/shift-staff'

export interface RosterShift {
  id: string
  name: string
  code: string
  start_time: string
  end_time: string
}

interface RosterGridProps {
  weekStart: string
  shifts: RosterShift[]
  entriesByCell: Record<string, RosterEntry[]>
  staff: ShiftStaffOption[]
}

const navClass = 'inline-flex min-h-touch min-w-touch items-center justify-center gap-1 rounded-lg border border-input px-3 text-sm hover:bg-muted'

function RosterSummary({ shift, date, entries, staff }: {
  shift: RosterShift
  date: string
  entries: RosterEntry[]
  staff: ShiftStaffOption[]
}) {
  const lead = entries.find((entry) => entry.isLead)
  const hours = formatShiftRange(trimSeconds(shift.start_time), trimSeconds(shift.end_time))

  return (
    <Dialog>
      <DialogTrigger
        data-testid={`roster-summary-${date}-${shift.code}`}
        render={<Button type="button" variant="ghost" className="min-h-touch min-w-touch w-full flex-col items-start justify-center gap-0 overflow-hidden px-1 text-left" />}
      >
        {entries.length ? (
          <>
            <span className="text-xs font-medium">Obsada: {entries.length}</span>
            <span className="block w-full truncate text-xs text-muted-foreground" title={lead ? `Kierownik zmiany: ${lead.label}` : undefined}>
              {lead && <span className="sr-only">Kierownik zmiany: </span>}
              {lead?.label ?? 'Brak kierownika'}
            </span>
          </>
        ) : <span className="text-xs text-muted-foreground">Brak obsady</span>}
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="break-words">{shift.name}</DialogTitle>
          <DialogDescription className="first-letter:uppercase">{formatDayLabel(date)}.{date.slice(0, 4)} · {hours}</DialogDescription>
        </DialogHeader>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <RosterCell shiftDefinitionId={shift.id} date={date} code={shift.code} entries={entries} staff={staff} />
        </div>
        <DialogClose render={<Button type="button" variant="outline" className="min-h-touch justify-self-end" />}>Zamknij</DialogClose>
      </DialogContent>
    </Dialog>
  )
}

/** Grafik tygodnia (NUR-SHIFT-LEAD). Na małym ekranie ta sama tabela pokazuje tylko wybrany dzień. */
export function RosterGrid({ weekStart, shifts, entriesByCell, staff }: RosterGridProps) {
  const days = weekDays(weekStart)
  const [dayIndex, setDayIndex] = useState(0)
  const [person, setPerson] = useState('')
  const dayClass = (index: number) => index === dayIndex ? undefined : 'hidden lg:table-cell'

  return (
    <TableCard
      title="Grafik tygodnia"
      description={<span data-testid="roster-week-label">{formatWeekLabel(weekStart)}</span>}
      actions={
        <nav className="flex flex-wrap gap-2" aria-label="Zmiana tygodnia">
          <Link href={`?week=${shiftWeek(weekStart, -1)}`} className={navClass}>
            <ChevronLeft className="size-4" aria-hidden /><span className="sr-only sm:not-sr-only">Poprzedni tydzień</span>
          </Link>
          <Link href={`?week=${shiftWeek(weekStart, 1)}`} className={navClass}>
            <span className="sr-only sm:not-sr-only">Następny tydzień</span><ChevronRight className="size-4" aria-hidden />
          </Link>
        </nav>
      }
      toolbar={shifts.length > 0 && (
        <div className="flex flex-wrap gap-3">
          <label className="grid w-full max-w-64 gap-1 lg:hidden">
            <span className="text-sm font-medium">Dzień</span>
            <NativeSelect aria-label="Dzień grafiku" className="w-full capitalize" value={days[dayIndex]} onChange={(event) => setDayIndex(days.indexOf(event.target.value))}>
              {days.map((day) => <NativeSelectOption key={day} value={day}>{formatDayLabel(day)}</NativeSelectOption>)}
            </NativeSelect>
          </label>
          <label className="grid w-full max-w-64 gap-1">
            <span className="text-sm font-medium">Osoba</span>
            <NativeSelect className="w-full" value={person} onChange={(event) => setPerson(event.target.value)}>
              <NativeSelectOption value="">Wszystkie osoby</NativeSelectOption>
              {staff.map(({ id, label }) => <NativeSelectOption key={id} value={id}>{label}</NativeSelectOption>)}
            </NativeSelect>
          </label>
        </div>
      )}
    >
      <Table aria-label="Grafik zmian" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-[45%] lg:w-36">Zmiana</TableHead>
            {days.map((day, index) => {
              const label = formatDayLabel(day)
              const [weekday, shortDate] = label.split(' ')
              return (
                <TableHead key={day} scope="col" aria-label={label} className={dayClass(index)}>
                  <span className="block truncate capitalize" title={label}>{weekday}</span>
                  <span className="block text-xs text-muted-foreground">{shortDate}</span>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shifts.map((shift) => (
            <TableRow key={shift.id}>
              <TableHead scope="row" className="whitespace-normal">
                <span className="block break-words">{shift.name}</span>
                <span className="block text-xs font-normal text-muted-foreground">{formatShiftRange(trimSeconds(shift.start_time), trimSeconds(shift.end_time))}</span>
              </TableHead>
              {days.map((date, index) => {
                const entries = entriesByCell[`${shift.id}|${date}`] ?? []
                const matches = !person || entries.some((entry) => entry.userId === person)
                return (
                  <TableCell key={date} className={dayClass(index)}>
                    {matches
                      ? <RosterSummary shift={shift} date={date} entries={entries} staff={staff} />
                      : <span className="text-muted-foreground" aria-label="Brak przypisania wybranej osoby">—</span>}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
          {!shifts.length && <TableStateRow colSpan={8} state="empty" title="Brak aktywnych zmian" description="Dodaj aktywną zmianę w konfiguracji placówki." />}
        </TableBody>
      </Table>
    </TableCard>
  )
}
