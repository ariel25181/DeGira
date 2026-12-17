import './setup.ts';
import React, { useState } from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, within, cleanup, act } from '@testing-library/react';
import { OnboardingFlow } from '../../src/components/flow/OnboardingFlow.tsx';
import { ActivityToolbar, RoleIconMenuModal, ROLE_ACTIVITIES } from '../../src/components/flow/RoleActivityNav.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { __resetPWAInstallStateForTest } from '../../src/hooks/usePWAInstall.ts';
import { TEST_ACCOUNTS } from '../../src/data/testAccounts.ts';
import type { UserRole } from '../../src/types/index.ts';

// Mock minimal Supabase client for testing
const mockClient = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ error: null, data: { session: { user: { id: 'test-user' } } } }),
    signOut: async () => {},
  },
} as any;

describe('OnboardingFlow Step-by-Step Flow', () => {
  afterEach(() => {
    cleanup();
  });
  it('Paso 1: Asks profile first with Anfitrión, Músico, and Público options', async () => {
    let completedRole: UserRole | null = null;
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={(r) => { completedRole = r; }} />
        </SessionProvider>
      );
    });

    // Verify Title
    screen.getByText('¿Cómo vas a ingresar a DeGira?');

    // Verify 3 options
    screen.getByText('Soy Anfitrión');
    screen.getByText('Soy Músico o Banda');
    screen.getByText('Soy Público General');
  });

  it('Paso 2: Selecting profile prompts for login/signup account creation', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={() => {}} />
        </SessionProvider>
      );
    });

    // Click "Soy Anfitrión"
    await act(async () => {
      fireEvent.click(screen.getByText('Soy Anfitrión'));
    });

    // Should now be on Auth screen
    screen.getByText('Iniciar Sesión en DeGira');
    assert.ok(screen.getAllByText('Anfitrión').length >= 1);
    assert.strictEqual(screen.queryByText(/Nube compartida/i), null);
    assert.strictEqual(screen.queryByText(/demostración/i), null);
    assert.strictEqual(screen.queryByText(/Modo Bar/i), null);
    assert.strictEqual(screen.queryByText(/Ingreso rápido/i), null);
    assert.strictEqual(screen.queryByText(/Paso \d de 3/i), null);
    assert.strictEqual(screen.queryByRole('button', { name: /Cerrar ventana/i }), null);
    screen.getByText('Ya tengo cuenta');
    screen.getByText('Crear nueva cuenta');

    // Test toggle to Signup
    await act(async () => {
      fireEvent.click(screen.getByText('Crear nueva cuenta'));
    });
    screen.getByText('Crear tu Cuenta en DeGira');
    screen.getByText('Nombre del Espacio o Anfitrión');

    // Test back button returns to Role Selection
    await act(async () => {
      fireEvent.click(screen.getByText('Cambiar perfil'));
    });
    screen.getByText('¿Cómo vas a ingresar a DeGira?');
  });

  it('Paso 2: Shows only test accounts matching the selected role (bar, musico, espectador)', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={() => {}} />
        </SessionProvider>
      );
    });

    const roleChecks: Array<{ role: UserRole; buttonLabel: string }> = [
      { role: 'bar', buttonLabel: 'Soy Anfitrión' },
      { role: 'musico', buttonLabel: 'Soy Músico o Banda' },
      { role: 'espectador', buttonLabel: 'Soy Público General' },
    ];

    for (const { role, buttonLabel } of roleChecks) {
      await act(async () => {
        fireEvent.click(screen.getByText(buttonLabel));
      });

      const list = screen.getByTestId('onboarding-test-accounts-list');
      const expected = TEST_ACCOUNTS.filter((acc) => acc.role === role);
      const excluded = TEST_ACCOUNTS.filter((acc) => acc.role !== role);

      assert.ok(expected.length > 0, `Expected at least one test account for role ${role}`);
      for (const acc of expected) {
        within(list).getByTestId(`test-account-row-${acc.id}`);
      }
      for (const acc of excluded) {
        assert.strictEqual(
          within(list).queryByTestId(`test-account-row-${acc.id}`),
          null,
          `Account ${acc.id} (${acc.role}) must not appear when ${role} is selected`
        );
      }

      await act(async () => {
        fireEvent.click(screen.getByText('Cambiar perfil'));
      });
    }
  });

  it('Paso 3: Completing auth advances to role-tailored Guided Tour', async () => {
    let completedRole: UserRole | null = null;
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={(r) => { completedRole = r; }} />
        </SessionProvider>
      );
    });

    // Select Músico
    await act(async () => {
      fireEvent.click(screen.getByText('Soy Músico o Banda'));
    });

    // Enter using the first matching test account to proceed to Tour
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Entrar/i })[0]);
    });

    // Guided Tour is displayed with screen-by-screen video & Spanish voice controls
    screen.getByText(/Tour Guiado: Músico o Banda/);
    screen.getByTestId('tour-video-player');
    screen.getByTestId('tour-voice-toggle');
    screen.getByText(/Postulate a fechas de anfitriones/, { selector: 'h3' });

    // Step through the tour
    const nextBtn = screen.getByText('Siguiente paso');
    await act(async () => {
      fireEvent.click(nextBtn);
    });
    screen.getByText(/Creá tu oportunidad para anfitriones/, { selector: 'h3' });

    // Test going backward in tour
    const prevBtn = screen.getByText('Anterior');
    await act(async () => {
      fireEvent.click(prevBtn);
    });
    screen.getByText(/Postulate a fechas de anfitriones/, { selector: 'h3' });

    // Skip to finish or finish tour
    await act(async () => {
      fireEvent.click(screen.getByText('Saltar tour'));
    });
    assert.strictEqual(completedRole, 'musico');
  });

  it('Paso 3: checking "No volver a mostrar este tour al ingresar" skips Step 3 on future logins while explicit Tour still opens', async () => {
    localStorage.clear();
    let completedRole: UserRole | null = null;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={(r) => { completedRole = r; }} />
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByText('Soy Músico o Banda'));
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Entrar/i })[0]);
    });

    const hideCheckbox = screen.getByTestId('tour-hide-checkbox') as HTMLInputElement;
    assert.strictEqual(hideCheckbox.checked, false);

    await act(async () => {
      fireEvent.click(hideCheckbox);
    });
    assert.strictEqual(hideCheckbox.checked, true);
    assert.strictEqual(localStorage.getItem('degira:hide_tour:v1'), 'true');

    await act(async () => {
      fireEvent.click(screen.getByText('Saltar tour'));
    });
    assert.strictEqual(completedRole, 'musico');

    cleanup();
    completedRole = null;

    // Second onboarding: Step 2 completes straight to onComplete without rendering Step 3
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={(r) => { completedRole = r; }} />
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByText('Soy Anfitrión'));
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Entrar/i })[0]);
    });

    assert.strictEqual(completedRole, 'bar');
    assert.strictEqual(screen.queryByText(/Tour Guiado/), null);

    cleanup();

    // Explicit Tour button (startAtTour=true) still opens the tour
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow onComplete={() => {}} startAtTour={true} initialRole="bar" />
        </SessionProvider>
      );
    });
    screen.getByText(/Tour Guiado: Anfitrión/);
  });
});

