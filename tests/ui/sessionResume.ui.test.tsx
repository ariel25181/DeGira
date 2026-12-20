import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import App from '../../src/App.tsx';
import { saveActiveSession, getActiveSession } from '../../src/lib/degiraSession.ts';

describe('SessionResumeModal on app reopen', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('asks whether to continue logged in when reopening with an active 24h session, and resumes on confirm', async () => {
    saveActiveSession({
      role: 'bar',
      userName: 'Bar Test 1',
      userEmail: 'bar1@degira.com.ar',
      remember24h: true,
    });
    localStorage.setItem('suena_ba_v3_role', 'bar');
    // Simulate closing and reopening the app (new tab -> empty sessionStorage)
    sessionStorage.clear();

    await act(async () => {
      render(<App />);
    });

    const dialog = screen.getByTestId('session-resume-modal');
    within(dialog).getByText('¿Querés seguir logueado?');
    within(dialog).getByText('Bar Test 1');
    within(dialog).getByText('Anfitrión');
    within(dialog).getByText('bar1@degira.com.ar');
    within(dialog).getByText(/restantes/i);
    // Confirm no close X button at the top
    assert.strictEqual(within(dialog).queryByLabelText(/Cerrar/i), null);

    await act(async () => {
      fireEvent.click(within(dialog).getByTestId('session-resume-continue-btn'));
    });

    assert.strictEqual(screen.queryByTestId('session-resume-modal'), null);
    assert.strictEqual(screen.queryByText('¿Cómo vas a ingresar a DeGira?'), null);
    assert.ok(getActiveSession());
  });

  it('clears active session and opens OnboardingFlow when user clicks Cambiar de cuenta', async () => {
    saveActiveSession({
      role: 'musico',
      userName: 'Músico Test 1',
      userEmail: 'musico1@degira.com.ar',
      remember24h: true,
    });
    localStorage.setItem('suena_ba_v3_role', 'musico');
    sessionStorage.clear();

    await act(async () => {
      render(<App />);
    });

    const dialog = screen.getByTestId('session-resume-modal');
    within(dialog).getByText('Músico Test 1');

    await act(async () => {
      fireEvent.click(within(dialog).getByTestId('session-resume-switch-btn'));
    });

    assert.strictEqual(screen.queryByTestId('session-resume-modal'), null);
    assert.strictEqual(getActiveSession(), null);
    screen.getByText('¿Cómo vas a ingresar a DeGira?');
  });

  it('goes directly to OnboardingFlow without prompt when session expired', async () => {
    localStorage.setItem(
      'degira:active_session:v2',
      JSON.stringify({
        role: 'bar',
        userName: 'Bar Test 1',
        userEmail: 'bar1@degira.com.ar',
        remember24h: true,
        expiresAt: Date.now() - 60_000,
        loginTimestamp: Date.now() - 86_400_000 - 60_000,
      })
    );
    sessionStorage.clear();

    await act(async () => {
      render(<App />);
    });

    assert.strictEqual(screen.queryByTestId('session-resume-modal'), null);
    screen.getByText('¿Cómo vas a ingresar a DeGira?');
  });
});
