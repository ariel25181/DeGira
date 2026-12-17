import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { OpenCallsView } from '../../src/components/OpenCallsView.tsx';
import { CatalogView } from '../../src/components/CatalogView.tsx';
import { AgreementsAndReviewsView } from '../../src/components/AgreementsAndReviewsView.tsx';
import { ProfileView } from '../../src/components/ProfileView.tsx';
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

const OpportunityFlowHarness: React.FC = () => {
  const { role, loginAsAccount, musicianOpportunities, eventProposals, addNewVenue } = useApp();
  const [tab, setTab] = React.useState<'convocatorias' | 'acuerdos' | 'cartelera' | 'perfil'>(
    'convocatorias'
  );

  return (
    <div>
      <div data-testid="harness-state">
        {role}|{musicianOpportunities.length}|{eventProposals.length}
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
            name: 'Sala Jazz Bar 1',
            address: 'Honduras 4800',
            neighborhood: 'Palermo Soho',
            coverPhoto: 'https://example.com/v1.jpg',
            photos: ['https://example.com/v1.jpg'],
            capacity: 90,
            type: 'Club de Jazz',
            bio: 'Sala de música en vivo',
            backline: ['Piano', 'Batería'],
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
      <button type="button" data-testid="nav-acuerdos" onClick={() => setTab('acuerdos')}>
        Acuerdos
      </button>
      <button type="button" data-testid="nav-cartelera" onClick={() => setTab('cartelera')}>
        Cartelera
      </button>
      <button type="button" data-testid="nav-perfil" onClick={() => setTab('perfil')}>
        Perfil
      </button>

      {tab === 'convocatorias' && (
        <OpenCallsView onViewVenue={() => {}} onViewMusician={() => {}} />
      )}
      {tab === 'acuerdos' && (
        <AgreementsAndReviewsView
          onOpenReviewModal={() => {}}
          onViewVenue={() => {}}
          onViewMusician={() => {}}
        />
      )}
      {tab === 'cartelera' && (
        <CatalogView onViewVenue={() => {}} onViewMusician={() => {}} />
      )}
      {tab === 'perfil' && <ProfileView />}
    </div>
  );
};

