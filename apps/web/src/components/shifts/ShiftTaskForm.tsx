'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { addShiftTaskAction } from '@/actions/shift-tasks'

export interface TaskResidentOption {
  id: string
  label: string
}

interface ShiftTaskFormProps {
  shiftDefinitionId: string
  shiftDate: string
  residents: TaskResidentOption[]
  assignees?: readonly { id: string; name: string }[]
  /** Podopieczny wybrany z góry (przejście z karty podopiecznego). */
  defaultResidentId?: string
  onSaved?: () => void
  onSavingChange?: (saving: boolean) => void
}

export function ShiftTaskDialog({ context, ...form }: Omit<ShiftTaskFormProps, 'onSaved' | 'onSavingChange'> & { context: string }) {
  const [open, setOpen] = useState(Boolean(form.defaultResidentId))
  const saving = useRef(false)
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving.current) setOpen(next) }}>
      <DialogTrigger render={<Button className="min-h-touch min-w-touch" />}>Dodaj zadanie</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Dodaj zadanie</DialogTitle>
          <DialogDescription>{context}</DialogDescription>
        </DialogHeader>
        <ShiftTaskForm {...form} onSaved={() => setOpen(false)} onSavingChange={(next) => { saving.current = next }} />
      </DialogContent>
    </Dialog>
  )
}

/** Dodawanie zadania ręcznego do zmiany. Bez podopiecznego zadanie dotyczy placówki. */
export function ShiftTaskForm({ shiftDefinitionId, shiftDate, residents, assignees, defaultResidentId = '', onSaved, onSavingChange }: ShiftTaskFormProps) {
  const router = useRouter()
  const inFlight = useRef(false)
  const inDialog = Boolean(onSaved)
  const [title, setTitle] = useState('')
  const [dueTime, setDueTime] = useState('')
  const [residentId, setResidentId] = useState(defaultResidentId)
  const [assignee, setAssignee] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    onSavingChange?.(true)
    setBusy(true)
    setError(null)
    try {
      const result = await addShiftTaskAction({
        shiftDefinitionId, shiftDate, residentId: residentId || null, assigneeUserId: assignee || null, title, dueTime,
      })
      if (result.error) {
        setError(result.error)
        return
      }
      setTitle('')
      setDueTime('')
      setResidentId(defaultResidentId)
      setAssignee('')
      onSaved?.()
      router.refresh()
    } catch {
      setError('Nie udało się dodać zadania.')
    } finally {
      inFlight.current = false
      onSavingChange?.(false)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className={inDialog ? 'grid gap-3' : 'flex flex-wrap items-end gap-3'} aria-label="Nowe zadanie" aria-busy={busy}>
      <label className={`flex flex-1 flex-col gap-1 text-sm font-medium ${inDialog ? 'min-w-0' : 'min-w-60'}`}>
        {inDialog ? 'Co trzeba zrobić?' : 'Treść zadania'}
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300}
          className="min-h-touch" required={inDialog} disabled={busy} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {inDialog ? 'Czego dotyczy?' : 'Podopieczny'}
        <NativeSelect value={residentId} onChange={(e) => setResidentId(e.target.value)} disabled={busy} className="max-w-full">
          <NativeSelectOption value="">{inDialog ? 'Placówka' : 'Zadanie placówki'}</NativeSelectOption>
          {residents.map((r) => (
            <NativeSelectOption key={r.id} value={r.id}>{r.label}</NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {!inDialog && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Godzina
          <Input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className="min-h-touch" disabled={busy} />
        </label>
      )}
      {assignees && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          {inDialog ? 'Kto wykona?' : 'Przypisanie'}
          <NativeSelect value={assignee} onChange={(e) => setAssignee(e.target.value)} disabled={busy} className="max-w-full">
            <NativeSelectOption value="">{inDialog ? 'Każdy na zmianie' : 'Zadanie wspólne'}</NativeSelectOption>
            {assignees.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </label>
      )}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {inDialog && <DialogClose render={<Button type="button" variant="outline" className="min-h-touch min-w-touch" disabled={busy} />}>Anuluj</DialogClose>}
        <Button type="submit" className="min-h-touch min-w-touch" disabled={busy}>
          {busy ? 'Zapisywanie…' : inDialog ? 'Zapisz zadanie' : 'Dodaj zadanie'}
        </Button>
      </div>
    </form>
  )
}
