import { describe, it, expect } from 'vitest'
import { loadSecretScanInputs, secretScanGaps } from '../../tools/ci-secret-scan-check.mjs'

/**
 * @REQ: SEC-AI-CI-SECRETS
 *
 * Audyt SEC-AI-001 (#378): repozytorium jest publiczne, a CI nie wykrywało sekretów. Job `verify`
 * uruchamia kod z pull requesta, więc nie może dostawać `secrets.*` — wystarczyłoby dodać sekret
 * Supabase w ustawieniach repozytorium, żeby trafił do kroku, który wykonuje cudzy kod.
 */

const scanJob = [
  '  secret-scan:',
  '    runs-on: ubuntu-latest',
  '    env:',
  "      GITLEAKS_VERSION: '8.30.1'",
  `      GITLEAKS_SHA256: '${'a'.repeat(64)}'`,
  '    steps:',
  '      - uses: actions/checkout@v4',
  '        with:',
  '          fetch-depth: 0',
  '      - run: echo "$GITLEAKS_SHA256  archive" | sha256sum -c -',
  '      - run: |',
  '          printf "ghp_%s" "$fake" > "$dir/leak.env"',
  '          set +e',
  '          gitleaks dir "$dir" --redact --exit-code 42 --report-format json --report-path "$report"',
  '          code=$?',
  '          set -e',
  '          if [[ $code -ne 42 ]] || ! jq -e \'any(.[]; .RuleID == "github-pat" and (.File | endswith("leak.env")))\' "$report"; then',
  '            echo "::error::Skaner nie wykrył fałszywego klucza."',
  '            exit 1',
  '          fi',
  '      - env:',
  '          PR_BASE: ${{ github.event.pull_request.base.sha }}',
  '          PUSH_BEFORE: ${{ github.event.before }}',
  '        run: gitleaks git . --log-opts="$range" --config .gitleaks.toml --redact --exit-code 1',
]
const verifyJob = [
  '  verify:',
  '    env:',
  "      PESEL_HASH_SALT: 'ci-test-salt'",
  '    steps:',
  '      - run: bash scripts/verify.sh --full',
]
const deployJob = [
  '  deploy:',
  '    needs: [verify, secret-scan]',
  "    if: ${{ !cancelled() && needs.verify.result == 'success' && needs.secret-scan.result == 'success' }}",
]
const ci = (jobs: string[][]) => ['name: CI', 'jobs:', ...jobs.flat()].join('\n')
const goodToml = "[extend]\nuseDefault = true\n[allowlist]\nregexes = ['''dummy-anon-key''']\n"

describe('CI: skan sekretów i bramka bez sekretów (@REQ: SEC-AI-CI-SECRETS)', () => {
  it('@REQ: SEC-AI-CI-SECRETS - ci.yml i .gitleaks.toml w repozytorium spełniają wszystkie warunki', () => {
    const { ciYaml, gitleaksToml } = loadSecretScanInputs()
    expect(secretScanGaps(ciYaml, gitleaksToml)).toEqual([])
  })

  it('@REQ: SEC-AI-CI-SECRETS - poprawny przykład nie ma luk', () => {
    expect(secretScanGaps(ci([scanJob, verifyJob, deployJob]), goodToml)).toEqual([])
  })

  it('@REQ: SEC-AI-CI-SECRETS - wykrywa verify z dostępem do secrets.*', () => {
    const leaky = verifyJob.map((line) => line.replace("'ci-test-salt'", "${{ secrets.PESEL_HASH_SALT || 'x' }}"))
    expect(secretScanGaps(ci([scanJob, leaky, deployJob]), goodToml)).toContain('verify: odwołanie do secrets.*')
  })

  it('@REQ: SEC-AI-CI-SECRETS - wykrywa brak joba secret-scan i wdrożenie bez skanu', () => {
    const deployWithoutScan = ['  deploy:', '    needs: verify', "    if: ${{ needs.verify.result == 'success' }}"]
    const gaps = secretScanGaps(ci([verifyJob, deployWithoutScan]), goodToml)
    expect(gaps).toContain('secret-scan: brak joba')
    expect(gaps).toContain('deploy: nie wymaga zielonego secret-scan')
  })

  it('@REQ: SEC-AI-CI-SECRETS - wykrywa skan bez redakcji, bez zakresu commitów i wyłączany warunkiem', () => {
    const weak = [
      ...scanJob.map((line) => line.replace(' --redact', '').replace('github.event.before', 'github.sha')),
      "    if: github.event_name == 'pull_request'",
      '    continue-on-error: true',
    ]
    const gaps = secretScanGaps(ci([weak, verifyJob, deployJob]), goodToml)
    expect(gaps).toEqual(expect.arrayContaining([
      'secret-scan: brak --redact',
      'secret-scan: brak zakresu commitów pusha (github.event.before)',
      'secret-scan: warunek if pomija skan',
      'secret-scan: continue-on-error wyłącza blokadę',
    ]))
  })

  it('@REQ: SEC-AI-CI-SECRETS - samotest wymaga dedykowanego kodu wykrycia i znaleziska w raporcie (review #426)', () => {
    // Dawny samotest: każdy niezerowy kod (także awaria konfiguracji) uchodził za wykrycie.
    const anyNonZero = [
      ...scanJob.filter((line) => !/set [+-]e|code=|report|jq -e|exit 1|Skaner nie wykrył/.test(line)),
      '      - run: |',
      '          printf "ghp_%s" "$fake" > leak.env',
      '          if gitleaks dir "$dir" --redact --exit-code 1 > /dev/null 2>&1; then',
      '            echo "::error::Skaner nie wykrył fałszywego klucza."',
      '          fi',
    ]
    const gaps = secretScanGaps(ci([anyNonZero, verifyJob, deployJob]), goodToml)
    expect(gaps).toContain('secret-scan: samotest nie sprawdza dedykowanego kodu wykrycia')
    expect(gaps).toContain('secret-scan: samotest nie sprawdza znaleziska w raporcie')
  })

  it('@REQ: SEC-AI-CI-SECRETS - wykrywa nieprzypiętą instalację i brak samotestu na fałszywym kluczu', () => {
    const unpinned = scanJob.filter((line) => !/GITLEAKS_SHA256|sha256sum|ghp_|Skaner nie wykrył/.test(line))
    const gaps = secretScanGaps(ci([unpinned, verifyJob, deployJob]), goodToml)
    expect(gaps).toContain('secret-scan: brak przypiętej sumy SHA-256 gitleaksa')
    expect(gaps).toContain('secret-scan: brak samotestu na fałszywym kluczu')
  })

  it('@REQ: SEC-AI-CI-SECRETS - wykrywa wyjątki obejmujące katalogi kodu i brak reguł domyślnych', () => {
    const wide = "[extend]\nuseDefault = true\n[allowlist]\npaths = ['''apps/web/src/''']\n"
    expect(secretScanGaps(ci([scanJob, verifyJob, deployJob]), wide))
      .toContain('.gitleaks.toml: wyjątek obejmuje katalog kodu apps/')
    expect(secretScanGaps(ci([scanJob, verifyJob, deployJob]), '[allowlist]\n'))
      .toContain('.gitleaks.toml: brak [extend] useDefault = true')
    expect(secretScanGaps(ci([scanJob, verifyJob, deployJob]), ''))
      .toContain('.gitleaks.toml: brak pliku')
  })
})
