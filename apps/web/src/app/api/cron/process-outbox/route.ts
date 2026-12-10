import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canNotifyFamilyOfReport } from '@/lib/report-consent'
import { renderReportPublishedEmail, renderReportPublishedSms } from '@/lib/notification-templates'
import { renderCapacityExceededEmail, selectCapacityRecipients, CapacityNotificationId } from '@/lib/capacity-notifications'

export const dynamic = 'force-dynamic'
const digest = (key: string) => createHash('sha256').update(key).digest()

interface OutboxRecord {
  id: string
  organization_id: string
  entity_type: string
  entity_id: string
  payload: {
    message?: string
    notification_id?: CapacityNotificationId
    counts?: 'beds' | 'residents'
    resident_limit?: number
    projected_count?: number
    excess?: number
  }
  status: string
  attempts: number
  max_attempts: number
}

interface FamilyLinkRecord {
  relative_user_id: string
}

/** A4/A5 (ADM-CAPACITY-LIMIT): e-mail do kierowników placówki albo super adminów, bez danych podopiecznych. */
async function deliverCapacityExceeded(
  adminClient: ReturnType<typeof createAdminClient>,
  notification: OutboxRecord,
  mailtrapToken: string | undefined,
  request: Request
) {
  const p = notification.payload
  if (!p.notification_id || !p.counts) throw new Error('Capacity notification without notification_id or counts')

  const { data: usersPage, error: usersErr } = await adminClient.auth.admin.listUsers({ perPage: 1000 })
  if (usersErr) throw new Error(`listUsers failure: ${usersErr.message}`)
  const recipients = selectCapacityRecipients(usersPage.users, { notificationId: p.notification_id, organizationId: notification.organization_id })

  const { data: org } = await adminClient.from('organizations').select('name').eq('id', notification.organization_id).maybeSingle()
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin
  const template = renderCapacityExceededEmail({
    notificationId: p.notification_id,
    residentLimit: Number(p.resident_limit),
    projected: Number(p.projected_count),
    excess: Number(p.excess),
    counts: p.counts,
    portalUrl: `${baseUrl}/login`,
    organizationName: p.notification_id === 'A5' ? org?.name ?? undefined : undefined,
  })

  if (!mailtrapToken || recipients.length === 0) return
  for (const email of recipients) {
    const res = await fetch('https://send.api.mailtrap.io/api/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${mailtrapToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: [{ email }],
        from: { email: 'noreply@silvercare.space', name: 'Silver Care' },
        subject: template.subject,
        text: template.text,
        html: template.html,
      }),
    })
    if (!res.ok) throw new Error(`Mailtrap failure code ${res.status}`)
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const supplied = request.headers.get('authorization') ?? ''
  if (!secret || !timingSafeEqual(digest(supplied), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 })
  }
  try {

    const adminClient = createAdminClient()

    // Atomowe pobieranie i blokowanie zadań przez SKIP LOCKED
    const { data: notifications, error: fetchError } = await adminClient
      .rpc('fetch_pending_outbox_notifications', {
        p_batch_size: 50,
        p_lock_timeout_minutes: 10,
      })

    if (fetchError) {
      throw fetchError
    }

    const records = (notifications as unknown as OutboxRecord[]) || []

    if (records.length === 0) {
      return NextResponse.json({ message: 'No pending notifications' })
    }

    const smsapiToken = process.env.SMSAPI_TOKEN
    const mailtrapToken = process.env.EMAIL_PROVIDER_KEY

    const familyPortalByOrg = new Map<string, boolean>()
    const hasFamilyPortal = async (organizationId: string) => {
      const known = familyPortalByOrg.get(organizationId)
      if (known !== undefined) return known
      const { data, error } = await adminClient.rpc('has_org_feature', {
        p_org_id: organizationId, p_feature_key: 'module_family_portal',
      })
      if (error || data == null) throw new Error('FEATURE_FLAGS_UNAVAILABLE')
      familyPortalByOrg.set(organizationId, data)
      return data
    }

    // Iterujemy po atomowo zarezerwowanych powiadomieniach
    for (const notification of records) {
      let success = true
      let errorMessage: string | null = null

      try {
        if (notification.entity_type === 'report' && await hasFamilyPortal(notification.organization_id)) {
          // Pobierz resident_id z raportu
          const { data: report, error: reportErr } = await adminClient
            .from('daily_reports')
            .select('resident_id')
            .eq('id', notification.entity_id)
            .single()

          if (reportErr || !report?.resident_id) {
            throw new Error(`Report not found or missing resident_id: ${reportErr?.message || ''}`)
          }

          // Znajdź bliskich i opiekunów prawnych
          const { data: familyLinks } = await adminClient
            .from('resident_relative_links')
            .select('relative_user_id')
            .eq('resident_id', report.resident_id)
            .in('role', ['family', 'legal_guardian'])

          const links = (familyLinks as unknown as FamilyLinkRecord[]) || []

          if (links.length > 0 && await canNotifyFamilyOfReport(adminClient, notification.organization_id, report.resident_id)) {
            const host = request.headers.get('host') || 'localhost:3000'
            const protocol = request.headers.get('x-forwarded-proto') || 'http'
            const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || `${protocol}://${host}`

            // Pobierz nazwę placówki, jeśli dostępna
            let orgName: string | undefined
            if (notification.organization_id) {
              const { data: org } = await adminClient
                .from('organizations')
                .select('name')
                .eq('id', notification.organization_id)
                .maybeSingle()
              if (org?.name) {
                orgName = org.name
              }
            }

            const portalUrl = `${baseUrl}/login`
            const emailTemplate = renderReportPublishedEmail({ portalUrl, organizationName: orgName })
            const smsTemplate = renderReportPublishedSms({ portalUrl })

            for (const link of links) {
              const { data: userData } = await adminClient.auth.admin.getUserById(link.relative_user_id)
              const phone = userData?.user?.user_metadata?.phone
              const email = userData?.user?.email

              // Wysyłka SMS
              if (phone && smsapiToken) {
                console.log(`Wysyłanie SMS do: [UKRYTY_NUMER]...`)
                const smsParams = new URLSearchParams()
                smsParams.append('to', phone)
                smsParams.append('from', smsTemplate.sender)
                smsParams.append('message', smsTemplate.text)
                smsParams.append('format', 'json')

                const smsRes = await fetch('https://api.smsapi.pl/sms.do', {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${smsapiToken}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                  },
                  body: smsParams,
                })

                const smsData = await smsRes.json().catch(() => ({}))
                if (!smsRes.ok || smsData.error) {
                  throw new Error(`SMSAPI failure code ${smsRes.status}`)
                }
              }

              // Wysyłka Email (HTML + Plain text fallback)
              if (email && mailtrapToken) {
                console.log(`Wysyłanie E-maila do: [UKRYTY_EMAIL]...`)
                const emailRes = await fetch('https://send.api.mailtrap.io/api/send', {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${mailtrapToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    to: [{ email }],
                    from: { email: 'noreply@silvercare.space', name: 'Silver Care' },
                    subject: emailTemplate.subject,
                    text: emailTemplate.text,
                    html: emailTemplate.html,
                  }),
                })

                if (!emailRes.ok) {
                  throw new Error(`Mailtrap failure code ${emailRes.status}`)
                }
              }
            }
          }
        } else if (notification.entity_type === 'capacity_exceeded') {
          await deliverCapacityExceeded(adminClient, notification, mailtrapToken, request)
        } else if (notification.entity_type === 'report') {
          console.info(`[OUTBOX_SKIPPED_FEATURE_DISABLED] notification_id=${notification.id} org_id=${notification.organization_id}`)
        } else {
          // Nieznany typ nie może być oznaczony jako wysłany bez wysyłki
          throw new Error(`Unsupported outbox entity_type: ${notification.entity_type}`)
        }
      } catch (err: unknown) {
        success = false
        errorMessage = err instanceof Error ? err.message : 'Unknown processing error'
        console.error(`Błąd przetwarzania powiadomienia ${notification.id}:`, errorMessage)
      }

      // Aktualizacja statusu i ewentualne zaplanowanie retry z backoffem
      await adminClient.rpc('handle_outbox_notification_attempt', {
        p_notification_id: notification.id,
        p_success: success,
        p_error_message: errorMessage,
      })
    }

    return NextResponse.json({ success: true, processed: records.length })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    console.error('Błąd procesu outbox:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
