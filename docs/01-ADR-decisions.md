# Rejestr decyzji architektonicznych — Silver Care

Osiem sprzeczności znalezionych w dokumentach źródłowych, rozstrzygniętych przez Michała 2026-08-27. Każda zamknięta zmianą w kontrakcie i regułą bramki z dowodem żywotności.

**Status: 13 z 13 rozstrzygniętych.** Kontrakt nie ma elementów w statusie propozycji. Walidator zgłasza jedno ostrzeżenie — celowe, patrz ADR-013 — i 24 reguły bramki blokują swoje mutacje.

---

## ADR-001 — Czy ingest Polara jest w MVP ✅

**Sprzeczność.** MVP stawiał dane z opaski jako „źródło prawdy" i punkt pierwszy zakresu. Schemat produkcyjny (`dbschema.txt`, 21 tabel) nie zawierał ani jednej tabeli Polar, a `consent_ledger` miał notatkę „purpose wearable_family_access = hak Fazy 3. MVP: brak ingestu". User stories opisywały kartę komfortu jako pusty stan z komunikatem „funkcja w przygotowaniu".

**Decyzja: ingest jest w MVP.**

**Wykonane.** Dostawca `POLAR` ma status `ACTIVE` w `integration.contract.mjs`, pełne mapowania pól i cztery warunki wstępne zapisu. Kontrakt prezentacji rozstrzyga osobno, co z tych danych widzą bliscy — patrz ADR-005.

---

## ADR-002 — `care_homes` kontra `organizations`, warstwa integracyjna ✅

**Sprzeczność.** Dwa schematy nazywały ten sam byt inaczej: `care_homes` i `patients` w dokumencie Polar, `organizations` i `patients` w schemacie produkcyjnym. Identyfikator `polar_user_id` siedział bezpośrednio na rekordzie pensjonariusza.

**Decyzja.** Rdzeń nazywa się `organizations` i `residents`. Identyfikatory zewnętrzne nie mieszkają na tabelach rdzenia — trafiają do warstwy pośredniej, bo dostawców i systemów źródłowych będzie więcej.

**Wykonane.** Tabele mapujące `external_wearable_links` (klucz rdzenia `resident_id`, klucze zewnętrzne `provider` + `external_user_id` + `external_device_id`) oraz `external_org_links`. Reguła `R06-core-decoupled` blokuje powrót identyfikatora dostawcy do rdzenia. Narzędzie `sc-naming.mjs` skanuje repozytorium pod kątem porzuconych nazw i przepuszcza je wyłącznie w warstwie integracyjnej.

**Dlaczego to ważne.** Gdyby `polar_user_id` został na `residents`, dodanie drugiego producenta oznaczałoby migrację tabeli rdzenia w systemie z danymi artykułu 9 — czyli operację, której najbardziej chce się uniknąć.

---

## ADR-003 — Opiekun prawny to inna rola niż rodzina ✅

**Sprzeczność.** User stories traktowały `legal_guardian` jako jedną z wartości pola `relationship`, obok „córka" i „syn". To zrównywało pokrewieństwo z umocowaniem prawnym. MVP wskazywał to jako ryzyko krytyczne: część pensjonariuszy jest ubezwłasnowolniona, a rodzina nie jest automatycznie uprawniona do zgody na przetwarzanie danych o zdrowiu.

**Decyzja: to dwie różne role o różnych uprawnieniach.**

**Wykonane.** `legal_guardian` i `family` to osobne role w `ROLES`. Lista `CONSENT_GRANTORS` zawiera wyłącznie `resident_self` i `legal_guardian`. Macierz uprawnień nie daje roli `family` zapisu do rejestru zgód.

**Reguły bramki.** `R02-consent-grantor` blokuje dopisanie roli `family` do listy uprawnionych oraz przyznanie jej zapisu w rejestrze. `R03-consent-immutable` blokuje przyznanie komukolwiek `update` lub `delete` na rejestrze zgód — cofnięcie zgody to zapis `revoked_at`, nie edycja historii.

---

## ADR-004 — Zakazane słownictwo ✅

**Sprzeczność.** Kryterium `SC-ADM-03/AC1` zakazywało słowa „pacjent" w interfejsie ze względu na MDR, a schemat nazywał tabelę `patients` i klucz `patient_id`.

**Decyzja.** Identyfikatory techniczne w bazie mogą pozostać angielskie. Zakaz obowiązuje w warstwie widocznej dla użytkownika. Rdzeń i tak przechodzi na `residents` z ADR-002.

**Wykonane.** Lista `FORBIDDEN_UI_TERMS` z zamiennikami i uzasadnieniem. Reguła hooka `adr004-patient-term` blokuje zapis pliku warstwy prezentacji zawierającego to słowo.

**Znalezione przy testowaniu reguły.** Pierwsza wersja wzorca łapała tylko „pacjent" i przepuszczała formę „o pacjencie" — polski miejscownik zmienia temat z `t` na `c`. Wzorzec obejmuje teraz obie formy. Ta luka przeszłaby do produkcji jako działająca reguła.

---

## ADR-005 — Granica MDR: co widzą bliscy (wariant B) ✅

**Sprzeczność.** MVP zakazywał interpretacji medycznej, ale nie rozstrzygał, czy surowe parametry z opaski mogą trafić do portalu. Wytyczne przekazane przez Michała mówią, że parametry życiowe są danymi medycznymi, „jeśli są zestawiane w celu oceny kondycji organizmu".

**Decyzja: wariant B.** Bliscy widzą metryki behawioralne — kroki, czas aktywności, długość i godziny snu. Nie widzą tętna, HRV, tętna spoczynkowego ani wyniku snu. Dane fizjologiczne są zbierane i dostępne personelowi; zakaz dotyczy prezentacji, nie przechowywania.

**Uzasadnienie.** Zgoda z RODO nie zmienia klasyfikacji MDR — to dwa niezależne reżimy. O klasyfikacji decyduje przewidziane zastosowanie. Wykres tętna dzień po dniu istnieje po to, żeby ktoś ocenił, czy z bliskim jest lepiej czy gorzej, i to jest funkcja monitorowania stanu.

**Wykonane.** `FAMILY_VISIBLE_METRICS` jako lista zamknięta (allowlist, nie denylist), `PHYSIOLOGICAL_FIELDS` z dwunastoma polami ukrytymi przed bliskimi, `MDR_GUARDRAILS` z listami dozwolonych i zakazanych sformułowań, przewidzianym zastosowaniem i jedynym dozwolonym wyzwalaczem powiadomień.

**Reguły bramki.** `R04-mdr-family-metrics` blokuje dodanie metryki fizjologicznej do listy widocznej bliskim. `R05-mapping-visibility` pilnuje zgodności między mapowaniem integracji a granicą prezentacji. `R10-no-metric-alarm` blokuje powiadomienie wyzwalane metryką. Hook `adr005-physio-leak` blokuje użycie pola fizjologicznego w plikach warstwy rodziny, `adr005-clinical-language` blokuje język kliniczny w treściach.

**Funkcja czasu wykonania.** Wygenerowany `assertFamilyVisible()` rzuca wyjątkiem, jeśli pole fizjologiczne trafi do warstwy bliskich mimo przejścia bramek statycznych.

---

## ADR-006 — Zero zgadywania tożsamości ✅

**Decyzja.** Model nigdy nie ustala, kogo dotyczy notatka. Frontend przekazuje `resident_id` jako UUID, transkrypt idzie do modelu anonimowy, złączenie następuje w pamięci funkcji brzegowej przed zapisem. Brak identyfikatora kończy się odmową, nie próbą rozpoznania.

**Wykonane.** Siedmioetapowy potok w `voice.contract.mjs` z jawnym wejściem i wyjściem każdego etapu. Reguła `R08-zero-guessing` sprawdza, że etap przechwycenia przyjmuje identyfikator, etap generowania deklaruje anonimowe wejście, a złączenie następuje po generowaniu. Hook `adr006-identity-guess` blokuje kod próbujący rozpoznać tożsamość z transkryptu.

---

## ADR-007 — Dane medyczne usuwane przed modelem i potok klasyfikacji leków ✅

**Zaostrzenie wobec dokumentów.** User stories mówiły, że lek „ląduje w brudnopisie", ale nie precyzowały, że model generujący raport ma go nie widzieć. Wytyczne Michała to zaostrzają: separacja następuje przed wejściem do modelu, nie po.

**Decyzja (architektura potoku głosowego).** Potok realizuje ścisłą separację: maskowanie PII (PESEL/tel/email) przed modelem → klasyfikacja w modelu UE (DPA, zero retencji) ze strukturą `medication_event` (`'taken' | 'refused' | 'missed' | 'none'`) → post-filtr MDR przed zapisem. Transkrypt dzieli się na trzy strumienie przed modelem: `MEDICAL` (usuwany z promptu generującego, zostaje wyłącznie w brudnopisie personelu `daily_logs`), `DISCOMFORT` (ogólny opis w raporcie), `BEHAVIORAL` (podstawa raportu rodziny `daily_reports`).

**Leki i alerty wyłącznie dla personelu (Non-MDR).** Zgodnie z `MEDICAL_CATEGORIES.medication` dane o lekach należą do strumienia `MEDICAL`. Do `daily_reports` (raportu dla bliskich) nigdy nie trafiają nazwy leków, dawki, szablony lekowe ani pole `medication_event`. Pole `medication_event` oraz flaga `medication_alert_requires_confirmation` trafiają wyłącznie do `daily_logs` (tabela personelu) oraz do widoku weryfikacji personelu (`MedicationAlertBanner` w `/voice`), gdzie dla odmów (`refused`) i pominięć (`missed`) wymagane jest świadome potwierdzenie przez personel.

**Blokada ocen klinicznych (Non-MDR) i Fail-Closed RPC.** Post-filtr `validateReportText` blokuje zwroty wartościujące parametry fizjologiczne (`w normie`, `poza normą`, `podwyższone`, `obniżone`). Zapis `daily_logs`, `daily_reports` i statusu szkicu jest atomowy (RPC `process_voice_draft_atomic` w trybie `SECURITY INVOKER` z kontrolą `auth.uid()`, roli JWT oraz RLS, działający w trybie fail-closed bez cichego przechodzenia na nieatomowy zapis).

**Reguły bramki.** `R07-redact-before-llm` sprawdza kolejność etapów i izolację strumienia medycznego. `R13-draft-isolation` blokuje dostęp rodziny do brudnopisów personelu. Hook `adr007-raw-transcript-to-llm` blokuje wysłanie surowego transkryptu do modelu.

