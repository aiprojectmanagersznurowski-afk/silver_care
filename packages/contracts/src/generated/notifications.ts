// WYGENEROWANE z contracts/ przez tools/sc-codegen.mjs — nie edytuj ręcznie.

export const NOTIFICATIONS = [
  {
    "id": "F1",
    "domain": "FAMILY",
    "trigger": "daily_report_published",
    "channels": [
      "SMS",
      "EMAIL"
    ],
    "recipient": "FAMILY",
    "vars": [
      "portal_link"
    ],
    "containsPersonalData": false,
    "templateKey": "family.report_ready",
    "req": [
      "NTF-REPORT-READY",
      "NTF-NO-PII"
    ],
    "status": "STABLE",
    "note": "Jedyne powiadomienie wyzwalane treścią opieki. Bez imienia i bez metryk."
  },
  {
    "id": "F2",
    "domain": "FAMILY",
    "trigger": "invitation_sent",
    "channels": [
      "EMAIL"
    ],
    "recipient": "FAMILY",
    "vars": [
      "activation_link",
      "expires_in_days"
    ],
    "containsPersonalData": false,
    "templateKey": "family.invitation",
    "req": [
      "ADM-INVITE"
    ],
    "status": "STABLE",
    "note": "Anonimowe powitanie — bez danych pensjonariusza przed aktywacją konta."
  },
  {
    "id": "F3",
    "domain": "FAMILY",
    "trigger": "access_revoked",
    "channels": [
      "EMAIL"
    ],
    "recipient": "FAMILY",
    "vars": [
      "organization_name"
    ],
    "containsPersonalData": false,
    "templateKey": "family.access_revoked",
    "req": [
      "CONSENT-REVOKE"
    ],
    "status": "STABLE",
    "note": "Informacja o cofnięciu dostępu. Bez wskazania, kogo dotyczyło."
  },
  {
    "id": "S1",
    "domain": "STAFF",
    "trigger": "missing_note_evening",
    "channels": [
      "IN_APP"
    ],
    "recipient": "NURSE",
    "vars": [
      "residents_without_note_count"
    ],
    "containsPersonalData": false,
    "templateKey": "staff.missing_notes",
    "req": [
      "NUR-BOARD"
    ],
    "status": "STABLE",
    "note": "Licznik, nie lista nazwisk — powiadomienie nie przenosi danych osobowych."
  },
  {
    "id": "S2",
    "domain": "STAFF",
    "trigger": "voice_sync_completed",
    "channels": [
      "IN_APP"
    ],
    "recipient": "NURSE",
    "vars": [
      "synced_count"
    ],
    "containsPersonalData": false,
    "templateKey": "staff.voice_synced",
    "req": [
      "VOICE-OFFLINE"
    ],
    "status": "STABLE",
    "note": "Potwierdzenie wysłania nagrań zakolejkowanych offline."
  },
  {
    "id": "S3",
    "domain": "ADMIN",
    "trigger": "family_message_received",
    "channels": [
      "IN_APP"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "resident_initials"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.family_message",
    "req": [
      "FAM-MESSAGES"
    ],
    "status": "STABLE",
    "note": "Inicjały zamiast pełnego nazwiska — powiadomienie wyłącznie dla administratora placówki."
  },
  {
    "id": "A1",
    "domain": "ADMIN",
    "trigger": "device_sync_stale",
    "channels": [
      "IN_APP",
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "device_count",
      "threshold_hours"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.sync_stale",
    "req": [
      "INT-SYNC-STALENESS"
    ],
    "status": "STABLE",
    "note": "Problem techniczny synchronizacji, adresowany do administratora — nie do rodziny i nie jako sygnał o stanie pensjonariusza."
  },
  {
    "id": "A2",
    "domain": "ADMIN",
    "trigger": "consent_expiring",
    "channels": [
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "consent_count"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.consent_expiring",
    "req": [
      "CONSENT-GRANTOR"
    ],
    "status": "STABLE",
    "note": "Przypomnienie o zgodach wymagających odnowienia."
  },
  {
    "id": "A4",
    "domain": "ADMIN",
    "trigger": "capacity_limit_exceeded",
    "channels": [
      "IN_APP",
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "resident_limit",
      "bed_count",
      "active_resident_count",
      "operation"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.capacity_exceeded",
    "req": [
      "ADM-CAPACITY-LIMIT"
    ],
    "status": "PLANNED",
    "note": "Potwierdzenie dla kierownika, że placówka przekroczyła limit miejsc. Liczby i rodzaj operacji, bez danych podopiecznych (SC-ADM-22)."
  },
  {
    "id": "A5",
    "domain": "ADMIN",
    "trigger": "capacity_limit_exceeded",
    "channels": [
      "IN_APP",
      "EMAIL"
    ],
    "recipient": "SUPER_ADMIN",
    "vars": [
      "organization_name",
      "resident_limit",
      "bed_count",
      "active_resident_count",
      "operation"
    ],
    "containsPersonalData": false,
    "templateKey": "super.capacity_exceeded",
    "req": [
      "ADM-CAPACITY-LIMIT"
    ],
    "status": "PLANNED",
    "note": "Informacja dla super admina, że placówka przekroczyła ustalony przez niego limit miejsc. Nazwa placówki i liczby, bez danych podopiecznych (SC-ADM-22)."
  },
  {
    "id": "A6",
    "domain": "ADMIN",
    "trigger": "voice_device_not_returned",
    "channels": [
      "SMS"
    ],
    "recipient": "DEVICE_ALERT_RECIPIENT",
    "vars": [
      "device_labels",
      "shift_name",
      "shift_end_time",
      "all_missing"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.device_not_returned",
    "req": [
      "VOICE-DEVICE-RETURN-ALERT"
    ],
    "status": "PLANNED",
    "note": "Alert o sprzęcie, bez linku. Gdy all_missing: komunikat o możliwej awarii stacji."
  },
  {
    "id": "A7",
    "domain": "ADMIN",
    "trigger": "voice_device_revoked_seen",
    "channels": [
      "IN_APP",
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "device_label",
      "seen_at"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.device_revoked_seen",
    "req": [
      "VOICE-DEVICE-RETURN-ALERT"
    ],
    "status": "PLANNED",
    "note": "Unieważnione urządzenie zgłosiło się w stacji: odnalezienie albo próba nadużycia."
  },
  {
    "id": "A8",
    "domain": "ADMIN",
    "trigger": "voice_device_not_returned",
    "channels": [
      "IN_APP"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "device_labels",
      "shift_name",
      "shift_end_time",
      "all_missing"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.device_not_returned",
    "req": [
      "VOICE-DEVICE-RETURN-ALERT"
    ],
    "status": "PLANNED",
    "note": "Alert o sprzęcie w panelu Kierownika placówki, również bez aktywnych odbiorców SMS. Gdy all_missing: komunikat o możliwej awarii stacji."
  },
  {
    "id": "A9",
    "domain": "ADMIN",
    "trigger": "voice_device_alert_sms_failed",
    "channels": [
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "device_labels",
      "shift_name",
      "shift_end_time",
      "all_missing",
      "failed_recipient_count"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.device_alert_sms_failed",
    "req": [
      "VOICE-DEVICE-RETURN-ALERT"
    ],
    "status": "PLANNED",
    "note": "Wyzwalacz: SMS A6 do co najmniej jednego odbiorcy wyczerpał QUEUE_POLICY.maxAttempts. Jeden e-mail na zmianę i profil Kierownika placówki (idempotencyKeyShiftProfile), także gdy zawiedzie kilka SMS-ów. Liczba odbiorców bez numerów i etykiet, bez linku."
  },
  {
    "id": "A3",
    "domain": "ADMIN",
    "trigger": "ingest_rejected_repeatedly",
    "channels": [
      "EMAIL"
    ],
    "recipient": "ORG_ADMIN",
    "vars": [
      "rejection_count",
      "reason_code"
    ],
    "containsPersonalData": false,
    "templateKey": "admin.ingest_rejected",
    "req": [
      "INT-INGEST-PRECONDITIONS"
    ],
    "status": "STABLE",
    "note": "Kod przyczyny, nie treść odrzuconych danych."
  },
  {
    "id": "X1",
    "domain": "SECURITY",
    "trigger": "access_denied_threshold",
    "channels": [
      "EMAIL"
    ],
    "recipient": "SUPER_ADMIN",
    "vars": [
      "attempt_count",
      "source_ip"
    ],
    "containsPersonalData": false,
    "templateKey": "security.access_denied",
    "req": [
      "SEC-403-LOGGING"
    ],
    "status": "STABLE",
    "note": "Alert bezpieczeństwa — kontekst techniczny bez danych pensjonariuszy."
  }
] as const;

export const FORBIDDEN_TRIGGERS = [
  {
    "trigger": "steps_below_threshold",
    "reason": "ADR-005: alarm oparty na metryce czyni system narzędziem monitorowania stanu."
  },
  {
    "trigger": "heart_rate_anomaly",
    "reason": "ADR-005: parametr fizjologiczny nie może wyzwalać powiadomienia."
  },
  {
    "trigger": "sleep_quality_drop",
    "reason": "ADR-005: ocena jakości snu to interpretacja kliniczna."
  },
  {
    "trigger": "no_activity_detected",
    "reason": "ADR-005: wymaga osobnej decyzji prawnej — obecnie poza zakresem."
  }
] as const;

export const QUEUE_POLICY = {
  "sendWindow": {
    "EMAIL": "00:00-23:59",
    "SMS": "08:00-20:00",
    "IN_APP": "00:00-23:59"
  },
  "timezone": "Europe/Warsaw",
  "maxAttempts": 5,
  "backoff": "exponential",
  "deadLetterAfterAttempts": 5,
  "idempotencyKey": "(notification_id, recipient_profile_id, trigger_date)",
  "idempotencyKeyNonProfile": "(notification_id, recipient_id, organization_id, shift_definition_id, shift_date)",
  "idempotencyKeyShiftProfile": "(notification_id, recipient_profile_id, organization_id, shift_definition_id, shift_date)"
} as const;

export type NotificationId = typeof NOTIFICATIONS[number]['id'];
