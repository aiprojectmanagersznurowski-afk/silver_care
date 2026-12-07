# WO: Groq jedynym dostawcą AI, mniej zmiennych AI, prawdziwy model w raporcie (#377, #365)

## Wymaganie

Issues: **#377** (PR #429, draft) i **#365** (Groq dla prawdziwych danych).

Decyzje biznesowe:
- **2026-12-03:** Michał i Darek: pilotaż na Groq także dla prawdziwych danych (#365).
- **2026-12-07:** Michał: rezygnujemy z Mistrala, bo nie może przetwarzać danych medycznych. Zostaje tylko Groq.

Wymagania kontraktowe, których dotyczy zmiana:

| ID | Gdzie dziś | Stan względem decyzji |
|---|---|---|
| `SEC-AI-LLM-EGRESS` | gałąź #429 (`requirements.contract.mjs:250`) | AC6 („slot EOG przyjmuje tylko region EU”) i AC7 („fallback demo wyłączony w real”) zakładają Mistrala |
| `INFRA-GROQ-TRANSCRIPTION` | staging (`:248`) | AC3 „Model generujący raport dla bliskich działa w infrastrukturze UE, nie w Groq” — **sprzeczne z decyzją** |
| `INFRA-GROQ-DEMO-INTERIM` | staging (`:249`) | cały wymóg opisuje Groq jako wyjątek demo — **do usunięcia** |
| `INFRA-EU-REGION` | staging (`:247`) | bez zmian. Groq spełnia go jako udokumentowany wyjątek (R22: `transferMechanism`, `exceptionApprovedBy`, `exceptionReason`) |

Rejestr nie ma wymagania, które dziś dopuszcza docelowy stan. Dlatego pracę zaczyna faza **CONTRACT** (okno `SEC-AI-LLM-EGRESS`).

## Stan wyjściowy (gałąź `fix/377-llm-egress-allowlist`, `405c1601`)

**Zmienne AI:** kod czyta 13, a `.env.example` ma jeszcze nieużywaną `LLM_API_KEY`:

| Zmienna | Gdzie czytana | Los |
|---|---|---|
| `GROQ_API_KEY` | `eu-llm-client.ts`, `platform-ai-runtime.ts`, `transcribe/route.ts`, `platform-ai-config.ts` | **zostaje**, jeden klucz do STT i LLM |
| `GROQ_LLM_MODEL` | `eu-llm-client.ts:109` | **zostaje** (opcjonalna, wartość z listy w kontrakcie) |
| `VOICE_DATA_MODE` | `ai-egress.ts`, `transcribe/route.ts` | **zostaje** (`real` / `synthetic`) |
| `VOICE_PRIVATE_STT_URL`, `VOICE_PRIVATE_REDACT_URL` | `voice-private-speech.ts`, `platform-ai-config.ts` | **zostają** |
| `VOICE_PRIVATE_STT_TOKEN`, `VOICE_PRIVATE_REDACT_TOKEN` | `voice-private-speech.ts:25,124`, `platform-ai-config.ts:129`, `transcribe/route.ts:82`, `GlobalConfigDiagnosticsCard.tsx:17` | **scalenie w jedną** (WYMAGA DECYZJI 3) |
| `EU_LLM_API_KEY`, `MISTRAL_API_KEY`, `EU_LLM_ENDPOINT`, `EU_LLM_MODEL` | `eu-llm-client.ts:52-54`, `process/route.ts:24` | usunąć |
| `ALLOW_DEMO_GROQ_FALLBACK` | `eu-llm-client.ts:106` | usunąć: Groq przestaje być trybem demo |
| `REPORT_LLM_MODEL` | `process/route.ts:24` | usunąć (źródło błędu niżej) |
| `VOICE_REAL_DATA_PILOT` | już tylko w testach i ADR | usunąć resztki |
| `LLM_API_KEY` | `.env.example`, `docs/00-PREREQUISITES.md`, `docs/02-SETUP-STEP-BY-STEP.md` | usunąć |

**Klient LLM (`apps/web/src/lib/eu-llm-client.ts`, 214 linii) ma dwie ścieżki:**
- `callEuLlmCompletion` (`/api/voice/process`): Mistral, a bez klucza EU fallback demo na Groq.
- `callEuLlmCompletionWithProvenance` (`voice-report-engine.ts`, raporty kategorii): wyłącznie Mistral, z listą 8 „kanonicznych” modeli `*-eu` i aliasami.

W trybie Groq ten sam klient przy odpowiedzi 404 po cichu próbuje innych modeli (`qwen/qwen3.8-27b`, `openai/gpt-oss-*`, `:154-163`).

**Błąd w zapisie modelu:** `apps/web/src/app/api/voice/process/route.ts:24` ustala `REPORT_LLM_MODEL = REPORT_LLM_MODEL || EU_LLM_MODEL || 'mistralai/mistral-small-24b-instruct-2501'`. Wartość trafia do `daily_reports.ai_model` (`:195`). Raport wygenerowany przez Groq zapisuje więc nazwę modelu Mistrala, a cichy zastępczy model z pętli 404 w ogóle nie zostawia śladu. To fałszywa informacja w polu `AI_PROVENANCE_FIELDS` (`voice.contract.mjs:167`).

## Zakres

### Faza 1: CONTRACT (okno `SEC-AI-LLM-EGRESS`, otwiera Michał w repozytorium głównym i w worktree)

1. **`contracts/integration.contract.mjs`**
   - **`PROVIDERS.GROQ`:**
     - etapy `TRANSCRIBE`, `CLASSIFY`, `GENERATE`, `HANDOVER_STRUCTURE`, `TASK_PROPOSE`;
     - `allowedModels` tylko z modeli produkcyjnych Groq, bez „preview”, bo DPA nie obejmuje usług Beta (SA §3.6). Na start: obecny model STT i `llama-3.3-70b-versatile`;
     - `transferMechanism`: „Groq Customer DPA (15.10.2025), SCC moduły 2 i 3”;
     - `zeroRetention: true` (Global ZDR potwierdzony 2026-12-03);
     - `exceptionApprovedBy`: „Michał 2026-12-03 (#365), 2026-12-07”;
     - nowe `exceptionReason`.
   - **Usunąć `GROQ_DEMO_LLM`.**
   - **`AI_EGRESS`:**
     - usunąć `MISTRAL_CHAT`;
     - usunąć uwagę o „slocie EOG”;
     - `GROQ_CHAT` bez dopisku o warunku scalenia.
   - **Nowe `AI_ENV`:** sześć dozwolonych nazw z rolą i flagą `secret`, czyli jedno źródło prawdy dla `.env.example`, karty diagnostyki i bramki.
2. **`contracts/requirements.contract.mjs`**
   - **`INFRA-GROQ-TRANSCRIPTION`:**
     - nowa treść: „Groq jest jedynym zewnętrznym dostawcą AI (TRANSCRIBE i etapy LLM), transfer na SCC z zerową retencją”;
     - AC3 zastąpione kryterium „Raport dla bliskich powstaje w Groq wyłącznie z transkryptu po REDACT (ADR-007)”.
   - **`INFRA-GROQ-DEMO-INTERIM`: usunąć.** Trzy jego kryteria warte zachowania przenieść do `SEC-AI-LLM-EGRESS`:
     - MEDICAL tylko na `HANDOVER_STRUCTURE` i `TASK_PROPOSE`, nigdy na `GENERATE`;
     - ta sama ścieżka kodu dla każdej organizacji;
     - log bez PII i bez treści promptu.
   - **`SEC-AI-LLM-EGRESS`:**
     - usunąć AC6 i AC7;
     - dodać „Kod czyta wyłącznie zmienne AI z `AI_ENV`”;
     - dodać „`daily_reports.ai_model` zawiera model faktycznie użyty w żądaniu, w postaci `groq/<model>`”;
     - dodać „Brak modelu zastępczego: odpowiedź 404 kończy się błędem, nie próbą innego modelu”.
3. Codegen (`pnpm sc:codegen` albo odpowiednik), `docs/architecture/generated/CONTRACTS.md`.
4. **Dokumenty w tym samym PR:**
   - **ADR-024** przepisany: Groq jedynym dostawcą AI. Zastępuje ADR-015, część ADR-021 o Groq i ograniczenie ADR-009 do TRANSCRIBE. Musi podać powód odrzucenia Mistrala ze źródłem (WYMAGA DECYZJI 4).
   - **Story `NFR-SEC-08`**, wersja dokumentu 2.31, bo #426 zajmuje 2.30.
   - **`docs/REJESTR_PODMIOTOW_PRZETWARZAJACYCH.md`:** wiersz 16 zmienia się z PENDING na „Customer DPA standardowe, od akceptacji SA”.
   - **`.claude/CLAUDE.md`, sekcja „Potok głosowy”:** „klasyfikacja w modelu UE (DPA, zero retencji)” zmienia się na „klasyfikacja w Groq (DPA, SCC, zero retencji)”.

### Faza 2: RED

| Plik | Zmiana |
|---|---|
| `tests/logic/sec_ai_llm_egress.test.ts` | Lista endpointów bez Mistrala. Adres `api.mistral.ai` odrzucany na każdym etapie. Brak `GROQ_API_KEY` kończy się odmową bez żądania. 404 nie wywołuje drugiego żądania. `callLlmCompletion` zwraca `model` równy wysłanemu w treści żądania. |
| `tests/logic/voice_process_provenance.test.ts` (nowy) | `/api/voice/process` przekazuje do `saveProcessedVoiceDraft` `aiModel` z wyniku wywołania modelu, a nie ze zmiennej środowiskowej. Przypadek: ustawione `EU_LLM_MODEL=mistral-…` nie zmienia zapisu. |
| `tests/logic/infra_groq_demo_interim.test.ts` | usunąć, bo wymaganie znika. Przypadki MEDICAL na `GENERATE` i „ta sama ścieżka” przenieść do `sec_ai_llm_egress` |
| `tests/logic/infra_voice_pilot_egress.test.ts`, `voice_fidelity.test.ts`, `platform_ai_config.test.ts` | usunąć ustawianie `EU_LLM_*`, `MISTRAL_API_KEY`, `ALLOW_DEMO_GROQ_FALLBACK` i `VOICE_PRIVATE_REDACT_TOKEN`. Asercje oczekują Groq, a w testach VPS jednego tokenu. |
| `tools/sc.config.mjs` (selftest reguły) | nowa reguła `ai-env-allowlist`: `process.env.<nazwa>` z wzorca AI (`LLM`, `GROQ`, `MISTRAL`, `VOICE_PRIVATE`, `VOICE_DATA`, `VOICE_REAL`) spoza `AI_ENV` jest błędem bramki |

### Faza 3: GREEN

| Plik | Zmiana |
|---|---|
| `apps/web/src/lib/eu-llm-client.ts` → `llm-client.ts` (`git mv`) | Jedna konfiguracja: `aiEgressUrl('GROQ_CHAT')`, `GROQ_API_KEY`, `GROQ_LLM_MODEL` sprawdzany względem `allowedModels`. Jedna funkcja `callLlmCompletion()`, która zwraca `{ text, model: 'groq/<model>' }`. Usunąć listę modeli `*-eu`, aliasy, `isEuEndpoint`, fallback demo, pętlę modeli zastępczych i region `US_DEMO_INTERIM`. Dzisiejszy minimalny limit 1500 tokenów dla Groq (`:152`) przenieść jako jawną wartość, żeby długość raportów się nie zmieniła. |
| `apps/web/src/lib/ai-egress.ts` | Bez parametru `region` i bez opakowania `[EU-LLM-REGION]` |
| `apps/web/src/app/api/voice/process/route.ts` | Usunąć stałą `REPORT_LLM_MODEL`. `aiModel` z wyniku `callLlmCompletion` dla raportu bliskich, a dla `no_data` znacznik bez modelu, jak w `voice-report-engine.ts:174`. |
| `apps/web/src/lib/voice-report-engine.ts` | Import i nazwa funkcji |
| `apps/web/src/lib/voice-private-speech.ts`, `platform-ai-config.ts`, `app/api/voice/transcribe/route.ts`, `components/admin/GlobalConfigDiagnosticsCard.tsx` | Jeden token VPS. Karta diagnostyki bierze nazwy i opisy z `AI_ENV`. |
| `.env.example`, `apps/web/.env.example` | Tylko 6 zmiennych AI z `AI_ENV`. **Uwaga:** w repozytorium głównym leżą niezacommitowane zmiany Michała w `.env.example`, więc przed edycją trzeba je scalić albo zacommitować. |
| `docs/architecture/VOICE_SHIFT_REPORTING_PIPELINE.md`, `docs/00-PREREQUISITES.md`, `docs/02-SETUP-STEP-BY-STEP.md` | Tabela konfiguracji i instrukcje zgodne z `AI_ENV` |

### Faza 4: VERIFY

```bash
node tools/sc-phase.mjs green
pnpm test tests/logic/sec_ai_llm_egress.test.ts tests/logic/voice_process_provenance.test.ts
bash scripts/verify.sh --full
pnpm test:e2e e2e/voice-note.spec.ts --project=chromium
grep -rn "EU_LLM_\|MISTRAL_API_KEY\|ALLOW_DEMO_GROQ_FALLBACK\|REPORT_LLM_MODEL\|VOICE_REAL_DATA_PILOT\|VOICE_PRIVATE_REDACT_TOKEN" apps packages contracts tools tests e2e   # oczekiwany pusty wynik poza archiwum WO
```

Na koniec `/sc-review` (szczególnie: granica MEDICAL przed `GENERATE`, brak treści promptu w logach), PR #429 z draftu do review i `Closes #377`, `Closes #365`. Potem `node tools/sc-pr-handoff.mjs 377 --pr 429`.

### Faza 5: konfiguracja (człowiek, po scaleniu)

Kolejność w Vercelu (staging, potem produkcja):
1. Przed scaleniem dodać `VOICE_PRIVATE_TOKEN` (jeśli decyzja 3 = nowa nazwa).
2. Po wdrożeniu usunąć `EU_LLM_API_KEY`, `MISTRAL_API_KEY`, `EU_LLM_ENDPOINT`, `EU_LLM_MODEL`, `REPORT_LLM_MODEL`, `ALLOW_DEMO_GROQ_FALLBACK`, `VOICE_REAL_DATA_PILOT`, `VOICE_PRIVATE_STT_TOKEN`, `VOICE_PRIVATE_REDACT_TOKEN`.
3. Klucz Mistrala unieważnić w konsoli Mistrala.

## Poza zakresem

- **Historyczne wiersze `daily_reports.ai_model`** z nazwą Mistrala dla raportów, które napisał Groq. Danych nie poprawiamy wstecz, bo nie wiemy, który wiersz jest błędny. Opis znanego błędu idzie do ADR-024.
- **Komentarz kolumny `daily_reports.ai_model`** („europejskiego modelu AI”, migracja `20260924100000`) wymaga nowej migracji z `COMMENT ON`. To osobne issue, bo migracje uruchamia CI.
- **`tools/sc-update-trello-pipeline.mjs`** wspomina `REPORT_LLM_MODEL`. Trello jest tylko do odczytu, więc narzędzie do przeglądu przy porządkach.
- **Rotacja kluczy (#425):** zaparkowana.
- **Pytania do kancelarii o DPA Groq** (Groq UK jako strona, limit 5000 USD dla Beta i darmowego planu, SA §4.3 i §6.3, niespójności 180/30 dni i prawa właściwego) trafiają do #348 jako komentarz, nie do kodu.

## Granice i ryzyka

- **MDR:** redakcja MEDICAL przed `GENERATE` i post-filtr bez zmian. Zmienia się dostawca, a nie potok. Test przeniesiony z `infra_groq_demo_interim` pilnuje, że MEDICAL nie trafia na `GENERATE`.
- **RODO:** po zmianie wszystkie etapy LLM wysyłają dane art. 9 do USA na SCC. To świadoma decyzja, a ADR-024 i rejestr podmiotów muszą to mówić wprost.
- **Brak drugiego dostawcy:** awaria lub limit Groq zatrzymuje generowanie raportów. Kolejka z #437 ma pominąć etap bez zużywania prób. Brak danych daje jawną informację o braku raportu, bez wymyślania treści.
- **Limit 3 plików:** ta zmiana go przekracza (WYMAGA DECYZJI 2).
- **Konflikty:** #426 (wersja story 2.30) i #437 (`platform-ai-runtime.ts`, `platform_ai_config.test.ts`) powinny wejść pierwsze, a #429 potem zrobi rebase.

## WYMAGA DECYZJI

1. **Czy scalenie #429 czeka na TIA od kancelarii (#348)?**
   - Za tym przemawia komentarz w kontrakcie #429 i ADR-024: „warunek scalenia: TIA od kancelarii”.
   - Przeciw temu przemawia decyzja Michała z 2026-12-04 w #365, która uznała warunki F4 (w tym ocenę transferu) za spełnione, ale tylko dla TRANSCRIBE.
   - (A) czekamy na TIA dla etapów LLM, a PR zostaje gotowy, ale bez scalenia;
   - (B) decyzja z 2026-12-04 obejmuje też LLM, więc scalamy po review Darka.
2. **Limit 3 plików.** Usunięcie zmiennej psuje każdy test, który ją ustawia, a usunięcie `MISTRAL_CHAT` z kontraktu psuje kompilację kodu, który go używa. Fazy 1–3 nie dzielą się więc na zielone PR-y po 3 pliki.
   - **(A, rekomendowane)** jeden PR #429 jako globalny refaktor konfiguracji (wyjątek z CLAUDE.md), z osobnymi commitami CONTRACT / RED / GREEN;
   - (B) #429 tylko z klientem LLM i kontraktem, a scalenie tokenu VPS i `.env.example` w drugim PR. Nadal ponad 3 pliki, ale mniejszy diff do review.
3. **Nazwa tokenu VPS.**
   - **(A, rekomendowane)** nowa `VOICE_PRIVATE_TOKEN`. Według komentarza w #365 z 2026-12-03 żadna zmienna `VOICE_PRIVATE_*` nie jest ustawiona w Vercelu, więc zmiana nazwy nic nie psuje. Do potwierdzenia, czy to nadal prawda.
   - (B) zostaje `VOICE_PRIVATE_STT_TOKEN` jako jedyna, mimo że obsługuje też redakcję.
4. **Źródło do ADR-024: dlaczego Mistral odpada.** „Nie może przetwarzać danych medycznych”: czy to zapis z warunków Mistrala (podaj link albo punkt), czy opinia kancelarii? ADR musi wskazać źródło, inaczej decyzja jest nieweryfikowalna dla audytu.
