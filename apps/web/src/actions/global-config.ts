'use server'

import { revalidatePath } from 'next/cache'
import { getAppRole } from '@/lib/auth/app-role'
import { staffMfaSatisfied } from '@/lib/auth/staff-mfa'
import { isImpersonationSessionActive, safeGetCookieStore } from '@/lib/impersonation-guards'
import {
  checkPrivateVpsHealth,
  validatePlatformAiConfigInput,
  type PlatformAiConfigInput,
  type PrivateVpsHealthStatus,
} from '@/lib/platform-ai-config'
import { createClient } from '@/lib/supabase/server'

export interface SavePlatformAiConfigResult {
  success?: boolean
  error?: string
  code?: string
  status?: number
}

function safeRevalidateGlobalConfig() {
  try {
    revalidatePath('/admin/global-config')
  } catch {
    // wyciszenie poza kontekstem żądania Next.js
  }
}

export async function savePlatformAiConfigAction(
  input: PlatformAiConfigInput,
): Promise<SavePlatformAiConfigResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Użytkownik nieuwierzytelniony.', status: 401 }
  }
  if (getAppRole(user) !== 'super_admin') {
    return { error: 'Brak uprawnień. Dostęp przysługuje wyłącznie roli Administrator platformy.', status: 403 }
  }

  const cookieStore = await safeGetCookieStore()
  if (isImpersonationSessionActive(cookieStore, user)) {
    return {
      error: 'Zmiana konfiguracji globalnej jest zablokowana w trybie impersonacji.',
      code: 'PLATFORM_AI_CONFIG_IMPERSONATION_BLOCKED',
      status: 403,
    }
  }

  const { data: claimsData } = await supabase.auth.getClaims()
  if (claimsData?.claims.sub !== user.id || !await staffMfaSatisfied(supabase, claimsData?.claims.aal)) {
    return {
      error: 'Potwierdź drugi składnik uwierzytelniania przed zapisem konfiguracji globalnej.',
      code: 'MFA_REQUIRED',
      status: 403,
    }
  }

  const validation = validatePlatformAiConfigInput(input)
  if (!validation.valid) {
    return { error: validation.error || 'Nieprawidłowa konfiguracja dostawców AI.', code: validation.code, status: 422 }
  }

  const { error } = await supabase.rpc('set_platform_ai_config', {
    p_stt_provider: input.sttProvider,
    p_redaction_provider: input.redactionProvider,
    p_llm_provider: input.llmProvider,
    p_auto_fallback_enabled: input.autoFallbackEnabled,
    p_stt_fallback_provider: input.sttFallbackProvider,
    p_llm_fallback_provider: input.llmFallbackProvider,
  })

  if (error) {
    if (error.message?.includes('IMPERSONATION')) {
      return {
        error: 'Zmiana konfiguracji globalnej jest zablokowana w trybie impersonacji.',
        code: 'PLATFORM_AI_CONFIG_IMPERSONATION_BLOCKED',
        status: 403,
      }
    }
    if (error.code === '42501') {
      return { error: 'Brak uprawnień lub brak potwierdzonego drugiego składnika.', status: 403 }
    }
    if (error.code === '22023') {
      return { error: 'Wybrana kombinacja dostawcy głównego i zapasowego jest nieprawidłowa.', status: 422 }
    }
    return { error: 'Nie udało się zapisać konfiguracji globalnej dostawców AI.', status: 500 }
  }

  safeRevalidateGlobalConfig()
  return { success: true }
}

export async function checkPrivateVpsConnectionAction(): Promise<PrivateVpsHealthStatus & { unauthorized?: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || getAppRole(user) !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      latencyMs: 0,
      unauthorized: true,
      error: 'Brak uprawnień do wykonania testu połączenia.',
    }
  }

  const { data: claimsData } = await supabase.auth.getClaims()
  if (claimsData?.claims.sub !== user.id || !await staffMfaSatisfied(supabase, claimsData?.claims.aal)) {
    return {
      ok: false,
      status: 403,
      latencyMs: 0,
      unauthorized: true,
      error: 'Potwierdź drugi składnik uwierzytelniania przed diagnostyką połączenia.',
    }
  }

  return checkPrivateVpsHealth()
}
