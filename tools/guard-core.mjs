#!/usr/bin/env node
/**
 * guard-core — wspólny silnik reguł dla wszystkich adapterów hooków.
 *
 * Reguły żyją tutaj raz. Adaptery (Claude Code, Antigravity) tłumaczą wyłącznie
 * format wejścia i wyjścia. Bez tego rozdziału każda zmiana reguły wymagałaby
 * poprawki w dwóch miejscach, a rozjazd między IDE byłby kwestią czasu.
 *
 * API:
 *   checkWrite(relPath, content, role) -> { blocked, reason } | { blocked: false }
 *   checkBash(commandLine)             -> { blocked, reason } | { blocked: false }
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.SC_PROJECT_DIR
  || process.env.CLAUDE_PROJECT_DIR
  || join(dirname(fileURLToPath(import.meta.url)), '..');

let config = null;
try {
  ({ config } = await import(`file://${join(ROOT, 'tools/sc.config.mjs')}`));
} catch {
  config = null;
}

export const toRelative = (p) => {
  if (!p) return '';
  return (isAbsolute(p) ? relative(ROOT, p) : p).replace(/\\/g, '/');
};

const contractWindowOpen = () => {
  try {
    const f = join(ROOT, '.claude/state/contract-window.json');
    if (!existsSync(f)) return false;
    const w = JSON.parse(readFileSync(f, 'utf8'));
    if (!w.open) return false;
    return !w.expiresAt || Date.parse(w.expiresAt) > Date.now();
  } catch {
    return false;
  }
};

const isTestPath = (rel) => (config?.testPathPatterns || []).some((p) => rel.includes(p));

// Parser TypeScript dla reguł z callArgs (#386). Pakiet żyje w apps/web; brak parsera blokuje zapis
// zamiast po cichu przepuszczać reguły prywatności.
let ts = null;
const loadTs = () => {
  if (ts) return ts;
  for (const base of [join(ROOT, 'apps/web/package.json'), join(ROOT, 'package.json')]) {
    try { ts = createRequire(base)('typescript'); return ts; } catch { /* następna lokalizacja */ }
  }
  throw new Error('Brak pakietu typescript (apps/web) — reguła callArgs wymaga parsera. Uruchom pnpm install.');
};
const CONSOLE_METHODS = new Set(['log', 'info', 'warn', 'error', 'debug']);

/** Nazwy z argumentów wywołań console.*: identyfikatory, właściwości, klucze w nawiasach, z numerem linii. */
function consoleArgNames(text, rel) {
  const t = loadTs();
  const kind = rel.endsWith('.tsx') ? t.ScriptKind.TSX : t.ScriptKind.TS;
  const sf = t.createSourceFile(rel || 'fragment.ts', text, t.ScriptTarget.Latest, true, kind);
  const names = [];
  const collect = (node) => {
    if (t.isIdentifier(node) || t.isPrivateIdentifier(node)) names.push({ name: node.text, pos: node.getStart(sf) });
    else if (t.isElementAccessExpression(node) && t.isStringLiteralLike(node.argumentExpression)) {
      names.push({ name: node.argumentExpression.text, pos: node.argumentExpression.getStart(sf) });
    }
    t.forEachChild(node, collect);
  };
  const visit = (node) => {
    const callee = t.isCallExpression(node) ? node.expression : null;
    if (callee && t.isPropertyAccessExpression(callee) && t.isIdentifier(callee.expression)
      && callee.expression.text === 'console' && CONSOLE_METHODS.has(callee.name.text)) {
      node.arguments.forEach(collect);
    }
    t.forEachChild(node, visit);
  };
  visit(sf);
  return names.map(({ name, pos }) => ({ name, line: sf.getLineAndCharacterOfPosition(pos).line + 1 }));
}

