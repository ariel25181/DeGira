import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { OpenCallsView } from '../../src/components/OpenCallsView.tsx';
import { CatalogView } from '../../src/components/CatalogView.tsx';
import { Header } from '../../src/components/Header.tsx';
import { SignOutConfirmModal } from '../../src/components/modals/SignOutConfirmModal.tsx';
import { TEST_ACCOUNTS } from '../../src/data/testAccounts.ts';

const mockClient = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  },
} as any;

const DirectEventsHarness: React.FC = () => {
  const { role, loginAsAccount, addNewVenue, eventProposals } = useApp();
  const [tab, setTab] = React.useState<'convocatorias' | 'cartelera'>('convocatorias');

  return (
    <div>
      <div data-testid="direct-harness-state">
        {role}|{eventProposals.length}
      </div>
      <button
        type="button"
        data-testid="harness-login-mus1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-mus-1')!)}
      >
        LoginMus1
      </button>
      <button
        type="button"
        data-testid="harness-login-bar1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-bar-1')!)}
      >
        LoginBar1
      </button>
      <button
        type="button"
        data-testid="harness-create-bar1-venue"
        onClick={() =>
          addNewVenue({
            name: 'Sala Directa Bar 1',
            address: 'Thames 1800',
            neighborhood: 'Palermo Soho',
            coverPhoto: 'https://example.com/v1.jpg',
            photos: ['https://example.com/v1.jpg'],
            capacity: 110,
            type: 'Club de Jazz',
            bio: 'Sala en vivo',
            backline: ['Batería', 'Piano'],
            acousticCharacteristics: 'Acústica tratada',
            hospitality: 'Camarín',
            venueCbuAlias: 'bar1.degira.mp',
          })
        }
      >
        CreateBar1Venue
      </button>
      <button type="button" data-testid="nav-convocatorias" onClick={() => setTab('convocatorias')}>
        Convocatorias
      </button>
      <button type="button" data-testid="nav-cartelera" onClick={() => setTab('cartelera')}>
        Cartelera
      </button>

      {tab === 'convocatorias' ? (
        <OpenCallsView onViewVenue={() => {}} onViewMusician={() => {}} />
      ) : (
        <CatalogView
          onViewVenue={() => {}}
          onViewMusician={() => {}}
        />
      )}
    </div>
  );
};

describe('Direct Events (Sin convocatoria), 5-business-day conversion, and SignOutConfirmModal UI', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('Musician creates a direct event, sees No aplica for calls, appears in Cartelera, and prefills opportunity conversion', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DirectEventsHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('open-create-direct-musician-event-btn'));
    });

    screen.getByTestId('create-direct-musician-modal');

    await act(async () => {
      fireEvent.change(screen.getByTestId('direct-mus-title-input'), {
        target: { value: 'Fiesta Clapper' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-type-input'), {
        target: { value: 'Fiesta temática con banda en vivo' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-lineup-input'), {
        target: { value: 'Clapper Band & DJ Invitado' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-name'), {
        target: { value: 'Club Lucero' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-address'), {
        target: { value: 'Gorriti 5500' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-submit-btn'));
    });

    assert.strictEqual(screen.queryByTestId('create-direct-musician-modal'), null);
    screen.getByTestId('musician-direct-events-section');
    screen.getByText('Fiesta Clapper');

    const naBlocks = screen.getAllByText(/No aplica — evento publicado directamente/i);
    assert.ok(naBlocks.length >= 1);

    // Check Cartelera visibility
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    screen.getByText('Fiesta Clapper');
    screen.getByText(/Evento Directo • Ticketera/i);

    // Switch back to Convocatorias and test prefilled conversion to Bar call
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });

    const convertBtn = screen.getByRole('button', { name: /Convocar bares \(Propuestas\)/i });
    await act(async () => {
      fireEvent.click(convertBtn);
    });

    screen.getByTestId('opp-prefill-banner');
    const oppTitleInput = screen.getByTestId('opp-title-input') as HTMLInputElement;
    assert.strictEqual(oppTitleInput.value, 'Fiesta Clapper');
  });

  it('Bar publishes a direct event without calls (No aplica) and converts it to open call within 5+ business days', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DirectEventsHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Proponer Nueva Fecha/i }));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('bar-create-mode-directo'));
    });

    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(/Ej: Noche de Jazz & Blues en Palermo/i), {
        target: { value: 'Noche Directa Bar' },
      });
      fireEvent.change(screen.getByTestId('bar-direct-event-type'), {
        target: { value: 'Recital cerrado' },
      });
      fireEvent.change(screen.getByTestId('bar-direct-lineup'), {
        target: { value: 'Trío Jazz Local' },
      });
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('bar-create-event-submit'));
    });

    screen.getByText('Noche Directa Bar');
    screen.getByText(/No aplica — evento publicado directamente/i);

    const convertBtn = screen.getByRole('button', { name: /Convocar músicos \(Propuestas\)/i });
    await act(async () => {
      fireEvent.click(convertBtn);
    });

    assert.strictEqual(screen.queryByText(/No aplica — evento publicado directamente/i), null);
    screen.getByText(/pasó a Convocatoria abierta/i);
  });

  it('SignOutConfirmModal asks confirmation and Header exposes Cerrar sesión without profile switching', async () => {
    let confirmCalls = 0;

    const SignOutHarness: React.FC = () => {
      const { loginAsAccount } = useApp();
      const [modalOpen, setModalOpen] = React.useState(false);

      return (
        <div>
          <button
            type="button"
            data-testid="login-bar-btn"
            onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-bar-1')!)}
          >
            Login
          </button>
          <Header
            isMobileFrame={false}
            setIsMobileFrame={() => {}}
            onOpenNotifications={() => {}}
            onRestartTour={() => {}}
            onSignOut={() => setModalOpen(true)}
            onSelectTab={() => {}}
          />
          <SignOutConfirmModal
            isOpen={modalOpen}
            onCancel={() => setModalOpen(false)}
            onConfirm={() => {
              confirmCalls += 1;
              setModalOpen(false);
            }}
          />
        </div>
      );
    };

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <SignOutHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('login-bar-btn'));
    });

    assert.strictEqual(screen.queryByText(/Cambiar Cuenta/i), null);
    assert.strictEqual(screen.queryByText(/Cambiar de perfil/i), null);

    await act(async () => {
      fireEvent.click(screen.getByTestId('header-signout-btn'));
    });

    screen.getByTestId('signout-confirm-modal');
    screen.getByText(/¿Estás seguro de que querés cerrar sesión\?/i);

    // Cancel keeps session open
    await act(async () => {
      fireEvent.click(screen.getByTestId('signout-cancel-btn'));
    });
    assert.strictEqual(confirmCalls, 0);
    assert.strictEqual(screen.queryByTestId('signout-confirm-modal'), null);

    // Confirm triggers callback
    await act(async () => {
      fireEvent.click(screen.getByTestId('header-signout-btn'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('signout-confirm-btn'));
    });
    assert.strictEqual(confirmCalls, 1);
  });
});