---

## ADR-008 — Brak danych osobowych w logach ✅

**Decyzja.** Komponenty backendowe nie przesyłają danych osobowych ani telemetrycznych do konsoli i do zewnętrznego monitoringu. Obsługa błędów operuje na UUID i kodach technicznych.

**Wykonane.** Hook `adr008-pii-logging` blokuje logowanie zmiennych o nazwach wskazujących na dane osobowe. Hook `adr008-pesel-plaintext` wymusza wyłącznie `pesel_hash`. Powiadomienia mają jawne pole `containsPersonalData`, a reguła `R10` blokuje ustawienie go na prawdę.

**Znalezione przy testowaniu reguły.** Pierwsza wersja wzorca blokowała także `console.log(residentId)` — czyli dokładnie to, co `NFR-SEC-01/AC2` wprost zaleca. Wzorzec przepuszcza teraz identyfikatory, blokując nośniki treści.

---

## ADR-009 — Dostawca transkrypcji: Groq, wyjątek od reguły EOG ✅

> **Rozszerzony przez ADR-024 (2026-12-07).** Groq obsługuje także etapy modelu językowego. Wyjątek od reguły EOG obejmuje wszystkie etapy AI.

**Kontekst.** Potok głosowy z ADR-006/ADR-007 potrzebuje dostawcy transkrypcji audio. Padła propozycja Groq (nie mylić z Grok/xAI — dwie różne firmy, Grok nie ma umowy powierzenia i jest pod dochodzeniem trzech europejskich regulatorów, więc odpadł bez dalszej analizy).

**Napięcie.** `INFRA-EU-REGION` wymaga, żeby dane nie opuszczały EOG. Groq ma umowę powierzenia i opcję zerowej retencji, ale podstawowa infrastruktura jest w USA — transfer odbywa się na bazie standardowych klauzul umownych, nie fizycznej rezydencji w Europie.

**Decyzja (Michał, 2026-08-27): Groq jako wyjątek udokumentowany, nie cichy kompromis.** Uzasadnienie ekonomiczne: darmowy poziom (2000 żądań dziennie, osiem godzin audio dziennie) pokrywa całą skalę MVP dla piętnastu do dwudziestu pięciu pensjonariuszy bez żadnego kosztu.

**Wykonane.** `GROQ` dodany do `PROVIDERS` w `integration.contract.mjs` z czterema polami, których nie mają pozostali dostawcy: `transferMechanism`, `exceptionApprovedBy`, `exceptionReason`, `requiresManualZeroRetentionToggle`. Nowe wymaganie `INFRA-GROQ-TRANSCRIPTION`. `INFRA-EU-REGION` uzupełnione o jawne dopuszczenie wyjątku pod warunkiem udokumentowania.

**Wyjątek jest ograniczony do jednego etapu, nie całego potoku.** Groq dotyka wyłącznie `TRANSCRIBE` — zamiany surowego audio na tekst. Klasyfikacja strumieni, redakcja danych medycznych i generowanie raportu dla bliskich (ADR-007) dzieją się już w infrastrukturze europejskiej. Transkrypt trafiający do modelu generującego raport nigdy nie dotyka Groq.

**Nowa reguła `R22-transfer-exception`.** Region różny od EU nie jest sam w sobie błędem — ale bez trzech odnotowanych elementów (mechanizm transferu, kto zatwierdził, uzasadnienie o długości minimum czterdziestu znaków) jest błędem. To rozróżnia świadomy wyjątek od cichego kompromisu: `GARMIN` i `TERRA` mają `region: 'UNKNOWN'` i są zablokowane przez istniejącą regułę `R06`, `GROQ` ma `region: 'US'` i jest dopuszczony wyłącznie dlatego, że niesie ze sobą papiery.

**Operacyjne, nie kodowe.** Zerowa retencja to przełącznik w panelu Groq, którego żaden test jednostkowy nie potwierdzi. `INFRA-GROQ-TRANSCRIPTION` zapisuje to jako kryterium akceptacji wprost, żeby nie zniknęło między kontraktem a wdrożeniem.

**Co pozostaje otwarte.** Limit darmowego poziomu jest hojny, ale nie monitorowany automatycznie — jeśli pilotaż urośnie ponad piętnaście do dwudziestu pięciu osób, ktoś musi zauważyć zbliżający się próg, zanim konto zacznie naliczać opłaty albo odrzucać żądania. To zadanie operacyjne, nie architektoniczne.

**Addendum i korekta (Michał, 2026-10-06).** Wcześniejsza wersja tego addendum twierdziła, że DPA z Groq obejmuje już `CLASSIFY` i `GENERATE`. To było nieprecyzyjne: **DPA na te dwa etapy nie jest podpisane**, jest w trakcie negocjacji. Jedynym realnie podpisanym wyjątkiem pozostaje `TRANSCRIBE`, opisany w głównej treści tego ADR. Rozszerzenie zakresu na `CLASSIFY`/`GENERATE` — tymczasowe, wyłącznie dla danych demonstracyjnych, przed podpisaniem DPA — jest osobną decyzją opisaną w **ADR-015**.

---

## ADR-010 — Tryb autonomiczny ✅

**Decyzja (Michał, 2026-08-27).** Agent pracuje samodzielnie i pyta wyłącznie wtedy, gdy decyzja jest naprawdę wymagana. Przy rozwidleniach wybiera opcję rekomendowaną i kontynuuje.

**Napięcie.** Pełna autonomia w systemie z danymi artykułu 9 obeszłaby zabezpieczenia zbudowane w ADR-003, 005 i 007. Agent, który sam rozstrzyga, czy coś jest daną medyczną albo czy pole może trafić do rodziny, nie ma nad sobą żadnej kontroli poza własnym osądem.

**Rozwiązanie: trzy klasy decyzji i zamknięta lista wyjątków.** `AUTO` decyduje i idzie dalej. `AUTO_LOGGED` decyduje, zapisuje decyzję z odrzuconą alternatywą i idzie dalej. `ESCALATE` zatrzymuje pracę — ale lista wyzwalaczy jest zamknięta, krótka i pilnowana regułą bramki.

**Czternaście domyślnych rozstrzygnięć.** To jest właściwe miejsce na „opcję rekomendowaną": rekomendacja jest zapisana z góry, z uzasadnieniem, a nie wymyślana przez agenta w locie. Obsługa błędu domyślnie zamknięta, migracja zawsze przyrostowa, brak danych pomijany zamiast pokazywany jako zero.

**Pytania zbierane na koniec.** Agent nie przerywa pracy przy pierwszym pytaniu — odkłada je, pracuje dalej nad resztą i przedstawia wszystko w jednej sekcji raportu, każde z rekomendacją, żeby odpowiedź była jednym słowem.

**Trzy próby, potem eskalacja.** Czwarte podejście do tego samego problemu oznacza, że problem jest gdzie indziej.

**Reguła `R23-autonomy-limits`.** Chroni wszystkie pozostałe reguły: sprawdza, że klasa `ESCALATE` faktycznie zatrzymuje pracę, że siedem krytycznych wyzwalaczy jest na liście i że każdy ma uzasadnienie. Bez tej reguły agent mógłby sam sobie poszerzyć uprawnienia, usuwając wyzwalacz z listy. Mutacja usuwa wyzwalacz granicy MDR i sprawdza, czy bramka się zapala.

---

## ADR-011 — System projektowy (Status: ZASTĄPIONE PRZEZ ADR-016 (Historyczne)) ⚠️

**Decyzja (Michał, 2026-08-27).** Styl Apple: czysty, minimalistyczny, oparty na typografii i przestrzeni.

**Krój.** `-apple-system, BlinkMacSystemFont, "Inter", system-ui`. Na urządzeniach Apple daje to prawdziwe SF Pro, na pozostałych Inter — zaprojektowany z tymi samymi proporcjami, przy tekście interfejsowym różnica jest niewidoczna. Zestaw `latin-ext` jest wymagany, bo bez niego polskie znaki diakrytyczne byłyby zastępowane.

**Jedna korekta względem oryginału Apple, świadoma.** Odbiorcą jest tu często osoba starsza albo zaniepokojona. Dlatego bazowy tekst ma 17px zamiast 14px, minimalny kontrast wynosi 4.5:1 także dla tekstu drugorzędnego (Apple wygasza go zwykle do 3:1), a cel dotykowy to 48px zamiast 44px. Minimalizm nie może kosztować czytelności.

**Kolor nie niesie oceny.** Paleta to ciepła biel, skala szarości i jeden kolor akcentu — kojąca zieleń z `NFR-UI-01`. Nigdzie nie ma czerwieni oznaczającej „źle" ani zieleni oznaczającej „dobrze" w kontekście pensjonariusza. To wynika wprost z ADR-005: system nie ocenia stanu. Zieleń jest kolorem marki, czerwień wyłącznie dla błędów technicznych w panelu personelu.

**Metryki jako fakty, bez wykresów.** Zasada `quiet-metrics` w `LAYOUT_PRINCIPLES`. Wykres kroków tydzień po tygodniu to zestawienie w celu oceny kondycji — dokładnie to, czego zakazuje ADR-005. Liczba w karcie nie jest.

**Tokeny generowane, nie przepisywane.** `sc-codegen` emituje `tokens.css` ze zmiennymi CSS, obsługą trybu ciemnego i `prefers-reduced-motion`. Agent nie wpisuje wartości kolorów ani rozmiarów.

**Reguła `R24-design-a11y`.** Sprawdza próg czytelności, obecność zestawu `latin-ext`, kontrast, cel dotykowy, komplet tokenów w obu motywach i obecność zasady o cichej prezentacji metryk. Mutacja zmniejsza bazowy tekst do 14px i sprawdza, czy bramka się zapala.

---

## ADR-012 — Rejestr pokoi i łóżek ✅

**Kontekst.** Schemat produkcyjny miał na rekordzie pensjonariusza trzy luźne pola tekstowe: `room`, `sector`, `floor`. Wystarczały do wyświetlenia informacji, ale nie dawały: ochrony przed literówką w numeracji, policzenia wolnych łóżek ani zablokowania przypisania dwóch osób do tego samego łóżka. Żadna user story nie opisywała samego zarządzania pokojami — luka nie wynikała ze świadomej decyzji, tylko z tego, że temat nie został poruszony w dokumentach źródłowych.

