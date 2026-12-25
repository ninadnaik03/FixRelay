import { defineConfig } from 'vitest/config';

// Benchmark integrity checks and the real MongoDB startup probe need more than Vitest's 5s default.
export default defineConfig({ test: { include: ['server/test/**/*.test.js'], maxWorkers: 2, testTimeout: 15000 } });
