# WO: SEC-NO-PII-LOGS — logi zaproszeń bez adresu e-mail i linku zaproszenia (#376)

## Wymaganie
Issue: **#376** (audyt SEC-AI-001, 2026-12-03, P0).
Wymaganie kontraktowe: **`SEC-NO-PII-LOGS`** (`requirements.contract.mjs:172`, źródło NFR-SEC-01, ADR-008, risk HIGH):
- AC1 „Kod nie loguje obiektów zawierających dane pensjonariusza”,
- AC2 „Obsługa błędów operuje na identyfikatorach UUID i kodach technicznych”,
- AC3 „Bramka blokuje logowanie zmiennych o nazwach wskazujących na dane osobowe”.

Powiązane: `ADM-INVITE` (SC-ADM-08), story `NFR-SEC-01` w `KANONICZNA_SPECYFIKACJA_USER_STORIES.md`. Nie zmienia zakresu funkcji, więc story bez zmian. Okno kontraktowe niepotrzebne.

## Stan wyjściowy (sprawdzony 2026-12-04, `eed6d7ed`)
| Miejsce | Co trafia do logu |
|---|---|
| `apps/web/src/lib/org-admin-invite.ts:48` | cały obiekt `linkErr` z Supabase Auth |
| `org-admin-invite.ts:77` | **adres e-mail administratora** (`${adminEmail}`) |
| `org-admin-invite.ts:80` | pełna treść odpowiedzi Mailtrap (może zawierać adres odbiorcy) |
| `org-admin-invite.ts:83`, `:91` | cały obiekt wyjątku |
| `org-admin-invite.ts:86` | **link zaproszenia** (`${inviteUrl}`) z `action_link`, który daje dostęp do konta |
| `apps/web/src/lib/family-invite-helpers.ts:76` | pełna treść odpowiedzi Mailtrap |
| `family-invite-helpers.ts:82` | cały obiekt wyjątku |

Bramka `adr008-pii-logging` (`tools/sc.config.mjs:82`) nie wyłapuje `${adminEmail}` ani `${inviteUrl}`: wzorzec jest wrażliwy na wielkość liter i wymaga granicy słowa przed `email`, a `inviteUrl`/`link` w ogóle nie ma na liście. Stąd luka wobec AC3.

Link zaproszenia jest już zwracany wywołującym (`sendAdminInviteEmail` → `CreateOrgSuccessBanner`, `ResendAdminInviteButton`), więc usunięcie logu `[MOCK EMAIL]` nie odbiera deweloperowi linku w trybie lokalnym.

## Zakres (3 pliki)
1. **RED:** `tests/logic/sec_invite_logs_no_pii.test.ts` (`@REQ: SEC-NO-PII-LOGS`). Mocki: `@/lib/supabase/admin` (`generateLink` zwraca syntetyczny `action_link`), globalny `fetch` (Mailtrap), szpieg na `console.log/info/warn/error/debug`. Przypadki:
   - `sendAdminInviteEmail`: wysyłka udana, odpowiedź Mailtrap ≠ 2xx z treścią zawierającą adres, wyjątek `fetch`, brak `EMAIL_PROVIDER_KEY`, błąd `generateLink`.
   - wysyłka zaproszenia rodziny z `family-invite-helpers.ts`: odpowiedź ≠ 2xx z adresem w treści, wyjątek `fetch`.
   - Asercja dla każdego przypadku: żadne wywołanie `console.*` nie zawiera adresu e-mail, `action_link`, `inviteUrl` ani tokenu. Dodatkowo: wynik funkcji się nie zmienia (`inviteUrl`, `emailSent`, `error`), czyli brak regresji zachowania.
2. **GREEN:** `org-admin-invite.ts` i `family-invite-helpers.ts`:
   - sukces: `[ADMIN_INVITE] sent` (bez adresu); log `[MOCK EMAIL]` z linkiem usunięty, a w jego miejsce `[ADMIN_INVITE] skipped: no EMAIL_PROVIDER_KEY`,
   - odpowiedź ≠ 2xx: tylko `status` HTTP, bez treści odpowiedzi,
   - wyjątki i błąd `generateLink`: nazwa i kod techniczny (`err.name`, `err.code`/`status` jeśli są), bez całego obiektu i bez `message`, które może zawierać adres.
   - Pomocnik do bezpiecznego opisu błędu wewnątrz tych plików (bez nowego modułu, żeby zmieścić się w 3 plikach).

Brak zmian w UI, więc E2E nie dotyczy (CLAUDE.md wymaga E2E dla `apps/web` przy zmianie widoku lub interakcji).

## Poza zakresem (zgłosić osobno)
- Logowanie całych obiektów błędów w `api/family/invite/route.ts:87,110,198`, `api/staff/invite/route.ts:78,93,133` i `actions/organizations.ts:53,70,106,174,220,243`. Ten sam wzorzec, inne pliki, ponad limit 3 plików.
- Uszczelnienie reguły bramki `adr008-pii-logging` (patrz WYMAGA DECYZJI).

## Granice i ryzyka
- **RODO art. 9 / ADR-008:** zmiana wyłącznie zmniejsza ilość danych w logach. Nie zmienia treści e-maili, tokenów ani odpowiedzi API.
- **Diagnostyka:** po zmianie błąd Mailtrap widać tylko jako status HTTP. Treść odpowiedzi jest dostępna w panelu Mailtrap. To akceptowalna strata.
- Pliki po zmianie poniżej 250 linii (dziś 167 i ok. 90).

## Weryfikacja
`node tools/sc-phase.mjs red` → `pnpm test tests/logic/sec_invite_logs_no_pii.test.ts` (czerwony) → GREEN → `node tools/sc-phase.mjs green` → `bash scripts/verify.sh --full` → `/sc-review` → PR do `staging` z `Closes #376` → `node tools/sc-pr-handoff.mjs 376 --pr <nr>`.

## WYMAGA DECYZJI
1. **Uszczelnienie bramki (AC3).** Reguła `adr008-pii-logging` nie wyłapuje `${adminEmail}` ani linków zaproszeń, więc ten sam błąd może wrócić. Poprawka (wzorzec bez rozróżniania wielkości liter, dopuszczający przedrostek, oraz `inviteUrl|action_link|token|link`) to zmiana `tools/sc.config.mjs` z przypadkiem w selftestach bramki, czyli czwarty plik. Opcje:
   - **(A, rekomendowane)** osobne issue i osobny PR zaraz po tym. Ten Work Order zostaje w limicie 3 plików.
   - (B) w tym samym zadaniu, z przekroczeniem limitu 3 plików.
