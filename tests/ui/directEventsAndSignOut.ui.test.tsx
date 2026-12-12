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

  it('clarifies ticket percentage beneficiary (Musician vs Bar) and supports changing event photo in creation, Convocatorias, and Cartelera', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DirectEventsHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    // 1. Musician creates a direct event with custom photo and Bar-selected ticket percentage
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('open-create-direct-musician-event-btn'));
    });

    await act(async () => {
      fireEvent.change(screen.getByTestId('direct-mus-title-input'), {
        target: { value: 'Show Foto y Porcentaje' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-type-input'), {
        target: { value: 'Acústico' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-lineup-input'), {
        target: { value: 'Dúo Sur' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-name'), {
        target: { value: 'Café Vinilo' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-address'), {
        target: { value: 'Estados Unidos 2483' },
      });
    });

    // Change photo via URL in Musician modal
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-photo-toggle-url-btn'));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('direct-mus-photo-url-input'), {
        target: { value: 'https://example.com/custom-mus-event.jpg' },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-photo-apply-url-btn'));
    });
    assert.strictEqual(
      (screen.getByTestId('direct-mus-photo-preview') as HTMLImageElement).src,
      'https://example.com/custom-mus-event.jpg'
    );

    // Switch economic mode to Porcentaje de entradas and select Bar / Anfitrión beneficiary (65% Bar -> 35% Músico)
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-econ-mode-porcentaje_entradas'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-econ-pct-beneficiary-bar'));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('direct-mus-econ-pct-value'), {
        target: { value: '65' },
      });
    });

    assert.strictEqual(screen.queryByTestId('direct-mus-econ-pct-split-summary'), null);

    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-submit-btn'));
    });

    // Card summary clarifies who receives the percentage without complementary split
    const pctBadges = screen.getAllByText(/65% de entradas para el bar/i);
    assert.ok(pctBadges.length >= 1);
    for (const el of pctBadges) {
      assert.doesNotMatch(el.textContent || '', /35%\s*músico/i);
    }

    // Switch to Cartelera and verify image + inline "Cambiar foto"
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });

    const catalogPhoto = document.querySelector('[data-testid^="catalog-event-photo-"]') as HTMLImageElement | null;
    assert.ok(catalogPhoto);
    assert.strictEqual(catalogPhoto!.src, 'https://example.com/custom-mus-event.jpg');

    const editCatalogBtn = document.querySelector('[data-testid^="catalog-edit-event-photo-btn-"]') as HTMLElement | null;
    assert.ok(editCatalogBtn);
    const eventId = editCatalogBtn!.getAttribute('data-testid')!.replace('catalog-edit-event-photo-btn-', '');

    await act(async () => {
      fireEvent.click(editCatalogBtn!);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`catalog-edit-photo-${eventId}-toggle-url-btn`));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId(`catalog-edit-photo-${eventId}-url-input`), {
        target: { value: 'https://example.com/updated-cartelera-photo.jpg' },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`catalog-edit-photo-${eventId}-apply-url-btn`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`catalog-save-event-photo-btn-${eventId}`));
    });

    assert.strictEqual(
      (screen.getByTestId(`catalog-event-photo-${eventId}`) as HTMLImageElement).src,
      'https://example.com/updated-cartelera-photo.jpg'
    );

    // 2. Bar creates an event in Convocatoria mode with Bar-beneficiary percentage and changes photo in OpenCallsView
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Proponer Nueva Fecha/i }));
    });

    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(/Ej: Noche de Jazz & Blues en Palermo/i), {
        target: { value: 'Ciclo Bar Porcentaje' },
      });
    });

    // Switch Bar Convocatoria payment mode to Porcentaje de entradas & pick Bar beneficiary
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Porcentaje de entradas/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('create-event-pct-beneficiary-bar'));
    });
    const barPctSummary = screen.getByTestId('create-event-pct-summary');
    assert.match(barPctSummary.textContent || '', /para el bar/i);

    await act(async () => {
      fireEvent.click(screen.getByTestId('bar-create-event-submit'));
    });

    screen.getByText('Ciclo Bar Porcentaje');
    const barEditPhotoBtn = document.querySelector('[data-testid^="edit-event-photo-btn-"]') as HTMLElement | null;
    assert.ok(barEditPhotoBtn);
    const barEventId = barEditPhotoBtn!.getAttribute('data-testid')!.replace('edit-event-photo-btn-', '');

    await act(async () => {
      fireEvent.click(barEditPhotoBtn!);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`event-edit-photo-${barEventId}-toggle-url-btn`));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId(`event-edit-photo-${barEventId}-url-input`), {
        target: { value: 'https://example.com/bar-updated-photo.jpg' },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`event-edit-photo-${barEventId}-apply-url-btn`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`save-event-photo-btn-${barEventId}`));
    });

    assert.strictEqual(
      (screen.getByTestId(`event-card-photo-${barEventId}`) as HTMLImageElement).src,
      'https://example.com/bar-updated-photo.jpg'
    );

    // 3. Musician opens bid modal on the percentage-based Bar event and sees explicit % split (never $ 0)
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    const bidButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    await act(async () => {
      fireEvent.click(bidButtons[0]);
    });

    const bidSummary = screen.getByTestId('musician-bid-summary');
    assert.match(bidSummary.textContent || '', /para el bar/i);
    assert.doesNotMatch(bidSummary.textContent || '', /\$\s*0\b/);
    const agreeCard = screen.getByTestId('cachet-mode-agree');
    assert.match(agreeCard.textContent || '', /para el bar/i);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Bar/i }));
    });
    screen.getByText(/¡Propuesta enviada al bar!/i);
  });
});
