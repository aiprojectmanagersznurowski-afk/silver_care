# Zgubione urządzenie nagrywające: procedura dla placówki i Silver Care

**Wersja:** 1.4 · **Data:** 2026-12-07 · **Status:** 📝 PROPOZYCJA (do review i zatwierdzenia przez IOD)

**Dokument bazowy.** Na jego podstawie powstają instrukcje dla klientów, np. „Urządzenie nie wróciło do stacji: co robi kierownik zmiany” albo karta postępowania dla IOD placówki. Pola oznaczone *uzupełnia placówka* placówka wypełnia w swojej kopii procedury. Wypełniona kopia nie trafia do tego repozytorium, bo repozytorium jest publiczne, a kontakty to dane osobowe. Pola w nawiasach kwadratowych występują wyłącznie we wzorach z sekcji 12 i wypełnia się je przy każdym zdarzeniu.

**Powiązane:**
- wymagania: [docs/architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md](../architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md) (ALERT, OPS);
- story: `SC-ADM-24` (rejestr urządzeń), `SC-ADM-27` (SMS o urządzeniu, które nie wróciło do stacji);
- `silver-care-devices/docs/SECURITY.md` (zabezpieczenia i protokół partii);
- powiadomienia z `contracts/notifications.contract.mjs`: `A6` (SMS o urządzeniu, które nie wróciło do stacji), `A8` (ten sam alert w panelu Kierownika placówki), `A9` (e-mail, gdy SMS `A6` nie dotarł), `A7` (unieważnione urządzenie zgłosiło się w stacji).