/**
 * Dopasowania reguły w treści pliku: { match, line }[]. Wspólne dla guard-core, hooka
 * .claude/hooks/guard-forbidden.mjs i skanu w verify.sh, żeby reguły z callArgs działały wszędzie tak samo (#386).
 * `flags` tylko dla zwykłych wzorców (hook używa 'gm').
 */
export function findRuleMatches(rule, text = '', rel = '', flags = 'g') {
  if (rule.callArgs === 'console') {
    if (!text.includes('console')) return [];
    const re = new RegExp(rule.re);
    return consoleArgNames(text, rel).filter(({ name }) => re.test(name)).map(({ name, line }) => ({ match: name, line }));
  }
  return [...text.matchAll(new RegExp(rule.re, flags.includes('g') ? flags : `${flags}g`))]
    .map((m) => ({ match: m[0], line: text.slice(0, m.index).split('\n').length }));
}

/**
 * Wynik skanu pliku dla verify.sh: wyłącznie „ścieżka:linia: [reguła]” (#387). Treść linii nie trafia
 * do logu CI, bo reguły prywatności znajdują właśnie adresy, linki i sekrety wpisane w kod.
 */
export function formatRuleScan(rule, path, text = '') {
  return findRuleMatches(rule, text, path).map(({ line }) => `${path}:${line}: [${rule.id}]`);
}
const isContractPath = (rel) => (config?.contractProtectedPaths || []).some((p) => rel.startsWith(p));

/**
 * checkWrite(path, content, opts)
 *
 * opts.role            — nazwa subagenta, jeśli adapter ją zna (Claude Code). Bez niej
 *                        reguły rozdziału ról są pomijane; zastępuje je tools/sc-phase.mjs.
 * opts.enforceContract — czy pilnować ścieżek kontraktowych. TRUE przy zapisie z agenta,
 *                        FALSE przy skanie commita i repozytorium: wygenerowane artefakty
 *                        MUSZĄ trafić do gita, więc blokowanie ich przy commicie
 *                        uniemożliwiłoby zapisanie legalnej zmiany kontraktu.
 *
 * Dla zgodności trzeci argument może być nadal łańcuchem z nazwą roli.
 */
export function checkWrite(rawPath, content = '', opts = {}) {
  if (typeof opts === 'string' || opts === null) opts = { role: opts, enforceContract: true };
  const { role = null, enforceContract = false, wholeFile = false } = opts;
  if (!config) return { blocked: false };
  const rel = toRelative(rawPath);
  if (!rel) return { blocked: false };

  // 1. Ścieżki kontraktowe — tylko przy zapisie z agenta
  if (enforceContract && isContractPath(rel)) {
    if (!contractWindowOpen()) {
      return {
        blocked: true,
        rule: 'contract-window',
        reason: `Okno kontraktowe jest zamknięte. Otwórz je świadomie: node tools/sc-contract-window.mjs open <TICKET>`,
      };
    }
  }

  // 3. Wzorce zakazane w treści
  for (const p of config.forbiddenPatterns || []) {
    if (p.severity === 'warn') continue;
    if (p.scope === 'file' && !wholeFile) continue;
    if (!new RegExp(p.appliesTo).test(rel)) continue;
    if ((p.allowIn || []).some((a) => rel.includes(a))) continue;
    let found;
    try {
      [found] = findRuleMatches(p, content || '', rel);
    } catch (e) {
      return { blocked: true, rule: p.id, reason: `[${p.id}] ${e.message}` };
    }
    if (found) {
      return { blocked: true, rule: p.id, reason: `[${p.id}] ${p.msg} (dopasowano: "${String(found.match).slice(0, 60)}")` };
    }
  }

  return { blocked: false };
}

export function checkBash(commandLine = '') {
  if (!config || !commandLine) return { blocked: false };
  for (const p of config.forbiddenBashPatterns || []) {
    if (new RegExp(p.re).test(commandLine)) {
      return { blocked: true, rule: 'bash', reason: p.msg };
    }
  }
  return { blocked: false };
}

export const kkConfig = config;
export const projectRoot = ROOT;
