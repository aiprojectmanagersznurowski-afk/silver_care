#!/usr/bin/env node
/**
 * sc-codegen — generuje TypeScript i dokumentację z kontraktów.
 * Kod importuje z @silvercare/contracts zamiast przepisywać wartości.
 * --check wykrywa ręczną edycję artefaktów (dryf).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.SC_PROJECT_DIR || join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const load = (f) => import(`file://${join(ROOT, 'contracts', f)}`);

const roles = await load('roles.contract.mjs');
const pres = await load('presentation.contract.mjs');
const voice = await load('voice.contract.mjs');
const integ = await load('integration.contract.mjs');
const notif = await load('notifications.contract.mjs');
const reqs = await load('requirements.contract.mjs');
const auto = await load('autonomy.contract.mjs');
const design = await load('design.contract.mjs');
const facility = await load('facility.contract.mjs');
const features = await load('features.contract.mjs');

const BANNER = '// WYGENEROWANE z contracts/ przez tools/sc-codegen.mjs — nie edytuj ręcznie.\n\n';
const emit = (name, obj) => `export const ${name} = ${JSON.stringify(obj, null, 2)} as const;\n\n`;

const files = {};

files['packages/contracts/src/generated/roles.ts'] = BANNER
  + emit('ROLES', roles.ROLES) + emit('STAFF_ROLES', roles.STAFF_ROLES)
  + emit('RELATIVE_ROLES', roles.RELATIVE_ROLES) + emit('MFA_REQUIRED_ROLES', roles.MFA_REQUIRED_ROLES)
  + emit('CONSENT_GRANTORS', roles.CONSENT_GRANTORS) + emit('CONSENT_PURPOSES', roles.CONSENT_PURPOSES)
  + emit('RESOURCES', roles.RESOURCES) + emit('MATRIX', roles.MATRIX)
  + emit('AUDIT_REQUIREMENTS', roles.AUDIT_REQUIREMENTS)
  + (roles.DELETE_POLICIES ? emit('DELETE_POLICIES', roles.DELETE_POLICIES) : '')
  + (roles.OFFBOARDING_RETENTION_DAYS ? emit('OFFBOARDING_RETENTION_DAYS', roles.OFFBOARDING_RETENTION_DAYS) : '')
  + (roles.SHIFT_LEAD_SCOPE ? emit('SHIFT_LEAD_SCOPE', roles.SHIFT_LEAD_SCOPE) : '')
  + (roles.SHIFT_TASK_VOICE ? emit('SHIFT_TASK_VOICE', roles.SHIFT_TASK_VOICE) : '')
  + `export type Role = typeof ROLES[number]['id'];\nexport type Resource = typeof RESOURCES[number];\n`;

files['packages/contracts/src/generated/presentation.ts'] = BANNER
  + emit('FAMILY_VISIBLE_METRICS', pres.FAMILY_VISIBLE_METRICS)
  + emit('PHYSIOLOGICAL_FIELDS', pres.PHYSIOLOGICAL_FIELDS)
  + emit('FORBIDDEN_UI_TERMS', pres.FORBIDDEN_UI_TERMS)
  + (pres.UI_TERMINOLOGY ? emit('UI_TERMINOLOGY', pres.UI_TERMINOLOGY) : '')
  + emit('MDR_GUARDRAILS', pres.MDR_GUARDRAILS)
  + emit('REQUIRED_UI_STATES', pres.REQUIRED_UI_STATES)
  + (pres.RESIDENT_CARD_SECTIONS ? emit('RESIDENT_CARD_SECTIONS', pres.RESIDENT_CARD_SECTIONS)
    + `export type ResidentCardSection = typeof RESIDENT_CARD_SECTIONS[number]['id'];\n\n` : '')
  + (pres.AGENDA_FAMILY_EXCLUSION ? emit('AGENDA_FAMILY_EXCLUSION', pres.AGENDA_FAMILY_EXCLUSION) : '')
  + `export const AI_DISCLOSURE_LABEL = ${JSON.stringify(pres.AI_DISCLOSURE_LABEL)} as const;\n\n`
  + `export type FamilyMetric = typeof FAMILY_VISIBLE_METRICS[number]['id'];\n`
  + `export type UIState = typeof REQUIRED_UI_STATES[number];\n\n`
  + `/** Strażnik czasu wykonania dla granicy MDR (ADR-005). */\n`
  + `export function assertFamilyVisible(field: string): void {\n`
  + `  if ((PHYSIOLOGICAL_FIELDS as readonly string[]).includes(field)) {\n`
  + `    throw new Error(\`ADR-005: pole "\${field}" jest parametrem fizjologicznym i nie może trafić do warstwy rodziny.\`);\n`
  + `  }\n}\n`;

files['packages/contracts/src/generated/voice.ts'] = BANNER
  + emit('TRANSCRIPT_STREAMS', voice.TRANSCRIPT_STREAMS) + emit('MEDICAL_CATEGORIES', voice.MEDICAL_CATEGORIES)
  + emit('PIPELINE_STAGES', voice.PIPELINE_STAGES) + emit('VOICE_RETENTION', voice.VOICE_RETENTION)
  + emit('AI_PROVENANCE_FIELDS', voice.AI_PROVENANCE_FIELDS) + emit('AI_FEEDBACK_CATEGORIES', voice.AI_FEEDBACK_CATEGORIES)
  + emit('PROMPT_VERSION', voice.PROMPT_VERSION)
  + (voice.CAPTURE_SOURCES ? emit('CAPTURE_SOURCES', voice.CAPTURE_SOURCES) : '')
  + (voice.RESIDENT_ASSIGNMENT ? emit('RESIDENT_ASSIGNMENT', voice.RESIDENT_ASSIGNMENT) : '')
  + (voice.STT_SPEECH_GATE ? emit('STT_SPEECH_GATE', voice.STT_SPEECH_GATE) : '')
  + (voice.OPERATIONAL_REPORT_ENGINE ? emit('OPERATIONAL_REPORT_ENGINE', voice.OPERATIONAL_REPORT_ENGINE) : '');

files['packages/contracts/src/generated/integration.ts'] = BANNER
  + emit('PROVIDERS', integ.PROVIDERS) + emit('WEARABLE_LINK', integ.WEARABLE_LINK)
  + emit('ORG_LINK', integ.ORG_LINK) + emit('FIELD_MAPPINGS', integ.FIELD_MAPPINGS)
  + emit('INGEST_PRECONDITIONS', integ.INGEST_PRECONDITIONS) + emit('SYNC_STALENESS', integ.SYNC_STALENESS)
  + (integ.DEVICE_AUTH ? emit('DEVICE_AUTH', integ.DEVICE_AUTH) : '')
  + (integ.DEVICE_INGEST_PROTOCOL ? emit('DEVICE_INGEST_PROTOCOL', integ.DEVICE_INGEST_PROTOCOL) : '')
  + (integ.DEVICE_SECURITY ? emit('DEVICE_SECURITY', integ.DEVICE_SECURITY) : '')
  + (integ.SYNTHETIC_TARGETS ? emit('SYNTHETIC_TARGETS', integ.SYNTHETIC_TARGETS) : '')
  + (integ.PLATFORM_AI_CONFIG ? emit('PLATFORM_AI_CONFIG', integ.PLATFORM_AI_CONFIG) : '')
  + (integ.AI_EGRESS ? emit('AI_EGRESS', integ.AI_EGRESS) : '')
  + (integ.AI_ENV ? emit('AI_ENV', integ.AI_ENV) : '');

// Protokół urządzeń jako JSON dla repozytorium silver-care-devices (ADR-022 pkt 6).
// Firmware przypina wersję tego pliku zamiast przepisywać wartości z kontraktu.
// security (B1, #355): profil zabezpieczeń i lista hostów dla check-secure-config i polityki adresów firmware'u.
if (integ.DEVICE_INGEST_PROTOCOL) {
  files['packages/contracts/src/generated/device-protocol.json'] = JSON.stringify({
    $comment: 'WYGENEROWANE z contracts/integration.contract.mjs przez tools/sc-codegen.mjs — nie edytuj ręcznie.',
    auth: integ.DEVICE_AUTH,
    protocol: integ.DEVICE_INGEST_PROTOCOL,
    ...(integ.DEVICE_SECURITY ? { security: integ.DEVICE_SECURITY } : {}),
  }, null, 2) + '\n';
}

files['packages/contracts/src/generated/notifications.ts'] = BANNER
  + emit('NOTIFICATIONS', notif.NOTIFICATIONS) + emit('FORBIDDEN_TRIGGERS', notif.FORBIDDEN_TRIGGERS)
  + emit('QUEUE_POLICY', notif.QUEUE_POLICY)
  + `export type NotificationId = typeof NOTIFICATIONS[number]['id'];\n`;

files['packages/contracts/src/generated/requirements.ts'] = BANNER
  + emit('REQUIREMENTS', reqs.REQUIREMENTS)
  + `export type RequirementId = typeof REQUIREMENTS[number]['id'];\n`;

files['packages/contracts/src/generated/autonomy.ts'] = BANNER
  + emit('DECISION_CLASSES', auto.DECISION_CLASSES) + emit('ESCALATION_TRIGGERS', auto.ESCALATION_TRIGGERS)
  + emit('DEFAULTS', auto.DEFAULTS) + emit('RETRY_POLICY', auto.RETRY_POLICY)
  + emit('SESSION_REPORT_SECTIONS', auto.SESSION_REPORT_SECTIONS);

files['packages/contracts/src/generated/design.ts'] = BANNER
  + emit('TYPOGRAPHY', design.TYPOGRAPHY) + emit('COLORS', design.COLORS) + emit('SPACING', design.SPACING)
  + emit('RADIUS', design.RADIUS) + emit('ELEVATION', design.ELEVATION) + emit('MOTION', design.MOTION)
  + emit('ACCESSIBILITY', design.ACCESSIBILITY) + emit('LAYOUT_PRINCIPLES', design.LAYOUT_PRINCIPLES);

// Tokeny CSS — jedno źródło dla Tailwinda i stylów globalnych.
// Prefiks --sc- (ADR-014): bez niego --accent i --border z kontraktu nadpisywałyby
// zmienne shadcn o innym znaczeniu. Mapowanie na zmienne shadcn robi globals.css.
// Tryb ciemny przez klasę .dark — tak przełącza go aplikacja (custom-variant dark).
{
  const line = (k, v) => `  --sc-${k}: ${v};`;
  const css = [
    '/* WYGENEROWANE z contracts/design.contract.mjs — nie edytuj ręcznie. */',
    ':root {',
    line('font-sans', design.TYPOGRAPHY.fontStack),
    line('text-base-size', design.TYPOGRAPHY.baseSize),
    line('touch-target', design.ACCESSIBILITY.touchTargetMinimum),
    ...design.TYPOGRAPHY.scale.flatMap((s) => [
      line(`text-${s.id}`, s.size),
      line(`text-${s.id}-weight`, String(s.weight)),
      line(`text-${s.id}-leading`, String(s.lineHeight)),
    ]),
    ...Object.entries(design.SPACING.scale).map(([k, v]) => line(`space-${k}`, v)),
    ...Object.entries(design.RADIUS).filter(([k]) => k !== 'rules').map(([k, v]) => line(`radius-${k}`, v)),
    line('shadow-card', design.ELEVATION.card),
    line('shadow-modal', design.ELEVATION.modal),
    line('ease', design.MOTION.easing),
    ...Object.entries(design.MOTION.durations).map(([k, v]) => line(`duration-${k}`, v)),
    ...Object.entries(design.COLORS.light).map(([k, v]) => line(k, v.value)),
    '}',
    '',
    '.dark {',
    ...Object.entries(design.COLORS.dark).map(([k, v]) => line(k, v.value)),
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    '  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }',
    '}',
    '',
  ];
  files['packages/contracts/src/generated/tokens.css'] = css.join('\n');
}

files['packages/contracts/src/generated/facility.ts'] = BANNER
  + emit('FACILITY_HIERARCHY', facility.FACILITY_HIERARCHY) + emit('ROOM_SHAPE', facility.ROOM_SHAPE)
  + emit('BED_SHAPE', facility.BED_SHAPE) + emit('BED_ASSIGNMENT_SHAPE', facility.BED_ASSIGNMENT_SHAPE)
  + emit('OCCUPANCY_GUARDS', facility.OCCUPANCY_GUARDS) + emit('OCCUPANCY_VIEW', facility.OCCUPANCY_VIEW)
  + (facility.CAPACITY_POLICY ? emit('CAPACITY_POLICY', facility.CAPACITY_POLICY) : '')
  + (facility.SHIFT_POLICY ? emit('SHIFT_POLICY', facility.SHIFT_POLICY) : '')
  + (facility.SHIFT_TASK_POLICY ? emit('SHIFT_TASK_POLICY', facility.SHIFT_TASK_POLICY) : '');

files['packages/contracts/src/generated/features.ts'] = BANNER
  + emit('CORE_CAPABILITIES', features.CORE_CAPABILITIES)
  + emit('FEATURE_FLAGS', features.FEATURE_FLAGS)
  + emit('FEATURE_FLAG_POLICY', features.FEATURE_FLAG_POLICY)
  + `export type FeatureFlagDefinition = typeof FEATURE_FLAGS[number];\n`
  + `export type FeatureKey = FeatureFlagDefinition['key'];\n`
  + `export type FeatureFlagKind = FeatureFlagDefinition['kind'];\n\n`
  + `export const FEATURE_FLAG_KEYS = FEATURE_FLAGS.map((f) => f.key) as readonly FeatureKey[];\n\n`
  + `export const FEATURE_FLAGS_BY_KEY = Object.fromEntries(\n`
  + `  FEATURE_FLAGS.map((f) => [f.key, f])\n`
  + `) as Record<FeatureKey, FeatureFlagDefinition>;\n\n`
  + `export function isFeatureKey(value: string): value is FeatureKey {\n`
  + `  return Object.prototype.hasOwnProperty.call(FEATURE_FLAGS_BY_KEY, value);\n`
  + `}\n\n`
  + `export function getAncestorFeatureKeys(key: FeatureKey): FeatureKey[] {\n`
  + `  const visited = new Set<FeatureKey>();\n`
  + `  const stack: FeatureKey[] = [...(FEATURE_FLAGS_BY_KEY[key].dependsOn as readonly FeatureKey[])];\n`
  + `  while (stack.length > 0) {\n`
  + `    const current = stack.pop();\n`
  + `    if (!current || visited.has(current)) continue;\n`
  + `    visited.add(current);\n`
  + `    for (const parent of FEATURE_FLAGS_BY_KEY[current].dependsOn as readonly FeatureKey[]) {\n`
  + `      if (!visited.has(parent)) stack.push(parent);\n`
  + `    }\n`
  + `  }\n`
  + `  return [...visited];\n`
  + `}\n\n`
  + `export function getDependentFeatureKeys(rootKey: FeatureKey): FeatureKey[] {\n`
  + `  const visited = new Set<FeatureKey>();\n`
  + `  const queue: FeatureKey[] = [rootKey];\n`
  + `  while (queue.length > 0) {\n`
  + `    const current = queue.shift();\n`
  + `    if (!current) continue;\n`
  + `    for (const flag of FEATURE_FLAGS) {\n`
  + `      const deps = flag.dependsOn as readonly FeatureKey[];\n`
  + `      if (deps.includes(current) && !visited.has(flag.key)) {\n`
  + `        visited.add(flag.key);\n`
  + `        queue.push(flag.key);\n`
  + `      }\n`
  + `    }\n`
  + `  }\n`
  + `  return [...visited];\n`
  + `}\n\n`
  + `export function resolveEffectiveFeatureFlags(\n`
  + `  overrides: Partial<Record<FeatureKey, boolean>> = {}\n`
  + `): Record<FeatureKey, boolean> {\n`
  + `  const raw = {} as Record<FeatureKey, boolean>;\n`
  + `  for (const flag of FEATURE_FLAGS) {\n`
  + `    const override = overrides[flag.key];\n`
  + `    raw[flag.key] = typeof override === 'boolean' ? override : flag.defaultEnabled;\n`
  + `  }\n`
  + `  const resolved = {} as Record<FeatureKey, boolean>;\n`
  + `  const resolveOne = (key: FeatureKey): boolean => {\n`
  + `    const cached = resolved[key];\n`
  + `    if (cached !== undefined) return cached;\n`
  + `    if (!raw[key]) {\n`
  + `      resolved[key] = false;\n`
  + `      return false;\n`
  + `    }\n`
  + `    for (const parent of FEATURE_FLAGS_BY_KEY[key].dependsOn as readonly FeatureKey[]) {\n`
  + `      if (!resolveOne(parent)) {\n`
  + `        resolved[key] = false;\n`
  + `        return false;\n`
  + `      }\n`
  + `    }\n`
  + `    resolved[key] = true;\n`
  + `    return true;\n`
  + `  };\n`
  + `  for (const flag of FEATURE_FLAGS) {\n`
  + `    resolveOne(flag.key);\n`
  + `  }\n`
  + `  return resolved;\n`
  + `}\n\n`
  + `export function matchesFeatureApiPattern(pathname: string, pattern: string): boolean {\n`
  + `  const clean = (value: string): string[] =>\n`
  + `    value.split(/[?#]/)[0].split('/').filter(Boolean);\n`
  + `  const pathSegs = clean(pathname);\n`
  + `  const patternSegs = clean(pattern);\n`
  + `  if (patternSegs.length === 0 || pathSegs.length < patternSegs.length) {\n`
  + `    return false;\n`
  + `  }\n`
  + `  for (let i = 0; i < patternSegs.length; i += 1) {\n`
  + `    const patternSeg = patternSegs[i];\n`
  + `    const pathSeg = pathSegs[i];\n`
  + `    if (!pathSeg) return false;\n`
  + `    if (/^\\[[^\\]]+\\]$/.test(patternSeg)) continue;\n`
  + `    if (patternSeg !== pathSeg) return false;\n`
  + `  }\n`
  + `  return true;\n`
  + `}\n\n`
  + `export function getRequiredFeaturesForApiPath(pathname: string): FeatureKey[] {\n`
  + `  const required: FeatureKey[] = [];\n`
  + `  for (const flag of FEATURE_FLAGS) {\n`
  + `    const matched = (flag.apiPrefixes as readonly string[]).some((pattern) =>\n`
  + `      matchesFeatureApiPattern(pathname, pattern)\n`
  + `    );\n`
  + `    if (matched && !required.includes(flag.key)) {\n`
  + `      required.push(flag.key);\n`
  + `    }\n`
  + `  }\n`
  + `  return required;\n`
  + `}\n`;

// dokument czytelny dla człowieka
const md = [];
md.push('# Kontrakty Silver Care — wygenerowane\n');
md.push('Ten plik powstaje z `contracts/`. Nie edytuj go ręcznie.\n');
md.push(`## Role (${roles.ROLES.length})\n`);
md.push('| Rola | Nazwa | Zakres | Opis |', '|---|---|---|---|');
for (const r of roles.ROLES) md.push(`| \`${r.id}\` | ${r.label} | ${r.scope} | ${r.desc} |`);
md.push(`\n**Zgodę na dane o zdrowiu mogą wyrazić:** ${roles.CONSENT_GRANTORS.map((g) => `\`${g}\``).join(', ')}. Rola \`family\` świadomie poza tą listą (ADR-003).\n`);
md.push(`## Granica MDR — co widzą bliscy (ADR-005, wariant B)\n`);
md.push('| Metryka | Jednostka | Rodzaj |', '|---|---|---|');
for (const m of pres.FAMILY_VISIBLE_METRICS) md.push(`| \`${m.id}\` | ${m.unit} | ${m.kind} |`);
md.push(`\n**Ukryte przed bliskimi (${pres.PHYSIOLOGICAL_FIELDS.length} pól fizjologicznych):** ${pres.PHYSIOLOGICAL_FIELDS.map((f) => `\`${f}\``).join(', ')}.\n`);
md.push('Dane są zbierane i dostępne personelowi. Zakaz dotyczy prezentacji bliskim, nie przechowywania.\n');
md.push(`## Potok głosowy\n`);
md.push('| Etap | Wykonawca | Wejście | Wyjście |', '|---|---|---|---|');
for (const s of voice.PIPELINE_STAGES) md.push(`| ${s.id} | ${s.actor} | ${s.input} | ${s.output} |`);
md.push(`\n## Powiadomienia (${notif.NOTIFICATIONS.length})\n`);
md.push('| ID | Wyzwalacz | Odbiorca | Kanały |', '|---|---|---|---|');
for (const n of notif.NOTIFICATIONS) md.push(`| ${n.id} | \`${n.trigger}\` | ${n.recipient} | ${n.channels.join(', ')} |`);
md.push(`\n**Zakazane wyzwalacze:** ${notif.FORBIDDEN_TRIGGERS.map((t) => `\`${t.trigger}\``).join(', ')} — powiadomienie oparte na metryce czyni system narzędziem monitorowania stanu.\n`);
md.push(`## Rejestr pokoi i łóżek (ADR-012)\n`);
md.push(`Hierarchia: ${facility.FACILITY_HIERARCHY.join(' → ')}\n`);
md.push('| Guard | Reakcja na naruszenie |', '|---|---|');
for (const g of facility.OCCUPANCY_GUARDS) md.push(`| \`${g.id}\` | ${g.onViolation} |`);
md.push(`\n${facility.BED_ASSIGNMENT_SHAPE.invariant}\n`);
md.push(`## Autonomia agentów (ADR-010)\n`);
md.push('| Klasa | Tryb | Kiedy |', '|---|---|---|');
for (const c of auto.DECISION_CLASSES) md.push(`| \`${c.id}\` | ${c.mode} | ${c.desc} |`);
md.push(`\n**Zawsze pytają człowieka:** ${auto.ESCALATION_TRIGGERS.map((t) => `\`${t.id}\``).join(', ')}.\n`);
md.push(`## System projektowy (ADR-011)\n`);
md.push(`Krój: \`${design.TYPOGRAPHY.fontStack}\`\n`);
md.push(`Bazowy rozmiar ${design.TYPOGRAPHY.baseSize} · minimalny kontrast ${design.ACCESSIBILITY.contrastMinimum}:1 · cel dotykowy ${design.ACCESSIBILITY.touchTargetMinimum}\n`);
md.push(`## Wymagania (${reqs.REQUIREMENTS.length})\n`);
md.push('| ID | Domena | Ryzyko | Treść |', '|---|---|---|---|');
for (const r of reqs.REQUIREMENTS) md.push(`| ${r.id} | ${r.domain} | ${r.risk} | ${r.statement} |`);
md.push(`\n## Modułowość i flagi placówki (SC-SUP-06)\n`);
md.push(`**Niewyłączalny Rdzeń:** ${features.CORE_CAPABILITIES.map((c) => `\`${c}\``).join(', ')}.\n`);
md.push(`**Zasady polityki:** zapis \`${features.FEATURE_FLAG_POLICY.writePathPolicy}\`, impersonacja \`${features.FEATURE_FLAG_POLICY.impersonationVerification}\`, trasy wieloflagowe \`${features.FEATURE_FLAG_POLICY.multiFlagRoutePolicy}\`, egzekwowanie RLS/RPC: ${features.FEATURE_FLAG_POLICY.rlsEnforcementRequired ? 'tak' : 'nie'}.\n`);
md.push('| Klucz | Rodzaj | Domyślnie | Zależności | Nazwa |', '|---|---|---|---|---|');
for (const f of features.FEATURE_FLAGS) {
  const deps = f.dependsOn.length ? f.dependsOn.map((d) => `\`${d}\``).join(', ') : '—';
  md.push(`| \`${f.key}\` | \`${f.kind}\` | ${f.defaultEnabled ? 'włączony' : 'wyłączony'} | ${deps} | ${f.label} |`);
}
files['docs/architecture/generated/CONTRACTS.md'] = md.join('\n') + '\n';

let drift = 0;
for (const [rel, content] of Object.entries(files)) {
  const abs = join(ROOT, rel);
  if (CHECK) {
    const cur = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
    if (cur !== content) { console.log(`  ✗ DRYF: ${rel}`); drift++; }
  } else {
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}
if (CHECK) {
  if (drift) { console.log(`\n  ${drift} plik(ów) rozjechało się z kontraktem. Uruchom: node tools/sc-codegen.mjs`); process.exit(1); }
  console.log(`  ✓ Artefakty zgodne z kontraktem (${Object.keys(files).length} plików).`);
} else {
  console.log(`  ✓ Wygenerowano ${Object.keys(files).length} plików.`);
}
