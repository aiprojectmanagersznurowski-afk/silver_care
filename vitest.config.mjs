import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';
import path from 'path';

const rootDir = import.meta.dirname || process.cwd();
dotenv.config({ path: path.resolve(rootDir, '.env.local') });

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'apps/web/src'),
      '@silvercare/contracts': path.resolve(rootDir, 'packages/contracts'),
      'next/server': path.resolve(rootDir, 'apps/web/node_modules/next/server.js'),
    },
  },
  test: {
    // Testy działają wyłącznie na danych syntetycznych (SEC-AI-LLM-EGRESS): jawny tryb danych.
    env: { VOICE_DATA_MODE: 'synthetic' },
    testTimeout: 30000,
    fileParallelism: process.env.TEST_DB === 'true' ? false : true,
    maxWorkers: process.env.TEST_DB === 'true' ? 1 : undefined,
    // SEC-DEV-TARGET-GUARD (#375): testy bazodanowe tylko na lokalnym Supabase (SYNTHETIC_TARGETS).
    globalSetup: process.env.TEST_DB === 'true' ? ['tools/lib/db-test-target-guard.mjs'] : [],
    include: process.env.TEST_DB === 'true'
      ? ['tests/**/*.test.ts']
      : ['tests/logic/**/*.test.ts'],
  },
});
