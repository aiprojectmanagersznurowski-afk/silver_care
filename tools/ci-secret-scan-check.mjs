#!/usr/bin/env node
/**
 * ci-secret-scan-check — pilnuje skanu sekretów w CI i bramki bez sekretów (SEC-AI-CI-SECRETS, #378).
 *
 * PO CO TO ISTNIEJE
 * Repozytorium jest publiczne. Job `verify` wykonuje kod z pull requesta, więc nie może dostawać
 * sekretów repozytorium. Każdy nowy commit przechodzi gitleaks, a wdrożenie czeka na zielony skan.
 *
 * UŻYCIE
 *   node tools/ci-secret-scan-check.mjs     # sprawdza .github/workflows/ci.yml i .gitleaks.toml
 *
 * Parser czyta bloki zadań z `jobs:` (wcięcie 2 spacje), tak jak tools/ci-workflow-check.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJobs } from './ci-workflow-check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CI_WORKFLOW = join(ROOT, '.github/workflows/ci.yml');
const GITLEAKS_CONFIG = join(ROOT, '.gitleaks.toml');
const CODE_DIRS = ['apps/', 'packages/', 'supabase/', 'tools/', 'scripts/', '.github/', 'contracts/'];

/** Tekst bloku zadania — od `  <nazwa>:` do następnego zadania na tym samym poziomie. */
export function jobBlock(yaml, name) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((line) => line === `  ${name}:`);
  if (start < 0) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^ {2}[a-z_][\w-]*:\s*$/.test(line));
  return [lines[start], ...(end < 0 ? rest : rest.slice(0, end))].join('\n');
}

function scanGaps(scan) {
  if (!scan) return ['secret-scan: brak joba'];
  const checks = [
    [/fetch-depth: 0/, 'brak pełnej historii (fetch-depth: 0)'],
    [/gitleaks git\b/, 'brak skanu commitów (gitleaks git)'],
    [/--config \.gitleaks\.toml/, 'brak --config .gitleaks.toml'],
    [/--redact/, 'brak --redact'],
    [/--exit-code 1/, 'brak --exit-code 1'],
    [/github\.event\.pull_request\.base\.sha/, 'brak zakresu commitów pull requesta'],
    [/github\.event\.before/, 'brak zakresu commitów pusha (github.event.before)'],
    [/GITLEAKS_VERSION: '\d+\.\d+\.\d+'/, 'brak przypiętej wersji gitleaksa'],
    [/GITLEAKS_SHA256: '[0-9a-f]{64}'[\s\S]*sha256sum -c/, 'brak przypiętej sumy SHA-256 gitleaksa'],
    [/ghp_[\s\S]*gitleaks dir\b[\s\S]*Skaner nie wykrył fałszywego klucza/, 'brak samotestu na fałszywym kluczu'],
    // Review #426: wykrycie = dedykowany kod (nie 0 i nie 1), a raport zawiera znalezisko z pliku samotestu.
    [/gitleaks dir\b[^\n]*--exit-code (?!0\b|1\b)(\d+)[\s\S]*-ne \1\b/, 'samotest nie sprawdza dedykowanego kodu wykrycia'],
    [/gitleaks dir\b[^\n]*--report-path[\s\S]*jq -e[^\n]*github-pat[^\n]*leak\.env/, 'samotest nie sprawdza znaleziska w raporcie'],
  ];
  const gaps = checks.filter(([re]) => !re.test(scan)).map(([, msg]) => `secret-scan: ${msg}`);
  if (/^ {4}if:/m.test(scan)) gaps.push('secret-scan: warunek if pomija skan');
  if (/continue-on-error/.test(scan)) gaps.push('secret-scan: continue-on-error wyłącza blokadę');
  return gaps;
}

function configGaps(toml) {
  if (!toml.trim()) return ['.gitleaks.toml: brak pliku'];
  const gaps = [];
  if (!/\[extend\][^[]*useDefault\s*=\s*true/.test(toml)) gaps.push('.gitleaks.toml: brak [extend] useDefault = true');
  const paths = [...toml.matchAll(/^\s*paths\s*=\s*\[([\s\S]*?)\]/gm)].map((m) => m[1]).join('\n');
  for (const dir of CODE_DIRS) {
    if (new RegExp(`['"]\\^?${dir.replace(/[.\/]/g, '\\$&')}`).test(paths)) {
      gaps.push(`.gitleaks.toml: wyjątek obejmuje katalog kodu ${dir}`);
    }
  }
  return gaps;
}

/** Lista luk; pusta lista = CI spełnia SEC-AI-CI-SECRETS. */
export function secretScanGaps(ciYaml, gitleaksToml) {
  const gaps = [];
  if (/secrets\./.test(jobBlock(ciYaml, 'verify'))) gaps.push('verify: odwołanie do secrets.*');
  gaps.push(...scanGaps(jobBlock(ciYaml, 'secret-scan')));
  const deploy = parseJobs(ciYaml).find((job) => job.name === 'deploy');
  if (deploy && (!deploy.needs.includes('secret-scan') || !deploy.ifExpr.includes("needs.secret-scan.result == 'success'"))) {
    gaps.push('deploy: nie wymaga zielonego secret-scan');
  }
  gaps.push(...configGaps(gitleaksToml));
  return gaps;
}

export function loadSecretScanInputs() {
  return {
    ciYaml: readFileSync(CI_WORKFLOW, 'utf8'),
    gitleaksToml: existsSync(GITLEAKS_CONFIG) ? readFileSync(GITLEAKS_CONFIG, 'utf8') : '',
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { ciYaml, gitleaksToml } = loadSecretScanInputs();
  const gaps = secretScanGaps(ciYaml, gitleaksToml);
  if (gaps.length) {
    console.error(`✗ Skan sekretów w CI ma luki (SEC-AI-CI-SECRETS):\n${gaps.map((g) => `  - ${g}`).join('\n')}`);
    process.exit(1);
  }
  console.log('  ✓ Skan sekretów w CI i bramka bez sekretów (SEC-AI-CI-SECRETS)');
}
