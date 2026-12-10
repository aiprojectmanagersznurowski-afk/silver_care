// WYGENEROWANE z contracts/ przez tools/sc-codegen.mjs — nie edytuj ręcznie.

export const ROLES = [
  {
    "id": "super_admin",
    "label": "Administrator platformy",
    "scope": "GLOBAL",
    "desc": "Operator platformy Silver Care. Zarządza placówkami, nie czyta treści opieki."
  },
  {
    "id": "org_admin",
    "label": "Kierownik placówki",
    "scope": "ORGANIZATION",
    "desc": "Administrator placówki. Zarządza pensjonariuszami, personelem i powiązaniami rodzin."
  },
  {
    "id": "nurse",
    "label": "Personel opiekuńczy",
    "scope": "ORGANIZATION",
    "desc": "Personel opiekuńczy. Tworzy notatki, zatwierdza raporty."
  },
  {
    "id": "legal_guardian",
    "label": "Opiekun prawny",
    "scope": "RESIDENT",
    "desc": "Opiekun prawny. JEDYNA rola po stronie bliskich, która może wyrazić zgodę na przetwarzanie danych o zdrowiu."
  },
  {
    "id": "family",
    "label": "Członek rodziny",
    "scope": "RESIDENT",
    "desc": "Członek rodziny. Odbiorca raportów. NIE może wyrażać ani cofać zgód."
  }
] as const;

export const STAFF_ROLES = [
  "super_admin",
  "org_admin",
  "nurse"
] as const;

export const RELATIVE_ROLES = [
  "legal_guardian",
  "family"
] as const;

export const MFA_REQUIRED_ROLES = [
  "super_admin",
  "org_admin",
  "nurse"
] as const;

export const CONSENT_GRANTORS = [
  "resident_self",
  "legal_guardian"
] as const;

export const CONSENT_PURPOSES = [
  {
    "id": "wellness_data_ingest",
    "desc": "Pobieranie danych behawioralnych z opaski do systemu.",
    "article9": true
  },
  {
    "id": "family_report_access",
    "desc": "Udostępnianie dziennego raportu wskazanym bliskim.",
    "article9": true
  },
  {
    "id": "wellness_family_view",
    "desc": "Prezentacja metryk behawioralnych bliskim (wariant B).",
    "article9": true
  }
] as const;

export const RESOURCES = [
  "organizations",
  "profiles",
  "residents",
  "resident_relative_links",
  "consent_ledger",
  "daily_logs",
  "daily_reports",
  "daily_agenda",
  "voice_draft_notes",
  "family_messages",
  "invitations",
  "external_wearable_links",
  "wellness_daily",
  "audit_logs",
  "security_access_logs",
  "rooms",
  "beds",
  "bed_assignments",
  "resident_events",
  "resident_packages",
  "shift_definitions",
  "shift_roster",
  "shift_tasks",
  "shift_plan_approvals",
  "shift_handover_versions",
  "voice_devices",
  "voice_device_assignments",
  "voice_captures",
  "voice_segments",
  "voice_assignment_queue",
  "voice_retention_settings",
  "voice_device_presence",
  "device_alert_recipients",
  "device_alert_settings",
  "device_firmware_releases",
  "organization_feature_flags",
  "voice_sanitized_events",
  "organization_report_configs",
  "operational_reports",
  "voice_segment_proposals",
  "family_voice_report_provenance",
  "operational_report_jobs",
  "voice_storage_deletions",
  "voice_app_report_jobs",
  "shift_task_voice_suggestions",
  "operational_task_groups",
  "operational_task_group_members",
  "operational_report_action_proposals",
  "operational_group_tasks",
  "platform_ai_config"
] as const;

