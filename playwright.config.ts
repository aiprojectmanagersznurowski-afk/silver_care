import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';
import { resolveE2ETarget } from './tools/lib/e2e-target.mjs';

dotenv.config({ path: path.resolve(__dirname, '.env.local') });

// SEC-DEV-TARGET-GUARD (#375): jeden zestaw adresów sprawdzony przed startem webServer i globalSetup.
// Rozbieżne ustawienia albo cel spoza SYNTHETIC_TARGETS przerywają ładowanie konfiguracji.
const target = resolveE2ETarget(process.env);

/**
 * Konfiguracja Playwright E2E dla Silver Care.
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 30 * 1000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: target.baseUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 375, height: 667 },
      },
    },
    {
      name: 'mobile-safari',
      use: {
        ...devices['iPhone 12'],
        viewport: { width: 390, height: 844 },
      },
    },
  ],

  webServer: {
    command: 'pnpm --filter web dev',
    url: 'http://localhost:3001',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    env: {
      PORT: '3001',
      NEXT_PUBLIC_SUPABASE_URL: target.apiUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: target.anonKey,
      SUPABASE_URL: target.apiUrl,
      SUPABASE_ANON_KEY: target.anonKey,
      DATABASE_URL: target.dbUrl,
    },
  },
});
