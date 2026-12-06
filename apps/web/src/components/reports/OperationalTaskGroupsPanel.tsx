'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface TaskGroupRow {
  id: string
  name: string
  archived_at: string | null
}

export interface StaffMemberOption {
  id: string
  email: string
  role: string
}

export interface TaskGroupMemberRow {
  group_id: string
  user_id: string
}

export function OperationalTaskGroupsPanel({
  groups,
  staff,
  members,
}: {
  groups: TaskGroupRow[]
  staff: StaffMemberOption[]
  members: TaskGroupMemberRow[]
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const [selectedGroupId, setSelectedGroupId] = useState<string>(groups[0]?.id ?? '')

  const memberSet = new Set(members.map((m) => `${m.group_id}:${m.user_id}`))
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null

  const createGroup = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Podaj nazwę grupy.')
      return
    }
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-task-groups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'upsert_group', name: trimmed, archived: false }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się utworzyć grupy.')
        return
      }
      const { group } = (await res.json()) as { group: TaskGroupRow }
      setName('')
      setSelectedGroupId(group.id)
      router.refresh()
    })
  }

  const toggleArchive = (group: TaskGroupRow) => {
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-task-groups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_group',
          groupId: group.id,
          archived: !group.archived_at,
        }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się zaktualizować grupy.')
        return
      }
      router.refresh()
    })
  }

  const toggleMember = (groupId: string, userId: string, nextMember: boolean) => {
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-task-groups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'set_member',
          groupId,
          userId,
          member: nextMember,
        }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się zmienić członkostwa.')
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="grid flex-1 gap-1 sm:max-w-sm">
          <label htmlFor="new-task-group-name" className="text-sm font-medium text-foreground">
            Nowa grupa zadaniowa
          </label>
          <Input
            id="new-task-group-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="np. Kuchnia, Dział techniczny"
            maxLength={80}
            className="h-touch"
          />
        </div>
        <Button type="button" className="min-h-touch min-w-touch" onClick={createGroup} disabled={pending}>
          Dodaj grupę
        </Button>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <TableCard title="Grupy zadaniowe">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nazwa</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Akcje</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.length === 0 && (
              <TableStateRow colSpan={3} state="empty" title="Brak grup zadaniowych" />
            )}
            {groups.map((group) => (
              <TableRow key={group.id}>
                <TableCell className="whitespace-normal font-medium">{group.name}</TableCell>
                <TableCell>
                  <StatusBadge tone={group.archived_at ? 'neutral' : 'brand'}>
                    {group.archived_at ? 'Archiwalna' : 'Aktywna'}
                  </StatusBadge>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={activeGroup?.id === group.id ? 'default' : 'outline'}
                      size="sm"
                      className="min-h-touch min-w-touch"
                      onClick={() => setSelectedGroupId(group.id)}
                    >
                      Członkowie
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-touch min-w-touch"
                      onClick={() => toggleArchive(group)}
                      disabled={pending}
                    >
                      {group.archived_at ? 'Przywróć' : 'Archiwizuj'}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      {activeGroup && (
        <TableCard title={`Członkostwo: ${activeGroup.name}`}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Personel</TableHead>
                <TableHead>W grupie</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.length === 0 && (
                <TableStateRow colSpan={2} state="empty" title="Brak kont personelu w placówce" />
              )}
              {staff.map((person) => {
                const isMember = memberSet.has(`${activeGroup.id}:${person.id}`)
                return (
                  <TableRow key={person.id}>
                    <TableCell className="whitespace-normal">{person.email}</TableCell>
                    <TableCell>
                      <div className="flex min-h-touch items-center gap-2">
                        <Checkbox
                          aria-label={`Członek grupy ${activeGroup.name}: ${person.email}`}
                          checked={isMember}
                          disabled={pending}
                          onCheckedChange={(checked) =>
                            toggleMember(activeGroup.id, person.id, Boolean(checked))
                          }
                        />
                        <span className="text-sm text-muted-foreground">
                          {isMember ? 'Członek' : 'Brak'}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </div>
  )
}
