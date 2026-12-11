'use client'

import { useEffect } from 'react'
import { errorCodeForLog } from '@/lib/log-safe'

export function PwaRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(
          (registration) => {
            console.log('Service Worker registered with scope:', registration.scope)
          },
          (err) => {
            console.error('[PWA] sw_register_failed', errorCodeForLog(err))
          }
        )
      })
    }
  }, [])

  return null
}
