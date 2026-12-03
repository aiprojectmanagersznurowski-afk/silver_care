# Podatności i incydenty bezpieczeństwa produktu: zgłoszenia z CRA

**Wersja:** 1.2 · **Data:** 2026-12-03 · **Status:** 📝 PROPOZYCJA (do review; zakres CRA do potwierdzenia z kancelarią w #362)

**Powiązane:**
- analiza prawna: #348 (komentarz Darka, pkt 4), zatwierdzenie: #362, to zadanie: #363;
- wymaganie OPS-05 w [VOICE_DEVICES_STATION_REQUIREMENTS.md](../architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md) (PR #347);
- ścieżka RODO: [ZGUBIENIE_URZADZENIA.md](ZGUBIENIE_URZADZENIA.md), sekcje 7 i 12.3 (PR #347);
- `silver-care-devices`: `docs/SECURITY.md` (zabezpieczenia, wydania), SBOM każdego wydania (devices#23).

> Procedura opisuje obowiązki Silver Care jako producenta z art. 14 rozporządzenia (UE) 2024/2847 (CRA). Nie zastępuje obowiązków placówki z RODO. Gdy zdarzenie dotyczy danych osobowych, równolegle biegnie ścieżka z art. 33 RODO: decyduje placówka, Silver Care dostarcza fakty. Dokument nie jest poradą prawną.

## 1. Zakres

- **Produkt:** urządzenie M5Stack StickS3 z firmware'em Silver Care oraz część serwera, bez której urządzenie nie działa: przyjęcie urządzenia (`CHECKIN`), przyjęcie nagrań i dystrybucja aktualizacji OTA. To rozwiązanie zdalnego przetwarzania danych z art. 3 pkt 2 CRA.
- **Od kiedy:** od 11.09.2026 (art. 71 ust. 2), także dla urządzeń udostępnionych przed 11.12.2027 (art. 69 ust. 3). Zdarzeń znanych przed 11.09.2026 nie zgłasza się wstecz.
- **Reszta aplikacji Silver Care** (panel personelu, raporty dla bliskich) według #348 nie jest objęta CRA. Zdarzenia w niej obsługuje się tymi samymi krokami 1–3 z sekcji 5, bo mogą być naruszeniem ochrony danych.

## 2. Co zgłaszamy, a czego nie

| Zgłaszamy przez platformę ENISA | Nie zgłaszamy do CSIRT (ale obsługujemy) |
|---|---|
| **Aktywnie wykorzystywana podatność** (art. 3 pkt 42): są wiarygodne dowody, że ktoś wykorzystał ją w złym zamiarze bez zgody właściciela systemu | Podatność znaleziona przez nas albo zgłoszona przez badacza, bez dowodu wykorzystania: naprawiamy i ujawniamy według sekcji 6 (zgłoszenie dobrowolne z art. 15 jest możliwe) |
| **Poważny incydent** (art. 14 ust. 5): wpływa albo może wpłynąć na zdolność produktu do ochrony dostępności, autentyczności, integralności lub poufności wrażliwych albo ważnych danych lub funkcji, albo doprowadził lub może doprowadzić do wprowadzenia lub uruchomienia złośliwego kodu na urządzeniu albo w sieci placówki. Wystarczy taka możliwość, bez potwierdzenia, że kod został uruchomiony. Udział atakującego nie jest warunkiem | Zgubienie albo kradzież pojedynczego urządzenia, które po ocenie według ust. 5 nie zagraża ochronie danych ani funkcji: procedura `ZGUBIENIE_URZADZENIA.md` |
| | Awaria, błąd albo przerwa w działaniu, które po ocenie według ust. 5 nie wpływają na ochronę dostępności, autentyczności, integralności ani poufności ważnych danych lub funkcji |

**Awarii i zaginięć nie wyłączamy z góry.** Każde takie zdarzenie oceniamy według kryteriów art. 14 ust. 5, zanim zdecydujemy, że nie zgłaszamy. Ocenę i jej uzasadnienie zapisujemy w rejestrze. Przykład: błąd w wydaniu, który na wszystkich urządzeniach blokuje wysyłkę nagrań, może być poważnym incydentem bez żadnego atakującego.

**Przykłady zdarzeń zgłaszanych w naszym produkcie:**
- wyciek albo użycie klucza podpisu firmware'u (Secure Boot) poza procesem wydania;
- obraz OTA, którego nie wydaliśmy, w kanale dystrybucji albo na urządzeniu;
- użycie tokenów urządzeń z nieznanych miejsc, przejęcie punktu przyjmowania nagrań;
- publiczny exploit na składnik z SBOM wydania (np. ESP-IDF, mbedTLS, lwIP) użyty przeciwko naszym urządzeniom.

## 3. Zegar

**T0 to chwila, w której Silver Care dowiaduje się o zdarzeniu**, czyli ma rozsądną pewność, że podatność jest wykorzystywana albo że incydent jest poważny. Sygnał (alert, mail) może już dawać podstawę do ustalenia T0. Wstępną ocenę sygnału kończymy najpóźniej w ciągu 4 h od jego przyjęcia. Jeśli informacji brakuje, kontynuujemy ocenę i zapisujemy faktyczne T0 z godziną, gdy tylko uzyskamy rozsądną pewność. Terminy liczy się w godzinach zegarowych, także w nocy, w weekend i w święta.

| Etap | Aktywnie wykorzystywana podatność (art. 14 ust. 2) | Poważny incydent (art. 14 ust. 4) |
|---|---|---|
| Kiedy wysłać | **bez zbędnej zwłoki**, gdy tylko mamy informacje potrzebne do danego etapu; 24 h i 72 h to granice, a nie czas do wykorzystania | jak obok |
| Wczesne ostrzeżenie | ≤ 24 h od T0: co wiemy, w których państwach są nasze urządzenia | ≤ 24 h od T0: jak wyżej oraz czy podejrzewamy działanie bezprawne lub złośliwe |
| Zgłoszenie | ≤ 72 h od T0: produkt, charakter podatności i jej wykorzystania, co zrobiliśmy, co może zrobić placówka, jak wrażliwe są przekazane informacje | ≤ 72 h od T0: charakter incydentu, wstępna ocena, co zrobiliśmy, co może zrobić placówka, jak wrażliwe są informacje |
| Raport końcowy | ≤ 14 dni od udostępnienia poprawki albo środka zaradczego: opis i waga, informacje o sprawcy, jeśli są, szczegóły aktualizacji | ≤ 1 miesiąc od zgłoszenia 72 h: opis i waga, rodzaj zagrożenia albo przyczyna, środki wdrożone i w toku |

- **Gdzie:** [portal.cra-srp.enisa.europa.eu](https://portal.cra-srp.enisa.europa.eu), jednocześnie do CSIRT koordynatora i ENISA. Polska jest państwem głównej działalności, więc koordynatorem jest CSIRT NASK (CERT Polska). Portal działa po angielsku, zgłoszenia wpisuje się ręcznie.
- CSIRT może poprosić o raport pośredni (art. 14 ust. 6). Odpowiadamy w terminie, który wskaże.
- **Eskalacja wewnętrzna:** jeśli po 20 h od przyjęcia pierwszego sygnału nadal brakuje informacji do rozstrzygnięcia kwalifikacji, koordynator od razu przekazuje sprawę osobie zgłaszającej. Zespół rozważa zgłoszenie dobrowolne z art. 15 i kontynuuje ocenę. Jeśli w dowolnej chwili uzyska rozsądną pewność co do zdarzenia, zapisuje faktyczne T0 i uruchamia zgłoszenia z art. 14 bez zbędnej zwłoki. Wewnętrzna eskalacja nie przesuwa T0 i nie wydłuża terminów ustawowych.

## 4. Role

| Rola | Kto | Zadania |
|---|---|---|
| Koordynator zdarzenia | osoba, która przyjęła sygnał, do czasu przekazania | ocena sygnału, ustalenie T0, prowadzenie rejestru, pilnowanie terminów |
| Zgłaszający w platformie ENISA | [osoba z kontem SRP] i [zastępca z kontem SRP] | wczesne ostrzeżenie, zgłoszenie, raport końcowy |
| Kontakt z placówkami | [osoba] | informacja dla Kierownika placówki i IOD placówki, karta faktów, jeśli dotyczy danych osobowych |
| Dyżur bezpieczeństwa | **[DO DECYZJI w #363]** | odbiór sygnałów poza godzinami pracy |

Decyzję o zgłoszeniu podejmują wspólnie Michał i Darek. Jeśli drugiej osoby nie da się złapać przez 4 h, decyduje jedna. **Bez dyżuru poza godzinami pracy termin 24 h jest nie do dotrzymania** dla zdarzenia wykrytego w piątek wieczorem.

## 5. Kroki

1. **Przyjęcie sygnału.** Źródła: adres do zgłoszeń bezpieczeństwa (sekcja 6), zgłoszenie placówki, alerty z serwera (odrzucone podpisy OTA, nietypowe `CHECKIN`, błędy tokenów), biuletyny Espressif, M5Stack i opiekunów składników z SBOM, komunikaty CERT Polska. Zakładamy wpis w rejestrze (sekcja 7).
2. **Wstępna ocena (≤ 4 h od przyjęcia sygnału).** Odpowiadamy na cztery pytania:
   - Czy to aktywnie wykorzystywana podatność albo poważny incydent (sekcja 2)? Jeśli tak, ustalamy T0.
   - Czy dotyczy danych osobowych? Jeśli tak, informujemy placówkę bez zbędnej zwłoki (art. 33 ust. 2 RODO) i stosujemy terminy i kartę faktów z `ZGUBIENIE_URZADZENIA.md` (sekcje 7 i 12.3).
   - Których wydań dotyczy? Wydania i ich składniki wskazuje SBOM.
   - Czy podatność jest w cudzym składniku? Jeśli tak, zgłaszamy ją jego opiekunowi (art. 13 ust. 6), np. Espressif PSIRT.
3. **Ograniczenie skutków.** Według potrzeby:
   - unieważnienie tokenów urządzeń;
   - wstrzymanie pierścienia OTA;
   - wymiana sekretów serwera;
   - zablokowanie punktu przyjmowania nagrań.

   Wszystko zapisujemy w rejestrze z godziną.
4. **Zgłoszenia ENISA** według tabeli z sekcji 3.
5. **Informacja dla placówek** (art. 14 ust. 8), równolegle do kroku 4, a nie po nim:
   - Dostają ją placówki, których urządzeń dotyczy zdarzenie. Gdy to zasadne, dostają ją wszystkie placówki.
   - **Wstępny komunikat** wysyłamy, gdy tylko rozpoznamy zdarzenie. Nie czekamy na zgłoszenie 72 h, zwłaszcza gdy placówka może od razu coś zrobić, np. odłożyć urządzenia do stacji albo zmienić hasło sieci urządzeń (wzór 9.2).
   - **Aktualizacje** wysyłamy, gdy pojawią się nowe ustalenia albo poprawka.
   - Wersja czytelna maszynowo: poradnik w formacie CSAF 2.0 (do przygotowania, sekcja 8).
6. **Poprawka.** Podpisane wydanie OTA z SBOM i notą zmian, bezpłatnie i bez zbędnej zwłoki (zał. I cz. II pkt 7–8). Datę udostępnienia zapisujemy, bo od niej biegnie 14 dni na raport końcowy dla podatności.
7. **Zamknięcie.** Raport końcowy w platformie ENISA, publikacja poradnika (sekcja 6), przegląd po zdarzeniu i zmiany w tej procedurze.

## 6. Zgłoszenia od badaczy i ujawnianie (CVD, zał. I cz. II pkt 4–6)

- **Kanał:**
  - [adres do zgłoszeń bezpieczeństwa], opublikowany w `security.txt` (`/.well-known/security.txt`) na stronie Silver Care;
  - prywatne zgłaszanie podatności w repozytorium `silver_care`.
- **Cele obsługi:**
  - potwierdzenie odbioru w 2 dni robocze;
  - wstępna ocena w 10 dni roboczych;
  - poprawka do 90 dni.

  Jeśli zgłoszenie wskazuje na wykorzystanie podatności, obowiązuje zegar z sekcji 3.
- **Ujawnienie:** po udostępnieniu poprawki publikujemy poradnik bezpieczeństwa. Zawiera opis, wersje, których dotyczy podatność, jej wagę i sposób naprawy, a jeśli badacz się zgadza, także podziękowanie dla niego. Publikację można odroczyć, gdy wcześniejsze ujawnienie zwiększyłoby ryzyko dla placówek.
- Badacz działający w dobrej wierze nie spotyka się z naszej strony z roszczeniami.

## 7. Rejestr

- Każde zdarzenie dostaje szkic poradnika bezpieczeństwa (GitHub Security Advisory) w repozytorium `silver_care`. Szkic jest niewidoczny publicznie do chwili publikacji.
- **Nie zakładamy zwykłych issues:** repozytorium jest publiczne.
- **W rejestrze nie ma danych osobowych:** zamiast nich identyfikatory urządzeń i placówek jako UUID oraz kody techniczne.
- **Rejestr zawiera:**
  - godziny: sygnał, T0, wczesne ostrzeżenie, zgłoszenie, udostępnienie poprawki, raport końcowy;
  - numery zgłoszeń w platformie ENISA;
  - podjęte decyzje i osoby, które je podjęły;
  - wydania i składniki, których dotyczy zdarzenie.
- **Przechowywanie:** co najmniej 10 lat, tak jak dokumentację techniczną producenta (art. 13 CRA).

## 8. Warunki wstępne przed pilotażem

Te kroki wykonuje człowiek, nie agent:

| Warunek | Kto | Stan |
|---|---|---|
| Rejestracja Silver Care jako producenta w platformie ENISA, z weryfikacją, dwa konta (zgłaszający i zastępca) | [osoba] | do zrobienia |
| Adres do zgłoszeń bezpieczeństwa i `security.txt` na stronie Silver Care | [osoba] | do zrobienia |
| Prywatne zgłaszanie podatności włączone w repozytorium `silver_care` (dziś wyłączone) | właściciel repozytorium | do zrobienia |
| Decyzja o dyżurze bezpieczeństwa poza godzinami pracy | Michał i Darek | **do decyzji** |
| Przegląd biuletynów dla składników z SBOM co tydzień, dopóki nie ma automatu | [osoba] | do zrobienia |
| Wzór poradnika CSAF 2.0 dla placówek | [osoba] | do zrobienia |
| Potwierdzenie zakresu CRA dla pilotażu | Darek z kancelarią (#362) | w toku |

## 9. Wzory

### 9.1 Wczesne ostrzeżenie (do formularza ENISA, po angielsku)

> Product: Silver Care voice recorder (M5Stack StickS3, firmware [wersje]) with its remote data processing (device check-in, recording upload, OTA). Type: [actively exploited vulnerability / severe incident]. Became aware: [T0, UTC]. Summary: [2–3 zdania, bez danych osobowych]. Suspected malicious act: [yes/no/unknown] (tylko incydent). Member States where available: PL. Initial measures: [np. tokeny unieważnione, pierścień OTA wstrzymany]. Sensitivity: [TLP].

### 9.2 Informacja dla placówki (Kierownik placówki, kopia do IOD placówki)

> Temat: Silver Care – zdarzenie bezpieczeństwa dotyczące urządzeń nagrywających
>
> Dnia [data, godzina] stwierdziliśmy [opis zrozumiały bez wiedzy technicznej]. Dotyczy urządzeń: [numery seryjne / wszystkie]. Zrobiliśmy: [działania]. Prosimy o: [np. odłożenie urządzeń do stacji, zmianę hasła sieci urządzeń]. Czy zdarzenie dotyczy danych osobowych: [tak, karta faktów w załączniku / nie / ustalamy, odpowiemy do (godzina)]. Kolejna informacja: [termin]. Kontakt: [telefon], [e-mail].

## 10. Podstawy prawne

- Rozporządzenie (UE) 2024/2847 (CRA):
  - art. 3 pkt 2 i 42 (definicje);
  - art. 13 (obowiązki producenta, w tym ust. 6: zgłoszenie podatności opiekunowi składnika);
  - art. 14 (zgłoszenia i informowanie użytkowników);
  - art. 15 (zgłoszenia dobrowolne);
  - art. 16 (platforma ENISA);
  - art. 69 ust. 3 i art. 71 ust. 2 (stosowanie);
  - załącznik I część II (obsługa podatności).
- RODO, art. 33 i 34 (ścieżka równoległa, decyduje placówka).
- Komisja Europejska: [obowiązki zgłoszeniowe CRA](https://digital-strategy.ec.europa.eu/en/policies/cra-reporting). ENISA: [Single Reporting Platform](https://www.enisa.europa.eu/topics/product-security/single-reporting-platform-srp/frequently-asked-questions). Ministerstwo Cyfryzacji: [uruchomienie platformy](https://www.gov.pl/web/cyfryzacja/europejska-platforma-zglaszania-podatnosci-i-incydentow-w-ramach-aktu-o-cyberodpornosci).

## Historia zmian

| Wersja | Data | Zmiana |
|---|---|---|
| 1.0 | 2026-12-02 | Pierwsza wersja (#363), na podstawie #348 pkt 4 |
| 1.1 | 2026-12-03 | Review #364: awarie i zaginięcia oceniane według art. 14 ust. 5, zgłoszenia bez zbędnej zwłoki przed upływem 24 h i 72 h, informacja dla placówek równolegle do zgłoszeń |
| 1.2 | 2026-12-03 | Review #364: wewnętrzna eskalacja liczona od przyjęcia sygnału, osobno od terminów zgłoszeń liczonych od T0 |
