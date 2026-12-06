'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

export interface ReportProposalItem {
  id: string
  edited_text: string
  target_group_id: string | null
  status: string
}

export interface ReportGroupTaskSummary {
  id: string
  proposal_id: string
  group_id: string
  group_name: string
  status: string
  assignee_label: string | null
}

interface DraftDecision {
  text: string
  groupId: string
  action: 'CREATE' | 'REJECT'
}

const TASK_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Otwarte',
  IN_PROGRESS: 'W realizacji',
  DONE: 'Wykonane',
}

export function OperationalReportActionsSection({
  reportId,
  contentVersion,
  requiresRegeneration,
  canDecide,
  proposals,
  activeGroups,
  tasksByProposal,
}: {
  reportId: string
  contentVersion: number
  requiresRegeneration: boolean
  canDecide: boolean
  proposals: ReportProposalItem[]
  activeGroups: { id: string; name: string }[]
  tasksByProposal: Record<string, ReportGroupTaskSummary>
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [bulkGroupId, setBulkGroupId] = useState(activeGroups[0]?.id ?? '')
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({})
  const [drafts, setDrafts] = useState<Record<string, DraftDecision>>(() =>
    Object.fromEntries(
      proposals
        .filter((p) => p.status === 'PENDING')
        .map((p) => [
          p.id,
          {
            text: p.edited_text,
            groupId: p.target_group_id ?? '',
            action: 'CREATE' as const,
          },
        ]),
    ),
  )

  const pendingProposals = proposals.filter((p) => p.status === 'PENDING')
  const checkedIds = pendingProposals.filter((p) => selectedIds[p.id]).map((p) => p.id)
  const createCount = pendingProposals.filter((p) => drafts[p.id]?.action === 'CREATE').length
  const rejectCount = pendingProposals.filter((p) => drafts[p.id]?.action === 'REJECT').length
  const missingGroupIds = new Set(
    pendingProposals
      .filter((p) => drafts[p.id]?.action === 'CREATE' && !drafts[p.id]?.groupId)
      .map((p) => p.id),
  )

  const updateDraft = (id: string, patch: Partial<DraftDecision>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const applyBulkGroup = () => {
    if (!bulkGroupId || checkedIds.length === 0) return
    setDrafts((prev) => {
      const next = { ...prev }
      for (const id of checkedIds) {
        next[id] = { ...next[id], groupId: bulkGroupId, action: 'CREATE' }
      }
      return next
    })
  }

  const applyBulkReject = () => {
    if (checkedIds.length === 0) return
    setDrafts((prev) => {
      const next = { ...prev }
      for (const id of checkedIds) {
        next[id] = { ...next[id], action: 'REJECT' }
      }
      return next
    })
  }

  const submitDecisions = () => {
    if (missingGroupIds.size > 0) {
      setError('Wybierz aktywną grupę dla każdej pozycji oznaczonej „Do utworzenia”.')
      return
    }
    const decisions = pendingProposals.map((p) => {
      const d = drafts[p.id]
      return d.action === 'REJECT'
        ? { proposalId: p.id, action: 'REJECT' }
        : { proposalId: p.id, action: 'CREATE', text: d.text.trim(), groupId: d.groupId }
    })
    startTransition(async () => {
      setError('')
      const res = await fetch('/api/voice/operational-reports/proposals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reportId, expectedVersion: contentVersion, decisions }),
      }).catch(() => null)
      if (!res?.ok) {
        const body = await res?.json().catch(() => null)
        setError(body?.error ?? 'Nie udało się utworzyć zadań.')
        return
      }
      setSelectedIds({})
      router.refresh()
    })
  }

  if (proposals.length === 0) return null

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-foreground">Działania</h3>

      {requiresRegeneration && (
        <p role="status" className="text-sm text-muted-foreground">
          Raport oczekuje na aktualizację — tworzenie nowych zadań jest zablokowane do czasu regeneracji.
        </p>
      )}

      {canDecide && !requiresRegeneration && checkedIds.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-sm font-medium">Zaznaczono: {checkedIds.length}</span>
          <NativeSelect
            aria-label="Grupa dla zaznaczonych propozycji"
            value={bulkGroupId}
            onChange={(e) => setBulkGroupId(e.target.value)}
            className="w-full sm:w-52"
          >
            <NativeSelectOption value="">Wybierz grupę</NativeSelectOption>
            {activeGroups.map((g) => (
              <NativeSelectOption key={g.id} value={g.id}>{g.name}</NativeSelectOption>
            ))}
          </NativeSelect>
          <Button type="button" variant="outline" className="min-h-touch min-w-touch" onClick={applyBulkGroup} disabled={!bulkGroupId}>
            Przypisz grupę zaznaczonym
          </Button>
          <Button type="button" variant="outline" className="min-h-touch min-w-touch" onClick={applyBulkReject}>
            Odrzuć zaznaczone
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {proposals.map((proposal, index) => {
          if (proposal.status !== 'PENDING') {
            const task = tasksByProposal[proposal.id]
            return (
              <div key={proposal.id} className="space-y-1.5 rounded-lg border border-border p-3">
                <p className="text-sm text-foreground">{proposal.edited_text}</p>
                {proposal.status === 'REJECTED' ? (
                  <StatusBadge tone="neutral">Odrzucona</StatusBadge>
                ) : task ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <StatusBadge tone={task.status === 'DONE' ? 'brand' : 'neutral'}>
                      {TASK_STATUS_LABELS[task.status] ?? task.status}
                    </StatusBadge>
                    <span>Grupa: {task.group_name}</span>
                    {task.assignee_label && <span>Wykonawca: {task.assignee_label}</span>}
                  </div>
                ) : null}
              </div>
            )
          }

          if (!canDecide || requiresRegeneration) {
            return (
              <div key={proposal.id} className="rounded-lg border border-border p-3 text-sm text-foreground">
                {proposal.edited_text}
              </div>
            )
          }

          const draft = drafts[proposal.id]
          const isRejected = draft?.action === 'REJECT'
          const needsGroup = !isRejected && !draft?.groupId

          return (
            <div key={proposal.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-start gap-3">
                <div className="flex min-h-touch items-center">
                  <Checkbox
                    aria-label={`Zaznacz działanie ${index + 1}`}
                    checked={Boolean(selectedIds[proposal.id])}
                    onCheckedChange={(checked) =>
                      setSelectedIds((prev) => ({ ...prev, [proposal.id]: Boolean(checked) }))
                    }
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <Textarea
                    aria-label={`Treść działania ${index + 1}`}
                    value={draft?.text ?? proposal.edited_text}
                    disabled={isRejected || pending}
                    maxLength={500}
                    rows={2}
                    onChange={(e) => updateDraft(proposal.id, { text: e.target.value })}
                  />
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                      <NativeSelect
                        aria-label={`Grupa dla działania ${index + 1}`}
                        value={draft?.groupId ?? ''}
                        disabled={isRejected || pending}
                        onChange={(e) => updateDraft(proposal.id, { groupId: e.target.value })}
                        className="w-full sm:w-56"
                      >
                        <NativeSelectOption value="">Wybierz grupę</NativeSelectOption>
                        {activeGroups.map((g) => (
                          <NativeSelectOption key={g.id} value={g.id}>{g.name}</NativeSelectOption>
                        ))}
                      </NativeSelect>
                      <StatusBadge tone={isRejected ? 'neutral' : 'brand'}>
                        {isRejected ? 'Odrzucona' : 'Do utworzenia'}
                      </StatusBadge>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-touch min-w-touch"
                      disabled={pending}
                      onClick={() => updateDraft(proposal.id, { action: isRejected ? 'CREATE' : 'REJECT' })}
                    >
                      {isRejected ? 'Cofnij odrzucenie' : 'Odrzuć'}
                    </Button>
                  </div>
                  {needsGroup && (
                    <p role="alert" className="text-xs text-destructive">
                      Wybierz aktywną grupę przed zapisem.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {canDecide && !requiresRegeneration && pendingProposals.length > 0 && (
        <Button
          type="button"
          className="min-h-touch min-w-touch"
          disabled={pending || (createCount === 0 && rejectCount === 0)}
          onClick={submitDecisions}
        >
          Utwórz zadania ({createCount})
        </Button>
      )}
    </div>
  )
}
