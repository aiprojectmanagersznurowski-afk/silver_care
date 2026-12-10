import { describe, it, expect } from 'vitest';
import {
  parseMigrationTimestamp,
  checkMigrationOrder,
  hasStackedPrDatabaseCondition,
  hasMigrationOrderStepInDbPromotion,
} from '../../tools/sc-migration-order.mjs';
import { loadCiJobs } from '../../tools/ci-workflow-check.mjs';

describe('CI: kolejność migracji i obsługa PR-ów stosowych (@REQ: INFRA-EU-REGION)', () => {
  it('@REQ: INFRA-EU-REGION - parsuje timestamp z nazwy pliku migracji', () => {
    expect(parseMigrationTimestamp('supabase/migrations/20261208100000_groq_report_ai_model.sql')).toMatchObject({
      timestampStr: '20261208100000',
    });
    expect(parseMigrationTimestamp('supabase/migrations/README.md')).toBeNull();
  });

  it('@REQ: INFRA-EU-REGION - przepuszcza brak nowych migracji względem origin/staging (w tym staging -> main)', () => {
    const res = checkMigrationOrder({
      baseFiles: ['supabase/migrations/20261208100000_base.sql'],
      newFiles: [],
    });
    expect(res.ok).toBe(true);
    expect(res.violations).toEqual([]);
  });

  it('@REQ: INFRA-EU-REGION - odrzuca nową migrację z timestampem <= najnowszej na origin/staging', () => {
    const equalTs = checkMigrationOrder({
      baseFiles: ['supabase/migrations/20261208100000_base.sql'],
      newFiles: ['supabase/migrations/20261208100000_collision.sql'],
    });
    expect(equalTs.ok).toBe(false);
    expect(equalTs.message).toBe('Przemianuj migrację na nowszy timestamp (rebase na aktualny staging)');
    expect(equalTs.violations).toHaveLength(1);

    const olderTs = checkMigrationOrder({
      baseFiles: ['supabase/migrations/20261208100000_base.sql'],
      newFiles: ['supabase/migrations/20261207090000_older.sql'],
    });
    expect(olderTs.ok).toBe(false);
    expect(olderTs.message).toBe('Przemianuj migrację na nowszy timestamp (rebase na aktualny staging)');
  });

  it('@REQ: INFRA-EU-REGION - przepuszcza nową migrację z timestampem > najnowszej na origin/staging', () => {
    const res = checkMigrationOrder({
      baseFiles: ['supabase/migrations/20261208100000_base.sql'],
      newFiles: ['supabase/migrations/20261210120000_newer.sql'],
    });
    expect(res.ok).toBe(true);
    expect(res.violations).toEqual([]);
  });

  it('@REQ: INFRA-EU-REGION - ci.yml uruchamia database dla PR-ów stosowych (poza promocją staging -> main)', () => {
    const jobs = loadCiJobs();
    const databaseJob = jobs.find((j: { name: string }) => j.name === 'database');
    expect(databaseJob).toBeDefined();
    expect(hasStackedPrDatabaseCondition(databaseJob!.ifExpr)).toBe(true);
  });

  it('@REQ: INFRA-EU-REGION - db-promotion.yml zawiera krok sprawdzający kolejność migracji', () => {
    expect(hasMigrationOrderStepInDbPromotion()).toBe(true);
  });
});
