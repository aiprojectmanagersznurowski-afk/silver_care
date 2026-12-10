/**
 * globalSetup Vitesta dla `pnpm test:db` (TEST_DB=true), SEC-DEV-TARGET-GUARD (#375).
 * Ponad 80 plików tests/db łączy się z DATABASE_URL; ta kontrola zatrzymuje cały przebieg,
 * zanim którykolwiek z nich otworzy połączenie z bazą spoza SYNTHETIC_TARGETS.
 */
import { assertSyntheticTarget } from './synthetic-target.mjs'

export default function setup() {
  assertSyntheticTarget({ dbUrl: process.env.DATABASE_URL, need: ['db'] })
}
