'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { RosterCell, type RosterEntry } from '@/components/shifts/RosterCell'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDayLabel, formatWeekLabel, shiftWeek, todayWarsaw, weekDays } from '@/lib/shifts/roster-week'
import { formatShiftRange, trimSeconds } from '@/lib/shifts/shift-definitions'
import { cn } from '@/lib/utils'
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

const navClass = buttonVariants({ variant: 'outline', className: 'min-h-touch min-w-touch' })

function RosterSummary({ shift, date, entries, staff, match }: {
  shift: RosterShift
  date: string
  entries: RosterEntry[]
  staff: ShiftStaffOption[]
  match?: RosterEntry
}) {
  const lead = entries.find((entry) => entry.isLead)
  const hours = formatShiftRange(trimSeconds(shift.start_time), trimSeconds(shift.end_time))

  return (
    <Dialog>
      <DialogTrigger
        data-testid={`roster-summary-${date}-${shift.code}`}
        data-highlight={match ? 'true' : undefined}
        render={
          <Button type="button" variant="ghost" className={cn(
            'h-16 min-h-touch min-w-touch w-full flex-col items-start justify-center gap-0 px-1 text-left whitespace-normal',
            match && 'border-primary/50 bg-primary/10 hover:bg-primary/15',
          )} />
        }
      >
        {entries.length ? (
          <>
            <span className="block w-full text-xs font-medium">Obsada: {entries.length}</span>
            {match ? (
              <span className="block w-full text-xs font-medium text-primary">{match.isLead ? 'Kierownik' : 'Pracuje'}</span>
            ) : lead ? (
              <span className="block w-full truncate text-xs text-muted-foreground" title={`Kierownik zmiany: ${lead.label}`}>
                <span className="sr-only">Kierownik zmiany: </span>{lead.label}
              </span>
            ) : <span className="block w-full text-xs text-muted-foreground">Brak kierownika</span>}
          </>
        ) : <span className="block w-full text-xs text-muted-foreground">Brak obsady</span>}
      </DialogTrigger>
      <DialogContent className="[&>[data-slot=dialog-close]]:min-h-touch [&>[data-slot=dialog-close]]:min-w-touch">
        <DialogHeader className="pr-10">
          <DialogTitle className="break-words">{shift.name}</DialogTitle>
          <DialogDescription className="first-letter:uppercase">{formatDayLabel(date)}.{date.slice(0, 4)} · {hours}</DialogDescription>
        </DialogHeader>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <RosterCell shiftDefinitionId={shift.id} date={date} code={shift.code} entries={entries} staff={staff} />
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Grafik tygodnia (NUR-SHIFT-LEAD). Na małym ekranie ta sama tabela pokazuje tylko wybrany dzień. */
export function RosterGrid({ weekStart, shifts, entriesByCell, staff }: RosterGridProps) {
  const days = weekDays(weekStart)
  const currentDay = todayWarsaw()
  const [selectedDay, setSelectedDay] = useState('')
  const [person, setPerson] = useState('')
  const dayToShow = days.find((day) => day === selectedDay) ?? days.find((day) => day === currentDay) ?? days[0]
  const dayClass = (day: string) => day === dayToShow ? undefined : 'hidden md:table-cell'
  const matches = person ? shifts.reduce((count, shift) => count + days.filter((date) =>
    entriesByCell[`${shift.id}|${date}`]?.some((entry) => entry.userId === person),
  ).length, 0) : 0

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
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <div className="grid w-full max-w-64 gap-1 md:hidden">
              <Label htmlFor="roster-day">Dzień grafiku</Label>
              <NativeSelect id="roster-day" className="w-full min-w-touch capitalize" value={dayToShow} onChange={(event) => setSelectedDay(event.target.value)}>
                {days.map((day) => <NativeSelectOption key={day} value={day}>{formatDayLabel(day)}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="grid w-full max-w-64 gap-1">
              <Label htmlFor="roster-person">Osoba</Label>
              <NativeSelect id="roster-person" className="w-full min-w-touch" value={person} onChange={(event) => setPerson(event.target.value)}>
                <NativeSelectOption value="">Wszystkie osoby</NativeSelectOption>
                {staff.map(({ id, label }) => <NativeSelectOption key={id} value={id}>{label}</NativeSelectOption>)}
              </NativeSelect>
            </div>
          </div>
          {person && (
            <p role="status" className="text-sm text-muted-foreground">
              {matches ? `Wyróżnione zmiany w tym tygodniu: ${matches}.` : 'Wybrana osoba nie ma zmian w tym tygodniu.'}
            </p>
          )}
        </div>
      )}
    >
      <Table aria-label="Grafik zmian" className="table-fixed md:min-w-[44rem]">
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="sticky left-0 z-10 w-[45%] bg-card md:w-28">Zmiana</TableHead>
            {days.map((day) => {
              const label = formatDayLabel(day)
              const [weekday, shortDate] = label.split(' ')
              return (
                <TableHead key={day} scope="col" aria-label={label} className={dayClass(day)}>
                  <span className="block capitalize md:hidden xl:block">{weekday}</span>
                  <span className="hidden capitalize md:block xl:hidden" aria-hidden>{weekday.slice(0, 3)}.</span>
                  <span className="block text-xs text-muted-foreground">{shortDate}</span>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shifts.map((shift) => (
            <TableRow key={shift.id}>
              <TableHead scope="row" className="sticky left-0 z-10 bg-card whitespace-normal">
                <span className="block break-words">{shift.name}</span>
                <span className="block text-xs font-normal text-muted-foreground">{formatShiftRange(trimSeconds(shift.start_time), trimSeconds(shift.end_time))}</span>
              </TableHead>
              {days.map((date) => {
                const entries = entriesByCell[`${shift.id}|${date}`] ?? []
                const match = person ? entries.find((entry) => entry.userId === person) : undefined
                return (
                  <TableCell key={date} className={dayClass(date)}>
                    <RosterSummary shift={shift} date={date} entries={entries} staff={staff} match={match} />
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
