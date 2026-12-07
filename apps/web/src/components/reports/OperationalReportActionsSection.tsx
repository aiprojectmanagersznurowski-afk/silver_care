'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { OperationalReportProposalRow, type ProposalDraftDecision } from './OperationalReportProposalRow'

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
  const [drafts, setDrafts] = useState<Record<string, ProposalDraftDecision>>(() =>
    Object.fromEntries(
      proposals
        .filter((p) => p.status === 'PENDING')
        .map((p) => [
          p.id,
          { text: p.edited_text, groupId: p.target_group_id ?? '', action: 'CREATE' as const },
        ]),
    ),
  )

  const pendingProposals = proposals.filter((p) => p.status === 'PENDING')
  const checkedProposals = pendingProposals.filter((p) => selectedIds[p.id])
  const checkedIds = checkedProposals.map((p) => p.id)
  const allChecked = pendingProposals.length > 0 && checkedProposals.length === pendingProposals.length
  const createCount = checkedProposals.filter((p) => drafts[p.id]?.action === 'CREATE').length
  const rejectCount = checkedProposals.filter((p) => drafts[p.id]?.action === 'REJECT').length
  const missingGroupIds = new Set(
    checkedProposals
      .filter((p) => drafts[p.id]?.action === 'CREATE' && !drafts[p.id]?.groupId)
      .map((p) => p.id),
  )

  const updateDraft = (id: string, patch: Partial<ProposalDraftDecision>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const toggleAll = (checked: boolean) => {
    setSelectedIds(Object.fromEntries(pendingProposals.map((p) => [p.id, checked])))
  }

  const applyBulkGroup = () => {
    if (!bulkGroupId || checkedIds.length === 0) return
    setDrafts((prev) => {
      const next = { ...prev }
      for (const id of checkedIds) next[id] = { ...next[id], groupId: bulkGroupId, action: 'CREATE' }
      return next
    })
  }

  const applyBulkReject = () => {
    if (checkedIds.length === 0) return
    setDrafts((prev) => {
      const next = { ...prev }
      for (const id of checkedIds) next[id] = { ...next[id], action: 'REJECT' }
      return next
    })
  }

  const submitDecisions = () => {
    if (checkedProposals.length === 0) {
      setError('Zaznacz co najmniej jedną propozycję do zapisania.')
      return
    }
    if (missingGroupIds.size > 0) {
      setError('Wybierz aktywną grupę dla każdej zaznaczonej pozycji oznaczonej „Do utworzenia”.')
      return
    }
    const decisions = checkedProposals.map((p) => {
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

  const submitLabel = createCount > 0
    ? `Utwórz zadania (${createCount})`
    : rejectCount > 0
      ? `Zapisz decyzje (odrzucone: ${rejectCount})`
      : 'Utwórz zadania (0)'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Działania</h3>
        {canDecide && !requiresRegeneration && pendingProposals.length > 0 && (
          <div className="flex min-h-touch items-center gap-2">
            <Checkbox
              aria-label="Zaznacz wszystkie działania"
              checked={allChecked}
              onCheckedChange={(checked) => toggleAll(Boolean(checked))}
            />
            <span className="text-sm text-muted-foreground">Zaznacz wszystkie</span>
          </div>
        )}
      </div>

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
        {proposals.map((proposal, index) => (
          <OperationalReportProposalRow
            key={proposal.id}
            proposal={proposal}
            index={index}
            canDecide={canDecide}
            requiresRegeneration={requiresRegeneration}
            pending={pending}
            checked={Boolean(selectedIds[proposal.id])}
            draft={drafts[proposal.id]}
            activeGroups={activeGroups}
            task={tasksByProposal[proposal.id]}
            onCheckedChange={(checked) => setSelectedIds((prev) => ({ ...prev, [proposal.id]: checked }))}
            onDraftChange={(patch) => updateDraft(proposal.id, patch)}
          />
        ))}
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {canDecide && !requiresRegeneration && pendingProposals.length > 0 && (
        <Button
          type="button"
          className="min-h-touch min-w-touch"
          disabled={pending || checkedProposals.length === 0}
          onClick={submitDecisions}
        >
          {submitLabel}
        </Button>
      )}
    </div>
  )
}
