'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ClipboardCheck } from 'lucide-react'
import { FilterSelect, ListToolbar } from '@/components/patterns/ListToolbar'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { TableCard, TableStateRow } from '@/components/patterns/TableCard'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface GroupQueueTaskItem {
  id: string
  title: string
  status: 'OPEN' | 'IN_PROGRESS' | 'DONE'
  groupName: string
  sourceReportId: string | null
  createdAt: string
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Otwarte',
  IN_PROGRESS: 'W realizacji',
  DONE: 'Wykonane',
}

const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Otwarte' },
  { value: 'IN_PROGRESS', label: 'W realizacji' },
  { value: 'DONE', label: 'Wykonane' },
]

export function GroupTasksQueuePanel({
  tasks,
  sourceBasePath,
}: {
  tasks: GroupQueueTaskItem[]
  sourceBasePath: '/admin/reports/operational' | '/staff/reports/operational'
}) {
  const router = useRouter()
  const [statusFilter, setStatusFilter] = useState('all')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const visibleTasks = statusFilter === 'all' ? tasks : tasks.filter((t) => t.status === statusFilter)

  const updateStatus = (taskId: string, status: 'IN_PROGRESS' | 'DONE') => {
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-group-tasks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ taskId, status }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się zaktualizować zadania.')
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <TableCard
        title="Kolejka zadań grup"
        icon={<ClipboardCheck aria-hidden="true" />}
        toolbar={
          <ListToolbar>
            <FilterSelect
              label="Status"
              name="status"
              value={statusFilter}
              allLabel="Wszystkie"
              options={STATUS_OPTIONS}
              onChange={setStatusFilter}
            />
          </ListToolbar>
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Zadanie</TableHead>
              <TableHead>Grupa</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Akcje</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleTasks.length === 0 && (
              <TableStateRow
                colSpan={4}
                state="empty"
                title={statusFilter === 'all' ? 'Brak zadań w Twoich grupach' : 'Brak zadań o wybranym statusie'}
              />
            )}
            {visibleTasks.map((task) => (
              <TableRow key={task.id}>
                <TableCell className="whitespace-normal">
                  <div className="font-medium text-foreground">{task.title}</div>
                  {task.sourceReportId && (
                    <Link
                      href={`${sourceBasePath}/${task.sourceReportId}`}
                      prefetch={false}
                      className="inline-flex min-h-touch min-w-touch items-center text-sm underline"
                    >
                      Raport źródłowy
                    </Link>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal">{task.groupName}</TableCell>
                <TableCell>
                  <StatusBadge tone={task.status === 'DONE' ? 'brand' : 'neutral'}>
                    {STATUS_LABELS[task.status] ?? task.status}
                  </StatusBadge>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-2">
                    {task.status === 'OPEN' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-touch min-w-touch"
                        disabled={pending}
                        onClick={() => updateStatus(task.id, 'IN_PROGRESS')}
                      >
                        Przejmij
                      </Button>
                    )}
                    {task.status !== 'DONE' && (
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-touch min-w-touch"
                        disabled={pending}
                        onClick={() => updateStatus(task.id, 'DONE')}
                      >
                        Oznacz jako wykonane
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  )
}
