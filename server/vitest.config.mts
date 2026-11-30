/**
 * @fileoverview Vitest configuration for the server-side testing environment, specifying test settings, coverage thresholds, and file inclusion/exclusion patterns.
 * @module vitest.config.mts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.6
 */



import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'istanbul',
      include: ['src/**/*.ts'],
      exclude: [
        'src/index.ts',
        'src/seeds/**',
        'src/@types/**',
        'src/utils/mongo.ts',
        'src/constants/**',
        'src/routes/auditLogRoutes.ts',
        'src/routes/managerRoutes.ts',
        'src/routes/notificationRoutes.ts',
        'src/routes/proficiencyRoutes.ts',
        'src/routes/scheduleRequestRoutes.ts',
        'src/routes/shiftRoutes.ts',
        'src/routes/workerRoutes.ts',
        'src/routes/workStationRoutes.ts',
        'src/routes/auditLogRoutes.ts',
        'src/routes/dashboardRoutes.ts',
        'src/routes/managerRoutes.ts',
      ],
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 75,
        branches: 58,
      },
    },
  },
});