/**
 * @fileoverview Unit tests for authentication store and routing helpers, ensuring correct behavior of auth persistence and route guards.
 * @module tests/unit/authAndRouting.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */


import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import useAuthStore from '../../src/store/authStore';
import { homePathFor, ROLES, MANAGER_ROLES } from '../../src/utils/roles';
import { getErrorMessage } from '../../src/utils/getErrorMessage';
import { getNotificationRoute } from '../../src/utils/notificationNavigation';
import AuthGuard from '../../src/routes/AuthGuard';
import RoleGuard from '../../src/routes/RoleGuard';

describe('authStore & routing helpers', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('persists and clears account and token in authStore', () => {
    useAuthStore.getState().login({ username: 'jdoe', accountType: 'Manager' }, 'jwt-123');
    expect(useAuthStore.getState().token).toBe('jwt-123');
    expect(localStorage.getItem('authToken')).toBe('jwt-123');

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().token).toBeNull();
    expect(localStorage.getItem('authToken')).toBeNull();
  });

  it('extracts API error messages and network fallbacks', () => {
    expect(getErrorMessage({ response: { data: { message: 'Shift overlap' } } })).toBe('Shift overlap');
    expect(getErrorMessage({ request: {} })).toContain("Couldn't reach the server");
    expect(getErrorMessage(new Error('Boom'), 'Fallback')).toBe('Fallback');
  });

  it('maps notification types to expected application routes', () => {
    expect(getNotificationRoute({ type: 'SWAP_RECEIVED' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'TIME_OFF_REQUESTED' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'UNKNOWN' }, 'Manager')).toBe('/workers');
  });

  it('redirects unauthenticated users in AuthGuard and unauthorized roles in RoleGuard', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/" element={<div>Login Page</div>} />
          <Route
            path="/dashboard"
            element={
              <AuthGuard>
                <RoleGuard allow={MANAGER_ROLES}>
                  <div>Manager Dashboard</div>
                </RoleGuard>
              </AuthGuard>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('renders protected content when role is permitted', () => {
    useAuthStore.getState().login({ username: 'mgr1', accountType: ROLES.MANAGER }, 'valid-token');

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/" element={<div>Login Page</div>} />
          <Route
            path="/dashboard"
            element={
              <AuthGuard>
                <RoleGuard allow={MANAGER_ROLES}>
                  <div>Manager Dashboard</div>
                </RoleGuard>
              </AuthGuard>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Manager Dashboard')).toBeInTheDocument();
    expect(homePathFor(ROLES.MANAGER)).toBe('/workers');
  });
});