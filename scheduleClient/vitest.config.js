/**
 * @fileoverview Vitest configuration for the project, including plugins, test environment, and coverage settings.
 * @module vitest.config.js
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'tests/**/*.test.{js,jsx}'],
    coverage: {
      provider: 'istanbul',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/main.jsx', 'src/test/**'],
    },
  },
});