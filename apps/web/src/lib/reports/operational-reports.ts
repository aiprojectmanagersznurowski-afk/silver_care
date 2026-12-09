import { redirect } from 'next/navigation'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import { getAppOrganizationId, getAppRole } from '@/lib/auth/app-role'
import { staffMfaSatisfied } from '@/lib/auth/staff-mfa'
import { requireOrgFeature } from '@/lib/feature-flags'
import { getCurrentUser } from '@/lib/supabase/current-user'
import { createClient } from '@/lib/supabase/server'

export type OperationalReportSurface = 'admin' | 'staff'
export type OperationalReportStatusFilter = 'all' | 'DRAFT' | 'APPROVED' | 'NEEDS_UPDATE'

export const OPERATIONAL_REPORTS_PAGE_SIZE = 20

const UUID_REGEX = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function operationalReportsBasePath(surface: OperationalReportSurface) {
  return surface === 'admin' ? '/admin/reports/operational' : '/staff/reports/operational'
}

export function operationalReportsBackTarget(surface: OperationalReportSurface) {
  return surface === 'admin'
    ? { href: '/admin', label: 'Wróć do pulpitu placówki' }
    : { href: '/staff/reports', label: 'Wróć do raportów' }
}

export function operationalReportStatusLabel(status: string, requiresRegeneration: boolean) {
  if (requiresRegeneration) return 'Oczekuje na aktualizację'
  return status === 'APPROVED' ? 'Zatwierdzony' : 'Szkic'
}

export function parseStatusFilter(value?: string): OperationalReportStatusFilter {
  if (value === 'DRAFT' || value === 'APPROVED' || value === 'NEEDS_UPDATE') return value
  return 'all'
}

export function isValidUuid(value: string) {
  return UUID_REGEX.test(value)
}

export type OperationalReportsGateFailure =
  | { ok: false; reason: 'feature_error' | 'feature_disabled' | 'auth_error' }
  | { ok: false; reason: 'mfa_required'; needsVerification: boolean }

export type OperationalReportsAccessResult =
  | { ok: true; supabase: Awaited<ReturnType<typeof createClient>>; orgId: string; role: 'org_admin' | 'nurse' }
  | OperationalReportsGateFailure

export async function requireOperationalReportsAccess(
  surface: OperationalReportSurface,
): Promise<OperationalReportsAccessResult> {
  const user = await getCurrentUser()
  const orgId = getAppOrganizationId(user)
  const role = getAppRole(user)
  if (!orgId || (role !== 'org_admin' && role !== 'nurse')) {
    redirect(surface === 'admin' ? '/admin' : '/staff')
  }

  const feature = await requireOrgFeature(OPERATIONAL_REPORT_ENGINE.moduleKey)
  if (!feature.organizationId) {
    return { ok: false, reason: 'feature_error' }
  }
  if (!feature.allowed) {
    return { ok: false, reason: 'feature_disabled' }
  }

  const supabase = await createClient()
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assuranceError) {
    return { ok: false, reason: 'auth_error' }
  }
  if (!await staffMfaSatisfied(supabase, assurance?.currentLevel)) {
    return { ok: false, reason: 'mfa_required', needsVerification: assurance?.nextLevel === 'aal2' }
  }

  return { ok: true, supabase, orgId, role }
}

function escapeFilterValue(value: string) {
  return value.replace(/[%_\\,()]/g, ' ').trim()
}

export async function fetchOperationalReportsList(params: {
  supabase: Awaited<ReturnType<typeof createClient>>
  orgId: string
  status: OperationalReportStatusFilter
  category: string
  q: string
  page: number
}) {
  const { supabase, orgId, status, category, q, page } = params
  const categoriesResult = await supabase
    .from(OPERATIONAL_REPORT_ENGINE.configResource)
    .select('category_code, category_label')
    .eq('organization_id', orgId)
    .is('archived_at', null)
    .order('category_label')

  let query = supabase
    .from(OPERATIONAL_REPORT_ENGINE.reportResource)
    .select('id, category_code, status, requires_regeneration, period_start, period_end, organization_report_configs(category_label)', { count: 'exact' })
    .eq('organization_id', orgId)

  if (status === 'DRAFT') {
    query = query.eq('status', 'DRAFT').eq('requires_regeneration', false)
  } else if (status === 'APPROVED') {
    query = query.eq('status', 'APPROVED').eq('requires_regeneration', false)
  } else if (status === 'NEEDS_UPDATE') {
    query = query.eq('requires_regeneration', true)
  }

  if (category !== 'all') {
    query = query.eq('category_code', category)
  }

  const sanitizedSearch = escapeFilterValue(q)
  if (sanitizedSearch) {
    const matchingCodes = (categoriesResult.data ?? [])
      .filter((item) => item.category_label.toLowerCase().includes(sanitizedSearch.toLowerCase()))
      .map((item) => item.category_code)
    if (matchingCodes.length > 0) {
      query = query.or(`content->>summary.ilike.%${sanitizedSearch}%,category_code.in.(${matchingCodes.join(',')})`)
    } else {
      query = query.ilike('content->>summary', `%${sanitizedSearch}%`)
    }
  }

  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1
  const from = (safePage - 1) * OPERATIONAL_REPORTS_PAGE_SIZE
  const to = from + OPERATIONAL_REPORTS_PAGE_SIZE - 1

  const reportsResult = await query
    .order('period_end', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to)

  return {
    reports: reportsResult.data ?? [],
    total: reportsResult.count ?? 0,
    error: reportsResult.error ?? categoriesResult.error,
    categories: categoriesResult.data ?? [],
    page: safePage,
  }
}

export async function fetchOperationalReportDetail(params: {
  supabase: Awaited<ReturnType<typeof createClient>>
  orgId: string
  reportId: string
}) {
  const { supabase, orgId, reportId } = params
  if (!isValidUuid(reportId)) {
    return { invalidId: true, report: null, error: null }
  }
  const result = await supabase
    .from(OPERATIONAL_REPORT_ENGINE.reportResource)
    .select('id, status, requires_regeneration, period_start, period_end, content, content_version, organization_report_configs(category_label)')
    .eq('id', reportId)
    .eq('organization_id', orgId)
    .maybeSingle()

  return { invalidId: false, report: result.data, error: result.error }
}
