/**
 * @fileoverview Setup for unit tests, including cleanup and global mocks.
 * @module src/test/setup.js
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

if (!window.confirm) {
  window.confirm = vi.fn(() => true);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});