> **Zależności wdrożeniowe.** Procedura opisuje docelowy przebieg pilotażu. Do jej pełnego stosowania potrzebne są: alerty `A6`–`A9` (status `PLANNED`, wdrożenie D6: #397, #398), panel rejestru urządzeń z unieważnieniem (#326) oraz uprawnienie Silver Care do unieważnienia na prośbę placówki (zmiana macierzy ról w oknie kontraktowym, decyzja Michała z 2026-12-07). Do tego czasu brak urządzenia wykrywa kontrola przy przekazaniu zmiany (sekcja 4), a unieważnienia dokonuje Kierownik placówki.

> Procedura opisuje podział ról i dobre praktyki. **Decyzję o zgłoszeniu naruszenia do Prezesa UODO i o zawiadomieniu osób podejmuje placówka jako administrator danych**, z udziałem swojego IOD. Silver Care jako podmiot przetwarzający dostarcza fakty techniczne i pomaga, ale nie decyduje za placówkę. Dokument nie jest poradą prawną.

## 1. Cel i zakres

Procedura dotyczy urządzeń nagrywających Silver Care (M5Stack StickS3), na których personel placówki nagrywa notatki głosowe. Obejmuje urządzenie, które:
- nie wróciło do stacji po zmianie;
- zostało zgubione, skradzione albo wyniesione z placówki;
- zostało zniszczone, np. w pralni;
- odnalazło się po unieważnieniu.

## 2. Co jest na urządzeniu i jak jest chronione

- **Na urządzeniu są tylko notatki nagrane od ostatniego odłożenia do stacji**, zwykle z jednej zmiany. W stacji urządzenie wysyła je do Silver Care i kasuje dopiero po potwierdzeniu przyjęcia.
- Notatki mogą zawierać dane o zdrowiu podopiecznych, np. o lekach. To dane szczególnej kategorii (art. 9 RODO).
- **Urządzenie nie odtwarza notatek** i nie pokazuje ich treści ani nazwisk. Znalazca nie odsłucha ich z urządzenia.
- **Pamięć urządzenia jest zaszyfrowana kluczem AES-256.** Klucz powstaje w chipie i nikt go nie zna, także Silver Care. Urządzenie uruchamia tylko oprogramowanie podpisane przez Silver Care, a odczyt pamięci przez kabel USB jest zablokowany.
- Token urządzenia pozwala wyłącznie wysyłać nagrania do Silver Care. Nie daje dostępu do żadnych danych.
- Urządzenie łączy się z siecią tylko w stacji. **Zgubionego urządzenia nie da się zdalnie skasować.** Treść chroni szyfrowanie, a unieważnienie odcina urządzenie od Silver Care.

> **Warunek tej procedury.** Urządzenie pracuje z prawdziwymi danymi wyłącznie po zabezpieczeniu w trybie produkcyjnym, potwierdzonym w protokole partii. Urządzenie bez takiego potwierdzenia traktuje się jak nośnik z danymi niezaszyfrowanymi (sekcja 8).

## 3. Role i kontakty

| Rola | Kto | Zadania w procedurze | Kontakt |
|---|---|---|---|
| Personel zmiany | opiekunki i opiekunowie | odkładają urządzenia do stacji, zgłaszają brak | — |
| Kierownik zmiany | osoba wyznaczona w grafiku | organizuje szukanie, przekazuje wynik Kierownikowi placówki | *uzupełnia placówka:* telefon dyżurny zmiany |
| Kierownik placówki | rola „Kierownik placówki” w Silver Care | ustawia powiadomienia SMS, stwierdza zaginięcie, unieważnia urządzenie, zgłasza sprawę do Silver Care i IOD | *uzupełnia placówka:* telefon, e-mail; placówka utrzymuje co najmniej dwa konta Kierownika placówki |
| IOD placówki | inspektor ochrony danych | ocenia naruszenie, prowadzi rejestr naruszeń, zgłasza do UODO, jeśli trzeba | *uzupełnia placówka:* e-mail IOD |
| Dział techniczny placówki | IT albo konserwator | zmienia hasło sieci urządzeń | *uzupełnia placówka:* kontakt |
| Silver Care: wsparcie | zespół obsługi | przyjmuje zgłoszenie, wydaje urządzenie zastępcze | info@silvercare.space |
| Silver Care: bezpieczeństwo | osoba odpowiedzialna za bezpieczeństwo | przygotowuje kartę faktów, obserwuje próby użycia urządzenia, ocenia incydent bezpieczeństwa | info@silvercare.space (temat: „Bezpieczeństwo”) |

## 4. Skąd wiadomo, że urządzenia brakuje

- **SMS z Silver Care (`A6`).** Przychodzi 60 minut po końcu zmiany (czas ustawia Kierownik placówki) na numery przez niego wskazane: „do stacji nie wróciły urządzenia: …”. Jeśli SMS nie dotrze do któregoś odbiorcy, Kierownik placówki dostaje e-mail (`A9`).
- **Panel Silver Care** pokazuje ten sam alert Kierownikowi placówki (`A8`), także gdy nie ustawiono odbiorców SMS, oraz „W stacji: X z Y” i ostatnie zgłoszenie każdego urządzenia.
- **Zgłoszenie pracownika** („zgubiłam urządzenie”) ma zawsze pierwszeństwo. Nie czekaj na SMS.
- **Kontrola przy przekazaniu zmiany:** kierownik zmiany liczy urządzenia w stacji. Zalecane także wtedy, gdy SMS-y działają.

> SMS „żadne urządzenie nie zgłosiło się w stacji” zwykle oznacza awarię stacji, zasilania albo sieci, a nie zgubienie wszystkich urządzeń. Najpierw sprawdź stację i router.

## 5. Przebieg w skrócie

```mermaid
flowchart TD
    A["SMS albo zgłoszenie: urządzenie nie wróciło do stacji"] --> B["Kierownik zmiany: szukanie do końca zmiany"]
    B -->|znalezione| C["Odłożenie do stacji i notatka w przekazaniu zmiany"]
    A -.->|rozsądna pewność naruszenia, np. potwierdzone wyniesienie| W["W: start 72 h z art. 33 RODO, zapis godziny"]
    B -->|nie znalezione albo kradzież| D["Kierownik placówki stwierdza zaginięcie (S) i ustala faktyczną chwilę W, także wstecz"]
    D --> E["Unieważnienie urządzenia w panelu"]
    E --> F["Zgłoszenie do Silver Care i IOD placówki"]
    F --> H{"Ocena ryzyka od razu: placówka z IOD, poufność i dostępność (sekcja 8)"}
    F --> G["Silver Care: karta faktów v1 w ciągu 24 h zegarowych"]
    G -.->|uzupełnienie oceny i zgłoszenia, art. 33 ust. 4| H
    H -->|ryzyko| J["Zgłoszenie do UODO z dostępnymi informacjami, bez zbędnej zwłoki, w miarę możliwości do W + 72 h"]
    H -->|wysokie ryzyko dla osób| N["Zawiadomienie osób z wysokim ryzykiem: podopiecznych lub opiekunów prawnych, personelu, odwiedzających (art. 34) bez zbędnej zwłoki, równolegle do zgłoszenia do UODO, także przy utracie jedynej kopii notatek"]
    H -->|brak ryzyka| I["Wpis w rejestrze naruszeń z uzasadnieniem oceny"]
    J --> I
    N --> I
    I --> K["Hasło sieci, urządzenie zastępcze, wnioski"]
```

| Kiedy | Kto | Co |
|---|---|---|
| **T0:** SMS albo zgłoszenie | kierownik zmiany | rozpoczyna szukanie (6.1) |
| do końca bieżącej zmiany, najpóźniej 12 h od T0 | kierownik zmiany | szuka i przekazuje wynik Kierownikowi placówki. **Szukanie nie wstrzymuje 72 h z art. 33 ust. 1:** jeśli W nastąpiło wcześniej, termin biegnie od W |
| **W:** rozsądna pewność naruszenia | kierownik zmiany albo Kierownik placówki, kto pierwszy | zapisuje datę i godzinę; **od tej chwili biegnie 72 h z art. 33 ust. 1 RODO**. W może nastąpić przed S, np. przy potwierdzonym wyniesieniu albo kradzieży urządzenia z danymi albo po informacji od Silver Care (7.5). Chwilę W ustala się według faktów, także później i wstecz |
| **S:** stwierdzenie zaginięcia | Kierownik placówki | zapisuje datę i godzinę; od S liczą się terminy operacyjne poniżej. Jeśli W nie zapisano wcześniej, **ustala i zapisuje faktyczną chwilę W** (6.2). Brak wcześniejszego zapisu nie oznacza, że W = S |
| S + 1 h | Kierownik placówki | unieważnia urządzenie w panelu |
| S + 4 h | Kierownik placówki | zgłasza sprawę do Silver Care i IOD placówki |
| zgłoszenie + 4 h zegarowe | Silver Care | potwierdza przyjęcie zgłoszenia, także w nocy i w weekend (7.1) |
| wykrycie przez Silver Care + 4 h zegarowe | Silver Care | informuje placówkę, gdy to Silver Care pierwsze zauważy naruszenie (7.5, art. 33 ust. 2) |
| zgłoszenie + 24 h zegarowe | Silver Care | przekazuje kartę faktów v1, potem aktualizacje etapami (art. 33 ust. 4) |
| od razu po S (albo po W, jeśli wcześniej) | IOD placówki i placówka | rozpoczęcie oceny z informacjami dostępnymi w placówce, bez czekania na kartę faktów (6.4) |
| bez zbędnej zwłoki, w miarę możliwości do W + 72 h | IOD placówki i placówka | ocena ryzyka dla poufności i dostępności (sekcja 8); zgłoszenie do UODO, jeśli wynik oceny tego wymaga, a zgłoszenie po 72 h z uzasadnieniem opóźnienia (art. 33 ust. 1); wpis w rejestrze zawsze |
| bez zbędnej zwłoki po stwierdzeniu wysokiego ryzyka | placówka | zawiadomienie osób, dla których stwierdzono wysokie ryzyko: podopiecznych albo ich opiekunów prawnych, personelu, odwiedzających (art. 34), równolegle do zgłoszenia do UODO i bez czekania na nie (6.4) |
| S + 7 dni | placówka i Silver Care | zamknięcie: hasło sieci, urządzenie zastępcze, wnioski |

Terminy są rekomendacją do wpisania w umowie powierzenia z placówką, w załączniku o incydentach. Terminy Silver Care liczą się w godzinach zegarowych: zdarzenie w piątek wieczorem nie czeka do poniedziałku.

**T0, W i S to trzy różne chwile.** T0 uruchamia szukanie, S zamyka je formalnie, a 72 h z art. 33 ust. 1 biegnie od W. Do 12 godzin szukania to ustalanie faktów, które może poprzedzać W, ale nie przesuwa W, gdy pewność naruszenia była wcześniej (sekcja 8).

**Przy kradzieży albo podejrzeniu celowego zabrania urządzenia:** unieważnij je od razu, bez czekania na koniec szukania.

## 6. Kroki placówki

### 6.1 Szukanie (kierownik zmiany)

Sprawdź po kolei:
- **Stacja.** Czy urządzenie nie leży obok stacji albo nie ładuje się przez luźny kabel. Na ekranie urządzenia powinien być napis „W stacji”.
- **Fartuchy i ubrania robocze.** Urządzenie przypina się do fartucha, więc sprawdź kieszenie i kosze na pranie, a **przed praniem także pralnię**.
- Pokoje podopiecznych odwiedzane na zmianie, pokój socjalny, szafki personelu.
- **Osoby z mijającej zmiany**, telefonicznie, jeśli już wyszły.
- Ewidencja wydania w panelu, jeśli placówka ją prowadzi.

**Urządzenie znalezione:**
- Odłóż je do stacji. Po kilku minutach panel pokaże je jako „w stacji”, a notatki zostaną wysłane.
- Zapisz krótko w przekazaniu zmiany w Silver Care: które urządzenie, kiedy i gdzie się znalazło.

**Urządzenie nieznalezione:** przekaż Kierownikowi placówki:
- etykietę urządzenia (np. „Stick 02”);
- kiedy i gdzie widziano je ostatnio;
- kto mógł je mieć;
- czy w grę wchodzi kradzież.

### 6.2 Stwierdzenie zaginięcia i unieważnienie (Kierownik placówki)

1. Kierownik placówki stwierdza zaginięcie (S), gdy szukanie nie przyniosło wyniku, a przy kradzieży od razu. **Zapisz datę i godzinę S** — od niej liczą się terminy operacyjne z tabeli w sekcji 5.
2. **Ustal i zapisz osobno chwilę W**, gdy placówka uzyskała rozsądną pewność naruszenia. To od W biegnie 72 godziny z art. 33 RODO. Jeśli wcześniej było wiadomo, że urządzenie z danymi opuściło placówkę albo zostało skradzione, W jest wcześniejsze niż S i liczy się od tamtej chwili.
   - **Ustal W także wtedy, gdy robisz to później**, np. z relacji personelu, informacji od Silver Care (7.5) albo z ewidencji. Zapisz trzy rzeczy: godzinę W, na jakiej podstawie ją ustalono i kiedy ją ustalono.
   - Brak wcześniejszego zapisu nie przesądza, że W = S. W = S tylko wtedy, gdy pewność naruszenia rzeczywiście pojawiła się dopiero przy stwierdzeniu zaginięcia.
3. W panelu Silver Care: **Urządzenia → wybrane urządzenie (etykieta, np. „Stick 02”) → Unieważnij.** Unieważnienie działa od razu, a historia urządzenia zostaje.
4. Unieważnienie nie kasuje notatek na urządzeniu. Zostają zaszyfrowane, a jeśli urządzenie się znajdzie, można je odzyskać (sekcja 9).

Jeśli Kierownik placówki nie ma dostępu do panelu, urządzenie unieważnia drugi Kierownik placówki. Jeśli żaden nie ma dostępu, placówka prosi Silver Care o unieważnienie w jej imieniu: pisemnie, e-mailem na info@silvercare.space. Silver Care unieważnia urządzenie bez zbędnej zwłoki i potwierdza to e-mailem (uprawnienie wymaga zmiany opisanej w zależnościach wdrożeniowych).

### 6.3 Zgłoszenie do Silver Care i IOD placówki

Wyślij zgłoszenie według wzoru 12.2. **Nie wpisuj treści notatek ani danych podopiecznych.** Nie są potrzebne i nie powinny krążyć w e-mailach.

### 6.4 Ocena naruszenia (IOD placówki)

- **IOD zaczyna ocenę od razu**, z informacjami dostępnymi w placówce: które urządzenie, kiedy ostatnio stało w stacji, okoliczności zgubienia, czy urządzenie było zabezpieczone. Karta faktów od Silver Care (wzór 12.3, do 24 h) uzupełnia ocenę, ale ocena na nią nie czeka.
- **Jeśli zgłoszenie do UODO jest wymagane, placówka składa je z dostępnymi informacjami** w terminie z art. 33 ust. 1, a brakujące informacje uzupełnia później, etapami (art. 33 ust. 4 RODO).
- **Zawiadomienie osób (art. 34) nie czeka na zgłoszenie do UODO.** Zawiadomienie obejmuje każdą osobę, której dane dotyczą i dla której ocena wykazała wysokie ryzyko: podopiecznych (albo ich opiekunów prawnych), personel, którego głos jest na nagraniach, i odwiedzających, jeśli dało się ich rozpoznać. Placówka zawiadamia ich bez zbędnej zwłoki od tej chwili, równolegle do zgłoszenia do UODO. Opóźnienie zgłoszenia nie opóźnia zawiadomienia osób.
- **Przy decyzji o zawiadomieniu osób (art. 34) IOD ocenia też dostępność.** Szyfrowanie zwalnia z zawiadomienia tylko co do poufności (art. 34 ust. 3 lit. a). Utrata jedynej kopii niewysłanych notatek może oznaczać wysokie ryzyko dla podopiecznych i wymagać zawiadomienia ich albo ich opiekunów prawnych. Dla personelu i odwiedzających IOD ocenia ryzyko osobno.
- Wskazówki są w sekcji 8. **Każde zdarzenie trafia do rejestru naruszeń placówki** (art. 33 ust. 5 RODO), także wtedy, gdy zgłoszenie do UODO nie jest potrzebne.

### 6.5 Zmiana hasła sieci urządzeń (dział techniczny)

Hasło sieci Wi-Fi urządzeń jest zapisane na każdym urządzeniu w postaci zaszyfrowanej. Zmiana hasła po zgubieniu to środek ostrożności, zalecany w ciągu 7 dni:
1. Ustal termin z Silver Care na koniec zmiany. **Przed zmianą wszystkie pozostałe urządzenia muszą wysłać notatki** (panel: 0 czekających).
2. Zmień hasło w routerze stacji.
3. Silver Care albo przeszkolona osoba wgrywa nowe hasło do pozostałych urządzeń przez USB. W obecnym firmware zmiana sieci wymaga resetu urządzenia i ponownej konfiguracji, a reset kasuje niewysłane notatki. Dlatego krok 1 jest konieczny, dopóki firmware nie dostanie zmiany sieci bez resetu.

### 6.6 Informacja dla personelu

Krótki komunikat według wzoru 12.5. Bez szukania winnych. Celem jest przypomnienie zasad, nie ocena osoby.

### 6.7 Do czasu urządzenia zastępczego

Personel nagrywa notatki w aplikacji Silver Care na telefonie służbowym, z wyborem podopiecznego przed nagraniem.

## 7. Kroki Silver Care

1. **Przyjęcie zgłoszenia.** Silver Care potwierdza je bez zbędnej zwłoki, najpóźniej w ciągu 4 godzin zegarowych, także w nocy i w weekend, i nadaje numer. Sprawdza, czy urządzenie jest unieważnione; jeśli nie, od razu przypomina o tym placówce.
2. **Karta faktów v1 w ciągu 24 godzin zegarowych** (wzór 12.3), a później aktualizacje etapami, gdy pojawiają się nowe fakty (art. 33 ust. 4). Dane pochodzą z rejestru urządzeń, protokołu partii i `audit_logs`. Silver Care nie zna treści niewysłanych notatek. Nie zna ich nikt poza autorem.
3. **Obserwacja przez 90 dni.** Każda próba połączenia unieważnionym urządzeniem trafia do Kierownika placówki (`A7`: powiadomienie w aplikacji i e-mail). Silver Care informuje też placówkę bezpośrednio.
4. **Ocena incydentu bezpieczeństwa.** Zgubienie samo w sobie nie jest podatnością. Sygnały ataku ukierunkowanego to: kilka urządzeń naraz, próby użycia tokenu, ślady otwierania obudowy, zgłoszenie od osoby trzeciej. Wtedy Silver Care analizuje zdarzenie. Jeśli wykryje aktywnie wykorzystywaną podatność albo poważny incydent, zgłasza go przez platformę ENISA w ciągu 24 h (CRA art. 14, jeśli Silver Care jest producentem urządzenia).
5. **Obowiązek podmiotu przetwarzającego.** Jeśli Silver Care pierwsze zauważy naruszenie, np. próbę połączenia unieważnionym urządzeniem albo urządzenie, które długo nie wraca, informuje placówkę bez zbędnej zwłoki, najpóźniej w ciągu 4 godzin zegarowych od wykrycia (art. 33 ust. 2 RODO). Wstępna informacja nie czeka na kartę faktów.
6. **Wewnętrzny rejestr incydentów Silver Care.** Wpis obejmuje datę, placówkę, urządzenie, tryb zabezpieczeń, przebieg i wnioski. Bez treści notatek i bez danych podopiecznych.
7. **Urządzenie zastępcze.** Rejestracja, konfiguracja przez USB, wpis w protokole partii i dostawa w ciągu 3 dni roboczych od zgłoszenia.
8. **Wnioski.** Raz na kwartał Silver Care przegląda zdarzenia ze wszystkich placówek: ile ich było, jakie miały przyczyny (pralnia, wyniesienie, kradzież) i co poprawić (klips, smycz, uchwyt).

## 8. Ocena naruszenia: wskazówki dla IOD placówki

Zgubienie urządzenia z danymi to naruszenie ochrony danych, bo RODO obejmuje także utratę danych (art. 4 pkt 12), nawet zaszyfrowanych. Od okoliczności zależą tylko ryzyko i obowiązki.

| Sytuacja | Poufność | Dostępność | Wskazówka |
|---|---|---|---|
| **Urządzenie zabezpieczone** (protokół partii: tryb produkcyjny), zgubione w placówce albo poza nią, bez sygnałów ataku | Dane nieczytelne bez klucza z chipu. Naruszenie poufności raczej nie powoduje ryzyka. | Niewysłane notatki przepadają, a urządzenie mogło mieć ich jedyną kopię. | **Ocena ryzyka przez placówkę z IOD, osobno dla dostępności:** co zawierały niewysłane notatki i czy ich brak może zaszkodzić podopiecznym (np. nieprzekazana informacja o opiece). Brak ryzyka → wpis w rejestrze z uzasadnieniem. Ryzyko → zgłoszenie do UODO (art. 33 ust. 1). Co do poufności zawiadomienie osób zwykle niepotrzebne (art. 34 ust. 3 lit. a). **Co do dostępności art. 34 oceniany osobno:** gdy brak notatek może oznaczać wysokie ryzyko dla podopiecznych, zawiadomienie ich albo opiekunów prawnych jest potrzebne mimo szyfrowania (EDPB 9/2022, pkt 76–83). Personel i odwiedzających ocenia się tak samo, osobno dla każdej grupy. Personel odtwarza ważne informacje z pamięci w aplikacji. |
| Urządzenie zabezpieczone, ale **kradzież ukierunkowana albo sygnały ataku** | Ryzyko niskie, wymaga oceny indywidualnej | jak wyżej | Ocena wspólnie z Silver Care. Rozważ zgłoszenie do UODO. |
| **Urządzenie niezabezpieczone** (tryb testowy, przed zabezpieczeniem albo brak wpisu w protokole partii) | Dane czytelne dla osoby z wiedzą techniczną | jak wyżej | Zgłoszenie do UODO w ciągu 72 h. Ocena wysokiego ryzyka i zawiadomienia (art. 34) dla każdej grupy osób: podopiecznych albo ich opiekunów prawnych (dane o zdrowiu osób szczególnie wrażliwych), personelu, którego głos jest na nagraniach, i odwiedzających. |
| **Urządzenie zniszczone** bez dostępu osób trzecich (pralnia, upadek) | Brak naruszenia poufności | Niewysłane notatki przepadają. | Ocena ryzyka dla dostępności z IOD, jak w pierwszym wierszu. Wpis w rejestrze naruszeń (naruszenie dostępności), a zgłoszenie do UODO, jeśli ocena wykaże ryzyko. |
| Urządzenie **odnalezione w ciągu zmiany** na terenie placówki, w miejscu bez dostępu osób postronnych | Zwykle brak naruszenia | Brak utraty | Notatka w dzienniku incydentów. IOD ocenia, czy doszło do naruszenia. |

Uwagi:
- 72 godziny liczy się od chwili W, gdy placówka ma rozsądną pewność, że doszło do naruszenia (art. 33 ust. 1 RODO, wytyczne EDPB 9/2022, pkt 30–35). W nie musi czekać na formalne stwierdzenie zaginięcia (S): potwierdzone wyniesienie albo kradzież urządzenia z danymi, a także informacja od Silver Care jako podmiotu przetwarzającego, dają tę pewność wcześniej. Dlatego zapisujemy obie godziny, W i S. Zgłoszenie następuje bez zbędnej zwłoki, w miarę możliwości do W + 72 h; zgłoszenie późniejsze wymaga uzasadnienia opóźnienia.
- **Ocena nie czeka na kartę faktów.** Placówka zaczyna ją od razu, a wymagane zgłoszenie do UODO składa z dostępnymi informacjami i uzupełnia później (art. 33 ust. 4).
- **Zabezpieczenie urządzenia nie zwalnia z oceny ryzyka.** Szyfrowanie chroni poufność, ale nie dostępność: utrata jedynej kopii danych też może wymagać zgłoszenia (wytyczne EDPB 9/2022, pkt 79). Każda sytuacja z tabeli kończy się więc oceną placówki z IOD i wpisem w rejestrze z jej uzasadnieniem.
- Krótki czas na szukanie (sekcja 6.1) to ustalanie faktów, które według wytycznych EDPB może poprzedzać W. Nie przedłuża jednak terminu, gdy pewność naruszenia jest już wcześniej.
- Karta faktów podaje, ile notatek czekało na wysłanie przy ostatnim zgłoszeniu urządzenia w stacji. Liczba notatek nagranych później nie jest znana, zwykle to jedna zmiana. Pozwala to oszacować, ilu podopiecznych mogło dotyczyć zdarzenie.

## 9. Urządzenie odnalezione po unieważnieniu

1. **Obejrzyj obudowę.** Jeśli widać ślady otwierania albo uszkodzenia, nie używaj urządzenia i przekaż je Silver Care. Urządzenie zostaje wycofane, a o losie notatek decyduje placówka z IOD.
2. Gdy obudowa jest nienaruszona:
   - Kierownik placówki wybiera w panelu „Urządzenie odnalezione” i otrzymuje nowy token;
   - Silver Care albo przeszkolona osoba wgrywa token przez USB;
   - po odłożeniu do stacji notatki trafiają do kolejki „Do przypisania”, a gdy urządzenie było rozładowane, z oznaczeniem „czas niepewny”.
3. IOD uzupełnia wpis w rejestrze naruszeń: urządzenie odzyskane, data. Jeśli placówka zgłosiła sprawę do UODO, składa zgłoszenie uzupełniające (art. 33 ust. 4).

Odłożenie unieważnionego urządzenia do stacji jest bezpieczne. Urządzenie nie wyśle notatek, a Kierownik placówki dostanie powiadomienie, że się zgłosiło.

## 10. Sytuacje szczególne

| Sytuacja | Postępowanie |
|---|---|
| Kradzież | Unieważnij od razu. Rozważ zgłoszenie kradzieży mienia na policję. W zgłoszeniu nie podawaj treści notatek ani danych podopiecznych. |
| Pracownik wyniósł urządzenie do domu | Poproś o zwrot najpóźniej na najbliższej zmianie. Zwrot w ciągu 24 h przy nienaruszonej obudowie traktuj jak odnalezienie, a IOD ocenia zdarzenie. Bez zwrotu postępuj jak przy zgubieniu. |
| Urządzenie zabrał podopieczny | Odbierz je spokojnie i z poszanowaniem godności podopiecznego, bez wymuszania. Jeśli się nie da, postępuj jak przy zgubieniu i zaplanuj odbiór. |
| Urządzenie zniszczone (pralnia, upadek) | Przekaż je Silver Care do utylizacji. Dane są zaszyfrowane, a utylizacja odbywa się z protokołem. Ocena ryzyka dla dostępności z IOD i wpis w rejestrze naruszeń (sekcja 8). |
| Żadne urządzenie nie wróciło | Sprawdź stację, zasilanie i router. Zgłoś awarię do Silver Care. Nie unieważniaj urządzeń, zanim ich nie policzysz. |
| Unieważnione urządzenie zgłosiło się w stacji | Ktoś je odłożył. Sprawdź stację, zwykle to odnalezienie. Dalej według sekcji 9. |
| Urządzenie niezabezpieczone z prawdziwymi danymi | Nie powinno się zdarzyć (warunek z sekcji 2). Jeśli jednak się zdarzy, postępuj według trzeciego wiersza tabeli w sekcji 8 i zgłoś to Silver Care jako błąd procesu. |

## 11. Zapobieganie

- Kierownik zmiany liczy urządzenia przy przekazaniu zmiany.
- Urządzenie noszone na klipsie albo smyczy, zdejmowane przed oddaniem fartucha do prania.
- Zakaz wynoszenia urządzeń z placówki, wpisany do regulaminu.
- Urządzenia zapasowe oznaczone w panelu jako „w rezerwie”.
- SMS-y na telefon dyżurny zmiany i telefon Kierownika placówki, najlepiej służbowe. Lista numerów aktualizowana przy zmianach kadrowych, a SMS testowy wysyłany raz na kwartał.
- Placówka ma osobną sieć Wi-Fi dla urządzeń, żeby zmiana hasła po zgubieniu była prosta.

## 12. Wzory

### 12.1 SMS z Silver Care

- `Silver Care: po zmianie dziennej (koniec 19:00) do stacji nie wróciły urządzenia: Stick 02. Sprawdź stan w panelu Silver Care.`
- `Silver Care: po zmianie dziennej żadne urządzenie nie zgłosiło się w stacji. Możliwa awaria stacji lub sieci. Sprawdź stację.`

SMS z Silver Care nigdy nie zawiera linku ani danych podopiecznych. SMS z linkiem podpisany jako Silver Care to próba oszustwa: zgłoś go Silver Care i usuń.

### 12.2 Zgłoszenie placówki do Silver Care (kopia do IOD placówki)

```
Temat: Zaginione urządzenie nagrywające – [nazwa placówki] – [etykieta urządzenia]

Placówka: [nazwa]
Urządzenie: [etykieta, np. Stick 02]
Rozsądna pewność naruszenia (W, start 72 h): [data, godzina]
Stwierdzenie zaginięcia (S): [data, godzina]
Ostatnio widziane: [data, godzina, miejsce]
Okoliczności: zgubione / kradzież / zniszczone / wyniesione / inne: [opis bez danych podopiecznych]
Unieważnione w panelu: tak, [godzina] / nie (prośba o unieważnienie)
Osoba kontaktowa: [imię i nazwisko, telefon]
```

### 12.3 Karta faktów (Silver Care do placówki)

| Pole | Wartość |
|---|---|
| Numer zgłoszenia | [SC-INC-…] |
| Urządzenie | etykieta, numer z obudowy |
| Wersja firmware'u | [wersja] |
| Tryb zabezpieczeń | produkcyjny (szyfrowanie XTS-AES-256, Secure Boot V2) / testowy / brak; ID protokołu partii, data i osoba |
| Interfejsy odczytu i debugowania | potwierdzenie z protokołu partii: JTAG wyłączony, odczyt pamięci przez USB zablokowany (tryb Secure Download) |
| Unieważnienie | data i godzina, kto |
| Ostatnie zgłoszenie w stacji | data i godzina |
| Ostatni udany zrzut nagrań | data i godzina (`last_successful_upload_at`), liczba przyjętych nagrań |
| Okno danych zagrożonych | od ostatniego udanego zrzutu do wykrycia braku urządzenia: [od, do]. Notatki z tego okna mogą być na urządzeniu |
| Kategorie danych | notatki głosowe personelu, które mogą zawierać dane o zdrowiu podopiecznych (art. 9); głos personelu; możliwy głos osób trzecich w tle (podopieczni, odwiedzający) |
| Notatki czekające na wysłanie przy ostatnim zgłoszeniu | [liczba] (notatki nagrane później: nieznane) |
| Próby połączenia po unieważnieniu | brak / [daty] |
| Ocena techniczna: poufność | czy dane są czytelne bez klucza z chipu; sygnały ataku. Znane ataki fizyczne na układy ESP32 (biuletyny bezpieczeństwa Espressif o wstrzykiwaniu błędów: EMFI, voltage fault injection) wymagają specjalistycznego sprzętu laboratoryjnego i fizycznego dostępu do układu. Karta podaje, czy biuletyn dotyczy ESP32-S3 i wersji w urządzeniu. Nie twierdzimy, że szyfrowania nie da się złamać |
| Ocena techniczna: dostępność | czy niewysłane notatki miały kopię gdzie indziej (zwykle nie); szacunek liczby notatek z okna danych zagrożonych |
| Rekomendacja Silver Care | [ocena techniczna dla poufności; dla dostępności: ile notatek czekało na wysłanie] — ocenę ryzyka i decyzję o zgłoszeniu do UODO podejmuje placówka z IOD |

### 12.4 Wpis do rejestru naruszeń placówki

| Pole | Do wpisania |
|---|---|
| Data uzyskania rozsądnej pewności naruszenia (W) | [data, godzina] — od niej 72 h z art. 33 ust. 1; podstawa ustalenia; [data ustalenia, jeśli W ustalono po fakcie] |
| Data stwierdzenia zaginięcia (S) | [data, godzina] |
| Data zgłoszenia do UODO i uzasadnienie opóźnienia | [data, godzina; uzasadnienie, jeśli po W + 72 h] / nie dotyczy |
| Opis | zaginięcie / kradzież / zniszczenie urządzenia nagrywającego [etykieta] |
| Kategorie danych | notatki głosowe personelu, które mogą zawierać dane o zdrowiu podopiecznych (art. 9); głos personelu; możliwy głos osób trzecich w tle (podopieczni, odwiedzający) |
| Przybliżona liczba osób | podopieczni objęci notatkami zmiany [szacunek z karty faktów]; personel nagrywający na urządzeniu [liczba]; odwiedzający [jeśli dało się ustalić] |
| Zabezpieczenia | szyfrowanie AES-256 z kluczem w chipie, Secure Boot, unieważnienie [godzina] |
| Ocena ryzyka | [według sekcji 8: osobno poufność i dostępność, z uzasadnieniem] |
| Decyzja o zgłoszeniu do UODO i zawiadomieniu osób | [tak / nie, z uzasadnieniem] |
| Działania naprawcze | zmiana hasła sieci, urządzenie zastępcze, [inne] |

### 12.5 Komunikat dla personelu

> Na zmianie [dziennej, data] zaginęło urządzenie nagrywające [Stick 02]. Zostało zablokowane, a dane na nim są zaszyfrowane. Jeśli je znajdziesz, odłóż je do stacji albo oddaj kierownikowi zmiany. Przypominamy: urządzenie odkładamy do stacji po każdej zmianie, zdejmujemy je przed oddaniem fartucha do prania i nie wynosimy go z placówki. Dziękujemy.

## 13. Podstawy prawne i powiązania

- RODO: art. 4 pkt 12, art. 28, 32, 33 (ust. 1, 2, 4 i 5), art. 34 (ust. 3 lit. a).
- Wytyczne EDPB 9/2022 w sprawie zgłaszania naruszeń ochrony danych osobowych oraz 01/2021 z przykładami naruszeń.
- Cyber Resilience Act (2024/2847), art. 14: zgłaszanie aktywnie wykorzystywanych podatności i poważnych incydentów, jeśli Silver Care jest producentem urządzenia.
- Umowa powierzenia z placówką, załącznik o incydentach (numer umowy w kopii placówki).
- Wymagania: ALERT-01–12, OPS-01–02 w [VOICE_DEVICES_STATION_REQUIREMENTS.md](../architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md).

## Historia zmian

| Wersja | Data | Zmiana |
|---|---|---|
| 1.0 | 2026-11-26 | Pierwsza wersja (propozycja) |
| 1.1 | 2026-11-27 | Po review #347: rozdzielenie W (rozsądna pewność naruszenia, start 72 h z art. 33 ust. 1) od S (formalne stwierdzenie zaginięcia, terminy operacyjne) w diagramie, tabeli, 6.2, sekcji 8 i wzorach 12.2 i 12.4 |
| 1.2 | 2026-12-01 | Po review #347 i analizie prawnej #348 (#360, P4): zawiadomienie osób (art. 34) równolegle do zgłoszenia do UODO; terminy Silver Care w godzinach zegarowych (4 h przyjęcie i informacja, 24 h karta faktów v1, aktualizacje etapami); szukanie nie wstrzymuje 72 h; karta faktów z oknem danych zagrożonych, poufnością i dostępnością osobno, ID protokołu partii, interfejsami debugowania i formułą o atakach fizycznych; głos osób trzecich w kategoriach danych |
| 1.3 | 2026-12-03 | Review #347: zawiadomienie z art. 34 obejmuje wszystkie osoby z wysokim ryzykiem (podopieczni lub opiekunowie prawni, personel, odwiedzający) w diagramie, tabeli terminów, 6.4, sekcji 8 i we wpisie do rejestru |
| 1.4 | 2026-12-07 | #402: kontakty Silver Care (info@silvercare.space), pola placówki jako *uzupełnia placówka* (wypełniona kopia poza publicznym repozytorium), powiązanie z alertami `A6`–`A9`, zależności wdrożeniowe (D6, #326, uprawnienie Silver Care do unieważnienia), unieważnienie przez drugiego Kierownika placówki albo Silver Care, urządzenie zastępcze w 3 dni robocze, zwrot wyniesionego urządzenia w 24 h |
