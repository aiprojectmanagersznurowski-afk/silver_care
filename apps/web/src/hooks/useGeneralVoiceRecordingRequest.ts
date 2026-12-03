import { useEffect } from 'react'

export const GENERAL_VOICE_BOARD_HREF = '/voice/general#nagrywanie'
let generalVoiceRequestedUntil = 0

export function requestGeneralVoiceRecording() {
  generalVoiceRequestedUntil = Date.now() + 30_000
}

export function useGeneralVoiceRecordingRequest(enabled: boolean, beginRecording: (automatic: boolean) => Promise<void>) {
  useEffect(() => {
    if (!enabled || Date.now() >= generalVoiceRequestedUntil) return

    // Consume the click once, after the authorized recording page has mounted.
    const timer = window.setTimeout(() => {
      const { pathname, hash, search } = window.location
      if (pathname + hash !== GENERAL_VOICE_BOARD_HREF || Date.now() >= generalVoiceRequestedUntil) return
      generalVoiceRequestedUntil = 0
      window.history.replaceState(null, '', pathname + search)
      void beginRecording(true)
    }, 0)

    return () => window.clearTimeout(timer)
  }, [enabled, beginRecording])
}
