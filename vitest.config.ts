import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
    // A zone ahead of UTC, so that local and UTC dates differ around midnight.
    env: { TZ: 'Europe/Warsaw' },
  },
});
