# WO: B1 — protokół urządzeń 1.3.0, profil zabezpieczeń, alert „urządzenie nie wróciło”, aktualizacje firmware'u

**Status:** 📝 PROJEKT do przeglądu (Michał, Darek). Issue: #355. Lista zadań: #345 (B1).

Ten dokument **nie zmienia kontraktu**. Zawiera gotowe fragmenty do wklejenia w `contracts/*.contract.mjs` po otwarciu okna kontraktowego przez człowieka:

```bash
node tools/sc-contract-window.mjs open VOICE-DEVICE-CHECKIN
```

## Wymaganie

- **Źródła:** `docs/architecture/VOICE_DEVICES_STATION_REQUIREMENTS.md` (PR #347), sekcje 3.1–3.7 i 8. Decyzje Michała z 2026-11-26 (D1, D6) i 2026-11-27/30 (D3, D11, hosty, profil produkcyjny).
- **Stories:**
  - `SC-ADM-27` (CHECKIN, liczenie urządzeń w stacji, SMS o urządzeniu, które nie wróciło);
  - `SC-NUR-17/AC11` (aktualizacje firmware'u przez Wi-Fi);
  - `SC-ADM-26`, czyli przenumerowany zduplikowany `SC-ADM-24` z rejestrem urządzeń (D12).
- **Zasada pilotażu (2026-11-30):** pilotaż to klient produkcyjny. Kontrakt opisuje rozwiązanie docelowe, bez wersji „na próbę”.

## Kolejność w oknie

1. `requirements.contract.mjs`: 4 nowe wymagania i zmiana `source` w `VOICE-DEVICE-REGISTRY`.
2. `integration.contract.mjs`: `DEVICE_INGEST_PROTOCOL` 1.3.0, `DEVICE_AUTH.grants`, nowe `DEVICE_SECURITY`, SMSAPI w `PROVIDERS`.
3. `notifications.contract.mjs`: A6, A7 i odbiorca spoza profili.
4. `roles.contract.mjs`: 4 nowe zasoby.
5. `voice.contract.mjs`: status urządzenia „w rezerwie”.
6. Generowanie (`packages/contracts/src/generated/`), `verify.sh --full`, potem nowa kopia `device-protocol.json` w silver-care-devices (`check-protocol` przechodzi dopiero wtedy).

## 1. `requirements.contract.mjs`

```js
R('VOICE-DEVICE-SECURITY', { source: 'SC-NUR-17/AC1', domain: 'voice', risk: 'HIGH',
  statement: 'Urządzenie z prawdziwymi danymi działa w profilu zabezpieczeń z DEVICE_SECURITY: Secure Boot V2, szyfrowanie flash i NVS, Secure Download, bez poleceń serwisowych.',
  acceptance: [
    'Build produkcyjny przechodzi kontrolę profilu (check-secure-config) w CI na wygenerowanej konfiguracji',
    'Obraz aplikacji zajmuje najwyżej DEVICE_SECURITY.imageBudget slotu OTA',
    'Konfiguracja przez USB: PROVISION tylko na nieskonfigurowanym urządzeniu, wyłącznie https:// i host z DEVICE_SECURITY.hosts, żadna odpowiedź nie zawiera sekretów',
    'FACTORY_RESET wymaga fizycznego potwierdzenia i fizycznie wymazuje nagrania oraz NVS',
    'Klucz podpisujący nigdy nie trafia na serwer ani do CI',
  ] }),
R('VOICE-DEVICE-CHECKIN', { source: 'SC-ADM-27', domain: 'voice',
  statement: 'Urządzenie w stacji zgłasza obecność (CHECKIN). Serwer liczy urządzenia w stacji wyłącznie ze zgłoszeń, bez danych osobowych.',
  acceptance: [
    'CHECKIN po odłożeniu do stacji i co DEVICE_INGEST_PROTOCOL.presence.intervalMinutes w stacji',
    'Urządzenie jest w stacji, gdy ostatnie zgłoszenie ma mniej niż presence.inStationMinutes',
    'Pola zgłoszenia wyłącznie techniczne (presence.body); fields.forbidden jak dla INIT',
    'Panel Kierownika placówki pokazuje „W stacji: X z Y aktywnych”; urządzenia w rezerwie i unieważnione nie są liczone',
    'Zgłoszenie nie wskazuje osoby i nie trafia do zestawień o pracownikach',
  ] }),
R('VOICE-DEVICE-RETURN-ALERT', { source: 'SC-ADM-27', domain: 'voice', risk: 'HIGH',
  statement: 'Gdy aktywne urządzenie nie wróciło do stacji po zmianie, Kierownik placówki i wskazane numery dostają SMS (A6) z etykietami urządzeń, bez danych osobowych i bez linku.',
  acceptance: [
    'Sprawdzenie po każdej zmianie z shift_definitions w Europe/Warsaw, z opóźnieniem 30–180 min (domyślnie 60)',
    'Jeden SMS na zmianę i odbiorcę z listą brakujących urządzeń (klucz idempotencji A6)',
    'Brak zgłoszeń wszystkich urządzeń = komunikat o możliwej awarii stacji, nie o zgubieniu',
    'Do 5 numerów potwierdzonych kodem SMS; w logach i audycie identyfikator odbiorcy, nigdy numer',
    'Numer ma rodzaj: służbowy (domyślny) albo prywatny. Prywatny wymaga osobnego, zapisanego w audycie oświadczenia pracownika o dobrowolnym podaniu numeru (art. 22¹a KP), niezależnego od kodu SMS, który potwierdza tylko dostęp do numeru',
    'Kierownik placówki usuwa numer od razu na prośbę pracownika, bez udziału Silver Care; ustawienia mówią, że alert dotyczy sprzętu i nie ustanawia dyżuru poza czasem pracy (art. 151⁵ KP)',
    'Błąd dostawcy: ponowienie, potem e-mail do Kierownika placówki; równolegle powiadomienie w aplikacji',
    'Zgłoszenie unieważnionego urządzenia wyzwala A7',
  ] }),
R('VOICE-DEVICE-FIRMWARE-UPDATE', { source: 'SC-NUR-17/AC11', domain: 'voice', risk: 'HIGH',
  statement: 'Firmware aktualizuje się przez Wi-Fi w stacji obrazem podpisanym offline, z pierścieniami wdrożenia i cofnięciem po nieudanym starcie.',
  acceptance: [
    'Oferta aktualizacji w odpowiedzi CHECKIN: wersja, rozmiar, SHA-256, podpisany adres pobrania z krótką ważnością na hoście z DEVICE_SECURITY.hosts',
    'Serwer przy przesłaniu sprawdza podpis kluczem publicznym pierścienia i odrzuca obraz niepodpisany albo podpisany innym kluczem',
    'Urządzenie odrzuca wersję niższą albo równą obecnej; po starcie autotest, bez potwierdzenia powrót do poprzedniej wersji',
    'Pierścienie test, pilot, all; publikacja i wstrzymanie wydania tylko super_admin, w audit_logs',
    'Każde wydanie ma SBOM i notę zmian',
  ] }),
```

`VOICE-DEVICE-REGISTRY`: `source: 'SC-ADM-24, ADR-022'` → `source: 'SC-ADM-26, ADR-022'` (D12).

## 2. `integration.contract.mjs`

### 2.1 `DEVICE_AUTH.grants`

```js
grants: ['voice_upload', 'presence_report', 'firmware_download'],
```

Token dalej nie daje odczytu żadnych danych. `firmware_download` oznacza tylko pobranie obrazu pod podpisany adres z oferty.

### 2.2 `DEVICE_INGEST_PROTOCOL` 1.3.0 (zmiany względem 1.2.0)

```js
version: '1.3.0',
steps: [
  /* INIT, UPLOAD, COMMIT bez zmian */
  { id: 'CHECKIN',  desc: 'Zgłoszenie obecności w stacji z polami technicznymi. Odpowiedź może zawierać ofertę aktualizacji firmware\'u.' },
  { id: 'CHECKOUT', desc: 'Opcjonalne zgłoszenie wyjęcia ze stacji (najwyżej 5 s próby). Brak odpowiedzi niczego nie blokuje.' },
  { id: 'FIRMWARE', desc: 'Pobranie obrazu pod podpisany adres z oferty; obraz trafia do nieaktywnego slotu OTA.' },
],
presence: {
  intervalMinutes: 5,      // DEV-NET-05
  inStationMinutes: 15,    // STA-05
  body: ['battery_pct', 'pending_count', 'firmware_version', 'clock_state', 'update_result'],
  updateResults: ['NONE', 'APPLIED', 'UPDATE_HASH_MISMATCH', 'UPDATE_SIGNATURE_REJECTED', 'UPDATE_INTERRUPTED', 'UPDATE_FAILED', 'UPDATE_ROLLED_BACK'],  // kody z lib/fw_update (silver-care-devices#20)
},
wire: {
  requests: [
    /* INIT i COMMIT bez zmian */
    { step: 'CHECKIN',  method: 'POST', path: '/api/voice/device/checkin',  body: ['battery_pct', 'pending_count', 'firmware_version', 'clock_state', 'update_result'], responses: ['OK', 'DEVICE_REVOKED', 'FORBIDDEN_FIELD', 'RETRY_LATER'] },
    { step: 'CHECKOUT', method: 'POST', path: '/api/voice/device/checkout', body: ['pending_count'], responses: ['OK', 'DEVICE_REVOKED', 'RETRY_LATER'] },
  ],
  firmware: { method: 'GET', url: 'update.url z odpowiedzi CHECKIN (podpisany adres, ważny do update.expires_at)', contentType: 'application/octet-stream' },
  responseBody: {
    always: ['code', 'server_time'],
    UPLOAD_URL: ['upload_url', 'upload_expires_at'],
    RETRY_LATER: ['retry_after_s'],
    OK: ['update'],  // update: null albo { version, size_bytes, sha256, url, expires_at, ring }
  },
},
responses: [
  /* dotychczasowe bez zmian */
  { code: 'OK', http: 200, deviceMayDelete: false, desc: 'Zgłoszenie przyjęte. Pole update zawiera ofertę aktualizacji albo null.' },
],
```

**Do decyzji przy oknie:**
- czy `CHECKOUT` wchodzi już do 1.3.0 (DEV-NET-06 jest opcjonalne);
- czy placówka może wstrzymać aktualizacje bezpieczeństwa (OTA-09). Rekomendacja: nie, zgodnie z CRA aktualizacje bezpieczeństwa instalują się automatycznie.

### 2.3 Nowe `DEVICE_SECURITY`

Z tego obiektu `check-secure-config` i polityka adresów w firmware'ze będą generowane tak jak `protocol_gen`. Dziś te same wartości są wpisane na sztywno w silver-care-devices.

```js
export const DEVICE_SECURITY = {
  secureBoot: { version: 2, scheme: 'RSA3072', signing: 'OFFLINE', testKeySeparate: true },        // DEV-SEC-02, D11
  flashEncryption: { algorithm: 'XTS_AES_256', productionMode: 'RELEASE', testMode: 'DEVELOPMENT' }, // DEV-SEC-01, D3
  nvsEncryption: true,                                                                                // DEV-SEC-03
  romDownload: 'SECURE_DOWNLOAD',                                                                     // DEV-SEC-04
  serviceCommandsInRelease: false,                                                                    // DEV-SEC-05
  partitions: { tableOffset: 0x10000, appSlotBytes: 0x280000, recordingsBytes: 0x2E0000 },
  imageBudget: 0.75,
  buildProfile: { optimization: 'SIZE', caBundle: 'COMMON', pinnedCertificates: false },
  hosts: {
    production: { api: 'www.silvercare.space', upload: 'zccmhfqnjhcsisxsrqzs.supabase.co' },
    staging:    { api: 'silver-care-staging.vercel.app', upload: 'faxqprsdxqfsivfctklj.supabase.co', vercelProtectionBypass: 'DEV_BUILD_ONLY' },
  },
  redirects: 'FORBIDDEN',
  oneImageForAllEnvironments: true,  // środowisko wybiera PROVISION
  status: 'PLANNED',
};
```

### 2.4 `PROVIDERS`: SMSAPI

SMSAPI już dziś wysyła SMS-y z `api/cron/process-outbox`, ale nie ma go ani w `PROVIDERS`, ani w rejestrze podmiotów przetwarzających (luka z #345 F3).

```js
{ id: 'SMSAPI', kind: 'SMS', status: 'ACTIVE', region: 'EU_POLAND', auth: 'API_KEY',
  desc: 'Bramka SMS (powiadomienia do bliskich F1, alert A6). Treść bez danych osobowych i bez linków w A6. Umowa powierzenia: [nr]. Wykaz integratorów UKE.' },
```

## 3. `notifications.contract.mjs`

```js
export const RECIPIENTS = ['LEGAL_GUARDIAN', 'FAMILY', 'NURSE', 'ORG_ADMIN', 'SUPER_ADMIN', 'DEVICE_ALERT_RECIPIENT'];

{ id: 'A6', domain: 'ADMIN', trigger: 'voice_device_not_returned', channels: ['SMS', 'IN_APP'], recipient: 'DEVICE_ALERT_RECIPIENT',
  vars: ['device_labels', 'shift_name', 'shift_end_time', 'all_missing'], containsPersonalData: false,
  templateKey: 'admin.device_not_returned', req: ['VOICE-DEVICE-RETURN-ALERT'], status: 'PLANNED',
  note: 'Alert o sprzęcie, nie o osobie. Bez linku (ochrona przed smishingiem). Gdy all_missing: komunikat o możliwej awarii stacji. IN_APP do ORG_ADMIN równolegle.' },
{ id: 'A7', domain: 'ADMIN', trigger: 'voice_device_revoked_seen', channels: ['IN_APP', 'EMAIL'], recipient: 'ORG_ADMIN',
  vars: ['device_label', 'seen_at'], containsPersonalData: false, templateKey: 'admin.device_revoked_seen',
  req: ['VOICE-DEVICE-RETURN-ALERT'], status: 'PLANNED',
  note: 'Unieważnione urządzenie zgłosiło się w stacji: odnalezienie albo próba nadużycia.' },
```

`QUEUE_POLICY` dostaje klucz idempotencji dla odbiorców spoza profili:

```js
idempotencyKeyNonProfile: '(notification_id, recipient_id, organization_id, shift_definition_id, shift_date)',
```

## 4. `roles.contract.mjs`

```js
{ resource: 'voice_device_presence',     read: ['org_admin:own'], create: [], update: [], delete: [] },  // zapis tylko trasa urządzenia (service_role)
{ resource: 'device_alert_recipients',   read: ['org_admin:own'], create: ['org_admin:own'], update: ['org_admin:own'], delete: ['org_admin:own'] },
{ resource: 'device_alert_settings',     read: ['org_admin:own'], create: ['org_admin:own'], update: ['org_admin:own'], delete: [] },
{ resource: 'device_firmware_releases',  read: ['super_admin'], create: ['super_admin'], update: ['super_admin'], delete: [] },  // wstrzymanie zamiast usunięcia
```

Bliscy i `nurse` nie widzą numerów ani wydań. `nurse` nie widzi też obecności urządzeń, bo alert nie wskazuje osób (ALERT-11).

## 5. `voice.contract.mjs`

Status urządzenia w rejestrze: `ACTIVE`, `RESERVE` („w rezerwie”: nie liczone i bez alertu, ALERT-12) oraz `REVOKED` (`revoked_at`).

## Po oknie (kolejne Work Ordery i podział z #345)

| Kto | Co | Testy RED |
|---|---|---|
| Darek | Migracje: `voice_device_presence`, `device_alert_recipients` (z `phone_kind` `WORK`/`PRIVATE` i oświadczeniem dla numeru prywatnego: `private_consent_at`, `private_consent_by`), `device_alert_settings`, `device_alert_dispatches`, `device_firmware_releases`, status `RESERVE` | `tests/db`: RLS według macierzy, numery niewidoczne dla `nurse` i bliskich, brak usuwania wydań, numer prywatny bez oświadczenia odrzucony |
| Darek | `POST /api/voice/device/checkin` i A7 | test trasy: pola zakazane, unieważnione urządzenie wyzwala A7, `server_time` w każdej odpowiedzi |
| Darek | Panel rejestru (#326): „W stacji: X z Y”, rezerwa, odnalezione | E2E `@REQ: VOICE-DEVICE-CHECKIN` |
| Darek | Konfiguracja SMS i zadanie cykliczne A6 (wymagania z Kodeksu pracy w #359) | E2E Kierownika placówki: numer służbowy domyślnie, prywatny dopiero po oświadczeniu, usunięcie numeru; test idempotencji, szablony bez linków |
| Darek | Wydania firmware'u: przesłanie, podpis, pierścienie, oferta | test odrzucenia obrazu z innym kluczem |
| Michał | Firmware: K6 (CHECKIN i CHECKOUT), K3 (oferta, pobranie, autotest, cofnięcie) po nowej kopii `device-protocol.json` | `test_checkin`, `test_fw_update` w silver-care-devices |

## Ryzyka

- **Kolejność wdrożenia:** endpoint `checkin` musi być na produkcji, zanim urządzenia z firmware'em 1.3.0 zaczną go wołać. Bez niego dostaną 404 i będą ponawiać, ale nagrania nadal się wyślą, bo INIT i COMMIT się nie zmieniają.
- **Wstecz:** serwer 1.3.0 przyjmuje urządzenia 1.2.0 bez CHECKIN. Takie urządzenia nie są liczone w stacji ani nie dostaną aktualizacji przez Wi-Fi, więc egzemplarz testowy trzeba raz zaktualizować przez USB.
- **Fałszywe alarmy SMS:** ustalenie progu 60 min i okna zgłoszeń w pilotażu, z obserwacją przez pierwsze dwa tygodnie.