**Decyzja (Michał, 2026-08-27), dwie części.** Pokoje są osobnym rejestrem zarządzanym przez administratora, nie polem tekstowym. Podwójne przypisanie jest twardo zablokowane, nie tylko niezalecane.

**Wykonane.** Nowy kontrakt `facility.contract.mjs` z trzema tabelami: `rooms`, `beds`, `bed_assignments`. Piętro i sektor zostają na pokoju, nie na łóżku — łóżka w jednym pokoju są zawsze na tym samym piętrze, duplikowanie tej informacji na każdym łóżku otworzyłoby drzwi do rozjazdu przy edycji. Numeracja łóżek jest lokalna względem pokoju, nie globalna — „łóżko 1" znaczy co innego w każdym pokoju, tak jak w rzeczywistości.

**Historia, nie nadpisanie.** `bed_assignments` to osobna tabela z `assigned_at` i `unassigned_at`, nie kolumna `bed_id` bezpośrednio na `residents`. Trzeba wiedzieć, kto leżał gdzie i kiedy, nie tylko kto leży teraz — bez historii przeniesienie między pokojami kasowałoby ślad potrzebny choćby przy wyjaśnianiu zdarzenia w konkretnym pomieszczeniu.

**Cztery guardy, każdy z jawną reakcją REJECT.** Łóżko z aktywnym przypisaniem nie przyjmuje drugiego. Pensjonariusz z aktywnym przypisaniem nie dostaje drugiego bez zamknięcia pierwszego — przeniesienie jest jedną operacją w jednej transakcji, zamykającą stare i otwierającą nowe, nigdy dwiema osobnymi krokami. Łóżko i pensjonariusz nieaktywny/zarchiwizowany nie przyjmują nowych przypisań.

**Obłożenie jest polem pochodnym, nie osobno utrzymywaną liczbą.** Widok `room_occupancy` liczy wolne łóżka z aktywnych przypisań przy każdym zapytaniu — nie może rozjechać się z rzeczywistością, bo nie jest kopiowany, tylko wyliczany.

**Reguła `R25-occupancy-integrity`.** Sprawdza obecność wszystkich czterech guardów, że każdy odrzuca naruszenie zamiast je po cichu przyjmować, że niezmiennik jeden-do-jednego jest zapisany jawnie, że rejestr nie jest czytelny dla ról bliskich (numer łóżka jest informacją logistyczną placówki, nie czymś udostępnianym na zewnątrz bez potrzeby) i że widok obłożenia filtruje po aktywnym przypisaniu. Mutacja zmienia reakcję guarda z `REJECT` na `OVERWRITE` i sprawdza, czy bramka się zapala — bo ciche nadpisanie jest gorsze niż brak guarda, wygląda na zabezpieczone, a nim nie jest.

**Dwie reguły hooka.** `adr012-bed-count-write` blokuje ręczny zapis do pola pochodnego. `adr012-assignment-without-close` blokuje tworzenie nowego przypisania poza funkcją przenoszącą albo przyjmującą — otwarcie przypisania bez zamknięcia poprzedniego w tej samej operacji łamie regułę jeden-do-jednego równie skutecznie jak brak guarda w bazie.

**Co pozostaje otwarte.** Wymaganie nie rozstrzyga, czy przypisanie do łóżka jest obowiązkowe przy przyjęciu, czy może nastąpić później — `ADM-RESIDENT-ADD` traktuje brak przypisania jako stan poprawny. Jeśli w praktyce każdy przyjęty pensjonariusz od razu dostaje łóżko, wymaganie da się zaostrzyć, ale to decyzja operacyjna, nie architektoniczna.

---

## ADR-013 — PITR i pgAudit odłożone, audit_logs zostaje ✅

**Kontekst.** `TASK-INFRA-01` wymagał planu Supabase Pro dla dwóch funkcji: odtwarzania do punktu w czasie (PITR) i rozszerzenia `pgAudit` na poziomie bazy. Michał nie chce ponosić tego kosztu na etapie MVP.

**Rozróżnienie, które trzeba było zrobić przed zmianą.** „Audyt" w tym systemie to dwa niezależne mechanizmy, które łatwo pomylić pod jedną nazwą:

| | `TASK-INFRA-01` (PITR/pgAudit) | `SEC-AUDIT-APPEND-ONLY` (`audit_logs`) |
|---|---|---|
| Poziom | Infrastruktura Supabase | Aplikacja, zwykła tabela Postgresa |
| Koszt | Wymaga planu Pro | Darmowy plan wystarcza |
| Co daje | Odtworzenie stanu bazy co do sekundy, log każdego odczytu | Ślad kto/kiedy/dlaczego dla sześciu operacji wrażliwych |
| Od czego zależą | Nic w kontrakcie | `SUP-IMPERSONATION`, `ADM-ARCHIVE`, `CONSENT-REVOKE` |

Obniżenie priorytetu obu naraz cicho pozbawiłoby impersonację super administratora, twarde usunięcie danych i cofnięcie zgody jedynego mechanizmu rozliczalności, jaki mają. Żadne z tych trzech wymagań nie jest opcjonalne przy danych artykułu 9.

**Decyzja (Michał, 2026-08-27): rozdzielić.** `INFRA-PITR` odłożone. `audit_logs` zostaje aktywne, bo nic nie kosztuje i trzy inne wymagania wysokiego ryzyka na nim polegają.

**Wykonane.** Nowy status `DEFERRED` w rejestrze wymagań — piąty obok `TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`. Różni się od `BLOCKED` tym, że nic nie blokuje realizacji, decyzja jest świadomie przesunięta. Wymaga dwóch pól, których nie ma żaden inny status: `deferredReason` i `deferredUntil` — bo „później" bez konkretnego warunku powrotu w praktyce znaczy „nigdy", a rejestr miałby wtedy wymaganie, które wygląda na aktywne, ale nikt go nie zobaczy.

`INFRA-PITR` ma teraz oba pola wypełnione: powód (koszt planu Pro, pokrycie przez `audit_logs` na razie wystarczające) i warunek powrotu (decyzja o skalowaniu poza pilotaż albo pierwszy incydent wymagający odtworzenia stanu bazy co do sekundy).

**Reguła `R19-req-shape` rozszerzona.** Status `DEFERRED` bez `deferredReason` albo bez `deferredUntil` jest błędem, nie ostrzeżeniem — inaczej odłożenie stałoby się furtką do cichego porzucenia wymagania bez śladu. Wymaganie odłożone poprawnie generuje jawne ostrzeżenie przy każdym uruchomieniu walidatora, więc nie zniknie z pola widzenia mimo że nie blokuje bramki. Mutacja usuwa `deferredUntil` i sprawdza, czy bramka się zapala.

**`SEC-AUDIT-APPEND-ONLY` przepisane, żeby rozróżnienie było jawne w samym kontrakcie**, nie tylko w tym dokumencie — treść wymagania teraz wprost mówi, że nie zależy od PITR/pgAudit.

**Koszt na etapie MVP: zero złotych za Supabase**, obok wcześniej ustalonego zera za Groq (ADR-009). Jedyne stałe koszty to dostawcy, których nie da się uniknąć — model językowy, SMS, e-mail.

---

## ADR-014 — Skala szablonu shadcn-admin zamiast skali 17px/48px (Status: ZASTĄPIONE PRZEZ ADR-016 (Historyczne)) ⚠️

