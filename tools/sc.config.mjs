/**
 * sc.config.mjs — konfiguracja bramki Silver Care.
 *
 * Wzorce zakazane w kodzie. Każdy wynika z rozstrzygniętego ADR, a nie z gustu.
 * Reguła bez uzasadnienia w kontrakcie nie ma tu czego szukać.
 */
import { AI_ENV } from '../contracts/integration.contract.mjs';

export const config = {
  contractsDir: 'contracts',
  generatedTsDir: 'packages/contracts/src/generated',
  // Używane przez .claude/hooks/guard-paths.mjs do odczytu stanu okna kontraktowego.
  // Ta sama ścieżka co w tools/sc-contract-window.mjs — brak tego klucza sprawiał, że
  // hook czytał "${PROJECT}/undefined/contract-window.json" i zawsze widział okno zamknięte.
  stateDir: '.claude/state',

  contractProtectedPaths: ['contracts/', 'packages/contracts/src/generated/', 'packages/database/schema.prisma'],
  testPathPatterns: ['/tests/', '.test.', '.spec.', 'e2e/'],


  forbiddenPatterns: [
    // ── ADR-005: granica MDR w warstwie prezentacji ────────────────────────
    {
      id: 'adr005-physio-leak',
      re: '\\b(heart_rate_bpm|resting_heart_rate_bpm|min_heart_rate_bpm|max_heart_rate_bpm|avg_heart_rate_bpm|hrv_ms|breathing_rate|ans_charge|recovery_score|sleep_score|nightly_recharge_status)\\b',
      appliesTo: 'apps/family/.*\\.(ts|tsx)$|packages/.*family.*\\.(ts|tsx)$',
      msg: 'ADR-005: parametr fizjologiczny w warstwie rodziny. Wariant B dopuszcza wyłącznie metryki behawioralne z FAMILY_VISIBLE_METRICS — kroki, długość snu, czas aktywności. Zestawienie tętna lub HRV w celu oceny kondycji wprowadza produkt w zakres wyrobu medycznego.',
    },
    {
      id: 'adr005-metric-alarm',
      re: '(alert|alarm|notify|sendPush|push)\\s*\\([^)]*\\b(steps|heart_rate|hrv|sleep_score|activity)\\b|\\b(steps|heartRate|hrv)\\w*\\s*[<>]=?\\s*\\d+\\s*\\)?\\s*(&&|\\|\\||\\?|\\{)?\\s*(notify|alert|sendNotification)',
      appliesTo: '\\.(ts|tsx)$',
      allowIn: ['contracts/', 'packages/contracts/'],
      msg: 'ADR-005: powiadomienie wyzwalane metryką. Jedynym wyzwalaczem jest publikacja raportu — aplikacja jest cicha wobec danych z urządzenia.',
    },
    {
      id: 'adr005-clinical-language',
      re: '(podejrzenie|diagnoz|prawdopodobnie choruje|objaw[yu]?\\s|stan zdrowia pogarsza|wskazuje na chorob)',
      appliesTo: 'apps/.*\\.(ts|tsx)$|supabase/functions/.*\\.(ts|js)$|prompts?/.*\\.(md|txt|ts)$',
      allowIn: ['docs/', 'contracts/', '/tests/', '.test.'],
      msg: 'ADR-005: język kliniczny w treści dla użytkownika. System opisuje fakty o zachowaniu, nie ocenia stanu zdrowia.',
    },

    // ── ADR-004: zakazane słownictwo ───────────────────────────────────────
    {
      id: 'adr004-patient-term',
      // [tc] obsługuje polską odmianę: pacjent, pacjenta, ale też „o pacjencie" —
      // miejscownik zmienia temat z t na c, więc sam wzorzec „pacjent" go nie łapie.
      re: '\\b([Pp]acjen[tc]\\w*)\\b',
      appliesTo: 'apps/.*\\.(ts|tsx|md)$|.*\\.(json|yaml)$',
      allowIn: ['docs/', 'contracts/', 'NAMING.md', '/tests/', '.test.'],
      msg: 'ADR-004: słowo „pacjent" jest zakazane w warstwie widocznej dla użytkownika. Używaj: podopieczny, senior, pensjonariusz. Identyfikatory techniczne w bazie mogą pozostać angielskie.',
    },
    {
      id: 'adr004-patient-identifier',
      re: '\\bpatients\\b|\\bcare_homes\\b',
      appliesTo: 'apps/.*\\.(ts|tsx)$|packages/.*\\.(ts|tsx)$|supabase/.*\\.(sql|ts)$',
      allowIn: ['contracts/', 'docs/', 'external', 'integration', '/tests/', '.test.'],
      msg: 'ADR-002/ADR-004: rdzeń nazywa się residents i organizations. Nazwy patients i care_homes żyją wyłącznie w warstwie integracyjnej jako identyfikatory zewnętrzne.',
    },

    // ── ADR-006/ADR-007: potok głosowy ─────────────────────────────────────
    {
      id: 'adr006-identity-guess',
      re: '(identify|match|resolve|guess|infer)\\w*\\s*\\(\\s*[^)]*(transcript|transcription|audio|recording)',
      appliesTo: '\\.(ts|tsx)$',
      allowIn: ['contracts/', 'docs/', '/tests/', '.test.'],
      msg: 'ADR-006: ustalanie tożsamości pensjonariusza z nagrania. Frontend musi przekazać resident_id jako UUID; model nigdy nie zgaduje, kogo dotyczy notatka.',
    },
    {
      id: 'adr007-raw-transcript-to-llm',
      re: '(messages|prompt|content)\\s*:\\s*[^\\n]*\\braw_?[Tt]ranscript\\b|\\bsendToLLM\\s*\\(\\s*rawTranscript',
      appliesTo: '\\.(ts|tsx)$',
      allowIn: ['contracts/', 'docs/', '/tests/', '.test.'],
      msg: 'ADR-007: surowy transkrypt wysyłany do modelu. Dane medyczne muszą zostać usunięte na etapie REDACT, zanim treść trafi do LLM.',
    },

    // ── ADR-008: brak danych osobowych w logach ────────────────────────────
    {
      // #385: cały obiekt błędu albo jego message niesie treść z Supabase Auth, PostgREST i dostawców
      // (adres e-mail, wartości z zapytania). Logujemy nazwę i kod błędu, np. errorCodeForLog(err) albo error.code.
      // allowIn poza testami to dług z 2026-12-04: lista może tylko maleć (tests/logic/sec_error_object_logging_rule.test.ts).
      id: 'adr008-error-object-logging',
      re: 'console\\.(log|info|warn|error|debug)\\s*\\((?:[^)]*,)?\\s*(?:'
        + '(?:err|error|e|ex|exception|reason|[a-z][A-Za-z]*(?:Err|Error))\\s*\\)'
        + '|[A-Za-z_]\\w*\\.message\\s*\\)'
        + '|[^)]*\\$\\{\\s*[A-Za-z_]\\w*\\.message\\s*\\})',
      appliesTo: '\\.(ts|tsx)$',
      allowIn: ['/tests/', '.test.', 'docs/', 'e2e/', ...[
        'actions/iam.ts', 'actions/impersonation.ts', 'actions/organizations.ts', 'actions/resident-lifecycle.ts',
        'actions/staff-management.ts', 'actions/system-status.ts',
        'app/(admin)/admin/facility/FacilityManagementScreen.tsx', 'app/(admin)/admin/iam/page.tsx',
        'app/(admin)/admin/organizations/page.tsx', 'app/(admin)/admin/staff/page.tsx',
        'app/(admin)/error.tsx', 'app/(family)/error.tsx', 'app/(staff)/error.tsx',
        'app/api/admin/messages/route.ts', 'app/api/facility/beds/assign/route.ts', 'app/api/facility/beds/deactivate/route.ts',
        'app/api/facility/beds/unassign/route.ts', 'app/api/family/invite/route.ts', 'app/api/family/invite/validate/route.ts',
        'app/api/family/register/route.ts', 'app/api/messages/route.ts', 'app/api/places/autocomplete/route.ts',
        'app/api/residents/[id]/agenda/route.ts', 'app/api/residents/[id]/report/latest/route.ts',
        'app/api/staff/invite/route.ts', 'app/auth/callback/route.ts',
        'components/CommunicationWidget.tsx', 'components/FamilyMessageForm.tsx', 'components/ManageResidentBedDialog.tsx',
        'components/MediaUploader.tsx', 'components/PwaRegister.tsx', 'components/ResidentZsnCheckbox.tsx',
        'components/facility/AssignBedDialog.tsx', 'components/facility/BedList.tsx',
        'hooks/useAgenda.ts', 'hooks/useLatestReport.ts',
        'lib/api-errors.ts', 'lib/iam-actions-helpers.ts', 'lib/staff-management-helpers.ts',
      ].map((path) => `apps/web/src/${path}`)],
      msg: 'ADR-008 / NFR-SEC-01: cały obiekt błędu albo jego message w logu (może zawierać adres lub dane z zapytania). Loguj nazwę i kod błędu, np. errorCodeForLog(err) albo error.code.',
    },
    {
      id: 'adr008-pii-logging',
      // Negatywne spojrzenie w przód przepuszcza residentId i resident_id — logowanie
      // samego UUID jest wprost zalecane przez NFR-SEC-01/AC2. Blokujemy residentData,
      // residentProfile i inne nośniki treści.
      // #380: nazwa może mieć przedrostek camelCase (adminEmail) albo snake_case (admin_email),
      // a linki i tokeny zaproszeń dają dostęp do konta, więc też nie trafiają do logów.
      // Przepuszczamy identyfikatory (*Id, *_id) i skróty (token_hash).
      // Review #386: callArgs 'console' — guard-core parsuje plik TypeScriptem i sprawdza ten wzorzec
      // na każdej nazwie w argumentach całego wywołania console.* (identyfikatory, właściwości,
      // wyrażenia w szablonach, klucze w nawiasach), więc zagnieżdżone wywołania i nawiasy w tekście nie ucinają analizy.
      callArgs: 'console',
      re: '(?:\\b(?:resident|patient|pesel|first_?[Nn]ame|last_?[Nn]ame|full_?[Nn]ame|transcript|note|report|e_?mail|phone|invite_?[Uu]rl|register_?[Uu]rl|action_?[Ll]ink|token)'
        + '|[a-z0-9](?:Resident|Patient|Pesel|FirstName|LastName|FullName|Transcript|Note|Report|Email|Phone|InviteUrl|RegisterUrl|ActionLink|Token)'
        + '|_(?:resident|patient|pesel|first_?name|last_?name|full_?name|transcript|note|report|e_?mail|phone|invite_?url|register_?url|action_?link|token))'
        + '(?!_?[Ii][Dd]s?\\b|_?[Hh]ash\\b)\\w*\\b',
      appliesTo: '\\.(ts|tsx)$',
      allowIn: ['/tests/', '.test.', 'docs/'],
      msg: 'ADR-008 / NFR-SEC-01: logowanie danych osobowych lub zdrowotnych. Loguj wyłącznie identyfikatory UUID i kody techniczne.',
    },
    {
      id: 'adr008-pesel-plaintext',
      re: '\\bpesel\\b(?!_hash)',
      appliesTo: 'apps/.*\\.(ts|tsx)$|packages/.*\\.(ts|tsx)$|supabase/.*\\.(sql|ts)$',
      allowIn: ['contracts/', 'docs/', '/tests/', '.test.'],
      msg: 'SEC-PESEL-HASH: PESEL wolno przechowywać i przetwarzać wyłącznie jako pesel_hash.',
    },

    // ── ADR-003: zgody ─────────────────────────────────────────────────────
    {
      id: 'adr003-consent-mutate',
      re: '(consentLedger|consent_ledger)\\s*\\.\\s*(update|updateMany|delete|deleteMany|upsert)\\b|(UPDATE|DELETE)\\s+(FROM\\s+)?consent_ledger\\b',
      appliesTo: '\\.(ts|tsx|sql)$',
      allowIn: ['tests/db/'],
      msg: 'ADR-003: rejestr zgód jest niezmienialny. Cofnięcie zgody to zapis revoked_at przez nowy stan, nie edycja historii.',
    },
    {
      id: 'adr003-audit-mutate',
      re: '(auditLogs?|audit_logs)\\s*\\.\\s*(update|updateMany|delete|deleteMany|upsert)\\b|(UPDATE|DELETE)\\s+(FROM\\s+)?audit_logs\\b',
      appliesTo: '\\.(ts|tsx|sql)$',
      allowIn: ['retention'],
      msg: 'SEC-AUDIT-APPEND-ONLY: rejestr audytowy jest append-only. Jedyny wyjątek to zadanie retencyjne po stronie bazy.',
    },

    // ── ADR-012: rejestr pokoi i łóżek ──────────────────────────────────────
    {
      id: 'adr012-bed-count-write',
      re: '(rooms?|bed)\\s*\\.\\s*(update|updateMany)\\s*\\([^)]*bed_count',
      appliesTo: 'apps/.*\\.(ts|tsx)$',
      allowIn: ['/tests/', '.test.'],
      msg: 'ADR-012: bed_count jest polem pochodnym wyliczanym z bed_assignments. Ręczny zapis rozjeżdża liczbę z rzeczywistymi przypisaniami.',
    },
    {
      id: 'adr012-assignment-without-close',
      re: 'bedAssignments?\\s*\\.\\s*create\\s*\\(',
      appliesTo: 'apps/.*/(actions|api)/.*\\.(ts|tsx)$',
      allowIn: ['transferResident', 'admitResident', '/tests/', '.test.'],
      msg: 'ADR-012: nowe przypisanie łóżka poza funkcją przenoszącą/przyjmującą. Otwarcie przypisania bez zamknięcia poprzedniego łamie regułę jeden-do-jednego — użyj transferResident, która robi obie operacje w jednej transakcji.',
    },

    // ── ogólne standardy inżynierskie ──────────────────────────────────────
    { id: 'ts-escape-hatch', re: '@ts-ignore|@ts-nocheck|\\bas\\s+any\\b', appliesTo: '\\.(ts|tsx)$', allowIn: ['/tests/', '.test.'], msg: 'Obejście typów przy danych art. 9. Popraw typ zamiast go wyciszać.' },
    { id: 'skipped-test', re: '\\b(it|test|describe)\\.(skip|only)\\b', appliesTo: '\\.(ts|tsx)$', msg: 'Test pominięty albo wyizolowany. Bramka pominięta nie liczy się jako zaliczona.' },
    { id: 'service-role-in-client', re: 'SUPABASE_SERVICE_ROLE_KEY|service_role', appliesTo: 'apps/.*/(components|app)/.*\\.(ts|tsx)$', allowIn: ['supabase/functions/', '/lib/server/', 'route.ts'], msg: 'Klucz service_role omija RLS. W warstwie klienta oznacza wyciek dostępu do wszystkich placówek.' },
    { id: 'hardcoded-secret', re: '(api[_-]?key|secret|token)\\s*[:=]\\s*[\'"][A-Za-z0-9_\\-]{16,}[\'"]', appliesTo: '\\.(ts|tsx|js|mjs)$', allowIn: ['/tests/', '.test.', 'example'], msg: 'Sekret w kodzie. Używaj menedżera sekretów — to typowy błąd narzędzi agentowych.' },
    // ADR-024 (#377): konfiguracja AI to wyłącznie zmienne z AI_ENV.vars. Wycofane nazwy (Mistral, tryb demo Groq,
    // osobne tokeny VPS, REPORT_LLM_MODEL zapisujący w raporcie nie ten model) nie wracają do kodu aplikacji.
    { id: 'ai-env-allowlist', re: `\\b(?:${AI_ENV.retired.join('|')})\\b`, appliesTo: '(?:^|/)(?:apps|supabase/functions)/.*\\.(ts|tsx|js|mjs)$', allowIn: ['/tests/', '.test.'], msg: 'ADR-024: wycofana zmienna konfiguracji AI. Używaj wyłącznie zmiennych z AI_ENV.vars (integration.contract.mjs): GROQ_API_KEY, GROQ_LLM_MODEL, VOICE_DATA_MODE, VOICE_PRIVATE_STT_URL, VOICE_PRIVATE_REDACT_URL, VOICE_PRIVATE_TOKEN.' },
    { id: 'hex-color', re: '#[0-9a-fA-F]{6}\\b', appliesTo: 'apps/.*/(components|app)/.*\\.(tsx)$', allowIn: ['tailwind.config', 'globals.css', 'tokens'], msg: 'NFR-UI-01: kolor zaszyty w komponencie. Używaj tokenów design systemu „Ciepłe Zaufanie".' },
    // ADR-017 pkt 4: kolor wyłącznie z tokenów kontraktu; surowa paleta Tailwind omija kontrakt i może nieść ocenę
    { id: 'ui-raw-palette', re: '\\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|divide|accent|caret|placeholder|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-(?:50|[1-9]00|950))?(?:\\/\\d+)?\\b', appliesTo: 'apps/.*/(components|app|lib)/.*\\.(tsx|ts)$', allowIn: ['globals.css', 'tokens'], msg: 'ADR-017: surowa paleta Tailwind (np. bg-amber-500). Używaj tokenów kontraktu: primary, muted, foreground, destructive (wyłącznie błąd techniczny).' },
    // SUP-IAM-PANEL / ORG-ISOLATION: rola i placówka wyłącznie z app_metadata — user_metadata użytkownik edytuje sam
    { id: 'auth-role-from-user-metadata', re: 'user_metadata\\??\\.(?:role|organization_id)\\b', appliesTo: 'apps/.*\\.(tsx|ts)$', msg: 'Rola i placówka wyłącznie z app_metadata (getAppRole / getAppOrganizationId z lib/auth/app-role). user_metadata użytkownik edytuje sam — odczyt roli stamtąd to eskalacja uprawnień.' },
    { id: 'auth-legacy-role', re: "[Rr]ole\\s*[!=]==\\s*'(?:admin|facility_manager|caregiver|paramedic)'|'(?:facility_manager|caregiver|paramedic)'|'(?:org|super)_admin',\\s*'admin'", appliesTo: 'apps/.*\\.(tsx|ts)$', msg: 'Dawne role (admin, facility_manager, caregiver, paramedic) usunięte 2026-10-26. Role wyłącznie z kontraktu (ROLES): super_admin, org_admin, nurse, legal_guardian, family.' },
    { id: 'ui-hand-built-person-name', re: "first_name(?: as string)?\\} \\{[^}]*last_name|\\$\\{[^}]*\\bfirst_name\\b[^}]*\\} \\$\\{[^}]*\\blast_name\\b", appliesTo: 'apps/.*\\.(tsx|ts)$', allowIn: ['lib/person-name.ts'], msg: 'Imię i nazwisko wyłącznie przez formatPersonName (lib/person-name) — format „Nazwisko Imię” (decyzja Michała 2026-10-26).' },
    // ADR-020: skala szablonu — text-xs (12px) dozwolony, mniejsze rozmiary zabronione
    { id: 'ui-micro-font', re: '\\btext-\\[(?:[0-9]|1[01])(?:\\.\\d+)?px\\]', appliesTo: 'apps/.*/(components|app|lib)/.*\\.(tsx|ts)$', allowIn: ['globals.css', 'tokens'], msg: 'ADR-020: tekst poniżej 12px. Najmniejszy dopuszczalny rozmiar to text-xs (12px).' },
    // ADR-018: cel dotykowy wyłącznie z tokenu kontraktu (min-h-touch / min-w-touch), nigdy liczba wpisana na sztywno
    { id: 'ui-touch-target-token', re: '\\bmin-[hw]-(?:1[0-2]|\\[(?:3[0-9]|4[0-9]|5[0-6])px\\])(?![\\w-])', appliesTo: 'apps/.*/(components|app|lib)/.*\\.(tsx|ts)$', allowIn: ['globals.css', 'tokens'], msg: 'ADR-018: cel dotykowy wpisany na sztywno. Użyj min-h-touch / min-w-touch (token z contracts/design.contract.mjs).' },
    // Standard ekranu (ADR-017, audyt UI Michała): wspólne komponenty i tabela jako widok domyślny.
    // allowIn poza patterns/ i ui/ to zastany dług z 2026-10-29 — nowych wpisów nie dopisujemy, tylko je usuwamy.
    // WO-NFR-PERF-SCREEN-LOAD etap 2: jedna weryfikacja tożsamości na renderowanie — getCurrentUser (React.cache)
    { id: 'perf-single-auth', re: 'auth\\.getUser\\(', appliesTo: 'apps/web/src/app/\\((admin|staff|family)\\)/.*(page|layout)\\.tsx$', msg: 'Wydajność (WO-NFR-PERF-SCREEN-LOAD): w layoutach i stronach paneli użyj getCurrentUser() z lib/supabase/current-user — jedna weryfikacja sesji na żądanie zamiast kilku.' },
    // NFR-UI-06 / UI-TERMINOLOGY: słownik UI_TERMINOLOGY z kontraktu (presentation.contract.mjs) — placówka zamiast
    // ośrodka, „Kierownik placówki” zamiast „administrator placówki”, pisownia zdaniowa (bez „Struktura Placówki”).
    // Spójność ze słownikiem pilnuje tests/logic/ui_terminology_rule.test.ts. „pensjonariusz” (formalOnly) dozwolony tylko w dokumentach RODO (zgody).
    { id: 'ui-terminology', re: '(?:[Pp]ensjonariusz|[Oo]środ|[Mm]ieszka(?:niec|ńc)|[Rr]ezydent|[Dd]om(?:u|em|y|ów)? opieki|\\bDPS\\b|[Zz]akład(?:u|zie|y|ów)? opiekuńcz|[Pp]ojemno[śs]|[Aa]dministrator(?:a|em|owi|zy|ów)? (?:placówk|ośrod)|[a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ] Placówk)', appliesTo: 'apps/web/src/.*\\.(ts|tsx)$', allowIn: ['.test.', '.stories.', 'app/(family)/consents/page.tsx', 'components/auth/RegisterConsentsSection.tsx'], msg: 'NFR-UI-06: termin spoza słownika UI_TERMINOLOGY. Używaj: placówka (nie ośrodek), Kierownik placówki (ROLES.label), limit miejsc (nie pojemność), pisownia zdaniowa (Struktura placówki).' },
    { id: 'ui-default-view-table', re: "useViewPreference\\(\\s*[^,()]+,(?!\\s*'table')", appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', msg: 'Standard ekranu: lista z przełącznikiem widoku startuje od tabeli — drugi argument useViewPreference to literał \'table\' (nie zmienna).' },
    // scope 'file': lista kart (ObjectCard w pętli) musi mieć w tym samym pliku widok tabeli — ListViewFrame albo useViewPreference
    { id: 'ui-list-needs-table-view', scope: 'file', re: '(?<![\\s\\S])(?![\\s\\S]*\\b(?:ListViewFrame|useViewPreference)\\b)[\\s\\S]*\\.map\\([\\s\\S]*<ObjectCard\\b', appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', allowIn: ['components/patterns/', 'components/ui/', 'components/reports/DailyReportGrid.tsx'], msg: 'Standard ekranu: lista kart bez widoku tabeli. Użyj ListViewFrame (tabela domyślnie, kafelki jako wybór użytkownika).' },
    // wysokość wiersza, odstępy pionowe i rozmiar tekstu komórek pochodzą z components/ui/table — szerokość (w-*, px-*) i wyrównanie wolno ustawiać
    { id: 'ui-table-cell-size', re: '<Table(?:Row|Cell|Head)\\b[^>]*?className=[^>]*?(?<![\\w-])(?:h-(?:\\d|\\[)|min-h-|py-|pt-|pb-|p-\\d|text-(?:xs|sm|base|lg|xl)\\b|leading-)', appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', allowIn: ['components/patterns/', 'components/ui/', 'components/InvitationsTable.tsx', 'components/facility/BedTableRow.tsx', 'components/facility/RoomTableView.tsx', 'components/reports/DailyReportTable.tsx'], msg: 'Standard tabel: wysokość wiersza, odstępy pionowe i rozmiar tekstu komórek tylko z components/ui/table. Wolno ustawiać szerokość (w-*, px-*) i wyrównanie.' },
    { id: 'ui-own-page-heading', re: '<h1[\\s>]', appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', allowIn: ['components/patterns/', 'components/ui/', 'app/login/', 'app/unauthorized/', 'components/FamilyDashboardClient.tsx', 'components/residents/profile/ResidentProfileHeader.tsx'], msg: 'ADR-017: nagłówek strony wyłącznie przez PageHeader (components/patterns) — jedyny h1 strony.' },
    { id: 'ui-own-status-badge', re: "from ['\"]@/components/ui/badge['\"]", appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', allowIn: ['components/patterns/', 'components/ui/', 'components/AdminSidebar.tsx', 'components/StaffSidebar.tsx', 'components/StaffNotificationBell.tsx', 'components/ResidentInlineCareLevel.tsx', 'components/admission/AdmissionStepBed.tsx', 'components/profile/ProfileSessionsCard.tsx', 'components/residents/profile/ResidentGeneralInfoCard.tsx', 'components/search/CommandPaletteResults.tsx'], msg: 'ADR-017: plakietka statusu wyłącznie przez StatusBadge (components/patterns), tony neutral i brand.' },
    // scope 'file': wzorzec ocenia cały plik, więc hook (który widzi tylko fragment edycji) go pomija — sprawdza verify.sh
    { id: 'ui-own-table-frame', scope: 'file', re: '(?<![\\s\\S])(?![\\s\\S]*\\bTableCard\\b)[\\s\\S]*<Table[\\s>]', appliesTo: 'apps/.*/(components|app)/.*\\.tsx$', allowIn: ['components/patterns/', 'components/ui/', 'components/facility/RoomTableView.tsx', 'components/residents/ResidentsTable.tsx'], msg: 'ADR-017: tabela wyłącznie w ramie TableCard z TableStateRow (components/patterns).' },
  ],

  forbiddenBashPatterns: [
    { re: 'supabase\\s+db\\s+reset', msg: 'Reset bazy skasowałby dane pensjonariuszy i ślad audytowy.' },
    { re: 'prisma\\s+migrate\\s+reset', msg: 'Reset migracji kasuje dane. Użyj migracji przyrostowej.' },
    { re: 'git\\s+push\\s+(-f|--force)', msg: 'Wymuszony push nadpisuje historię. Decyzja należy do człowieka.' },
    { re: 'DROP\\s+(TABLE|SCHEMA|DATABASE)', msg: 'Operacja destrukcyjna na schemacie.' },
    { re: 'TRUNCATE\\s+', msg: 'Czyszczenie tabeli z danymi art. 9.' },
    { re: 'rm\\s+-rf\\s+/(?!tmp)', msg: 'Usuwanie poza katalogiem tymczasowym.' },
    { re: 'vercel\\s+(deploy|--prod)', msg: 'Wdrożenie należy do człowieka.' },
    {
      re: '(?:^|[;&|\\n])\\s*(?:[A-Za-z_][A-Za-z0-9_]*=[^\\s;|&]+\\s+)*(?:(?:[^\\s;|&]*\\/)?pnpm\\s+(?:(?:--filter|-F)\\s+[^\\s;|&]+\\s+)?(?:run\\s+)?test(?::[a-z0-9:_-]+)?|(?:(?:npx|pnpm\\s+exec)\\s+)?(?:[^\\s;|&]*\\/)?playwright\\s+test)(?:\\s+[^\\s;|&]+)*\\s+--(?:\\s|$)',
      msg: 'pnpm v10 przekazuje separator `--` dosłownie do Playwrighta i Vitesta, przez co filtr pliku i `--project` są ignorowane i uruchamia się cała suita testów. Przekazuj argumenty bez `--` (np. `pnpm test:e2e e2e/plik.spec.ts --project=chromium`, `pnpm test:db tests/db/plik.test.ts`).',
    },
  ],
};
