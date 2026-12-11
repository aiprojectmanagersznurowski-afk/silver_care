'use client'

import { StatusBadge } from '@/components/patterns/StatusBadge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import type { ReportGroupTaskSummary, ReportProposalItem } from './OperationalReportActionsSection'

export interface ProposalDraftDecision {
  text: string
  groupId: string
  action: 'CREATE' | 'REJECT'
}

const TASK_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Otwarte',
  IN_PROGRESS: 'W realizacji',
  DONE: 'Wykonane',
}

export function OperationalReportProposalRow({
  proposal,
  index,
  canDecide,
  requiresRegeneration,
  pending,
  checked,
  draft,
  activeGroups,
  task,
  onCheckedChange,
  onDraftChange,
}: {
  proposal: ReportProposalItem
  index: number
  canDecide: boolean
  requiresRegeneration: boolean
  pending: boolean
  checked: boolean
  draft?: ProposalDraftDecision
  activeGroups: { id: string; name: string }[]
  task?: ReportGroupTaskSummary
  onCheckedChange: (checked: boolean) => void
  onDraftChange: (patch: Partial<ProposalDraftDecision>) => void
}) {
  if (proposal.status !== 'PENDING') {
    return (
      <div className="space-y-1.5 rounded-lg border border-border p-3">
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
      <div className="rounded-lg border border-border p-3 text-sm text-foreground">
        {proposal.edited_text}
      </div>
    )
  }

  const isRejected = draft?.action === 'REJECT'
  const needsGroup = !isRejected && !draft?.groupId

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-start gap-3">
        <div className="flex min-h-touch items-center">
          <Checkbox
            aria-label={`Zaznacz działanie ${index + 1}`}
            checked={checked}
            onCheckedChange={(val) => onCheckedChange(Boolean(val))}
          />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Textarea
            aria-label={`Treść działania ${index + 1}`}
            value={draft?.text ?? proposal.edited_text}
            disabled={isRejected || pending}
            maxLength={500}
            rows={2}
            onChange={(e) => onDraftChange({ text: e.target.value })}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <NativeSelect
                aria-label={`Grupa dla działania ${index + 1}`}
                value={draft?.groupId ?? ''}
                disabled={isRejected || pending}
                onChange={(e) => onDraftChange({ groupId: e.target.value })}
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
              onClick={() => onDraftChange({ action: isRejected ? 'CREATE' : 'REJECT' })}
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
}