**Kontekst.** Interfejs ma wyglądać jak szablon `next-shadcn-admin-dashboard` (styl shadcn „nova"): tekst interfejsu 14px, przycisk 32px, tabela z wierszem 40px, zwijany pasek boczny. ADR-011 ustalał tekst bazowy 17px i cel dotykowy 48px, a reguła `R24-design-a11y` blokowała wszystko poniżej 16px i 44px. Dopasowanie do szablonu było niemożliwe bez zmiany progu bramki.

**Decyzja (Michał, 2026-10-05).** Skala szablonu wszędzie — także w portalu bliskich i panelu personelu. Świadome obniżenie progu czytelności względem ADR-011 na rzecz spójności z szablonem. Paleta rozszerzona o neutralne tokeny shadcn (pop-over, wejście, sidebar, błąd techniczny) oraz pięć kolorów wykresów.

**Co zostaje bez zmian.**
- Kontrast minimum 4.5:1 (WCAG 2.1 AA) — także dla tekstu drugorzędnego.
- `quiet-metrics` (ADR-005): kolory wykresów służą statystykom placówki w panelu administratora. Żadna metryka pensjonariusza nie jest pokazywana jako wykres trendu — to granica MDR, nie styl.
- Kolor nie niesie oceny stanu pensjonariusza. Czerwień wyłącznie dla błędów technicznych i akcji destrukcyjnych.
- Jedna rodzina krojów, karty bez cienia (obwódka zamiast cienia jest zgodna z szablonem).

**Zgodność z `UI-ACCESSIBILITY` (WCAG 2.1 AA).** WCAG 2.1 AA nie narzuca minimalnego celu dotykowego (2.5.5 to poziom AAA). WCAG 2.2 AA (2.5.8) wymaga 24px — 32px go spełnia. Tekst 14px przy zachowanym kontraście i działającym powiększeniu do 200% spełnia AA.

**Reguła `R24-design-a11y` zmieniona.** Progi: tekst bazowy ≥ 14px, każdy stopień skali ≥ 12px, cel dotykowy ≥ 32px. Kontrast, `latin-ext`, komplet tokenów w obu motywach i `quiet-metrics` bez zmian. Mutacja zmniejsza teraz tekst bazowy do 12px.

**Ryzyko przyjęte świadomie.** Część odbiorców portalu bliskich to osoby starsze. Jeżeli pilotaż (Marconi, KIDO) pokaże problemy z czytelnością, powrót do skali ADR-011 w portalu bliskich to zmiana tokenów, nie przebudowa komponentów.

**Korekta ADR-014 (2026-10-05): kontrast serii wykresów.** Pomiar po wdrożeniu wykazał, że `chart-3` (2,1:1) i `chart-4` (1,6:1) w trybie jasnym oraz `chart-4` na karcie w trybie ciemnym (2,8:1) nie spełniają progu 3:1 dla elementów graficznych (WCAG 1.4.11). Nowa paleta: jasny `chart-3` #8C8680 (neutralna szarość) i `chart-4` #1F4A3F (głęboka zieleń); ciemny `chart-3` #918B83 i `chart-4` #3F7A69. `chart-1` zostaje akcentem marki. Reguła `R24-design-a11y` sprawdza teraz kontrast każdej serii na `bg` i `surface` w obu motywach, a selftest ma mutację, która przywraca zbyt jasną serię. Serie rozróżnia też podpis lub legenda — kolor nie jest jedynym nośnikiem informacji.

---

## ADR-015 — Groq jako tymczasowy dostawca CLASSIFY/GENERATE na czas demo, przed podpisaniem DPA ⚠️

> **Zastąpiony przez ADR-024 (2026-12-07).** Groq obsługuje etapy LLM jako dostawca z umową, a nie jako wyjątek demo.

**Kontekst.** ADR-009 zatwierdza Groq wyłącznie dla etapu `TRANSCRIBE` (surowe audio), z podpisanym DPA i SCC. Klasyfikacja strumieni i generowanie raportu dla bliskich (`CLASSIFY`, `GENERATE`) pozostają w infrastrukturze UE (Mistral AI) — PR #38 usunął nawet cichy fallback do Groq na tych etapach i zastąpił go jawnym błędem przy braku klucza EU.

Przed prezentacjami i demo dla potencjalnych klientów (Marconi, KIDO) potrzebny jest działający generator raportu, a klucz do europejskiego dostawcy (Mistral) nie jest jeszcze skonfigurowany na produkcji (karta Trello #146). DPA z Groq obejmujące `CLASSIFY`/`GENERATE` **nie jest podpisane** — jest w trakcie negocjacji (stan na 2026-10-06, zob. `docs/REJESTR_PODMIOTOW_PRZETWARZAJACYCH.md`).

**Napięcie.** Bez klucza EU system odmawia generowania raportu (zgodnie z projektem z PR #38) — co jest poprawne dla produkcji z prawdziwymi danymi pensjonariuszy, ale blokuje demo na danych syntetycznych, gdzie żadne dane szczególnej kategorii realnej osoby nie są w grze.

**Decyzja (Michał, 2026-10-06).** Dopuszczony tymczasowy, jawnie włączany wyjątek: gdy brak klucza EU, a zmienna środowiskowa `ALLOW_DEMO_GROQ_FALLBACK` jest ustawiona na `true`, `CLASSIFY`/`GENERATE` mogą korzystać z Groq. Warunki, które odróżniają to od cichego przywrócenia PR #38:

1. **Dwie oddzielne zmienne.** Sama obecność `GROQ_API_KEY` (używanego już do `TRANSCRIBE`) nie wystarcza — potrzebna jest druga, jawna `ALLOW_DEMO_GROQ_FALLBACK=true`. Nikt nie aktywuje tego przypadkiem.
2. **Wyłącznie dane syntetyczne/demonstracyjne.** Zakaz używania tego trybu z prawdziwymi danymi pensjonariuszy do czasu podpisania DPA. To ograniczenie jest operacyjne (dokumentacja, procedura wyłączania przed pracą z danymi klienta), nie wymuszone technicznie w tym PR-ze — podobnie jak zerowa retencja Groq dla `TRANSCRIBE` w ADR-009 jest przełącznikiem w panelu, nie kodem.
3. **Każde użycie zostawia ślad.** Wywołanie w trybie demo loguje ostrzeżenie po stronie serwera (bez treści promptu i bez PII), żeby było widoczne w logach Vercel, że dany raport powstał poza EOG.
4. **Domyślnie wyłączone.** Bez `ALLOW_DEMO_GROQ_FALLBACK=true` zachowanie jest identyczne jak po PR #38 — jawny błąd `[EU-LLM-CONFIG]`, zero cichego fallbacku.

**Wykonane.** Nowy wpis `GROQ_DEMO_LLM` w `PROVIDERS` (`integration.contract.mjs`), `status: 'ACTIVE'`, `region: 'US'`, z `transferMechanism` jawnie stwierdzającym brak DPA, `exceptionApprovedBy: 'Michal, 2026-10-06'` i `exceptionReason` opisującym ograniczenie do danych syntetycznych. Nowe wymaganie `INFRA-GROQ-DEMO-INTERIM`. Reguła `R22-transfer-exception` wymusza te same trzy pola co dla `TRANSCRIBE` — nawet wyjątek bez DPA musi być udokumentowany, nie cichy.

**Co pozostaje otwarte.** Brak technicznego mechanizmu, który uniemożliwiłby włączenie tej flagi na organizacji z prawdziwymi pensjonariuszami — to zależy od dyscypliny operacyjnej (kto ustawia zmienną na Vercelu i kiedy ją wyłącza). Gdy DPA zostanie podpisane, ten ADR traci status wyjątku: wpis w rejestrze podmiotów przetwarzających zmienia się z `PENDING` na realną referencję, a `GROQ_DEMO_LLM` w kontrakcie można scalić z istniejącym wpisem `GROQ` albo zastąpić stałym wpisem bez słowa „demo".

---

## ADR-016 — Zunifikowana Norma Typografii i Dotyku Mobile-First (16px / min. 14px / 44px) (Status: punkty 1–3 zastąpione przez ADR-020, punkt 4 przez ADR-018) ⚠️

**Kontekst.** W systemie występował rozjazd między historycznymi standardami typografii i dotyku (ADR-011 narzucał bazowy tekst 17px i cel dotykowy 48px, z kolei ADR-014 obniżał skalę do 14px tekstu i 32px przycisków na wzór szablonu shadcn-admin). Skutkowało to niespójnością interfejsów portalu bliskich oraz panelu personelu na urządzeniach mobilnych oraz ryzykiem niedostępności dla personelu w biegu i osób starszych.

**Decyzja (Michał & Darek, 2026-10-16).** Wprowadzenie jednej, spójnej i obowiązującej w całym systemie normy UI Mobile-First zdefiniowanej w `contracts/design.contract.mjs` i egzekwowanej automatyczną bramką jakości w CI (`scripts/verify.sh` Krok 6/10):
1. **Tekst bazowy (body):** 16px (`text-base`).
2. **Minimalny dopuszczalny tekst pomocniczy (secondary/caption):** 14px (`text-sm`).
3. **Bezwzględny zakaz mikro-fontów:** Klasy `text-xs`, `text-[11px]`, `text-[10px]` i mniejsze są surowo zabronione w całym kodzie aplikacji `apps/web`.
4. **Minimalny cel dotykowy (touch target):** 44x44px (`min-h-11 min-w-11` lub `min-h-[44px] min-w-[44px]`) dla wszystkich interaktywnych elementów (przyciski, linki, inputy, pola wyboru). Użycia `min-h-[40px]`, `min-h-[32px]`, `h-8` itp. w elementach interaktywnych są zakazane.
5. **Tokeny generowane:** Źródłem prawdy parametrów są tokeny z kontraktu (`packages/contracts/src/generated/tokens.css`).

**Zgodność:**
- WCAG 2.1 / 2.2 AA (kontrast min. 4.5:1, target size 2.5.8 i 2.5.5).
- Norma Mobile-First eliminuje pomyłkowe stuknięcia u personelu w rękawiczkach lub w biegu oraz zapewnia pełną czytelność dla opiekunów prawnych i bliskich.


---

## ADR-017 — Spójność interfejsu przez wspólne komponenty i egzekwowanie normy UI, bez zmiany stylu (Status: PROPOZYCJA — czeka na akceptację Darka) 📝

**Kontekst.** 2026-10-22 przeprowadzono audyt możliwości wdrożenia systemu UI w stylu 21st.dev: szablonu referencyjnego (kopia MIT `arhamkhnz/next-shadcn-admin-dashboard`, commit `6dd9ab0`) i ogólnego zestawu wdrożeniowego (reguły, hook, kompozyty, wytyczne). Ustalenia:
- **Szablon jest sprzeczny z ADR-016 i ADR-005.** Ma 341 użyć `text-xs` w 93 plikach, domyślny przycisk 32px (`h-8`), 103 kolory spoza tokenów, ekran monitorowania parametrów życiowych z wykresami trendu (`patient-monitoring`), telemetrię `@vercel/analytics`, pobieranie zasobów z CDN i awatary z serwerów zewnętrznych.
- **Reguły zestawu dałyby fałszywe blokady.** Na istniejącym kodzie zablokowałyby 50 z 227 plików UI (głównie `text-white` na kolorze marki), wygenerowany `tokens.css` i bazowy `ui/chart.tsx` z shadcn. Część kompozytów zestawu nie kompiluje się w repo (brak `ui/alert-dialog` i `react-hook-form`).
- **Repo ma już własny system:** `contracts/design.contract.mjs`, ADR-016 i bramkę `scripts/verify.sh` (krok 6). Stan kodu jest dobry: 0 mikro-fontów, 0 kolorów hex w komponentach, 0 surowych `<table>`.
- **Luki w egzekwowaniu:** reguły z `tools/sc.config.mjs` działają tylko w hookach agentów i lokalnym pre-commicie; CI (`verify.sh`) ich nie uruchamia, więc narzędzie bez hooków albo repo bez `core.hooksPath` omija je w całości.

**Decyzja (Michał, 2026-10-22; Darek: do potwierdzenia).**
1. **Styl bez zmian.** Źródłem prawdy pozostaje `contracts/design.contract.mjs` i ADR-016. Nie przyjmujemy stylu, tokenów, `components.json` ani wytycznych szablonu. Zewnętrzne szablony nie trafiają do repozytorium; materiał referencyjny leży poza nim.
2. **Czerwień (`destructive`) wyłącznie dla błędów technicznych.** Nie dla liczników, statusów pensjonariusza ani przycisków usuwania. Opis tokenu w kontrakcie zostaje dostosowany w oknie kontraktowym (`UI-TEMPLATE-ALIGNMENT`).
3. **Dwa tony statusu: neutralny i kolor marki.** Nie wprowadzamy tonu „uwaga/warning”; jeśli konkretny ekran będzie go potrzebował, wymaga to zmiany kontraktu.
4. **Egzekwowanie w istniejących mechanizmach, nie w nowych.** Każda reguła UI trafia jednocześnie do `tools/sc.config.mjs` (hooki Claude Code i Antigravity, pre-commit) i do `scripts/verify.sh` krok 6 (CI, niezależnie od narzędzia). Regułę wprowadzamy jako blokującą wyłącznie wtedy, gdy na `main` ma zero naruszeń, a jej działanie potwierdza test w `tests/logic/`. Pierwsza reguła: zakaz surowej palety Tailwind (np. `bg-amber-500`); `text-white`/`bg-white` na kolorze marki pozostają dozwolone.
5. **Spójność ekranów przez wspólne komponenty.** Celem jest, by każdy ekran składał się z tych samych elementów, przy zachowaniu czytelności z ADR-016. Audyt wykazał powielanie: nagłówek strony w 16 plikach, 21 ręcznie stylowanych plakietek statusu w 12 plikach, 15 tabel z własnymi akcjami i stanami, nieużywane `ui/empty` i `ui/skeleton`. Powstają kolejno, każdy z pilotażem na jednym ekranie: `PageHeader`, `StatusBadge` (dwa tony z pkt 3), wspólne stany listy (pusty, ładowanie, błąd; `UI-FOUR-STATES`) oraz wspólna tabela na `ui/table` z akcjami wiersza o celu dotykowym z ADR-018 (38px). Komponenty są pisane pod to repo; kompozytów zestawu (`ConfirmDialog`, `EmptyState`, `FormField`, `DataTable`) nie przenosimy, bo repo ma odpowiedniki albo nie spełniają ADR-016.
6. **Bez nowych zależności z szablonu** (Radix, Biome, `react-hook-form`, `zod`, `@vercel/analytics` i in.), zgodnie z `DEFAULTS.library_choice`.
7. **Nowy ekran składa się ze wspólnych komponentów.** Zasada trafia do `.claude/CLAUDE.md` i `AGENTS.md`, więc obowiązuje agentów Claude Code i Gemini. Istniejące ekrany są migrowane stopniowo, przy okazji zmian w danym ekranie.

**Konsekwencje.**
- Agenci obu osób (Claude Code i Gemini) dostają te same reguły z jednego miejsca, a CI pilnuje ich niezależnie od narzędzia.
- Bez reguły automatycznej pozostają: czerwień dla elementów niebędących błędem, cele dotykowe `h-6`–`h-9` i kolor w stylach inline. Pilnuje ich recenzja i test E2E `appearance-audit` (dziś poza CI).
- Każdy etap wdrożenia to osobny PR mieszczący się w limicie 3 plików, scalany przez drugą osobę. Pełna migracja istniejących ekranów to szacunkowo 15–20 takich PR, dlatego jest rozłożona w czasie.

---

## ADR-018 — Cel dotykowy 38px: kompromis między ADR-016 (44px) a skalą szablonu (32px) (Status: PROPOZYCJA — wymaga potwierdzenia Darka, zmienia wspólną decyzję) 📝

**Kontekst.** ADR-016 (Michał & Darek, 2026-10-16) ustalił cel dotykowy 44px, odwracając skalę szablonu shadcn-admin (32px, ADR-014) z powodu ryzyka bezpieczeństwa: personel w rękawiczkach lub w biegu pomyłkowo trafia w mniejsze przyciski, a opiekunowie prawni (często starsi) potrzebują większego celu. 2026-10-23 Michał poprosił o przejęcie stylu i proporcji szablonu 21st.dev dla przycisków i filtrów.

**Decyzja (Michał, 2026-10-23; Darek: do potwierdzenia — zmienia wspólną decyzję z ADR-016).**
1. **Cel dotykowy: 38px**, nie 44px (ADR-016) i nie 32px (szablon). Kompromis wybrany świadomie przez Michała po przedstawieniu uzasadnienia bezpieczeństwa z ADR-016.
2. **Jedno źródło wartości.** `contracts/design.contract.mjs` → `ACCESSIBILITY.touchTargetMinimum`. Token CSS `--sc-touch-target` mapowany w `globals.css` na `--spacing-touch` (Tailwind v4), więc kod używa `min-h-touch min-w-touch`, nigdy liczby wpisanej na sztywno.
3. **Bramka aktualizowana w tym samym PR**: `tools/sc-validate.mjs` (R24-design-a11y), `scripts/verify.sh` krok 6, `.claude/CLAUDE.md`, `AGENTS.md`.
4. **Tekst (16px/14px/zakaz mikro-fontów) z ADR-016 punkty 1–3 zostają bez zmian.** Ten ADR dotyczy wyłącznie punktu 4 (cel dotykowy).

**Konsekwencje.**
- Globalny refaktor: każde użycie `min-h-11 min-w-11` i `min-h-[44px] min-w-[44px]` w `apps/web/src/` zamienione na `min-h-touch min-w-touch` — jedno zadanie typu „globalny refaktor tokenów" (wyjątek od limitu 3 plików z CLAUDE.md).
- Do czasu potwierdzenia przez Darka status pozostaje PROPOZYCJA; w razie sporu wygrywa 44px z ADR-016, bo to jego i Michała wspólna decyzja bezpieczeństwa.

---

## ADR-019 — Neutralna paleta szablonu, kolor marki tylko jako akcent, cienie xs (Status: PROPOZYCJA — wymaga potwierdzenia Darka) 📝

**Kontekst.** 2026-10-23 Michał zdecydował: zostajemy na `@base-ui/react` (wygląd stylu „nova” jest ten sam co w wariancie Radix szablonu), przejmujemy układ i komponenty szablonu shadcn-admin z wyjątkiem ekranów klinicznych (ADR-005), a kolory mają być rozłożone jak w szablonie: białe tło w motywie jasnym, prawie czarne w ciemnym, cienie na komponentach. Barwa marki zostaje, ale tylko tam, gdzie jest konieczna.

**Decyzja (Michał, 2026-10-23; Darek: do potwierdzenia).**
1. **Tła i powierzchnie neutralne, wartości szablonu:** jasny `bg`/`surface` `#FFFFFF`, `surface-sunken` `#F5F5F5`, `border` `#E5E5E5`, `sidebar` `#FAFAFA`; ciemny `bg` `#171717`, `surface` `#262626`, `surface-sunken` `#303030`. Paleta „Ciepłe Zaufanie” (ciepła biel, ciepłe szarości) przestaje obowiązywać.
2. **Kolor marki `#2F6F5E` / `#7FBCA8` wyłącznie jako akcent:** akcja główna, element aktywny (w tym wybrany przycisk przełącznika), odnośnik, fokus, serie wykresów placówki. Najechania i aktywne tło pozycji menu (`accent-soft`, `sidebar-accent`) są neutralne.
3. **Tekst drugorzędny `#666666` zamiast `#737373` szablonu** — `#737373` ma na tle `#F5F5F5` kontrast 4,35:1 (poniżej AA). `#666666`: 5,74:1 na bieli, 5,27:1 na tle wyciszonym. W motywie ciemnym `#A1A1A1` (szablon): 5,11–6,94:1.
4. **Cienie jak w szablonie:** `shadow-xs` na kartach i przyciskach głównych (`ELEVATION.card` = Tailwind `shadow-xs`), większe cienie tylko dla warstw nad treścią. Odwraca regułę „karty bez cienia”.
5. Tekst bazowy 16px i minimum 14px (ADR-016) oraz cel dotykowy 38px (ADR-018) bez zmian w tym ADR.

**Konsekwencje.**
- Tokeny zmienione w kontrakcie; mapowanie w `globals.css` (`--accent-foreground`, `--sidebar-accent-foreground`) przechodzi z koloru marki na kolor tekstu w osobnym commicie.
- Test `appearance-audit` (jeden akcent, bez gradientów) pozostaje ważny: nowa paleta to wyłącznie szarości bez nasycenia plus jeden akcent marki.
- Testy oczekujące wartości „Ciepłe Zaufanie” (`#FBFAF8`, `#1C1B19`, `#E8E4DD`) są aktualizowane razem z wymaganiem.

---

## ADR-020 — Skala tekstu szablonu: 14px bazowo, minimum 12px (Status: PROPOZYCJA — wymaga potwierdzenia Darka) 📝

**Kontekst.** ADR-016 (Michał & Darek, 2026-10-16) ustalił tekst bazowy 16px i minimum 14px, odwracając skalę szablonu (ADR-014), z myślą o czytelności dla personelu w biegu oraz starszych i zaniepokojonych bliskich i opiekunów prawnych. 2026-10-23 Michał zdecydował o pełnym przejęciu wyglądu szablonu shadcn-admin, w tym jego skali tekstu, po przedstawieniu tego uzasadnienia.

**Decyzja (Michał, 2026-10-23; Darek: do potwierdzenia — odwraca punkty 1–3 ADR-016).**
1. Tekst bazowy 14px (`text-sm`), tekst pomocniczy minimum 12px (`text-xs`) — jak w szablonie.
2. Zakazane pozostają rozmiary poniżej 12px (`text-[11px]`, `text-[10px]` i mniejsze).
3. Komponenty `components/ui/` wracają do klas szablonu (m.in. `text-xs` w małych przyciskach, plakietkach, tooltipach, menu).
4. Bramka: `tools/sc-validate.mjs` (R24: baza ≥ 14px, skala ≥ 12px), `scripts/verify.sh` krok 6, `CLAUDE.md`, `AGENTS.md`.

**Konsekwencje.**
- Raporty dla bliskich czytane są mniejszym tekstem niż dotąd. Jeśli pilotaż pokaże problem z czytelnością, powrót do 16px dla treści raportu jest zmianą jednego tokenu w kontrakcie.
- Do potwierdzenia przez Darka status pozostaje PROPOZYCJA; w razie sporu wraca ADR-016.

---

## ADR-021 — Głosowe przekazanie zmiany i zadania z propozycji AI, w fazie discovery na Groq i danych syntetycznych (Status: PROPOZYCJA — wymaga potwierdzenia Darka) 📝

**Kontekst.** Projekt Darka `ARCH-VOICE-PIPELINE` v2.0 (2026-10-24) wprowadzał raporty dla bliskich co zmianę, gotowy tekst raportu rutynowego, przekazanie zmiany generowane ze strumienia `MEDICAL` oraz zadania wyłącznie jako dodatek do zamknięcia zmiany. Audyt z 2026-10-29 wskazał sprzeczności z kontraktem: zmyślona treść w fallbacku, hurtowa publikacja bez przejrzenia, dane medyczne w modelu (`MEDICAL reachesLLM: false` w `voice.contract.mjs`) i brak modułu zadań powiązanego z kartą podopiecznego.

**Decyzja (Michał, 2026-10-29; Darek: do potwierdzenia).**
1. **Raport dla bliskich raz dziennie, zbiorczo.** `daily_reports` pozostaje raportem dobowym, publikowanym pojedynczo przez personel (`REPORT-APPROVAL`). Jedno powiadomienie `F1` na dobę. Zmiany istnieją wyłącznie po stronie personelu.
2. **Brak notatki = jawny komunikat o obchodzie.** Gdy w ciągu doby nie powstała żadna notatka, a personel potwierdził obchód, bliscy widzą: „Personel potwierdził obchód. Brak notatek z tego dnia.” Bez opisu nastroju, posiłków ani samopoczucia. Zastępuje to obecny tekst „Stan stabilny, podopieczny spokojny, bez uwag.”
3. **Przekazanie zmiany z nagrania głosowego.** Osoba przekazująca nagrywa przekazanie po polsku, angielsku albo ukraińsku. Raport przekazania ma stały szablon: sprawy per podopieczny, sprawy placówki, osoby wymagające uwagi, ważne zdarzenia, zadania. Treść pochodzi wyłącznie z nagrania; szablon składa system, model jedynie porządkuje wypowiedź w pola szablonu i proponuje zadania.
4. **Odcinki z sugestią podopiecznego, potwierdzaną przez człowieka (zmiana ADR-006).** Nagranie przekazania jest dzielone na odcinki: o konkretnym podopiecznym albo „Placówka”. Osoba przekazująca może wybrać podopiecznego przed nagraniem albo nagrać odcinek bez wyboru — wtedy **serwer, nie model**, porównuje nazwisko, numer pokoju lub łóżka z transkryptu z rejestrem tej placówki (`residents`, `rooms`, `beds`) i podsuwa kandydatów. Odcinek nie przechodzi dalej bez potwierdzenia człowieka; brak potwierdzenia kończy się odmową. Do modelu trafia transkrypt z zamaskowanymi nazwiskami, numerami pokoi i łóżek; `resident_id` dołączany jest dopiero przy zapisie. Model nadal nigdy nie ustala tożsamości (Michał, 2026-10-29; wymaga korekty kryteriów `VOICE-ZERO-GUESSING` w oknie kontraktowym).
5. **„Wymaga uwagi” nie pochodzi z oceny modelu.** Model nie ocenia, kto wymaga uwagi (granica MDR, `MDR-NO-INTERPRETATION`). Znacznik włącza się automatycznie, gdy podopieczny ma otwarte zadanie zaakceptowane przez człowieka (`TODO`); sama propozycja AI (`PROPOSED`) go nie włącza. Osoba przekazująca może go też włączyć ręcznie. Znacznik automatyczny gaśnie, gdy podopieczny nie ma już otwartych zadań; ręczny zdejmuje człowiek (Michał, 2026-10-29).
6. **Zadania od razu z propozycjami AI.** Model proponuje zadania z obowiązkowym cytatem źródłowym; każde zadanie wymaga akceptacji człowieka. Zadania można też dodawać ręcznie. Niewykonane zadanie zostaje w backlogu, nie jest automatycznie odrzucane.
7. **Discovery na Groq, tylko dane syntetyczne, jedna ścieżka kodu.** Etap porządkowania przekazania i propozycji zadań korzysta z Groq (`GROQ_DEMO_LLM`, ADR-015) — także dla treści medycznych z nagrania. Kod nie rozróżnia organizacji demonstracyjnych i produkcyjnych: testujemy dokładnie to, co pojedzie na produkcję (Michał, 2026-10-29). Ograniczenie do danych syntetycznych jest operacyjne, jak w ADR-015: do czasu podpisania DPA z Groq na przetwarzanie tekstu albo przełączenia dostawcy na model w UE w systemie nie ma prawdziwych pensjonariuszy. Zmiana dostawcy to konfiguracja, nie osobna ścieżka kodu.

**Przebieg.**

```mermaid
flowchart TD
    subgraph ZMIANA["W trakcie zmiany"]
        N1["Notatka głosowa o podopiecznym<br/>(resident_id z UI)"] --> P1["Istniejący potok:<br/>TRANSCRIBE → CLASSIFY → REDACT → GENERATE"]
        P1 --> L1[("daily_logs<br/>MEDICAL + oryginały")]
        P1 --> D1[("daily_reports<br/>szkic dobowy")]
        T0["Zadanie dodane ręcznie"] --> TB
    end

    subgraph PRZEKAZANIE["Koniec zmiany: przekazanie"]
        H1["Osoba przekazująca nagrywa odcinek<br/>o podopiecznym albo „Placówka”<br/>(PL / EN / UK)"] --> H2["Groq Whisper: transkrypcja"]
        H2 --> H3["Serwer podsuwa podopiecznego<br/>(nazwisko / pokój / łóżko),<br/>człowiek potwierdza; maskowanie"]
        H3 --> H4["Groq LLM: porządkuje odcinek w pola szablonu<br/>i proponuje zadania z cytatem"]
        H4 --> H5["Przegląd przez osobę przekazującą:<br/>poprawki, „wymaga uwagi”,<br/>akceptacja lub odrzucenie zadań"]
        H5 --> H6[("shift_handover_reports<br/>tylko personel")]
        H5 --> TB[("Zadania: backlog<br/>podopieczny albo placówka,<br/>osoba albo zmiana, termin")]
        H6 --> H7["Następna zmiana korzysta z listy lub zatwierdzonego wydruku"]
    end

    subgraph BLISCY["Raz dziennie: bliscy"]
        D1 --> R1{"Są notatki z doby?"}
        R1 -- tak --> R2["Personel przegląda i publikuje<br/>każdy raport osobno"]
        R1 -- nie --> R3["Personel potwierdza obchód<br/>→ komunikat bez opisu stanu"]
        R2 --> F1["Jedno powiadomienie F1 na dobę"]
        R3 --> F1
    end

    TB --> K1["Karta podopiecznego: sekcja „Zadania”"]
    TB --> K2["/staff/agenda: zadania zmiany"]
    H6 -. nigdy .-> BLISCY
    TB -. nigdy .-> BLISCY
```

**Rejestr promptów.** Treść promptów mieszka w `packages/contracts/src/prompts.ts` i `apps/web/src/lib/voice-redactor.ts`; tu tylko nazwy i rola. Wersja potoku: `PROMPT_VERSION` z `voice.contract.mjs` (obecnie `v2.1.0-mdr-eu-dpa`), zapisywana przy każdym raporcie jako `ai_prompt_version`.

| Nazwa | Stan | Etap | Wejście → wyjście | Gdzie |
|---|---|---|---|---|
| `ZERO_GUESSING_DIRECTIVE` | istnieje | fragment wspólny | dopisywany do każdego promptu: zakaz zgadywania tożsamości i faktów | `prompts.ts` |
| `VOICE_CLASSIFIER` | istnieje | CLASSIFY | transkrypt po maskowaniu → strumienie MEDICAL / DISCOMFORT / BEHAVIORAL, `medication_event`, `followup_question` | `VOICE_PROCESSING_PROMPT` + `buildClassifierSystemPrompt()` |
| `FAMILY_REPORT` | istnieje, do zmiany | GENERATE | BEHAVIORAL + ogólny DISCOMFORT → tekst raportu dla bliskich. Zmiana: wejściem są wszystkie fakty z doby, a nie jedna notatka (`SC-NUR-14`) | `FAMILY_REPORT_PROMPT` + `buildFamilyReportSystemPrompt()` |
| `HANDOVER_STRUCTURE` | nowy | przekazanie | odcinek przekazania po maskowaniu → pola szablonu (sprawy, ważne zdarzenia), tłumaczenie z EN / UK na polski | do utworzenia |
| `TASK_PROPOSE` | nowy | przekazanie | odcinek przekazania po maskowaniu → propozycje zadań z cytatem i terminem, bez zadań spoza nagrania | do utworzenia |

Transkrypcja (Groq Whisper) i sugestia podopiecznego nie używają promptu: pierwsza to model mowy, druga to dopasowanie po stronie serwera.

**Co wymaga okna kontraktowego (otwiera człowiek).**
- `voice.contract.mjs`: nowe etapy przekazania (`HANDOVER_CAPTURE`, `HANDOVER_STRUCTURE`, `TASK_PROPOSE`) z jawnym wyjątkiem `MEDICAL` dla ścieżki przekazania (wyłącznie personel, nigdy raport dla bliskich).
- `integration.contract.mjs`: rozszerzenie `GROQ_DEMO_LLM` o etapy przekazania.
- `roles.contract.mjs`: zasoby `facility_shifts`, `shift_handover_reports`, `shift_tasks` w `MATRIX` — personel i kierownik, nigdy bliscy.
- `presentation.contract.mjs`: sekcja karty `tasks` w `RESIDENT_CARD_SECTIONS`; komunikat o obchodzie jako jawny stan braku danych.
- `requirements.contract.mjs`: nowe wymagania ze `source` wskazującym `SC-NUR-12`, `SC-NUR-13`, `SC-NUR-14`, `SC-ADM-21`.

**Konsekwencje.**
- Przed pracą z prawdziwymi pensjonariuszami potrzebne jest DPA z Groq na przetwarzanie tekstu albo przeniesienie etapu do modelu w UE (Mistral, `eu-llm-client.ts`) — oraz osobna decyzja, czy treść `MEDICAL` może trafić do modelu w ścieżce przekazania. Do tego czasu w systemie są wyłącznie dane syntetyczne — tak samo jak w ADR-015 pilnuje tego procedura, nie kod.
- Zgody aktorów na nagranie i przetwarzanie głosu: świadomie odłożone przez Michała (2026-10-29), do uzupełnienia przed szerszym użyciem nagrań.
- Z projektu Darka zostają: konfiguracja zmian w strefie `Europe/Warsaw`, `daily_logs` jako rejestr faktów tylko do dopisywania, oddzielenie zadań od `agenda_items`, złożone klucze `(id, organization_id)`, nieobecność podopiecznego — ale w tabeli tylko dla personelu, nie w `residents`.
- Odpadają: raporty dla bliskich co zmianę, gotowy tekst raportu rutynowego, hurtowa publikacja przy zamknięciu zmiany, automatyczne odrzucanie niewybranych zadań.

**Uzupełnienie 2026-10-30 — moduł zadań w realiach placówki (Michał; Darek: do potwierdzenia).**
Personel ma trudności z obsługą komputera, więc praca opiekunek odbywa się na wydruku, a obsługę systemu przejmuje kierownik zmiany.
1. **Najpierw konfiguracja zmian**, potem zadania przypisywane do zmiany (`SC-NUR-12/AC1`).
2. **Kierownik zmiany (wariant B):** osoba z rolą `nurse` wyznaczona w grafiku jako lider danej zmiany, z dodatkowymi uprawnieniami wyłącznie na swojej zmianie (akceptacja planu, wydruk, rozliczenie). Kontrakt potrzebuje uprawnienia zależnego od grafiku — dziś `MATRIX` zna tylko role i zakres `own` placówki.
3. **Cykl zmiany:** przegląd → akceptacja planu → wydruk (`SC-NUR-15`) → praca na wydruku → notatki głosowe „co wykonano” → podpowiedzi „wykonane?” (`SC-NUR-16`, decyduje człowiek) → rozliczenie każdego zadania: wykonane / anulowane z powodem / przechodzi na kolejną zmianę.
4. **Źródło zadania widoczne zawsze** (ekran i wydruk): z przekazania, standardowe (plan opieki), ręczne, przeniesione z poprzedniej zmiany. Lista grupowana per pokój albo per podopieczny.
5. **Plan opieki jako osobny komponent** (`SC-ADM-23`): rejestr źródeł zadań standardowych z typem źródła. Pierwszy etap: szablony placówki per profil opieki albo per podopieczny. **Zalecenia lekarza i harmonogram leków** są zarezerwowane jako kolejne typy źródła, ale wymagają osobnego ADR i oceny prawnej (dane art. 9, granica MDR): system tylko odwzorowuje zalecenia wprowadzone przez uprawnioną osobę, bez wyliczania dawek, sprawdzania interakcji i alertów.

---

## ADR-022 — Kanał urządzeń Zero-UI: StickS3, nagrania bez `resident_id` i kolejka przypisania (Status: PROPOZYCJA — wymaga potwierdzenia Darka) 📝

**Kontekst.** Architektura potoku (`docs/architecture/VOICE_SHIFT_REPORTING_PIPELINE.md`) dodaje drugi kanał wejścia: urządzenie przypięte do fartucha, obsługiwane jednym przyciskiem. Jego ekran pokazuje wyłącznie stan (nagrywanie, liczba notatek, bateria, wysyłanie), nigdy treści nagrań ani nazwisk (decyzja Michała z 2026-11-19, makieta ekranów w `silver-care-devices`). Urządzenie nie zna podopiecznego w chwili nagrania, a ADR-006 i reguła `R08-zero-guessing` każą odrzucić żądanie bez `resident_id`. ADR-021 pkt 4 rozwiązał to samo dla odcinków przekazania zmiany. Brakowało decyzji dla notatek z urządzeń.

**Decyzja (Michał, 2026-11-16 i 2026-11-17; Darek: do potwierdzenia).**
1. **Urządzenie: M5Stack StickS3** (SKU `K150`, ESP32-S3) zamiast M5StickC PLUS2. PLUS2 zostaje wariantem zapasowym (kompendium §1).
2. **Rozszerzenie ADR-006 na kanał urządzeń: serwer podsuwa, człowiek potwierdza.** Nagranie z urządzenia przychodzi bez `resident_id` i trafia do kolejki „Do przypisania”. Po transkrypcji **serwer, nie model**, porównuje nazwisko, numer pokoju i łóżka z rejestrem tej placówki i podsuwa kandydatów. Kierownik zmiany albo kierownik placówki potwierdza osobę, wybiera „Sprawa placówki” albo „Nie do przypisania”. Bez potwierdzenia nagranie nie przechodzi do maskowania, klasyfikacji ani modelu. Model nadal nigdy nie ustala tożsamości.
3. **Endpoint w Next.js, plik prosto do Storage.** `/api/voice/device` (Vercel `fra1`) uwierzytelnia token urządzenia i wydaje podpisany adres zapisu w Supabase Storage (UE). Urządzenie wysyła plik bezpośrednio do Storage i potwierdza zapis. Nagranie kasuje się z urządzenia dopiero po potwierdzeniu przyjęcia. Jeden stos z `/api/voice/*`, bez limitu rozmiaru żądania funkcji.
4. **Urządzenia wspólne, autor z przedstawienia** (decyzja Michała z 2026-11-19, zastępuje stały przydział z 2026-11-17). Opiekunka bierze dowolne urządzenie, np. gdy na jej własnym zabraknie miejsca, i w pierwszej notatce sesji mówi „Jestem …”. Serwer, bez modelu AI, dopasowuje imię i nazwisko z transkryptu do personelu placówki i przypisuje tej osobie wszystkie notatki sesji (przy dostarczeniu `session_seq > 1` przed `session_seq 1` w wyniku ponowienia wysyłki serwer przypisuje autora całej sesji retroaktywnie po dotarciu `session_seq 1`). Brak dopasowania albo kilka osób: kierownik zmiany wybiera autora w kolejce. Sesja zaczyna się po opróżnieniu urządzenia w stacji, po geście „Nowa osoba” albo automatycznie po 3 godzinach bezczynności (`sessionInactivityTimeoutMinutes: 180`). Wpis wydania urządzenia (`voice_device_assignments`) zostaje opcjonalną ewidencją sprzętu i nie wyznacza autora. Protokół 1.2.0: `session_id`, `session_seq`.
5. **Jeden model nagrania.** Rozszerzamy `voice_draft_notes` o źródło (`APP`, `DEVICE`), urządzenie i opcjonalny `resident_id`. Zostają obecna idempotencja i RLS. Od 2026-11-17 audio z obu kanałów trafia do prywatnego bucketu `voice-recordings` (UE). Retencję pliku i wiersza ustawia kierownik placówki albo super admin, 7–90 dni, domyślnie 30 (`VOICE_RETENTION`, zasób `voice_retention_settings`, kontrakt zmieniony 2026-11-17).
6. **Firmware i stacja w osobnym repozytorium** `silver-care-devices`. Protokół (token urządzenia, idempotencja, potwierdzenie, kody błędów) mieszka w `integration.contract.mjs`. Repo urządzeń przypina wygenerowaną wersję schematu i nie przepisuje wartości.

**Przebieg.**

```mermaid
sequenceDiagram
    participant U as StickS3
    participant A as /api/voice/device
    participant S as Storage (UE)
    participant Q as Kolejka „Do przypisania”
    actor K as Kierownik zmiany

    U->>A: Token urządzenia, recorded_at, skrót pliku
    A->>A: Weryfikacja tokenu i idempotencja
    A-->>U: Podpisany adres zapisu
    U->>S: Plik nagrania
    U->>A: Potwierdzenie zapisu
    A-->>U: ACK, urządzenie kasuje nagranie
    A->>Q: voice_draft_notes (DEVICE, bez resident_id)
    Q->>Q: Transkrypcja i podpowiedź serwera
    K->>Q: Potwierdza osobę albo „Sprawa placówki”
    Note over Q,K: Dopiero teraz maskowanie, klasyfikacja i model
```

**Co wymaga okna kontraktowego (otwiera człowiek).**
- `voice.contract.mjs`: etap `CAPTURE` z dwoma źródłami (`APP` z `resident_id`, `DEVICE` bez niego) i nowy etap `ASSIGN` przed `CLASSIFY`. Reguła `R08-zero-guessing` w `tools/sc-validate.mjs` sprawdza wtedy, że `resident_id` jest znany przed `CLASSIFY`, a nie na wejściu `CAPTURE`.
- `roles.contract.mjs`: zasoby `voice_devices` i `voice_device_assignments`. Rejestr urządzeń prowadzi kierownik placówki, przydział robi kierownik zmiany albo kierownik placówki, potwierdzenie przypisania nagrania należy do `nurse:shift_lead` i `org_admin`. Bliscy bez dostępu.
- `integration.contract.mjs`: uwierzytelnienie urządzenia (token per urządzenie, w bazie tylko skrót, unieważnienie przez `revoked_at`) i protokół przyjęcia nagrania.
- `requirements.contract.mjs`: `VOICE-DEVICE-INGEST`, `VOICE-RESIDENT-ASSIGN`, `VOICE-DEVICE-REGISTRY` ze `source` wskazującym `SC-NUR-17`, `SC-NUR-18`, `SC-ADM-24`. Korekta kryteriów `VOICE-ZERO-GUESSING`.

**Konsekwencje.**
- Transkrypcja nagrania bez przypisania idzie przez Groq (ADR-009) tak samo jak dziś: surowe audio przed maskowaniem. Zasięg wyjątku z ADR-009 się nie zmienia, ale obejmuje więcej nagrań.
- Kierownik zmiany dostaje pracę przy kolejce. Okno rozliczenia (architektura, pytanie 9) trzeba sprawdzić w pilotażu.
- Otwarte: dzielenie jednego nagrania na kilka osób (pytanie 8), zegar RTC w StickS3 (kompendium §1) i zgody personelu na nagrywanie głosu (odłożone w ADR-021).

### Uzupełnienie 2026-11-22 — przypisanie fragmentów przed przygotowaniem szkicu

- Tryb webowy o podopiecznym nadal przekazuje wybrany `resident_id`. Tryb nagrania ogólnego oraz przyjęte audio z urządzenia przekazują zakres do ustalenia po transkrypcji.
- Jeden plik może zawierać wiele fragmentów. Każdy fragment ma jedno przypisanie do podopiecznego albo placówki. Serwer automatycznie przypisuje jedno spójne dopasowanie w rejestrze placówki do szkicu. Fragmenty wymagające wyjaśnienia trafiają do kolejki kierownika.
- Przedstawienie na dyktafonie deklaruje autora sesji. Kierownik może ustalić lub skorygować autora fragmentu, także gdy urządzenie zmieniło użytkownika w tej samej sesji. Opóźniona deklaracja zachowuje wcześniejsze korekty.
- Zatwierdzenie raportu lub zadania pozostaje osobną decyzją. Szczegóły procesu opisują `SC-NUR-18`, `SC-NUR-19` i `SC-NUR-20`. Kontrakt rozstrzyga zasady przypisania i dostępu.

---

## ADR-023 — Dekompozycja potoku głosowego i konfigurowalny silnik kategorii raportów per placówka w module `module_voice_and_reports` (Status: PROPOZYCJA — decyzja Darka 2026-11-21) 📝

**Kontekst.** Dotychczasowy potok głosowy (`apps/web/src/lib/voice-process-persistence.ts`) był sztywno sprzężony z jednym atomowym zapisem `process_voice_draft_atomic` (wyłącznie `daily_logs` + `daily_reports`). Jednocześnie z wejściem stacji dokującej Zero-UI (`ADR-022`, `DEVICE_INGEST_PROTOCOL`) oraz modułowości platformy (`SC-SUP-06`, `module_voice_and_reports`) pojawiła się potrzeba zasilania z jednego strumienia nagrań elastycznego zestawu raportów operacyjnych (raport audytowy, dla działu technicznego, o kuchni/cateringu oraz kolejne kategorie dodawane per placówka), bez naruszania granic MDR/RODO i bez mieszania ścieżek `APP` i `DEVICE`.

**Decyzja (Darek, 2026-11-21).**
1. **Jeden wspólny moduł `module_voice_and_reports` i 3 odsprzęglone warstwy potoku:**
   - **Warstwa 1 (`Ingest, Assign & Hard Redact` → `voice_sanitized_events`):** wspólny, niemutowalny artefakt zanonimizowanych zdarzeń. Tryb `APP` korzysta z podopiecznego wybranego przed nagraniem. `APP_GENERAL` i `DEVICE` przekazują fragmenty do rozstrzygnięcia zgodnie z uzupełnieniem ADR-022. Każde zdarzenie ma zakres podopiecznego albo placówki i powiązanie ze źródłem. Przed zapisem i wysyłką do LLM wycinane są dane `MEDICAL_CATEGORIES` (strumień `MEDICAL` zostaje wyłącznie w `daily_logs`) oraz maskowane są PESEL, telefon, e-mail, imiona/nazwiska podopiecznych, numery pokoi i etykiety łóżek.
   - **Warstwa 2 (`Dynamic Domain Classifier & Router` w EOG):** pobiera aktywne kategorie placówki (`organization_report_configs`) i w jednym wywołaniu EU LLM kieruje zanonimizowane fakty do kategorii operacyjnych placówki (obok istniejącej ścieżki raportu dobowego `daily_reports`). Fakty operacyjne/placówkowe nie są wstrzykiwane do `daily_reports`.
   - **Warstwa 3 (`Pluggable Report Generators & Sinks` → `organization_report_configs`, `operational_reports`):** wspólny interfejs generatorów (`OperationalCategoryReportGenerator`) napędzany definicją kategorii placówki, z post-filtrem MDR (`sanitizeReportAndVerifySafety`), AI Provenance i zakazem fabrykowania przy braku zdarzeń.
2. **Kategorie raportów definiowane per placówka przez `super_admin` i delegacja flagą:**
   - Każda placówka otrzymuje 3 domyślne kategorie operacyjne (`audit_operational`, `technical_maintenance`, `catering_kitchen`).
   - `super_admin` może dodawać, edytować i archiwizować kolejne kategorie per `organization_id` wyłącznie przez RPC (`upsert_organization_report_category`) z wymogiem MFA (`aal2`), blokadą faktycznej impersonacji oraz śladem w `audit_logs` bez PII. Zgodnie z separacją ról `super_admin` nie czyta treści `voice_sanitized_events` ani `operational_reports`.
   - Flaga `allow_org_admin_report_config` deleguje Kierownikowi placówki (`org_admin`) wyłącznie konfigurację istniejących kategorii własnej placówki (`configure_organization_report_category`: włączenie, harmonogram `manual`/`per_shift`/`daily`/`weekly`, sekcje z białej listy kontraktu, odbiorcy spośród `org_admin`/`nurse`, retencja `retention_days` w zakresie `30–1825` dni przy globalnej wartości domyślnej `365` dni), nigdy tworzenie nowych kategorii ani zmianę reguł redakcji czy dostępów bliskich (`family`/`legal_guardian` mają zawsze `0` wierszy).
   - Generowanie i zatwierdzanie raportów operacyjnych należy do `org_admin` i `nurse` własnej placówki przy aktywnym `module_voice_and_reports`: zapis zredagowanych zdarzeń (`voice_sanitized_events`), generowanych szkiców (`operational_reports`) oraz czyszczenie po terminie retencji (`cleanup_expired_operational_reports`) wykonuje wyłącznie zaufany potok serwerowy (`service_role` po redakcji i post-filtrze MDR, brak bezpośredniego tworzenia z sesji klienckich), a zatwierdzanie raportu (`DRAFT` → `APPROVED`) odbywa się przez kontrolowane RPC.
3. **Retencja nagrań, retencja raportów i wymazywanie RODO art. 17:**
   - Trigger niemutowalności `voice_sanitized_events` blokuje ręczną modyfikację treści i usuwanie, ale zezwala na wyzerowanie `draft_note_id` (`ON DELETE SET NULL`) przy wygaśnięciu retencyjnym `voice_draft_notes` (`VOICE_RETENTION.keeps`), kaskadowe usunięcie przy twardym wymazaniu podopiecznego (`DELETE_POLICIES` dla `residents`) oraz usunięcie wygasłych zdarzeń/raportów przez `cleanup_expired_operational_reports` po upływie `retention_days` (`365` dni domyślnie, `30–1825` per placówka i kategoria).
   - Przy wymazaniu podopiecznego (RODO art. 17, `onResidentErasure: 'REVERT_TO_DRAFT_OR_NO_DATA'`) każdy raport zawierający usunięte zdarzenie jest cofany do `status = 'DRAFT'` (`approved_by = NULL`, `approved_at = NULL`), traci zsyntetyzowaną narrację / sekcje o usuniętych źródłach (lub przechodzi w stan `no_data: true` przy utracie wszystkich źródeł) i wymaga ponownego wygenerowania oraz zatwierdzenia.

**Konsekwencje.**
- Przekazanie zmiany (`shift_handover`) pozostaje w osobnym przepływie `SC-NUR-12` (nie jest nadpisywane przez generatory operacyjne w `#304`).
- Zasoby `voice_sanitized_events`, `organization_report_configs`, `operational_reports` oraz wymaganie `VOICE-DOCK-REPORTS` i `OPERATIONAL_REPORT_ENGINE` stają się częścią kontraktu (`R36-operational-reports`).

---

## ADR-024 — Groq jedynym zewnętrznym dostawcą AI, dokładna lista endpointów i jawny tryb danych (Status: PRZYJĘTY — Michał i Darek, 2026-12-07; zastępuje ADR-015 i część ADR-021 o Groq) ✅

**Kontekst.** Audyt SEC-AI-001 (2026-12-03, #377) wykazał trzy słabości klienta modeli językowych:
- „europejskość" endpointu oceniano po końcówce nazwy hosta, więc `x.eu` albo `eu-x.attacker.com` przechodziły kontrolę,
- blokady pilotażu zależały od `VOICE_REAL_DATA_PILOT === 'true'`, a brak zmiennej albo literówka wyłączały je bez śladu,
- aplikacja w czasie działania wczytywała `.env.local` z dysku, więc konfiguracja mogła pochodzić z pliku zamiast ze środowiska.

Równolegle:
- 2026-12-03 Michał i Darek zdecydowali o Groq dla danych rzeczywistych w pilotażu (#365);
- 2026-12-04 Michał uznał warunki z #365 (zerowa retencja, ocena transferu, umowa) za spełnione;
- 2026-12-07 Michał i Darek zrezygnowali z Mistrala. To decyzja biznesowa właścicieli produktu: Mistral nie może przetwarzać danych medycznych.

Konfiguracja AI urosła do 13 zmiennych (`EU_LLM_*`, `MISTRAL_API_KEY`, `ALLOW_DEMO_GROQ_FALLBACK`, `REPORT_LLM_MODEL` i inne). Część z nich dawała nieprawdziwy zapis: `/api/voice/process` zapisywał w `daily_reports.ai_model` nazwę modelu Mistrala także wtedy, gdy raport wygenerował Groq.

**Decyzja (Michał i Darek, 2026-12-07).**
1. **Groq jest jedynym zewnętrznym dostawcą AI:** transkrypcja (TRANSCRIBE) i etapy modelu językowego (CLASSIFY, GENERATE, HANDOVER_STRUCTURE, TASK_PROPOSE). Podstawą jest Groq Customer DPA z 15.10.2025 (SCC, moduły 2 i 3) na koncie firmowym, z globalną zerową retencją. Wpis `PROVIDERS.GROQ` obejmuje wszystkie te etapy, a wpis `GROQ_DEMO_LLM` znika.
2. **Wyłącznie modele produkcyjne Groq** z `PROVIDERS.GROQ.allowedModels`, bo DPA nie obejmuje usług Beta ani modeli preview. Bez cichego modelu zastępczego przy błędzie.
3. **Wywołania wychodzą wyłącznie na dokładne adresy z `AI_EGRESS`** (schemat, host, ścieżka) dla wymienionych etapów i trybów danych.
4. **Tryb danych to `VOICE_DATA_MODE`** = `real` albo `synthetic`. Brak wartości albo wartość nieznana oznacza odmowę każdego wywołania zewnętrznego modelu. Decyzja z 2026-12-07: `real` w Preview, na stagingu i na produkcji (#378).
5. **Konfiguracja AI to 6 zmiennych z `AI_ENV`:** `GROQ_API_KEY`, `GROQ_LLM_MODEL`, `VOICE_DATA_MODE`, `VOICE_PRIVATE_STT_URL`, `VOICE_PRIVATE_REDACT_URL`, `VOICE_PRIVATE_TOKEN`. Nazwy z `AI_ENV.retired` blokuje bramka. Konfiguracja pochodzi wyłącznie ze środowiska procesu.
6. **`ai_model` raportu to model faktycznie użyty** w żądaniu, w postaci `groq/<model>`.
7. **Ocena transferu przez kancelarię nie blokuje wdrożenia.** Pytania o DPA Groq w #348 uzupełniają DPIA.

**Granica MDR bez zmian.** Raport dla bliskich (GENERATE) powstaje wyłącznie z transkryptu po REDACT (ADR-007). Treść MEDICAL trafia do modelu tylko na etapach przekazania zmiany i propozycji zadań, czyli na ścieżce personelu (ADR-021).

**Konsekwencje.**
- **Dane szczególnej kategorii** idą na wszystkich etapach AI do USA na SCC, bez regionu UE. Rejestr podmiotów przetwarzających i DPIA muszą to mówić wprost.
- **Jeden dostawca to jeden punkt awarii.** Awaria albo limit Groq zatrzymuje generowanie raportów. Brak raportu jest jawną informacją, bez wymyślonej treści.
- **Każdy nowy dostawca, model albo adres** wymaga okna kontraktowego.
- **W Vercelu:**
  - przed wdrożeniem trzeba ustawić `VOICE_DATA_MODE` i `VOICE_PRIVATE_TOKEN`,
  - po wdrożeniu trzeba usunąć zmienne z `AI_ENV.retired`,
  - klucz Mistrala trzeba unieważnić.
- **Starsze wiersze `daily_reports.ai_model`** z nazwą modelu Mistrala mogą dotyczyć raportów wygenerowanych przez Groq. Nie poprawiamy ich wstecz, bo nie da się ustalić, które są błędne.

