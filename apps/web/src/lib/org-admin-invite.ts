import { createAdminClient } from '@/lib/supabase/admin'
import { renderAdminInviteEmail } from '@/lib/notification-templates'

// Rozpoznane nazwy błędów (Supabase Auth, fetch) i kody (Supabase Auth ErrorCode dla zaproszeń, sieć Node/undici).
const KNOWN_ERROR_NAMES = new Set([
  'Error', 'TypeError', 'AbortError', 'TimeoutError',
  'AuthApiError', 'AuthRetryableFetchError', 'AuthUnknownError', 'AuthWeakPasswordError',
  'AuthInvalidCredentialsError', 'AuthSessionMissingError',
])
const KNOWN_ERROR_CODES = new Set([
  'unexpected_failure', 'validation_failed', 'bad_json', 'bad_jwt', 'not_admin', 'no_authorization', 'conflict',
  'email_exists', 'user_already_exists', 'user_not_found', 'user_banned', 'signup_disabled', 'email_provider_disabled',
  'email_address_invalid', 'email_address_not_authorized', 'over_request_rate_limit', 'over_email_send_rate_limit',
  'request_timeout', 'hook_timeout', 'hook_timeout_after_retry',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ABORT_ERR', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET',
])

/**
 * SEC-NO-PII-LOGS: do logu trafia wyłącznie rozpoznana nazwa, rozpoznany kod i liczbowy status HTTP błędu.
 * `message`, treść odpowiedzi dostawcy i dowolny tekst w polach metadanych mogą zawierać adres odbiorcy,
 * link albo token zaproszenia, więc każde pole spoza listy zamienia się w `unknown`.
 */
export function errorCodeForLog(err: unknown): string {
  if (!err || typeof err !== 'object') return 'unknown'
  const { name, code, status } = err as { name?: unknown; code?: unknown; status?: unknown }
  const parts: string[] = []
  if (name !== undefined) parts.push(typeof name === 'string' && KNOWN_ERROR_NAMES.has(name) ? name : 'unknown')
  if (code !== undefined) parts.push(typeof code === 'string' && KNOWN_ERROR_CODES.has(code) ? code : 'unknown')
  if (status !== undefined) {
    parts.push(typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? String(status) : 'unknown')
  }
  return [...new Set(parts)].join(' ') || 'unknown'
}

export async function sendAdminInviteEmail(
  adminEmail: string,
  orgName: string
): Promise<{ inviteUrl: string | null; emailSent: boolean; error?: string }> {
  try {
    const adminClient = createAdminClient()
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://silvercare.space'

    let { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
      type: 'invite',
      email: adminEmail,
      options: {
        redirectTo: `${siteUrl}/login`
      }
    })

    if (linkErr) {
      const fallback = await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: adminEmail,
        options: {
          redirectTo: `${siteUrl}/login`
        }
      })

      if (!fallback.error && fallback.data?.properties?.action_link) {
        linkData = fallback.data
        linkErr = null
      } else {
        const recoveryFallback = await adminClient.auth.admin.generateLink({
          type: 'recovery',
          email: adminEmail,
          options: {
            redirectTo: `${siteUrl}/login`
          }
        })
        if (!recoveryFallback.error && recoveryFallback.data?.properties?.action_link) {
          linkData = recoveryFallback.data
          linkErr = null
        }
      }
    }

    if (linkErr || !linkData?.properties?.action_link) {
      console.error('[ADMIN_INVITE] link_generation_failed', errorCodeForLog(linkErr))
      return { inviteUrl: null, emailSent: false, error: linkErr?.message || 'Nie udało się wygenerować linku zaproszenia.' }
    }

    const actionLink = linkData.properties.action_link
    const inviteUrl = `${siteUrl}/accept-invite?url=${encodeURIComponent(actionLink)}`

    let emailSent = false
    const emailProviderKey = process.env.EMAIL_PROVIDER_KEY
    if (emailProviderKey) {
      try {
        const emailTemplate = renderAdminInviteEmail({ inviteUrl, organizationName: orgName })
        const emailRes = await fetch('https://send.api.mailtrap.io/api/send', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${emailProviderKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            to: [{ email: adminEmail }],
            from: { email: 'noreply@silvercare.space', name: 'Silver Care' },
            subject: emailTemplate.subject,
            text: emailTemplate.text,
            html: emailTemplate.html,
          })
        })

        if (emailRes.ok) {
          emailSent = true
          console.info('[ADMIN_INVITE] sent')
        } else {
          const providerStatus = emailRes.status
          console.error('[ADMIN_INVITE] mail_provider_rejected status', providerStatus)
        }
      } catch (mailErr) {
        console.error('[ADMIN_INVITE] mail_send_failed', errorCodeForLog(mailErr))
      }
    } else {
      console.warn('[ADMIN_INVITE] mail_skipped: brak EMAIL_PROVIDER_KEY')
    }

    return { inviteUrl, emailSent }
  } catch (err: unknown) {
    console.error('[ADMIN_INVITE] unexpected', errorCodeForLog(err))
    return { inviteUrl: null, emailSent: false, error: err instanceof Error ? err.message : 'Błąd zaproszenia.' }
  }
}

export async function executeAdminAssignment(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  existingUser: any,
  orgId: string,
  orgName: string,
  adminEmail: string,
  adminFullName: string | null,
  callerUserId: string
) {
  let targetUserId = existingUser?.id

  if (existingUser) {
    // Rola i placówka tylko w app_metadata; stare wpisy z user_metadata usuwamy przy zapisie
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { role: _role, organization_id: _orgId, ...userMetadata } = existingUser.user_metadata ?? {}
    const { error: updateErr } = await adminClient.auth.admin.updateUserById(existingUser.id, {
      app_metadata: {
        ...existingUser.app_metadata,
        role: 'org_admin',
        organization_id: orgId
      },
      user_metadata: {
        ...userMetadata,
        ...(adminFullName ? { full_name: adminFullName } : {})
      }
    })
    if (updateErr) {
      return { error: 'Błąd przypisywania roli: ' + updateErr.message }
    }
  } else {
    const { data: createdData, error: createErr } = await adminClient.auth.admin.createUser({
      email: adminEmail,
      email_confirm: false,
      app_metadata: {
        provider: 'email',
        providers: ['email'],
        role: 'org_admin',
        organization_id: orgId
      },
      user_metadata: {
        full_name: adminFullName || null
      }
    })

    if (createErr || !createdData?.user) {
      return { error: 'Błąd tworzenia konta administratora: ' + (createErr?.message || 'Nieznany błąd') }
    }
    targetUserId = createdData.user.id
  }

  await supabase.from('audit_logs').insert({
    organization_id: orgId,
    action: 'ADMIN_INVITED',
    performed_by: callerUserId,
    payload: {
      admin_email: adminEmail,
      target_user_id: targetUserId,
      organization_name: orgName
    }
  })

  const inviteResult = await sendAdminInviteEmail(adminEmail, orgName)
  return {
    success: true,
    inviteUrl: inviteResult.inviteUrl,
    emailSent: inviteResult.emailSent
  }
}
