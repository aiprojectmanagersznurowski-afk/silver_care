# Rejestr podmiotów przetwarzających (Art. 28 RODO)

> Dokument dowodowy na potrzeby audytu i IOD. **Nie jest kontraktem egzekwowanym przez bramkę** — zmiana tego pliku nie wymaga okna kontraktowego. Jeśli jednak zmiana zakresu przetwarzania u danego dostawcy ma wpływ na kod (np. włączenie nowego etapu potoku głosowego), odpowiadający wpis w `contracts/integration.contract.mjs` (`PROVIDERS`) musi być zaktualizowany osobno, w oknie kontraktowym.

**Przechowywanie oryginałów.** Podpisane umowy powierzenia (DPA) nie są przechowywane w tym repozytorium. Oryginały leżą w folderze prawnym na Dysku Google (dostęp: Michał, Darek). Ten rejestr zawiera wyłącznie metadane — referencję, zakres, daty — wystarczające do okazania podczas audytu bez ujawniania treści umowy w repozytorium kodu.

**Jak aktualizować.** Nowy wiersz przy każdym nowym dostawcy albo zmianie zakresu istniejącego DPA. Referencja dokumentu musi wskazywać realny numer/identyfikator umowy — nigdy nie zostawiaj wartości przykładowej (`TEST-xxxx`) w gałęzi scalonej do `main`. **Status `PENDING` oznacza, że dostawca nie ma jeszcze podstawy prawnej do przetwarzania rzeczywistych danych na ten zakres** — patrz kolumna „Dopuszczalne dane".

---

## Dostawcy przetwarzający dane osobowe lub dane szczególnej kategorii (art. 9 RODO)

| Dostawca | Zakres przetwarzania | Status DPA | Mechanizm transferu | Referencja DPA | Data podpisania | Zatwierdził | Dopuszczalne dane |
|---|---|---|---|---|---|---|---|
| Groq (GroqCloud) | `TRANSCRIBE` (surowe audio) | ✅ PODPISANE | SCC, zerowa retencja potwierdzona ręcznie w panelu Groq | *(do uzupełnienia realnym numerem)* | 2026-08-27 (ADR-009) | Michał Sznurowski | Rzeczywiste dane pensjonariuszy — zgodnie z ADR-009 |
| Groq (GroqCloud) | `CLASSIFY`, `GENERATE`, `HANDOVER_STRUCTURE`, `TASK_PROPOSE` (klasyfikacja, raport, przekazanie zmiany) | ✅ Customer DPA standardowe | SCC (moduły 2 i 3), Customer DPA z 15.10.2025, zawarte przez akceptację Services Agreement na koncie firmowym; globalna zerowa retencja (potwierdzona 2026-12-03) | Groq Customer DPA, wersja z 15.10.2025 | 2026-12-07 (ADR-024) | Michał Sznurowski i Darek Rink | Rzeczywiste dane pensjonariuszy; raport dla bliskich wyłącznie z transkryptu po redakcji danych medycznych (ADR-007) |

> ✅ **Aktualizacja 2026-12-07 (ADR-024).** Groq jest jedynym zewnętrznym dostawcą AI. Etapy modelu językowego działają na standardowym Customer DPA, a tryb demonstracyjny z ADR-015 został wycofany. Pytania o warunki DPA (strona umowy, limit odpowiedzialności, niespójności terminów) czekają w #348 jako uzupełnienie DPIA.
>
> ⚠️ **Korekta 2026-10-06.** Wcześniejsza wersja tego rejestru błędnie opisywała DPA dla `CLASSIFY`/`GENERATE` jako istniejące (placeholder `TEST-1223` sugerujący gotowy dokument). Po wyjaśnieniu z Michałem: **DPA na te dwa etapy nie jest podpisane.** System dopuszcza ich użycie przez Groq wyłącznie w jawnie włączonym trybie demonstracyjnym, bez rzeczywistych danych pensjonariuszy, do czasu podpisania DPA — zob. ADR-015 (`01-ADR-decisions.md`) i `docs/workorders/INFRA-GROQ-DEMO-INTERIM.md`.

## Dostawcy bez bezpośredniego dostępu do danych szczególnej kategorii

| Dostawca | Zakres przetwarzania | Status DPA | Mechanizm transferu | Referencja DPA | Data podpisania | Zatwierdził | Dopuszczalne dane |
|---|---|---|---|---|---|---|---|
| SMSAPI | Wysyłka SMS: `F1` (powiadomienie bliskich o publikacji raportu, `api/cron/process-outbox`) i `A6` (alert o urządzeniu, które nie wróciło do stacji, do numerów wskazanych przez placówkę) | ✅ PODPISANE | Brak transferu poza EOG — region EU (`PROVIDERS.SMSAPI`, `INFRA-EU-REGION`); SMSAPI w wykazie integratorów UKE | DPA SMSAPI z 23.07.2025 | 2025-07-23 (zawarta przy otwarciu konta SMSAPI) | Michał Sznurowski (region i umowa potwierdzone 2026-12-04) | Numer telefonu odbiorcy i treść bez danych osobowych i zdrowotnych (`assertNoPiiOrHealthData`); `A6` bez linków. Bez danych z art. 9 RODO |

**SMSAPI — dostęp techniczny.** Token `SMSAPI_TOKEN` jest wyłącznie w zmiennych Vercela (typ Sensitive), nie w Supabase ani w repozytorium. Production i Preview (staging) mają osobne tokeny z samym uprawnieniem SMS, więc staging nie wysyła z tokenu produkcyjnego (wdrożone 2026-12-07). Nadawca SMS w kodzie to `SilverCare` (`renderReportPublishedSms`), zarejestrowany w panelu SMSAPI (2026-12-07).

---

## Historia zmian

| Data | Zmiana |
|---|---|
| 2026-10-06 | Utworzenie rejestru. Pierwszy wpis błędnie zakładał podpisane DPA dla `CLASSIFY`/`GENERATE` (placeholder `TEST-1223`). |
| 2026-10-06 | Korekta: DPA dla `CLASSIFY`/`GENERATE` oznaczone jako `PENDING`. Dodany osobny wiersz dla `TRANSCRIBE` (realnie podpisane, ADR-009). Nowy wiersz interim/demo z odniesieniem do ADR-015. |
| 2026-12-07 | Dodany SMSAPI (SMS `F1` i `A6`, region EU, DPA SMSAPI z 23.07.2025) wraz z osobnymi tokenami dla Production i Preview i nadawcą `SilverCare` (#400, #345 F3). |
