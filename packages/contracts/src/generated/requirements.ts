// WYGENEROWANE z contracts/ przez tools/sc-codegen.mjs — nie edytuj ręcznie.

export const REQUIREMENTS = [
  {
    "id": "ORG-ISOLATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-03/AC4",
    "domain": "tenancy",
    "statement": "Każda placówka ma własny organization_id, a wszystkie polityki RLS izolują do niego dane.",
    "acceptance": [
      "Zapytanie konta z placówki A nie zwraca żadnego wiersza placówki B",
      "Izolacja działa na poziomie bazy, nie aplikacji — test wykonuje surowe zapytanie SQL z tokenem obcej placówki",
      "Nowy rekord dziedziczy organization_id z tokenu, nie z ciała żądania"
    ]
  },
  {
    "id": "ORG-PROVISION",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-SUP-03/AC3",
    "domain": "tenancy",
    "statement": "Utworzenie placówki tworzy pierwszego org_admin i wysyła mu zaproszenie.",
    "acceptance": [
      "Rekord organizations powstaje wyłącznie przez super_admin",
      "Konto org_admin powstaje w tej samej transakcji",
      "Zaproszenie nie zawiera danych osobowych pensjonariuszy"
    ]
  },
  {
    "id": "SUP-IMPERSONATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-02",
    "domain": "tenancy",
    "statement": "Super admin może działać jako administrator placówki w celu diagnostyki.",
    "acceptance": [
      "Token impersonacji wygasa po godzinie",
      "Każde użycie zapisuje wpis w audit_logs z ID obu stron",
      "W trybie impersonacji nie da się usunąć konta ani zmienić ustawień bezpieczeństwa"
    ]
  },
  {
    "id": "SUP-IAM-PANEL",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-04",
    "domain": "tenancy",
    "statement": "Super admin (Power Admin) posiada panel do zarządzania uprawnieniami, rolami użytkowników i ogólnym dostępem do systemu.",
    "acceptance": [
      "Panel widoczny i dostępny wyłącznie dla konta o roli super_admin",
      "Możliwość zarządzania przypisaniem ról do kont użytkowników",
      "Widok audytu zmian uprawnień zintegrowany z audit_logs"
    ]
  },
  {
    "id": "SUP-FEATURE-FLAGS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-06",
    "domain": "tenancy",
    "statement": "Administrator platformy włącza i wyłącza duże moduły systemowe oraz flagi delegacji uprawnień per placówka z pełnym egzekwowaniem w UI, API, Server Actions i RLS, bez wpływu na niewyłączalny Rdzeń (w tym obowiązkowy rejestr audytowy RODO).",
    "acceptance": [
      "Lista 9 modułów, 2 flag delegacji, wartości domyślne i acykliczny graf zależności istnieją wyłącznie w contracts/features.contract.mjs",
      "Flagi są przechowywane w tabeli organization_feature_flags (nie organizations.settings); bezpośredni INSERT/UPDATE/DELETE z sesji aplikacyjnych jest zablokowany (wyłącznie atomowy RPC set_organization_feature_flag), a zapis w trybie faktycznej impersonacji (sc_impersonation + sesja DB + claim JWT impersonator_id) oraz przez role inne niż super_admin jest odrzucany",
      "Wyłączenie modułu dla placówki A ukrywa jego nawigację i widoki oraz jest egzekwowane w UI, API (z regułą REQUIRE_ALL_MATCHING dla tras wieloflagowych, np. /api/residents/[id]/report/latest), Server Actions oraz w politykach RLS i domenowych RPC (m.in. daily_reports i get_family_resident_overview), bez wpływu na placówkę B i bez wyłączania obowiązkowego audytu RODO",
      "Włączenie flagi bez aktywnego modułu nadrzędnego jest blokowane (FEATURE_DEPENDENCY_DISABLED), a wyłączenie modułu nadrzędnego dezaktywuje wszystkie flagi zależne w jednej transakcji",
      "Każda zmiana flagi (w tym kaskadowa) odkłada niemutowalny wpis ORG_FEATURE_FLAG_UPDATED w audit_logs w tej samej transakcji bez PII"
    ]
  },
  {
    "id": "SUP-GLOBAL-AI-CONFIG",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-07",
    "domain": "infra",
    "statement": "Administrator platformy przełącza globalnego dostawcę transkrypcji STT (UpCloud lub Groq) oraz automatyczny fallback do Groq w widoku /admin/global-config przez atomowe RPC bez sekretów w bazie, z zachowaniem czasów segmentów i zatrzymaniem przed LLM przy błędzie redakcji.",
    "acceptance": [
      "Dostawca PRIVATE_EOG_VPS (EU_POLAND, BEARER_TOKEN, etapy TRANSCRIBE, REDACT) oraz polityka PLATFORM_AI_CONFIG są zdefiniowane w contracts/integration.contract.mjs, a zasób platform_ai_config i zdarzenie PLATFORM_AI_CONFIG_UPDATED w contracts/roles.contract.mjs",
      "Tabela singleton platform_ai_config (id = true, poza organizations.settings) przechowuje wyłącznie wybór stt_provider i auto_fallback_enabled bez kluczy API ani tokenów; bezpośredni INSERT/UPDATE/DELETE z sesji aplikacyjnych jest zablokowany (wyłącznie atomowe RPC set_platform_ai_config dla super_admin z MFA i blokadą impersonacji)",
      "Każda zmiana konfiguracji zapisuje w tej samej transakcji niemutowalny wpis PLATFORM_AI_CONFIG_UPDATED w audit_logs zawierający wyłącznie poprzednie i nowe ustawienia techniczne bez PII i bez sekretów",
      "Starszy endpoint i workery Next.js respektują tę samą konfigurację STT (ręczny wybór Groq rusza bez konfiguracji STT na UpCloud, używa verbose_json i zapisuje rzeczywiste czasy segmentów z odpowiedzi dostawcy, odrzucając brak czasów), a fallback z UpCloud do Groq działa wyłącznie po błędzie sieci, przekroczeniu czasu lub HTTP 5xx (błąd konfiguracji, 4xx i niepoprawna odpowiedź kończą próbę z zerem żądań do Groq)",
      "Redakcja weryfikuje własną konfigurację na swoim etapie i działa w trybie fail-closed: po nieudanej redakcji zadanie zatrzymuje się, a model LLM otrzymuje zero żądań",
      "Widok /admin/global-config (wybór UpCloud / Groq oraz przełącznik Automatyczny fallback do Groq) i link w AdminSidebar są dostępne wyłącznie dla super_admin, blokują edycję przy impersonacji, prezentują obecność zmiennych środowiskowych wyłącznie jako boolean i badają /health prywatnego VPS po stronie serwera"
    ]
  },
  {
    "id": "ADM-RESIDENT-ADD",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-02, ADR-012",
    "domain": "residents",
    "statement": "Administrator dodaje pensjonariusza, przypisuje bliskich i przypisuje łóżko.",
    "acceptance": [
      "PESEL zapisany wyłącznie jako hash z solą — brak wartości jawnej w bazie i w logach",
      "organization_id pochodzi z tokenu administratora",
      "Powiązanie zapisuje kod relacji i rolę bliskiego",
      "Przyjęcie może, ale nie musi, obejmować od razu przypisanie łóżka — pensjonariusz bez przypisania jest stanem poprawnym, nie błędem",
      "Próba przypisania zajętego łóżka jest odrzucana z czytelnym komunikatem, nie nadpisuje istniejącego przypisania"
    ]
  },
  {
    "id": "ADM-FACILITY-MANAGE",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "ADR-012",
    "domain": "facility",
    "statement": "Administrator zarządza rejestrem pokoi i łóżek placówki.",
    "acceptance": [
      "Dodanie, edycja i dezaktywacja pokoju nie usuwa historii przypisań",
      "Numer pokoju unikalny w obrębie placówki — próba duplikatu jest odrzucana z czytelnym komunikatem",
      "Etykieta łóżka unikalna w obrębie pokoju, nie globalnie",
      "Dezaktywacja łóżka z aktywnym przypisaniem jest odrzucana — trzeba najpierw zamknąć przypisanie",
      "bed_count na pokoju jest polem pochodnym, nie edytowanym ręcznie"
    ]
  },
  {
    "id": "ADM-BED-ASSIGNMENT",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-012",
    "domain": "facility",
    "statement": "Jedno łóżko ma co najwyżej jednego aktywnego pensjonariusza; jeden pensjonariusz ma co najwyżej jedno aktywne łóżko.",
    "acceptance": [
      "Przypisanie do łóżka z aktywnym przypisaniem innej osoby jest odrzucane na poziomie bazy, nie tylko interfejsu",
      "Przeniesienie pensjonariusza to jedna operacja zamykająca stare przypisanie i otwierająca nowe w tej samej transakcji",
      "Historia przypisań zachowana — zamknięte przypisanie ma unassigned_at, nie jest usuwane",
      "Zarchiwizowany pensjonariusz nie może dostać nowego przypisania"
    ]
  },
  {
    "id": "ADM-FACILITY-OCCUPANCY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "ADR-012",
    "domain": "facility",
    "statement": "Administrator widzi obłożenie pokoi bez ręcznego liczenia.",
    "acceptance": [
      "Liczba wolnych łóżek wyliczana z aktywnych przypisań, nie przechowywana osobno",
      "Widok aktualizuje się natychmiast po zmianie przypisania — nie ma opóźnienia ani cache do odświeżenia ręcznie"
    ]
  },
  {
    "id": "ADM-INVITE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-08",
    "domain": "residents",
    "statement": "Zaproszenie dla bliskiego jest bezpieczne i nie ujawnia danych osobowych.",
    "acceptance": [
      "Treść e-maila nie zawiera imienia, nazwiska ani PESEL pensjonariusza",
      "Token wygasa po siedmiu dniach",
      "Administrator może unieważnić zaproszenie przed rejestracją"
    ]
  },
  {
    "id": "NUR-SHIFT-CONFIG",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-12/AC1",
    "domain": "staff",
    "statement": "Kierownik placówki definiuje 2 albo 3 zmiany na dobę w strefie Europe/Warsaw i układa grafik: kto pracuje na zmianie.",
    "acceptance": [
      "Placówka ma od 2 do 3 aktywnych definicji zmian; zmiana nocna może przechodzić przez północ",
      "Zmiana jest kluczem (definicja, data), nie wierszem tworzonym z wyprzedzeniem",
      "Definicje i grafik zmienia wyłącznie kierownik placówki, personel opiekuńczy ma odczyt",
      "Dane zmian są odizolowane między placówkami"
    ]
  },
  {
    "id": "NUR-SHIFT-LEAD",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-12/AC1a",
    "domain": "staff",
    "statement": "Kierownik zmiany to osoba z personelu opiekuńczego wyznaczona w grafiku, z dodatkowymi uprawnieniami wyłącznie na swojej zmianie.",
    "acceptance": [
      "Na jedną zmianę przypada najwyżej jeden kierownik zmiany",
      "Uprawnienia kierownika zmiany (akceptacja planu, rozliczenie) dotyczą tylko zadań jego zmiany, a poza nią działa jak zwykły personel",
      "Tożsamość i placówka kierownika zmiany pochodzą z sesji i app_metadata, nigdy z parametrów żądania",
      "Zakres shift_lead w macierzy dotyczy wyłącznie zasobów z kluczem zmiany. Odczyt jest dozwolony w jawnych wyjątkach R31"
    ]
  },
  {
    "id": "NUR-TASKS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-13",
    "domain": "staff",
    "statement": "Zadania zmiany (dla podopiecznego albo placówki) przechodzą akceptację planu przez kierownika zmiany i są rozliczane jako wykonane, anulowane z powodem albo przeniesione na kolejną zmianę.",
    "acceptance": [
      "Każde zadanie ma źródło widoczne dla użytkownika: z przekazania, standardowe (plan opieki), ręczne albo przeniesione z poprzedniej zmiany",
      "Anulowanie zadania wymaga powodu, a niewykonane zadanie przechodzi na kolejną zmianę zamiast znikać",
      "Lista jest grupowana według pokoju, podopiecznego lub pracownika; brak przypisania oznacza zadanie wspólne",
      "Zadania są niedostępne dla ról bliskich i nie trafiają do planu dnia współdzielonego z rodziną",
      "Każda zmiana statusu zadania zapisuje wpis w audit_logs bez treści zadania"
    ]
  },
  {
    "id": "NUR-SHIFT-PLAN-PRINT",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-15",
    "domain": "staff",
    "statement": "Kierownik zmiany drukuje zaakceptowany plan pracy zmiany, aby opiekunki pracowały bez obsługi komputera.",
    "acceptance": [
      "Wydruk jest dostępny dopiero po akceptacji planu i niesie wersję planu",
      "Wydruk zawiera wyłącznie pola z SHIFT_TASK_POLICY.printFields, bez PESEL i kontaktów",
      "Każdy wydruk zapisuje wpis w audit_logs: kto, kiedy i którą wersję planu wydrukował"
    ]
  },
  {
    "id": "NUR-TASKS-VOICE-COMPLETION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-16/AC1–AC5, SC-NUR-20/AC3, SC-NUR-20/AC6",
    "domain": "staff",
    "statement": "Kierownik placówki albo właściwej zmiany może rozliczyć istniejące zadanie na podstawie zredagowanej podpowiedzi głosowej.",
    "acceptance": [
      "APP, APP_GENERAL i DEVICE stosują wspólne reguły po redakcji, bez dodatkowego wywołania modelu. Dowód wymaga ustalonego autora, czasu nagrania i jednoznacznego zadania TODO w tej samej placówce, zmianie i zakresie podopiecznego albo placówki",
      "Reguły rozróżniają wykonanie, negację i odmowę. Wypowiedź warunkowa, przyszłe polecenie i konflikt blokują podpowiedź do rozliczenia",
      "Odczyt cytatu i decyzja wymagają aal2, obu aktywnych modułów i zakresu placówki lub właściwej zmiany zgodnie z R31. Źródłowy brudnopis zachowuje własne ograniczenia",
      "Decyzja kierownika, rozliczenie przez settle_shift_task i audyt metadanych są atomowe. Powtórzenie źródła lub równoległa decyzja nie powiela rozliczenia ani audytu",
      "Cytat jest dostępny wyłącznie z aktywnym źródłem w jego okresie retencji. Audyt zachowuje metadane bez cytatu. Dowód nie trafia do raportu rodzinnego ani logów technicznych",
      "Worker wykorzystuje istniejące rezerwacje i limit pracy. Zapytania ograniczają się do danej placówki i zmiany, a lista zadań pobiera podpowiedzi zbiorczo"
    ]
  },
  {
    "id": "NUR-SHIFT-CLOSURE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-20",
    "domain": "staff",
    "statement": "Kierownik rozlicza zmianę i zatwierdza wersję przekazania lub aneksu, kończąc jej obieg. Następna zmiana korzysta z listy zadań lub wydruku zatwierdzonego planu.",
    "acceptance": [
      "Kierownik placówki albo grafikowy kierownik danej zmiany dodaje zadanie ręczne dla podopiecznego lub placówki i może przypisać otwarte zadanie osobie z grafiku docelowej zmiany. Puste przypisanie oznacza zadanie wspólne. Zmiana planu, także przypisania, wymaga nowej akceptacji przed wydrukiem",
      "Domyślna tabela w dyżurce pokazuje wszystkie zadania zmiany z przypisaniami i statusami. Filtr Moje zadania pokazuje wyłącznie zadania przypisane zalogowanej osobie. Widoki według podopiecznego i pracownika korzystają z tej samej listy",
      "Kierownik rozlicza otwarte zadanie przez settle_shift_task ręcznie w tabeli albo potwierdzając podpowiedź głosową. Każda ścieżka wystarcza samodzielnie. Plan pracy można zatwierdzić i wydrukować bez audio. Anulowanie wymaga powodu. Otwarte sprawy przechodzą do planu następnej zmiany, a przeniesiony oryginał jest zamknięty na dalsze rozliczenie",
      "Przekazanie łączy dopuszczone fakty z webu i dyktafonu z ich źródłami, rozliczonymi zadaniami i otwartymi sprawami. Brak rozpoznania autora jest jawny, a nierozstrzygnięte fragmenty pozostają w kolejce wyjątków. Głosowe wykonanie jest podpowiedzią do decyzji kierownika. Raport rodzinny i incydenty mają oddzielne obiegi",
      "COMPLETE wymaga niezależnie zapisanego wykazu oczekiwanych źródeł oraz dowodu przyjęcia i przetworzenia materiału właściwego dyżuru. Identyfikatory podane przy zatwierdzeniu nie są dowodem. Bez niezależnego wykazu stan jest UNKNOWN, a przy znanym braku PARTIAL. Kierownik może zatwierdzić oba stany z powodem",
      "Zweryfikowany początek fragmentu wyznacza dyżur według grafiku placówki, nawet dla fragmentów z jednego pliku przypadających na różne dyżury. Datą zmiany nocnej jest data jej rozpoczęcia. Nieustalony czas trafia do kolejki wyjątków, a po weryfikacji obowiązuje skorygowany czas i gotowość fragmentów właściwego dyżuru",
      "Planista po domyślnym buforze 30 minut od końca zmiany przygotowuje lub odświeża szkic. Ponowienie i opóźnienie są bezpieczne. Lista zadań jest dostępna od początku następnej zmiany, a kierownik może wcześniej zatwierdzić dostępny materiał. Bufor sam nie potwierdza kompletności",
      "Spóźniony dopuszczony materiał uzupełnia otwarty szkic lub tworzy propozycję aneksu powiązaną z wcześniejszą wersją właściwego dyżuru. Zatwierdzenie kończy obieg aneksu. Poprzednie wersje i istniejące wpisy audytowe pozostają dostępne",
      "Dodanie i rozliczenie zadania, zmiana przypisania, przeniesienie, zatwierdzenie planu i przekazania, wydruk oraz zatwierdzenie aneksu mają transakcyjny ślad identyfikatorów, aktora, czasu i wersji tam, gdzie dotyczy. Wpis zmiany statusu utrwala metodę rozliczenia i źródło podpowiedzi głosowej, bez treści nagrań, zadań i raportów. Historia zmiany i eksport audytu pokazują metodę",
      "Kierownik placówki może odczytać i wyeksportować zdarzenia zmian za wybrany okres w strefie placówki. Kierownik zmiany czyta wyłącznie historię właściwego przekazania w zakresie grafiku"
    ]
  },
  {
    "id": "ADM-RESIDENT-CARD-TASKS",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-ADM-21",
    "domain": "residents",
    "statement": "Karta podopiecznego ma sekcję „Zadania” z otwartymi i niedawno wykonanymi zadaniami podopiecznego.",
    "acceptance": [
      "Sekcja „Zadania” jest w RESIDENT_CARD_SECTIONS i widoczna dla ról z odczytem shift_tasks",
      "Sekcja nie jest dostępna dla ról bliskich",
      "Podopieczny z otwartym zaakceptowanym zadaniem ma znacznik „wymaga uwagi”, który gaśnie po rozliczeniu zadań"
    ]
  },
  {
    "id": "ADM-CARE-PLAN-TASKS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-23",
    "domain": "residents",
    "statement": "Zadania standardowe pochodzą z szablonów planu opieki definiowanych przez placówkę, a nie z rekomendacji systemu.",
    "acceptance": [
      "Szablon zadania standardowego tworzy i zmienia wyłącznie kierownik placówki",
      "System nie podpowiada czynności opiekuńczych na podstawie stanu zdrowia",
      "Zmiana albo wyłączenie szablonu działa od kolejnych zmian i nie modyfikuje rozliczonych zadań",
      "Zalecenia lekarza i harmonogram leków są osobnym źródłem planu opieki i nie są włączone bez osobnego ADR"
    ]
  },
  {
    "id": "ADM-CAPACITY-LIMIT",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-22",
    "domain": "facility",
    "statement": "Limit miejsc placówki (liczba łóżek = maks. liczba aktywnych podopiecznych) ustala wyłącznie super admin; kierownik może go przekroczyć po potwierdzeniu, a przekroczenie powiadamia kierownika i super admina.",
    "acceptance": [
      "Zmianę resident_limit przez rolę inną niż super_admin odrzuca baza, także przy bezpośrednim zapytaniu przez API",
      "Masowy import nie zmienia resident_limit, nawet gdy liczba podopiecznych przekracza limit",
      "Dodanie łóżek, przyjęcie albo import ponad limit wymaga potwierdzenia po ostrzeżeniu z liczbami; bez potwierdzenia nic nie jest zapisywane",
      "Zatwierdzone przekroczenie zapisuje ORGANIZATION_CAPACITY_EXCEEDED w audit_logs bez danych osobowych",
      "Zatwierdzone przekroczenie wysyła powiadomienia A4 do kierownika placówki i A5 do super admina, bez danych podopiecznych",
      "Lista placówek super admina oznacza placówkę ponad limitem plakietką w tonie brand, nie czerwienią"
    ]
  },
  {
    "id": "ADM-RESIDENT-FUNDING",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-24",
    "domain": "residents",
    "statement": "Kierownik placówki zapisuje źródło finansowania pobytu podopiecznego, oddzielnie od źródła pozyskania.",
    "acceptance": [
      "Źródło finansowania przyjmuje wyłącznie wartości: Prywatnie (podopieczny lub rodzina), Gmina / MOPS, Współfinansowanie (prywatnie + gmina), Inne; inną wartość odrzuca baza",
      "Brak wartości jest pokazywany jako „Brak danych”, nigdy jako wartość domyślna ani zgadywana",
      "Źródło finansowania czyta i zmienia wyłącznie kierownik placówki (sekcja karty „Umowa i pakiety”); pielęgniarka, rodzina i opiekun prawny go nie widzą",
      "Dotychczasowe contract_source jest podpisane w interfejsie jako „Źródło pozyskania”",
      "Migracja nie nadaje wartości istniejącym podopiecznym — pole zostaje puste do uzupełnienia przez kierownika"
    ]
  },
  {
    "id": "ADM-RESIDENT-PHOTO",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-25",
    "domain": "residents",
    "statement": "Zdjęcie podopiecznego jest przechowywane prywatnie i dostępne wyłącznie osobom uprawnionym do danych tego podopiecznego.",
    "acceptance": [
      "Zdjęcia podopiecznych leżą w prywatnym buckecie; bez zalogowania i uprawnienia plik nie jest dostępny pod żadnym adresem",
      "Wgrywa, zmienia i usuwa zdjęcie wyłącznie kierownik placówki, tylko dla podopiecznego swojej placówki; ścieżka pliku zaczyna się od identyfikatora placówki i podopiecznego",
      "Czyta personel placówki podopiecznego oraz bliscy z aktywnym powiązaniem lub w oknie retencji; aplikacja pokazuje zdjęcie przez krótkotrwały podpisany link",
      "Zdjęcie dodaje się i zmienia w oknie „Edytuj” karty podopiecznego oraz w kreatorze przyjęcia, nie w widoku karty",
      "Istniejące zdjęcia z publicznego bucketu są przeniesione, a publiczne kopie usunięte; publiczny bucket nie przyjmuje nowych zdjęć podopiecznych"
    ]
  },
  {
    "id": "ADM-RESIDENT-CARD-VISIBILITY",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-20",
    "domain": "residents",
    "statement": "Wspólna karta podopiecznego dla personelu pokazuje każdej roli wyłącznie sekcje z zasobów, które ta rola może czytać według macierzy uprawnień.",
    "acceptance": [
      "Lista sekcji karty i ról pochodzi z RESIDENT_CARD_SECTIONS, a nie z komponentu",
      "Pielęgniarka nie widzi bliskich i kontaktów, umowy, pakietów, zdarzeń pobytu ani zarządzania opaską",
      "Karta pobiera jawną listę kolumn dla roli; pesel_hash nie trafia do przeglądarki",
      "Rodzina, opiekun prawny i konto bez roli dostają odmowę przed zapytaniem do bazy",
      "Karta pokazuje wyłącznie metryki behawioralne jako fakty, bez parametrów fizjologicznych"
    ]
  },
  {
    "id": "ADM-ARCHIVE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-05",
    "domain": "residents",
    "statement": "Archiwizacja odcina dostęp bliskim bez niszczenia śladu audytowego.",
    "acceptance": [
      "archived_at ukrywa pensjonariusza przed bliskimi natychmiast",
      "Personel zachowuje wyłącznie odczyt",
      "Ingest odrzuca nowe dane dla zarchiwizowanego pensjonariusza",
      "Twarde usunięcie redaguje dane osobowe w audit_logs zamiast kasować wpisy"
    ]
  },
  {
    "id": "SEC-MFA-STAFF",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-07, NFR-SEC-02",
    "domain": "security",
    "statement": "Personel potwierdza drugi składnik przed dostępem do chronionych danych i operacji. Konta rodzin logują się bez drugiego składnika.",
    "acceptance": [
      "Rola z MFA_REQUIRED_ROLES potrzebuje zweryfikowanej sesji aal2 do chronionych danych podopiecznych, audytu i operacji personelu. Wymóg działa w aplikacji, API i bazie.",
      "Operator może czasowo wyłączyć wymaganie w odizolowanym środowisku testowym z danymi syntetycznymi. Domyślna i produkcyjna konfiguracja zawsze wymagają aal2.",
      "Tryb testowy zachowuje rzeczywisty poziom sesji oraz sprawdzanie tożsamości, roli, placówki, zmiany i modułu. Aplikacja i baza stosują tę samą decyzję. Użytkownik aplikacji nie może uruchomić trybu testowego."
    ]
  },
  {
    "id": "SEC-SESSION",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "NFR-SEC-05",
    "domain": "security",
    "statement": "Użytkownik zarządza swoimi sesjami, a sesje personelu wygasają po bezczynności.",
    "acceptance": [
      "Wylogowanie ze wszystkich urządzeń unieważnia wszystkie tokeny",
      "Sesja personelu nieaktywna ponad trzydzieści minut jest unieważniana"
    ]
  },
  {
    "id": "CONSENT-GRANTOR",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-003",
    "domain": "consent",
    "statement": "Zgodę na przetwarzanie danych o zdrowiu może wyrazić wyłącznie pensjonariusz lub jego opiekun prawny.",
    "acceptance": [
      "Próba zapisu zgody z rolą family kończy się odmową na poziomie bazy",
      "granted_by wskazuje konto z rolą legal_guardian albo oznaczenie resident_self",
      "Zgoda dotyczy konkretnego celu z CONSENT_PURPOSES, nigdy nie jest globalna"
    ]
  },
  {
    "id": "CONSENT-REVOKE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-003",
    "domain": "consent",
    "statement": "Cofnięcie zgody natychmiast zatrzymuje przetwarzanie w danym celu.",
    "acceptance": [
      "revoked_at odcina dostęp w tej samej sekundzie — bez czekania na kolejny cykl",
      "Ingest odrzuca dane po cofnięciu zgody na wellness_data_ingest",
      "Cofnięcie zapisuje wpis w audit_logs z podstawą CONSENT_WITHDRAWN",
      "Rekordy zgód nie są aktualizowane ani kasowane — historia jest niezmienialna"
    ]
  },
  {
    "id": "CONSENT-LEDGER-IMMUTABLE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-FAM-02/AC2, ADR-003",
    "domain": "consent",
    "statement": "Rejestr zgód jest niezmienialny.",
    "acceptance": [
      "Macierz uprawnień nie przyznaje update ani delete żadnej roli",
      "Cofnięcie zgody to nowy stan przez revoked_at, nie edycja wiersza",
      "Opiekun prawny ma wyłącznie odczyt swojego rejestru"
    ]
  },
  {
    "id": "MDR-NO-PHYSIO-TO-FAMILY",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-005",
    "domain": "presentation",
    "statement": "Bliscy widzą metryki behawioralne; parametry fizjologiczne nie mają ścieżki do portalu rodziny.",
    "acceptance": [
      "Widok rodziny zwraca wyłącznie pola z FAMILY_VISIBLE_METRICS",
      "Żadne pole z PHYSIOLOGICAL_FIELDS nie występuje w odpowiedzi API dla roli family ani legal_guardian",
      "Dane fizjologiczne są zapisane w bazie i dostępne personelowi — zakaz dotyczy prezentacji, nie zbierania"
    ]
  },
  {
    "id": "MDR-NO-INTERPRETATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-005, MVP §Ryzyko MDR",
    "domain": "presentation",
    "statement": "System opisuje fakty o zachowaniu i nie ocenia stanu zdrowia.",
    "acceptance": [
      "Prompt modelu zawiera zakaz oceny, diagnozy i prognozy",
      "Raport nie zawiera sformułowań z MDR_GUARDRAILS.forbiddenStatements",
      "Anomalia opisywana jest jako fakt harmonogramowy, nie jako podejrzenie stanu chorobowego"
    ]
  },
  {
    "id": "MDR-NO-METRIC-ALARM",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-FAM-03/AC2",
    "domain": "presentation",
    "statement": "Żadna metryka nie wyzwala powiadomienia.",
    "acceptance": [
      "Jedynym wyzwalaczem powiadomienia jest publikacja raportu",
      "Spadek liczby kroków ani żadna inna wartość nie generuje powiadomienia push",
      "Aplikacja jest cicha wobec danych z urządzenia"
    ]
  },
  {
    "id": "MDR-VOCABULARY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-ADM-03/AC1, ADR-004",
    "domain": "presentation",
    "statement": "W warstwie widocznej dla użytkownika nie występuje słowo „pacjent\" ani język kliniczny.",
    "acceptance": [
      "Treści interfejsu i raportów używają określeń podopieczny, senior, pensjonariusz",
      "Identyfikatory techniczne w bazie mogą pozostać angielskie",
      "Bramka blokuje zakazane terminy w plikach warstwy prezentacji"
    ]
  },
  {
    "id": "UI-FOUR-STATES",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "NFR-UI-01/AC1",
    "domain": "presentation",
    "statement": "Każdy komponent prezentujący dane ma cztery stany.",
    "acceptance": [
      "Loading, empty, success i error są zaimplementowane i widoczne w Storybooku",
      "Stan empty dla nowego pensjonariusza informuje, kiedy pojawi się pierwszy raport"
    ]
  },
  {
    "id": "UI-ACCESSIBILITY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "NFR-UI-01/AC3",
    "domain": "presentation",
    "statement": "Interfejs spełnia WCAG 2.1 na poziomie AA.",
    "acceptance": [
      "Kontrast tekstu spełnia próg AA",
      "Interfejs działa przy powiększeniu tekstu do 200%",
      "Nawigacja klawiaturą obejmuje wszystkie akcje"
    ]
  },
  {
    "id": "UI-TERMINOLOGY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "NFR-UI-06",
    "domain": "presentation",
    "statement": "Ta sama rzecz nazywa się w całym interfejsie tak samo, według słownika UI_TERMINOLOGY.",
    "acceptance": [
      "Teksty widoczne dla użytkownika nie zawierają zakazanych synonimów z UI_TERMINOLOGY (np. ośrodek, Administrator Ośrodka)",
      "Termin formalOnly (pensjonariusz) występuje wyłącznie w dokumentach formalnych z jawnej listy",
      "Nazwy ról w interfejsie pochodzą z ROLES.label, a nie z tekstu wpisanego w komponencie",
      "Tytuły i etykiety pisane są zdaniowo (Struktura placówki, nie Struktura Placówki)"
    ]
  },
  {
    "id": "UI-TEMPLATE-ALIGNMENT",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "NFR-UI-03",
    "domain": "presentation",
    "statement": "Interfejs używa komponentów, układu i wygladu szablonu shadcn-admin (styl nova) — promień, cień, odstępy, jeden styl przycisków i filtrów — z tekstem min. 14px i celem dotykowym 38px (ADR-016, ADR-018), z tokenami generowanymi z kontraktu.",
    "acceptance": [
      "apps/web importuje wygenerowany tokens.css, a zmienne motywu w globals.css wskazują tokeny --sc-* bez wartości kolorów wpisanych ręcznie",
      "Panel administratora i panel personelu mają zwijany pasek boczny szablonu z przyciskiem zwijania w nagłówku strony",
      "Komponenty bazowe szablonu potrzebne widokom (sidebar, table, tabs, select, field, empty, chart) są dostępne w components/ui",
      "Kolory chart-* nie prezentują metryk pensjonariusza — zestawienia trendu pozostają zakazane (ADR-005)",
      "Każdy widok listy obiektów ma przełącznik kafelki/tabela z domyślną tabelą (patterns/ViewToggle); wyjątek: rejestry audytowe (Rejestr Audytowy, Dziennik Audytowy IAM) pozostają wyłącznie tabelą"
    ]
  },
  {
    "id": "VOICE-ZERO-GUESSING",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-02/AC2, SC-NUR-18, SC-NUR-19, ADR-006, ADR-022",
    "domain": "voice",
    "statement": "Model raportowy nigdy nie ustala tożsamości podopiecznego z nagrania.",
    "acceptance": [
      "Tryb nagrania o podopiecznym wymaga resident_id jako UUID z aplikacji i zachowuje wybrany zakres, a sprzeczna wzmianka wymaga wyjaśnienia",
      "Tryb nagrania ogólnego przyjmuje audio bez resident_id, a autor pochodzi z uwierzytelnionej sesji",
      "Serwer ustala zakres fragmentu w rejestrze tej samej placówki przed klasyfikacją, a przypadek niejednoznaczny oczekuje w kolejce",
      "Transkrypt wysyłany do modelu raportowego nie zawiera imienia, nazwiska ani identyfikatora, a system łączy wynik z tożsamością przed zapisem"
    ]
  },
  {
    "id": "VOICE-MEDICAL-STRIP",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-007",
    "domain": "voice",
    "statement": "Dane medyczne są usuwane z transkryptu przed wysłaniem do modelu.",
    "acceptance": [
      "Etap REDACT wykonuje się przed etapem GENERATE",
      "Model generujący raport nie otrzymuje nazw leków, diagnoz ani wyników badań",
      "Oryginalna treść medyczna zapisywana jest wyłącznie w brudnopisie personelu",
      "Wykrycie kategorii z MEDICAL_CATEGORIES kieruje fragment do strumienia MEDICAL"
    ]
  },
  {
    "id": "VOICE-DRAFT-ISOLATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-02/AC1",
    "domain": "voice",
    "statement": "Brudnopis personelu jest niedostępny dla bliskich.",
    "acceptance": [
      "Macierz uprawnień nie daje rolom bliskich odczytu daily_logs",
      "Test wykonuje zapytanie kontem rodziny i otrzymuje zero wierszy"
    ]
  },
  {
    "id": "VOICE-RETENTION",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-02/AC3, SC-NUR-02/AC4",
    "domain": "voice",
    "statement": "Surowe nagrania są usuwane po terminie retencji placówki, domyślnie po trzydziestu dniach.",
    "acceptance": [
      "Zadanie bazodanowe usuwa wpisy starsze niż TTL",
      "Usunięcie nie kasuje zatwierdzonego raportu",
      "Placówka bez własnego ustawienia ma retencję 30 dni",
      "Ustawienie spoza zakresu 7–90 dni jest odrzucane",
      "Retencję zmienia wyłącznie kierownik swojej placówki albo super admin",
      "Po terminie znika także plik nagrania w voice-recordings",
      "Zmiana retencji trafia do audit_logs"
    ]
  },
  {
    "id": "VOICE-STT-NO-FABRICATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-02/AC5, SC-NUR-17, SC-NUR-19, #413",
    "domain": "voice",
    "statement": "Transkrypcja nie zamienia ciszy ani niezrozumiałego dźwięku w tekst notatki: brak mowy jest jawnym stanem, a nie sfabrykowanym faktem.",
    "acceptance": [
      "Etap TRANSCRIBE u każdego dostawcy z STT_SPEECH_GATE.providers prosi o segmenty z metrykami (verbose_json) przy temperature 0, a model Groq pochodzi z allowedModels wpisu GROQ",
      "Segment z no_speech_prob powyżej STT_SPEECH_GATE.noSpeechProbMax jest odrzucany przed złożeniem transkryptu",
      "Transkrypt, który po normalizacji jest w całości frazą z STT_SPEECH_GATE.hallucinationPhrases albo jest pusty lub składa się z samej interpunkcji, jest odrzucany",
      "Segment bez no_speech_prob przechodzi wyłącznie filtr fraz (missingNoSpeechProb), bez zgadywania wartości, i tylko na danych syntetycznych",
      "Dostawca bez no_speech_prob (STT_SPEECH_GATE.realDataAcceptance.pendingFor) nie przetwarza prawdziwych nagrań, dopóki nie ma udokumentowanego sygnału braku mowy (no_speech_prob albo VAD przed modelem) i nie przejdzie próby ciszy oraz cichej mowy",
      "Nagranie bez rozpoznanej mowy dostaje stan NO_SPEECH: nie powstaje tekst notatki ani zdarzenie dla dalszych etapów (ASSIGN, CLASSIFY, GENERATE), a personel widzi „Brak rozpoznanej mowy” z możliwością odsłuchu",
      "Odrzucenie trafia do logów wyłącznie jako kod VOICE_STT_NO_SPEECH z identyfikatorem nagrania, bez treści transkryptu"
    ]
  },
  {
    "id": "VOICE-OFFLINE",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-04",
    "domain": "voice",
    "statement": "Dyktafon działa bez łączności i synchronizuje się po jej odzyskaniu.",
    "acceptance": [
      "Nagranie zapisuje się lokalnie przy braku sieci",
      "Interfejs pokazuje tryb offline i liczbę oczekujących nagrań",
      "Po odzyskaniu połączenia nagrania wysyłają się automatycznie",
      "Nagranie nie ginie przy zamknięciu karty przeglądarki"
    ]
  },
  {
    "id": "VOICE-FOLLOWUP",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-02/Przypadek 2",
    "domain": "voice",
    "statement": "Przy zbyt ubogiej notatce asystent dopytuje zamiast uzupełniać treść samodzielnie.",
    "acceptance": [
      "Model zwraca polecenie follow_up z konkretnym pytaniem",
      "Model nie generuje treści, której nie było w nagraniu",
      "Odpowiedź personelu dołącza się do tej samej rozmowy"
    ]
  },
  {
    "id": "VOICE-DEVICE-INGEST",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-17, ADR-022",
    "domain": "voice",
    "statement": "Urządzenie z ekranem tylko ze stanem (bez treści nagrań i nazwisk) przekazuje nagrania przez uwierzytelniony, idempotentny protokół z potwierdzeniem odbioru i czasem serwera.",
    "acceptance": [
      "Żądanie bez ważnego tokenu albo z tokenem unieważnionym dostaje DEVICE_REVOKED",
      "Token urządzenia jest przechowywany wyłącznie jako skrót token_hash",
      "Ponowna wysyłka tej samej pary device_id i client_capture_id zwraca DUPLICATE bez drugiego wpisu",
      "Urządzenie kasuje nagranie wyłącznie po ACCEPTED albo DUPLICATE",
      "Żądanie z resident_id, imieniem, PESEL albo transkryptem jest odrzucane jako FORBIDDEN_FIELD",
      "Przedstawienie z pierwszego nagrania to deklaracja autora sesji, którą kierownik może skorygować dla wybranego fragmentu",
      "Przedstawienie dopasowuje serwer bez modelu do personelu placówki; brak albo kilka dopasowań wybiera kierownik zmiany",
      "Bezczynność urządzenia powyżej 3 godzin automatycznie otwiera nową sesję, chroniąc prywatność brudnopisów między osobami",
      "Gdy później dotrze session_seq 1, serwer uzupełnia brakującą deklarację autora z zachowaniem ręcznych korekt",
      "Nagranie z czasem spoza okna synchronizacji dostaje oznaczenie TIME_UNCERTAIN",
      "Każda odpowiedź protokołu niesie server_time, z którego urządzenie bez RTC ustawia zegar",
      "Nagranie z clock_state RELATIVE dostaje recorded_at równe chwili przyjęcia INIT minus age_ms",
      "Nagranie z clock_state UNKNOWN dostaje oznaczenie TIME_UNCERTAIN"
    ]
  },
  {
    "id": "VOICE-RESIDENT-ASSIGN",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-18, SC-NUR-19, ADR-022",
    "domain": "voice",
    "statement": "Serwer przypisuje zakres fragmentu nagrania, a kierownik rozstrzyga wyjątki, koryguje autora i czas oraz dzieli materiał mieszany.",
    "acceptance": [
      "Jeden plik może zawierać wiele fragmentów, a każdy fragment ma własny zakres i odnośnik do źródła",
      "Jedno spójne dopasowanie serwera w rejestrze placówki przypisuje podopiecznego na potrzeby szkicu, a jawna sprawa placówki otrzymuje zakres FACILITY",
      "Brak lub konflikt dopasowania, nieustalony autor albo niepewny czas trafiają do kolejki z powodem, bez zatrzymywania poprawnie rozstrzygniętych fragmentów",
      "Kolejkę czyta i rozstrzyga wyłącznie kierownik tej zmiany albo kierownik placówki, a bliscy otrzymują zero wierszy",
      "Fragment nierozstrzygnięty albo oznaczony jako nie do przypisania pozostaje poza klasyfikacją i raportami oraz podlega retencji",
      "Audyt zapisuje metodę, czas i identyfikatory źródła oraz zmiany przypisania z osobą przy ręcznej korekcie, bez treści transkryptu",
      "Wskazanie zmiany bez czasu przekazuje wyjątek kierownikowi tej zmiany i pozostawia blokadę czasową. Zweryfikowany początek usuwa blokadę czasową i zachowuje pozostałe powody",
      "Czas źródłowy, stan zegara, czas przyjęcia, zweryfikowany początek i czas opisywanego zdarzenia są odrębne. Zmianę wyznacza SHIFT_POLICY z datą początku zmiany nocnej i walidacją czasu lokalnego z przesunięciem UTC",
      "Odczyt i decyzja wymagają aal2, własnej placówki i aktywnego modułu głosowego. Pozycję bez zmiany oraz przeniesienie na inną zmianę obsługuje kierownik placówki",
      "Podział waliduje rozłączne granice w oryginalnym pliku. Dzieci mają wspólne źródło i retencję, niezależnie oczekują na prywatną transkrypcję, redakcję i projekcję. Rodzic nie może trafić do projekcji",
      "Korekta czasu i podział zapisują decyzję atomowo, z wersją kolejki i kluczem ponowienia. Ponowienie zwraca poprzedni wynik, konkurencyjna decyzja wymaga odświeżenia. Audyt zawiera metadane bez transkryptu",
      "Automatyczne przypisanie zasila szkic bez zatwierdzania raportu, publikacji rodzinie ani rozliczania zadań"
    ]
  },
  {
    "id": "VOICE-DEVICE-REGISTRY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-ADM-26, ADR-022",
    "domain": "voice",
    "statement": "Kierownik placówki prowadzi rejestr urządzeń placówki. Urządzenia są wspólne: przedstawienie określa deklarowanego autora sesji, a wpis wydania jest opcjonalną ewidencją sprzętu.",
    "acceptance": [
      "Token urządzenia jest pokazywany jeden raz przy rejestracji",
      "Unieważnienie ustawia revoked_at zamiast usuwać wiersz",
      "Jedno urządzenie ma w danej chwili najwyżej jeden aktywny wpis wydania",
      "Wpis wydania tworzy kierownik zmiany albo kierownik placówki i nie wyznacza autora nagrań",
      "Rejestracja, unieważnienie i wpis wydania trafiają do audit_logs",
      "Konto bliskiego nie widzi urządzeń ani wpisów wydania"
    ]
  },
  {
    "id": "VOICE-DEVICE-SECURITY",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-17/AC1",
    "domain": "voice",
    "statement": "Urządzenie z prawdziwymi danymi działa w profilu zabezpieczeń z DEVICE_SECURITY: Secure Boot V2, szyfrowanie flash i NVS, Secure Download, bez poleceń serwisowych.",
    "acceptance": [
      "Build produkcyjny przechodzi kontrolę profilu (check-secure-config) w CI na wygenerowanej konfiguracji",
      "Obraz aplikacji zajmuje najwyżej DEVICE_SECURITY.imageBudget slotu OTA",
      "Konfiguracja przez USB: PROVISION tylko na nieskonfigurowanym urządzeniu, wyłącznie https:// i host z DEVICE_SECURITY.hosts, żadna odpowiedź nie zawiera sekretów",
      "FACTORY_RESET wymaga fizycznego potwierdzenia i fizycznie wymazuje nagrania oraz NVS",
      "Klucz podpisujący nigdy nie trafia na serwer ani do CI"
    ]
  },
  {
    "id": "VOICE-DEVICE-CHECKIN",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-ADM-27",
    "domain": "voice",
    "statement": "Urządzenie w stacji zgłasza obecność (CHECKIN) i opcjonalnie wyjęcie ze stacji (CHECKOUT). Serwer liczy urządzenia w stacji wyłącznie ze zgłoszeń, bez danych osobowych.",
    "acceptance": [
      "CHECKIN po odłożeniu do stacji i co DEVICE_INGEST_PROTOCOL.presence.intervalMinutes w stacji",
      "Urządzenie jest w stacji, gdy ostatnie zgłoszenie ma mniej niż presence.inStationMinutes; CHECKOUT kończy obecność od razu, a brak odpowiedzi na CHECKOUT niczego nie blokuje",
      "Pola zgłoszenia wyłącznie techniczne (presence.body); fields.forbidden jak dla INIT",
      "Panel Kierownika placówki pokazuje „W stacji: X z Y aktywnych”; urządzenia w rezerwie i unieważnione nie są liczone",
      "Zgłoszenie nie wskazuje osoby i nie trafia do zestawień o pracownikach"
    ]
  },
  {
    "id": "VOICE-DEVICE-RETURN-ALERT",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-27",
    "domain": "voice",
    "statement": "Gdy aktywne urządzenie nie wróciło do stacji po zmianie, alert z etykietami urządzeń trafia SMS-em na wskazane numery (A6) i w aplikacji do Kierownika placówki (A8). Treść alertu nie zawiera danych osobowych ani linku.",
    "acceptance": [
      "Sprawdzenie po każdej zmianie z shift_definitions w Europe/Warsaw, z opóźnieniem 30–180 min (domyślnie 60)",
      "Jeden SMS na zmianę i odbiorcę z listą brakujących urządzeń (klucz idempotencji A6). Jeden alert w aplikacji na zmianę i profil Kierownika placówki (klucz idempotencji A8)",
      "Brak zgłoszeń wszystkich urządzeń = komunikat o możliwej awarii stacji, nie o zgubieniu",
      "Do 5 numerów potwierdzonych kodem SMS, w tym służbowy numer Kierownika placówki, jeśli został skonfigurowany; w logach i audycie identyfikator odbiorcy, nigdy numer",
      "Numer ma rodzaj: służbowy (domyślny) albo prywatny. Prywatny wymaga osobnego, zapisanego w audycie oświadczenia pracownika o dobrowolnym podaniu numeru (art. 22¹a KP), niezależnego od kodu SMS, który potwierdza tylko dostęp do numeru",
      "Kierownik placówki usuwa numer od razu na prośbę pracownika, bez udziału Silver Care; ustawienia mówią, że alert dotyczy sprzętu i nie ustanawia dyżuru poza czasem pracy (art. 151⁵ KP)",
      "Kolejka A6 przechowuje identyfikator odbiorcy. Bezpośrednio przed każdą próbą wysłania, również ponowieniem, serwer pobiera aktualny numer aktywnego i potwierdzonego odbiorcy. Usunięcie numeru lub wycofanie oświadczenia dla numeru prywatnego kończy zadanie bez wysłania SMS-a",
      "Błąd dostawcy: ponowienie A6 do QUEUE_POLICY.maxAttempts; gdy A6 do co najmniej jednego odbiorcy wyczerpie próby, e-mail awaryjny A9 do Kierownika placówki, jeden na zmianę i profil (idempotencyKeyShiftProfile), także gdy zawiedzie kilka SMS-ów; powiadomienie A8 trafia do aplikacji niezależnie od wyniku A6",
      "Zgłoszenie unieważnionego urządzenia wyzwala A7"
    ]
  },
  {
    "id": "VOICE-DEVICE-FIRMWARE-UPDATE",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-17/AC11",
    "domain": "voice",
    "statement": "Firmware aktualizuje się przez Wi-Fi w stacji obrazem podpisanym offline, z pierścieniami wdrożenia i cofnięciem po nieudanym starcie. Placówka nie może wstrzymać aktualizacji bezpieczeństwa (CRA, decyzja Michała z 2026-12-04).",
    "acceptance": [
      "Oferta aktualizacji w odpowiedzi CHECKIN: wersja, rozmiar, SHA-256, podpisany adres pobrania z krótką ważnością na hoście z DEVICE_SECURITY.hosts",
      "Serwer przy przesłaniu sprawdza podpis kluczem publicznym pierścienia i odrzuca obraz niepodpisany albo podpisany innym kluczem",
      "Urządzenie odrzuca wersję niższą albo równą obecnej; po starcie autotest, bez potwierdzenia powrót do poprzedniej wersji",
      "Pierścienie test, pilot, all; publikacja i wstrzymanie wydania tylko super_admin, w audit_logs",
      "Ustawienia placówki nie mają opcji wstrzymania aktualizacji bezpieczeństwa; wstrzymać wydanie może wyłącznie super_admin",
      "Każde wydanie ma SBOM i notę zmian"
    ]
  },
  {
    "id": "REPORT-APPROVAL",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-NUR-03",
    "domain": "reports",
    "statement": "Raport trafia do bliskich dopiero po zatwierdzeniu przez personel.",
    "acceptance": [
      "Status published i approved_by ustawiane w jednej operacji",
      "Przed zatwierdzeniem RLS nie udostępnia raportu bliskim",
      "Raport nosi etykietę o udziale AI wymaganą przez EU AI Act",
      "Metadane modelu i wersji promptu zapisane przy generowaniu",
      "Uprawniony personel tej samej placówki dopisuje własne notatki oraz zatwierdzone fakty głosowe do jednego szkicu na podopiecznego i dobę w strefie Europe/Warsaw przez RPC; dostęp do źródeł i bezpośredni dostęp do tabel pozostają zgodne z MATRIX",
      "Zapis głosowy zachowuje autorstwo źródeł oraz wymóg ręcznej weryfikacji, nie nadpisuje ręcznie zmienionego szkicu ani nie tworzy drugiego raportu po publikacji za tę samą dobę"
    ]
  },
  {
    "id": "REPORT-AI-FEEDBACK",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-COMP-01",
    "domain": "reports",
    "statement": "Personel może zgłosić błąd w raporcie wygenerowanym przez AI.",
    "acceptance": [
      "Zgłoszenie wymaga wyboru kategorii z AI_FEEDBACK_CATEGORIES",
      "Zapisywana jest migawka tekstu i wersja promptu",
      "Zgłoszenie blokuje publikację raportu"
    ]
  },
  {
    "id": "VOICE-DOCK-REPORTS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-SUP-06, SC-NUR-12, ADR-023",
    "domain": "reports",
    "statement": "Potok głosowy w module module_voice_and_reports zapisuje po etapie ASSIGN i REDACT niemutowalne, zanonimizowane zdarzenia (voice_sanitized_events) i kieruje je do konfigurowalnych per placówka kategorii raportów operacyjnych (organization_report_configs, operational_reports) bez ujawniania strumienia MEDICAL ani dopuszczania ról bliskich.",
    "acceptance": [
      "Tryb APP zachowuje resident_id wybranego podopiecznego. APP_GENERAL i DEVICE zapisują zdarzenia z fragmentów o zakresie RESIDENT lub FACILITY rozstrzygniętym według VOICE-RESIDENT-ASSIGN. Do wdrożenia przypisania fragmentów te ścieżki działają w trybie fail-closed",
      "Przed klasyfikacją domenową i generowaniem raportów wycinane są dane medyczne (MEDICAL_CATEGORIES) oraz maskowane są PESEL, telefon, e-mail, imiona, nazwiska, numery pokoi i etykiety łóżek",
      "Każda placówka ma domyślne kategorie operacyjne (audit_operational, technical_maintenance, catering_kitchen), a super_admin może dodawać i archiwizować dodatkowe kategorie per placówka wyłącznie przez RPC z blokadą impersonacji i śladem w audit_logs",
      "Flaga allow_org_admin_report_config deleguje Kierownikowi placówki wyłącznie konfigurację istniejących kategorii własnej placówki (włączenie, harmonogram, dozwolone sekcje, role odbiorców org_admin/nurse, retencja 30–1825 dni z globalnym domyślnym 365 dni), a nie tworzenie kategorii ani zmianę reguł redakcji",
      "Zasoby voice_sanitized_events, organization_report_configs i operational_reports są niedostępne dla ról family i legal_guardian (0 wierszy w RLS); super_admin nie czyta treści voice_sanitized_events ani operational_reports",
      "Zapis voice_sanitized_events oraz generowanych szkiców operational_reports odbywa się wyłącznie z zaufanego potoku serwerowego (service_role po redakcji i post-filtrze MDR, create: [] dla sesji klienckich), natomiast sesje authenticated mają wyłącznie RPC konfiguracji kategorii i zatwierdzania raportu",
      "Trigger niemutowalności voice_sanitized_events blokuje ręczną edycję treści, zezwalając wyłącznie na wyzerowanie draft_note_id (ON DELETE SET NULL) przy retencji voice_draft_notes, kaskadowe usunięcie przy wymazaniu podopiecznego (RODO art. 17) oraz usunięcie po upływie retencji placówki (cleanup_expired_operational_reports, domyślnie 365 dni); wymazanie podopiecznego cofa powiązany raport operacyjny do status = DRAFT (lub no_data: true przy utracie wszystkich źródeł)",
      "Przy braku zdarzeń w okresie raportu generator zwraca jawny komunikat o braku danych bez fabrykowania faktów, a fakty operacyjne/placówkowe nie są wstrzykiwane do raportu rodzinnego daily_reports",
      "Dopuszczone fakty o podopiecznym z APP_GENERAL i DEVICE mogą zasilać wspólny szkic rodzinny wyłącznie po decyzji uprawnionego personelu, według REPORT-APPROVAL"
    ]
  },
  {
    "id": "OPERATIONAL-REPORT-TASK-GROUPS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-28",
    "domain": "reports",
    "statement": "Działania z raportu operacyjnego są propozycjami, które Kierownik placówki może edytować, przypisać do aktywnej grupy zadaniowej własnej placówki lub odrzucić; zatwierdzone zadania trafiają atomowo do kolejki grupy z linkiem do raportu źródłowego i ochroną przed duplikacją.",
    "acceptance": [
      "Kierownik placówki zarządza grupami zadaniowymi i członkostwem personelu własnej placówki na trasie /admin/groups (archiwizacja grupy blokuje nowe przydziały i zachowuje dotychczasowe zadania); konfiguracja kategorii może wskazywać opcjonalną domyślną grupę własnej placówki",
      "Propozycje działań raportu mają niezmienny identyfikator i wersję źródła; ponowienie lub równoczesny zapis na tym samym identyfikatorze propozycji nie tworzy duplikatu zadania (unikalność w bazie i atomowe RPC), a blokada przy wymaganej regeneracji chroni nieaktualną wersję",
      "Członek grupy widzi zadania przypisane do swoich grup na trasie /staff/group-tasks, może przejąć zadanie do realizacji i oznaczyć je jako wykonane; link źródłowy prowadzi do /admin/reports/operational/[id] lub /staff/reports/operational/[id] zgodnie z uprawnieniami odbiorcy"
    ]
  },
  {
    "id": "INT-CORE-DECOUPLED",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-002",
    "domain": "integration",
    "statement": "Identyfikatory zewnętrzne nie występują na tabelach rdzenia.",
    "acceptance": [
      "residents nie ma kolumny polar_user_id ani żadnej innej kolumny dostawcy",
      "Powiązanie żyje w external_wearable_links z kolumną provider",
      "Dodanie drugiego dostawcy nie wymaga migracji tabel rdzenia"
    ]
  },
  {
    "id": "INT-INGEST-PRECONDITIONS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-002, SC-ADM-05/AC3",
    "domain": "integration",
    "statement": "Ingest zapisuje dane wyłącznie przy spełnieniu wszystkich warunków wstępnych.",
    "acceptance": [
      "Brak aktywnej zgody odrzuca paczkę i zapisuje powód",
      "Zarchiwizowany pensjonariusz odrzuca paczkę",
      "Powtórzona paczka nie tworzy drugiego wiersza",
      "Odrzucenie zapisuje ślad bez danych osobowych"
    ]
  },
  {
    "id": "INT-NORMALIZATION",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "ADR-002",
    "domain": "integration",
    "statement": "Dane dostawcy są normalizowane do pól kanonicznych.",
    "acceptance": [
      "Czas trwania w formacie ISO 8601 zamieniany na minuty",
      "Każde pole kanoniczne ma jawne mapowanie w FIELD_MAPPINGS",
      "Pole bez mapowania nie jest zapisywane"
    ]
  },
  {
    "id": "INT-SYNC-STALENESS",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-03/AC3",
    "domain": "integration",
    "statement": "Brak synchronizacji dłuższy niż próg jest komunikowany opisowo.",
    "acceptance": [
      "Komunikat informuje o zasięgu urządzenia, nie o stanie zdrowia",
      "Komunikat nie jest powiadomieniem push ani alarmem"
    ]
  },
  {
    "id": "FAM-ONBOARDING",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-01",
    "domain": "family",
    "statement": "Bliski zakłada konto z zaproszenia i akceptuje zgody.",
    "acceptance": [
      "Wygasły lub unieważniony token pokazuje czytelny komunikat",
      "Po rejestracji powstaje powiązanie z rolą ustaloną przez administratora",
      "Akceptacja regulaminu i zgód jest warunkiem aktywacji konta"
    ]
  },
  {
    "id": "FAM-DASHBOARD",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-03",
    "domain": "family",
    "statement": "Bliski widzi najnowszy zatwierdzony raport dnia.",
    "acceptance": [
      "Widok pobiera wyłącznie rekordy ze statusem published",
      "Przed publikacją widoczny jest raport z dnia poprzedniego z jawną datą",
      "Brak raportu pokazuje stan pusty z informacją, kiedy się pojawi"
    ]
  },
  {
    "id": "FAM-MULTI-RESIDENT",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-05",
    "domain": "family",
    "statement": "Bliski powiązany z kilkoma pensjonariuszami przełącza kontekst.",
    "acceptance": [
      "Przełącznik pojawia się tylko przy więcej niż jednym aktywnym powiązaniu",
      "Zmiana kontekstu przeładowuje dane wyłącznie wybranego pensjonariusza"
    ]
  },
  {
    "id": "FAM-MESSAGES",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-04",
    "domain": "family",
    "statement": "Bliski zostawia wiadomość dla kierownika / administratora placówki bez dzwonienia na dyżurkę.",
    "acceptance": [
      "Wiadomości są niezmienialne po wysłaniu",
      "Limit trzech wiadomości na godzinę na konto",
      "Przekroczenie limitu pokazuje czytelny komunikat, nie błąd techniczny",
      "Wysyłka wymaga aktywnego powiązania",
      "Dostęp do odczytu i odpowiedzi po stronie placówki posiada wyłącznie org_admin (brak dostępu dla roli nurse)"
    ]
  },
  {
    "id": "FAM-AGENDA",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-FAM-06",
    "domain": "family",
    "statement": "Bliski widzi plan dnia pensjonariusza.",
    "acceptance": [
      "Widok łączy pozycje indywidualne i wspólne dla placówki",
      "Dostęp ograniczony do pensjonariuszy z aktywnym powiązaniem",
      "Brak planu pokazuje stan pusty"
    ]
  },
  {
    "id": "FAM-AGENDA-NO-MEDICAL",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-FAM-06",
    "domain": "family",
    "statement": "Plan dnia widoczny dla bliskich nie zawiera treści medycznych.",
    "acceptance": [
      "Pozycje typu medication i pozycje, których tytuł zawiera słowo z AGENDA_FAMILY_EXCLUSION, nie są zwracane bliskim przez bazę (RLS), nie tylko ukrywane w interfejsie",
      "Każda kategoria MEDICAL ma słowa na liście; pozycje niemedyczne o podobnym brzmieniu (np. wizyta rodziny) pozostają widoczne",
      "Personel widzi przy wpisie informację, że pozycja z treścią medyczną nie będzie widoczna dla rodziny",
      "Widok rodziny nie ma kategorii leków"
    ]
  },
  {
    "id": "FAM-RESIDENT-DATA-MINIMIZATION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-FAM-08",
    "domain": "family",
    "statement": "Bliscy odczytują dane podopiecznego wyłącznie przez wąskie RPC z jawną listą kolumn, bez dostępu do tabeli residents.",
    "acceptance": [
      "Tabela residents nie ma polityki odczytu dla ról family i legal_guardian; zapytanie bliskiego do residents zwraca zero wierszy, także przez API",
      "Bliski otrzymuje wyłącznie: identyfikator, imię, nazwisko, zdjęcie, datę zgonu, datę końca umowy i datę archiwizacji (get_family_resident_overview); pesel_hash, is_zsn, care_level, notes, dane umowy i ścieżka dokumentu umowy nie mają ścieżki do portalu rodziny",
      "Plan dnia placówki dla bliskich działa bez odczytu residents w kontekście bliskiego",
      "Portal rodziny nie osadza residents w zapytaniach; błąd RPC jest jawnym błędem, nie cichym odczytem tabeli"
    ]
  },
  {
    "id": "NUR-BOARD",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-01, SC-NUR-06",
    "domain": "staff",
    "statement": "Personel widzi tablicę pensjonariuszy ze statusem notatek.",
    "acceptance": [
      "Widoczni wyłącznie pensjonariusze własnej placówki",
      "Status notatki rozróżnia gotową, wersję roboczą i brak wpisu",
      "Filtrowanie po sektorze i piętrze"
    ]
  },
  {
    "id": "NUR-AGENDA",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-NUR-05",
    "domain": "staff",
    "statement": "Personel zarządza planem dnia placówki.",
    "acceptance": [
      "Wpis ma typ, tytuł, godzinę i oznaczenie czy dotyczy wszystkich",
      "Szablony dnia pozwalają nie wpisywać powtarzalnych pozycji ręcznie",
      "Wpis dziedziczy organization_id z tokenu"
    ]
  },
  {
    "id": "NTF-REPORT-READY",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "MVP §8",
    "domain": "notifications",
    "statement": "Bliscy otrzymują powiadomienie o dostępności raportu.",
    "acceptance": [
      "Wysyłka następuje po publikacji, nie po wygenerowaniu wersji roboczej",
      "Treść nie zawiera danych o zdrowiu ani metryk",
      "Kanał zgodny z preferencją odbiorcy"
    ]
  },
  {
    "id": "NTF-NO-PII",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-01, MVP §8",
    "domain": "notifications",
    "statement": "Treść powiadomienia nie zawiera danych osobowych ani zdrowotnych.",
    "acceptance": [
      "Wiadomość zawiera wyłącznie zachętę do otwarcia portalu",
      "Brak imienia, nazwiska i jakiejkolwiek metryki w treści",
      "Test sprawdza szablony, nie tylko pojedynczą wysyłkę"
    ]
  },
  {
    "id": "SEC-NO-PII-LOGS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-01, ADR-008",
    "domain": "security",
    "statement": "Dane osobowe i zdrowotne nie trafiają do logów ani do monitoringu.",
    "acceptance": [
      "Kod nie loguje obiektów zawierających dane pensjonariusza",
      "Obsługa błędów operuje na identyfikatorach UUID i kodach technicznych",
      "Bramka blokuje logowanie zmiennych o nazwach wskazujących na dane osobowe"
    ]
  },
  {
    "id": "SEC-DEV-TARGET-GUARD",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-08, SEC-AI-001 (#375)",
    "domain": "security",
    "statement": "Skrypty deweloperskie, testy bazodanowe i E2E oraz automaty agentów łączą się wyłącznie z celami z SYNTHETIC_TARGETS; sprawdzenie następuje przed pierwszym połączeniem.",
    "acceptance": [
      "Lista dozwolonych celów pochodzi wyłącznie z SYNTHETIC_TARGETS w kontrakcie integracji",
      "Brak adresu API albo bazy, host spoza listy, port spoza listy i niespójne hosty API i bazy kończą się odmową przed otwarciem połączenia",
      "Tryb podglądu narzędzia czyszczenia bazy nie wypisuje adresów e-mail ani danych kont, tylko identyfikatory i liczby",
      "Automat agenta nie kopiuje pliku .env.local do swojego katalogu roboczego"
    ]
  },
  {
    "id": "SEC-AUDIT-APPEND-ONLY",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-008",
    "domain": "security",
    "statement": "Rejestr audytowy (tabela audit_logs, budowana przez aplikację) jest niezmienialny. NIE zależy od PITR/pgAudit z INFRA-PITR — to dwa różne mechanizmy, pierwszy działa na planie darmowym Supabase, drugi wymaga planu Pro (patrz ADR-013).",
    "acceptance": [
      "RLS odrzuca update i delete dla wszystkich ról łącznie z super_admin",
      "Każda operacja z AUDIT_REQUIREMENTS.mustLog tworzy wpis w tej samej transakcji",
      "Wycofanie transakcji operacji wycofuje też wpis audytowy"
    ]
  },
  {
    "id": "SEC-403-LOGGING",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-04",
    "domain": "security",
    "statement": "Odmowy dostępu są rejestrowane i alarmują przy serii prób.",
    "acceptance": [
      "Każda odmowa RLS zapisuje wpis z kontekstem technicznym",
      "Dziesięć nieudanych prób z jednego adresu w ciągu minuty generuje alert",
      "Wpis nie zawiera danych osobowych"
    ]
  },
  {
    "id": "SEC-PESEL-HASH",
    "status": "TODO",
    "risk": "HIGH",
    "source": "SC-ADM-02/AC1",
    "domain": "security",
    "statement": "PESEL przechowywany wyłącznie jako hash z solą.",
    "acceptance": [
      "Brak kolumny z wartością jawną",
      "Sól nie jest zapisana w tym samym rekordzie",
      "Wyszukiwanie duplikatu działa na hashu"
    ]
  },
  {
    "id": "SEC-RETENTION",
    "status": "TODO",
    "risk": "MEDIUM",
    "source": "SC-ADM-05/AC4",
    "domain": "security",
    "statement": "System ma zautomatyzowaną politykę retencji danych archiwalnych.",
    "acceptance": [
      "Po upływie okresu retencji następuje nieodwracalne usunięcie",
      "W rejestrze audytowym zostaje wpis bez danych osobowych",
      "Usunięcie retencyjne jest jedyną dozwoloną operacją kasującą na audit_logs i wykonuje je zadanie bazodanowe"
    ]
  },
  {
    "id": "SEC-AI-CI-SECRETS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-07, audyt SEC-AI-001 (#378)",
    "domain": "security",
    "statement": "CI wykrywa sekrety w zmianach kodu, a bramka weryfikacji działa wyłącznie na stałych wartościach testowych, bez dostępu do sekretów repozytorium.",
    "acceptance": [
      "Każdy pull request i push przechodzi skan sekretów (gitleaks) obejmujący wszystkie nowe commity; wykrycie sekretu kończy CI błędem",
      "Pull request z wstawionym fałszywym kluczem nie przechodzi CI",
      "Wyjątki skanera są jawne w .gitleaks.toml i obejmują wyłącznie zastępcze wartości testowe, nie całe katalogi kodu aplikacji",
      "Job verify w .github/workflows/ci.yml nie odwołuje się do secrets.* — dostaje wyłącznie stałe wartości testowe",
      "Raport ze skanu sekretów nie wypisuje wartości znalezionych sekretów (tryb redact)"
    ]
  },
  {
    "id": "INFRA-PITR",
    "status": "DEFERRED",
    "risk": "MEDIUM",
    "source": "TASK-INFRA-01/AC1",
    "domain": "infra",
    "statement": "Baza produkcyjna ma odtwarzanie do punktu w czasie i rozszerzenie pgAudit.",
    "acceptance": [
      "PITR aktywne na instancji produkcyjnej",
      "Rozszerzenie pgAudit włączone, każdy odczyt danych wrażliwych generuje ślad",
      "Procedura odtworzenia przetestowana przynajmniej raz przed pilotażem"
    ],
    "deferredReason": "ADR-013: wymaga planu Supabase Pro. audit_logs budowane przez aplikację (SEC-AUDIT-APPEND-ONLY) pokrywa rozliczalność operacji wrażliwych na planie darmowym — PITR/pgAudit to dodatkowa warstwa na poziomie infrastruktury, nie jedyny mechanizm.",
    "deferredUntil": "Decyzja o skalowaniu poza pilotaż (Michał) albo pierwszy incydent wymagający odtworzenia stanu bazy co do sekundy."
  },
  {
    "id": "INFRA-EU-REGION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "MVP §Architektura",
    "domain": "infra",
    "statement": "Dane nie opuszczają Europejskiego Obszaru Gospodarczego, poza jawnie udokumentowanymi wyjątkami.",
    "acceptance": [
      "Baza i hosting w regionie EU",
      "Dostawca modelu językowego generującego raport ma umowę powierzenia i nie przechowuje zapytań",
      "Dostawca powiadomień działa w EOG",
      "Każdy nowy dostawca wymaga potwierdzenia lokalizacji przed włączeniem",
      "Wyjątek od reguły dopuszczalny wyłącznie z transferMechanism, exceptionApprovedBy i exceptionReason w PROVIDERS — patrz ADR-009"
    ]
  },
  {
    "id": "INFRA-GROQ-TRANSCRIPTION",
    "status": "TODO",
    "risk": "HIGH",
    "source": "ADR-009, ADR-024",
    "domain": "infra",
    "statement": "Groq (USA, transfer na SCC z Customer DPA) jest jedynym zewnętrznym dostawcą AI: transkrypcja surowego audio (TRANSCRIBE) oraz etapy modelu językowego CLASSIFY, GENERATE, HANDOVER_STRUCTURE i TASK_PROPOSE.",
    "acceptance": [
      "Klucz GROQ_API_KEY występuje wyłącznie po stronie serwera, nigdy w warstwie klienta",
      "Zerowa retencja jest ręcznie potwierdzona i włączona w panelu Groq przed pierwszym wdrożeniem produkcyjnym — nie zakładana jako domyślna",
      "Raport dla bliskich (GENERATE) powstaje w Groq wyłącznie z transkryptu po REDACT; treść MEDICAL trafia do modelu tylko na etapach HANDOVER_STRUCTURE i TASK_PROPOSE (ścieżka personelu)",
      "Kod wywołuje wyłącznie modele z PROVIDERS.GROQ.allowedModels; odpowiedź 404 albo inny błąd kończy się błędem, bez próby modelu zastępczego",
      "Przekroczenie darmowego limitu (2000 żądań/dzień, 8h audio/dzień) jest monitorowane, żeby uniknąć nieplanowanych kosztów"
    ]
  },
  {
    "id": "SEC-AI-LLM-EGRESS",
    "status": "TODO",
    "risk": "HIGH",
    "source": "NFR-SEC-08, audyt SEC-AI-001 (#377), ADR-024",
    "domain": "infra",
    "statement": "Wywołania zewnętrznych modeli AI wychodzą wyłącznie na dokładne adresy z AI_EGRESS dla danego etapu i jawnie zatwierdzonego trybu danych, z konfiguracją wyłącznie ze zmiennych AI_ENV; brak lub nieznany tryb oznacza odmowę.",
    "acceptance": [
      "Lista AI_EGRESS w integration.contract.mjs określa schemat, host i ścieżkę każdego dozwolonego endpointu oraz etapy i tryby danych, a kod importuje ją z @silvercare/contracts",
      "Host kończący się na .eu (np. x.eu) ani host z przedrostkiem eu-/europe- (np. eu-x.attacker.com) nie jest dozwolony, jeśli dokładnego adresu nie ma na liście; adres api.mistral.ai jest odrzucany na każdym etapie",
      "Endpoint z listy użyty na etapie, którego wpis nie obejmuje, jest odrzucany przed wysłaniem żądania",
      "Tryb danych pochodzi ze zmiennej VOICE_DATA_MODE o wartości real albo synthetic; brak zmiennej albo wartość nieznana kończy się odmową bez żadnego żądania sieciowego",
      "Lokalny mock (localhost, 127.0.0.1) jest dozwolony wyłącznie w trybie synthetic",
      "Kod aplikacji czyta wyłącznie zmienne AI z AI_ENV.vars; żadna nazwa z AI_ENV.retired nie występuje w apps/ (reguła bramki ai-env-allowlist)",
      "Pole ai_model raportu (daily_reports i raporty operacyjne) zawiera model faktycznie użyty w żądaniu, w postaci groq/<model>; nazwa modelu nie pochodzi z osobnej zmiennej środowiskowej",
      "Ta sama ścieżka kodu dla każdej organizacji i obu trybów danych — dostawca i model wynikają wyłącznie z kontraktu i AI_ENV, bez rozgałęzień „demo”",
      "Log wywołania modelu zawiera wyłącznie kody techniczne i status HTTP, bez PII, bez treści promptu i bez treści odpowiedzi",
      "Kod aplikacji nie wczytuje plików .env z dysku w czasie działania — konfiguracja pochodzi wyłącznie ze środowiska procesu"
    ]
  }
] as const;

export type RequirementId = typeof REQUIREMENTS[number]['id'];
