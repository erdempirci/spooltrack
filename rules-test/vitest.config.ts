import { defineConfig } from 'vitest/config';

// Separate config: these tests need the Firestore emulator (see firestore.rules.test.ts).
export default defineConfig({
  test: {
    include: ['rules-test/**/*.test.ts'],
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