describe('Musician Opportunity Bidirectional UI Flow & Creator Final Approval', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('enforces single create button, simplified 7-field form, turn-based Bar proposal & counter, Creator Final Approval, Musician Cartelera publish, and Borderaux', async () => {
    localStorage.clear();
    render(
      <SessionProvider client={mockClient}>
        <AppProvider>
          <OpportunityFlowHarness />
        </AppProvider>
      </SessionProvider>
    );

    // Register owned venue for Bar 1
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });

    // 1. Login as Musician 1 and verify single Create button (no duplicate button in empty state)
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    assert.equal(screen.queryByText(/Crear primera oportunidad para bares/i), null);
    assert.equal(screen.getAllByTestId('open-create-opportunity-btn').length, 1);

    await act(async () => {
      fireEvent.click(screen.getByTestId('open-create-opportunity-btn'));
    });

    // Fill simplified 7 fields: title, members, equipment, demo links (2), profile preview visible, 2 dates x 2 slots, payment mode
    fireEvent.change(screen.getByTestId('opp-title-input'), {
      target: { value: 'Noche Experimental en Baires' },
    });
    fireEvent.change(screen.getByTestId('opp-members-input'), {
      target: { value: '4' },
    });
    fireEvent.change(screen.getByTestId('opp-tech-req'), {
      target: { value: '2 guitarras, bajo, batería y 3 mics' },
    });
    fireEvent.change(screen.getByTestId('opp-demo-link-0'), {
      target: { value: 'https://open.spotify.com/track/demo1' },
    });
    fireEvent.click(screen.getByTestId('opp-add-demo-btn'));
    fireEvent.change(screen.getByTestId('opp-demo-link-1'), {
      target: { value: 'https://youtube.com/watch?v=demo2' },
    });
    assert.ok(screen.getByTestId('opp-musician-profile-preview'));

    // Add 2nd date option & 2nd slot on first date
    fireEvent.click(screen.getByTestId('opp-add-date-btn'));
    fireEvent.click(screen.getByTestId('opp-add-slot-btn-0'));

    // Verify musician ONLY sees $0 options (fijo with free/gorra or a_la_gorra), never paid ticket percentage
    assert.ok(screen.getByTestId('opp-econ-mode-fijo'));
    assert.ok(screen.getByTestId('opp-econ-mode-a_la_gorra'));
    assert.equal(screen.queryByTestId('opp-econ-mode-porcentaje_entradas'), null);
    assert.equal(screen.queryByTestId('opp-econ-mode-mixto'), null);
    assert.equal(screen.queryByTestId('opp-econ-mode-a_definir'), null);

    // Selecting A la gorra shows Entrada gratis ($ 0) as the only option
    fireEvent.click(screen.getByTestId('opp-econ-mode-a_la_gorra'));
    assert.ok(screen.getByTestId('opp-econ-gorra-only-free'));
    assert.equal(screen.queryByTestId('opp-econ-entry-paga'), null);

    await act(async () => {
      fireEvent.click(screen.getByTestId('opp-publish-btn'));
    });

    // Appears under Mis Oportunidades and NOT in Cartelera
    assert.ok(screen.getByText('Noche Experimental en Baires'));
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // 2. Bar opens Oportunidades de Músicos, submits v1 proposing paid entry $5.000 + porcentaje
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });

    assert.ok(screen.getByText('Noche Experimental en Baires'));
    const proposeBtnBefore = screen.getByRole('button', {
      name: /Enviar propuesta con mi local/i,
    }) as HTMLButtonElement;
    assert.equal(proposeBtnBefore.disabled, false);

    await act(async () => {
      fireEvent.click(proposeBtnBefore);
    });

    // Bar clicks "Contraproponer modalidad de pago" to propose paid ticket $5.000 + porcentaje
    fireEvent.click(screen.getByTestId('bar-decision-counter-pay'));
    assert.ok(screen.getByTestId('prop-econ-mode-fijo'));
    assert.ok(screen.getByTestId('prop-econ-mode-a_la_gorra'));
    assert.ok(screen.getByTestId('prop-econ-mode-porcentaje_entradas'));
    assert.equal(screen.queryByTestId('prop-econ-mode-mixto'), null);
    fireEvent.click(screen.getByTestId('prop-econ-mode-porcentaje_entradas'));
    fireEvent.click(screen.getByTestId('prop-econ-ticket-preset-5000'));
    assert.equal((screen.getByTestId('prop-econ-ticket-price') as HTMLInputElement).value, '5000');

    assert.ok(screen.getByTestId('proposal-venue-select'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('submit-bar-proposal-btn'));
    });

    // Bar MUST wait for Musician on v1 — NO Accept button allowed on own v1, AND "Enviar propuesta con mi local" MUST be disabled!
    assert.equal(screen.queryByRole('button', { name: /Aceptar condiciones v1/i }), null);
    assert.ok(screen.getByText(/Esperando revisión del músico/i));
    const proposeBtnAfter = screen.getByRole('button', {
      name: /Enviar propuesta con mi local/i,
    }) as HTMLButtonElement;
    assert.equal(proposeBtnAfter.disabled, true);
    assert.ok(screen.getByText(/Ya enviaste una propuesta pendiente de revisión/i));

    // 3. Musician counters v2 (Caché fijo: $75,000, keeping Bar's paid entry) -> Bar accepts v2 -> Musician gives Creator Final Approval
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Contraofertar pago/i }));
    });

    fireEvent.click(screen.getByTestId('prop-econ-mode-fijo'));
    fireEvent.change(screen.getByTestId('prop-econ-fixed-cachet'), {
      target: { value: '75000' },
    });
    fireEvent.change(screen.getByTestId('proposal-note-input'), {
      target: { value: 'Preferimos caché fijo de $75.000' },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('submit-bar-proposal-btn'));
    });

    assert.ok(screen.getAllByText(/v2/i).length >= 1);
    assert.ok(screen.getByText(/Esperando respuesta del anfitrión/i));

    // Bar -> Acuerdos -> Oportunidades -> Bar accepts v2 (returns to Musician)
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-acuerdos'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('agreements-tab-opportunities'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Aceptar condiciones v2/i }));
    });
    assert.ok(screen.getByText(/Aceptaste — esperando aprobación final del músico/i));

    // Still NOT in Cartelera until approved and published!
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // Musician gives Creator Final Approval on v2 -> EventProposal created in 'para_publicar'
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Aprobar y confirmar v2/i }));
    });

    // Still NOT in Cartelera while in 'para_publicar'
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // Paid show: Musician sees Bar-only publication notice (cannot self-publish paid events)
    fireEvent.click(screen.getByTestId('nav-convocatorias'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    assert.equal(screen.queryByRole('button', { name: /Publicar en Cartelera/i }), null);
    assert.ok(document.querySelector('[data-testid^="opp-confirmed-paid-bar-only-"]'));

    // 4. Bar publishes the confirmed paid event to Cartelera and checks Borderaux & Balance
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Publicar en Cartelera/i }));
    });

    // Now it MUST appear in public Cartelera!
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.ok(screen.getByText('Noche Experimental en Baires'));

    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-perfil'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-events-tab'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Borderaux & Balance/i }));
    });
    assert.ok(screen.getAllByText('Noche Experimental en Baires').length >= 1);
    assert.ok(screen.getByText(/Origen: Músico \(Oportunidad • v2\)/i));
  });

  it('archives withdrawn opportunity for everyone even during active negotiation', async () => {
    localStorage.clear();
    render(
      <SessionProvider client={mockClient}>
        <AppProvider>
          <OpportunityFlowHarness />
        </AppProvider>
      </SessionProvider>
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('open-create-opportunity-btn'));
    });

    fireEvent.change(screen.getByTestId('opp-title-input'), {
      target: { value: 'Show Retirado En Negociacion' },
    });
    fireEvent.change(screen.getByTestId('opp-demo-link-0'), {
      target: { value: 'https://open.spotify.com/track/demo-withdraw' },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('opp-publish-btn'));
    });

    // Bar sends proposal
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar propuesta con mi local/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('submit-bar-proposal-btn'));
    });

    // Musician withdraws opportunity -> archived for everyone
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Retirar oportunidad/i }));
    });

    assert.ok(screen.getByText('Archivada'));

    // Bar also sees it archived & read-only
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    assert.ok(screen.getByText('Show Retirado En Negociacion'));
    assert.ok(screen.getByText('Archivada'));
  });
});