describe('ActivityToolbar & RoleIconMenuModal', () => {
  afterEach(() => {
    cleanup();
  });
  it('ActivityToolbar allows sequential forward and backward navigation', () => {
    function TestNavigator() {
      const [tab, setTab] = useState('convocatorias');
      const [menuOpen, setMenuOpen] = useState(false);
      return (
        <div>
          <ActivityToolbar
            role="bar"
            activeTab={tab}
            onSelectTab={setTab}
            onOpenIconMenu={() => setMenuOpen(true)}
          />
          <div data-testid="current-tab">{tab}</div>
          {menuOpen && <div data-testid="menu-is-open">Menu Abierto</div>}
        </div>
      );
    }

    render(<TestNavigator />);

    // Starts at convocatorias
    assert.strictEqual(screen.getByTestId('current-tab').textContent, 'convocatorias');

    // Backward should be disabled on first activity
    const prevBtn = screen.getByRole('button', { name: /Atrás/ });
    assert.strictEqual((prevBtn as HTMLButtonElement).disabled, true);

    // Click Adelante -> moves directly to perfil (since Bar has 2 activities: Mis Eventos and Mi Bar & Sala)
    const nextBtn = screen.getByRole('button', { name: /Adelante/ });
    fireEvent.click(nextBtn);
    assert.strictEqual(screen.getByTestId('current-tab').textContent, 'perfil');

    // Now Backward is enabled -> click Atrás -> moves back to convocatorias
    assert.strictEqual((prevBtn as HTMLButtonElement).disabled, false);
    fireEvent.click(prevBtn);
    assert.strictEqual(screen.getByTestId('current-tab').textContent, 'convocatorias');
  });

  it('RoleIconMenuModal renders all activities for the role and triggers Cerrar sesión instead of role switching', () => {
    let selected: string | null = null;
    let tourRestarted = false;
    let signedOut = false;

    render(
      <RoleIconMenuModal
        isOpen={true}
        onClose={() => {}}
        role="bar"
        activeTab="convocatorias"
        onSelectTab={(id) => { selected = id; }}
        onRestartTour={() => { tourRestarted = true; }}
        onSignOut={() => { signedOut = true; }}
      />
    );

    // Check modal contents (2 focused activities for Bar; Postulaciones is integrated in Mis Eventos)
    screen.getByText('Menú de Actividades');
    screen.getByText('Modo Anfitrión');
    screen.getByText('Mis Eventos & Estados');
    screen.getByText('Mi Cuenta');
    assert.strictEqual(screen.queryByText('Postulaciones de Músicos'), null);
    assert.strictEqual(screen.queryByText('Cambiar Rol'), null);

    // Click on an activity card
    fireEvent.click(screen.getByText('Mi Cuenta'));
    assert.strictEqual(selected, 'perfil');

    // Test actions
    fireEvent.click(screen.getByText('Tour'));
    assert.strictEqual(tourRestarted, true);

    fireEvent.click(screen.getByText('Cerrar sesión'));
    assert.strictEqual(signedOut, true);
  });

  it('renders Compartir and Feedback buttons in OnboardingFlow and triggers callbacks', async () => {
    let shareTriggered = false;
    let feedbackTriggered = false;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <OnboardingFlow
            onComplete={() => {}}
            onOpenShare={() => { shareTriggered = true; }}
            onOpenFeedback={() => { feedbackTriggered = true; }}
          />
        </SessionProvider>
      );
    });

    // Verify share elements are visible on Step 1
    screen.getByText('¿Querés invitar a tu banda, colegas o un anfitrión?');
    const shareBtns = screen.getAllByRole('button', { name: /Compartir/i });
    assert.ok(shareBtns.length >= 2, 'Should have header and card share buttons');

    // Click share button
    await act(async () => {
      fireEvent.click(shareBtns[0]);
    });
    assert.strictEqual(shareTriggered, true);

    // Click feedback button
    const feedbackBtn = screen.getByRole('button', { name: /Reportar bug o enviar feedback/i });
    await act(async () => {
      fireEvent.click(feedbackBtn);
    });
    assert.strictEqual(feedbackTriggered, true);
  });

  it('shows Instalar App icon and banner on initial entry, opens guide modal, and hides in standalone mode', async () => {
    const origMatchMedia = window.matchMedia;
    try {
      (window as any).matchMedia = () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      });
      __resetPWAInstallStateForTest();

      await act(async () => {
        render(
          <SessionProvider client={mockClient}>
            <OnboardingFlow onComplete={() => {}} />
          </SessionProvider>
        );
      });

      // Install button in header + banner card in Step 1 should be immediately visible
      const headerInstallBtn = screen.getByRole('button', { name: /Instalar aplicación/i });
      screen.getByText('Instalá la App DeGira');
      screen.getByRole('button', { name: /Instalar App/i });

      // Clicking opens the install guide modal when beforeinstallprompt hasn't fired
      await act(async () => {
        fireEvent.click(headerInstallBtn);
      });
      screen.getByText('Instalar DeGira en tu Celular');
      screen.getByText(/En Android \(Chrome \/ Edge \/ Brave\):/);
      screen.getByText(/En iPhone \(Safari\):/);

      await act(async () => {
        fireEvent.click(screen.getByText('Entendido'));
      });
      assert.strictEqual(screen.queryByText('Instalar DeGira en tu Celular'), null);

      cleanup();

      // In standalone mode, install controls should be hidden
      (window as any).matchMedia = () => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {},
      });
      __resetPWAInstallStateForTest();

      await act(async () => {
        render(
          <SessionProvider client={mockClient}>
            <OnboardingFlow onComplete={() => {}} />
          </SessionProvider>
        );
      });
      assert.strictEqual(screen.queryByRole('button', { name: /Instalar aplicación/i }), null);
      assert.strictEqual(screen.queryByText('Instalá la App DeGira'), null);
    } finally {
      (window as any).matchMedia = origMatchMedia;
      __resetPWAInstallStateForTest();
    }
  });
});