export const MATRIX = [
  {
    "resource": "organizations",
    "read": [
      "super_admin",
      "org_admin:own"
    ],
    "create": [
      "super_admin"
    ],
    "update": [
      "super_admin"
    ],
    "delete": []
  },
  {
    "resource": "profiles",
    "read": [
      "super_admin",
      "org_admin:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin"
    ],
    "delete": []
  },
  {
    "resource": "residents",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin"
    ],
    "delete": []
  },
  {
    "resource": "resident_relative_links",
    "read": [
      "org_admin:own",
      "legal_guardian:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin"
    ],
    "delete": []
  },
  {
    "resource": "consent_ledger",
    "read": [
      "org_admin:own",
      "legal_guardian:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "daily_logs",
    "read": [
      "nurse:own",
      "org_admin:own"
    ],
    "create": [
      "nurse"
    ],
    "update": [
      "nurse:own"
    ],
    "delete": []
  },
  {
    "resource": "daily_reports",
    "read": [
      "nurse:own",
      "org_admin:own",
      "legal_guardian:own",
      "family:own"
    ],
    "create": [
      "nurse"
    ],
    "update": [
      "nurse:own",
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "daily_agenda",
    "read": [
      "nurse:own",
      "org_admin:own",
      "legal_guardian:own",
      "family:own"
    ],
    "create": [
      "nurse"
    ],
    "update": [
      "nurse:own"
    ],
    "delete": [
      "org_admin:own"
    ]
  },
  {
    "resource": "voice_draft_notes",
    "read": [
      "nurse:own"
    ],
    "create": [
      "nurse"
    ],
    "update": [],
    "delete": [
      "nurse:own"
    ]
  },
  {
    "resource": "family_messages",
    "read": [
      "org_admin:own",
      "legal_guardian:own",
      "family:own"
    ],
    "create": [
      "org_admin:own",
      "legal_guardian:own",
      "family:own"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "invitations",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "external_wearable_links",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "wellness_daily",
    "read": [
      "org_admin:own",
      "nurse:own",
      "legal_guardian:own",
      "family:own"
    ],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "audit_logs",
    "read": [
      "super_admin",
      "org_admin:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "security_access_logs",
    "read": [
      "super_admin"
    ],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "rooms",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "beds",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "bed_assignments",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "resident_events",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin",
      "nurse"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "resident_packages",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "shift_definitions",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "shift_roster",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": [
      "org_admin:own"
    ]
  },
  {
    "resource": "shift_tasks",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin:own",
      "nurse:own"
    ],
    "update": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "delete": []
  },
  {
    "resource": "shift_plan_approvals",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "shift_handover_versions",
    "read": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "create": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "update": [],
    "delete": []
  },
  {
    "resource": "voice_devices",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "voice_device_assignments",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "update": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "delete": []
  },
  {
    "resource": "voice_device_presence",
    "read": [
      "org_admin:own"
    ],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "device_alert_recipients",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin:own"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": [
      "org_admin:own"
    ]
  },
  {
    "resource": "device_alert_settings",
    "read": [
      "org_admin:own"
    ],
    "create": [
      "org_admin:own"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "device_firmware_releases",
    "read": [
      "super_admin"
    ],
    "create": [
      "super_admin"
    ],
    "update": [
      "super_admin"
    ],
    "delete": []
  },
  {
    "resource": "voice_captures",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "voice_segments",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "voice_assignment_queue",
    "read": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "create": [],
    "update": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "delete": []
  },
  {
    "resource": "voice_retention_settings",
    "read": [
      "org_admin:own",
      "super_admin"
    ],
    "create": [
      "org_admin:own",
      "super_admin"
    ],
    "update": [
      "org_admin:own",
      "super_admin"
    ],
    "delete": []
  },
  {
    "resource": "organization_feature_flags",
    "read": [
      "super_admin",
      "org_admin:own",
      "nurse:own",
      "legal_guardian:own",
      "family:own"
    ],
    "create": [
      "super_admin"
    ],
    "update": [
      "super_admin"
    ],
    "delete": [
      "super_admin"
    ]
  },
  {
    "resource": "voice_sanitized_events",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "organization_report_configs",
    "read": [
      "super_admin",
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "super_admin"
    ],
    "update": [
      "super_admin",
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "operational_reports",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [],
    "update": [
      "org_admin:own",
      "nurse:own"
    ],
    "delete": []
  },
  {
    "resource": "voice_segment_proposals",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [],
    "update": [
      "org_admin:own",
      "nurse:own"
    ],
    "delete": []
  },
  {
    "resource": "family_voice_report_provenance",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "operational_report_jobs",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "voice_storage_deletions",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "voice_app_report_jobs",
    "read": [],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "shift_task_voice_suggestions",
    "read": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "create": [],
    "update": [
      "org_admin:own",
      "nurse:shift_lead"
    ],
    "delete": []
  },
  {
    "resource": "platform_ai_config",
    "read": [
      "super_admin"
    ],
    "create": [],
    "update": [],
    "delete": []
  },
  {
    "resource": "operational_task_groups",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "operational_task_group_members",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [],
    "delete": [
      "org_admin:own"
    ]
  },
  {
    "resource": "operational_report_action_proposals",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [],
    "update": [
      "org_admin:own"
    ],
    "delete": []
  },
  {
    "resource": "operational_group_tasks",
    "read": [
      "org_admin:own",
      "nurse:own"
    ],
    "create": [
      "org_admin"
    ],
    "update": [
      "org_admin:own",
      "nurse:own"
    ],
    "delete": []
  }
] as const;

export const AUDIT_REQUIREMENTS = {
  "appendOnly": true,
  "mustLog": [
    "delete",
    "anonymize",
    "consent_grant",
    "consent_revoke",
    "role_change",
    "impersonation",
    "report_publish",
    "access_revoke",
    "PLATFORM_AI_CONFIG_UPDATED"
  ],
  "legalBases": [
    "RODO_ERASURE_REQUEST",
    "CONSENT_WITHDRAWN",
    "OPERATIONAL_ERROR",
    "RETENTION_POLICY",
    "COURT_ORDER",
    "OTHER"
  ],
  "requiresJustification": true,
  "retentionDays": 1825,
  "status": "STABLE"
} as const;

export const DELETE_POLICIES = [
  {
    "entity": "residents",
    "strategy": "SOFT_ARCHIVE_THEN_RETENTION",
    "rationale": "archived_at odcina rodzinę natychmiast; twardy DELETE dopiero po retencji albo na żądanie z art. 17.",
    "familyOffboardingRetentionDays": 30,
    "cascades": [
      "daily_logs",
      "daily_reports",
      "voice_draft_notes",
      "voice_assignment_queue",
      "voice_sanitized_events",
      "wellness_daily"
    ]
  },
  {
    "entity": "resident_relative_links",
    "strategy": "REVOKE_NOT_DELETE",
    "rationale": "Cofnięcie dostępu musi zostawić ślad kto i kiedy — usunięcie wiersza kasuje dowód.",
    "cascades": []
  }
] as const;

export const OFFBOARDING_RETENTION_DAYS = 30 as const;

export const SHIFT_LEAD_SCOPE = {
  "qualifier": "shift_lead",
  "role": "nurse",
  "resources": [
    "shift_tasks",
    "shift_plan_approvals",
    "shift_handover_versions",
    "voice_device_assignments",
    "voice_assignment_queue",
    "shift_task_voice_suggestions"
  ],
  "capabilities": [
    "create",
    "update"
  ],
  "readResources": [
    "voice_assignment_queue",
    "shift_task_voice_suggestions",
    "shift_handover_versions"
  ],
  "derivedFrom": {
    "resource": "shift_roster",
    "field": "is_shift_lead"
  },
  "leadsPerShift": 1,
  "identity": "auth.uid() z sesji i organizacja z app_metadata — nigdy z parametrów żądania"
} as const;

export const SHIFT_TASK_VOICE = {
  "resource": "shift_task_voice_suggestions",
  "requiredAal": "aal2",
  "requiredFeatures": [
    "module_voice_and_reports",
    "module_shift_tasks"
  ],
  "maxQuoteLength": 300,
  "evidenceKinds": [
    "COMPLETED",
    "NOT_COMPLETED",
    "REFUSED"
  ],
  "decisions": [
    "DONE",
    "CANCELLED",
    "CARRIED",
    "REJECTED"
  ],
  "auditAction": "VOICE_SHIFT_TASK_DECIDED"
} as const;

export type Role = typeof ROLES[number]['id'];
export type Resource = typeof RESOURCES[number];
