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

describe('Musician Opportunity Bidirectional UI Flow & Cartelera Guardrail', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('completes Musician opportunity creation -> Bar proposal -> Musician counter-offer -> Bilateral confirmation -> para_publicar (excluded from Cartelera until Bar publishes) -> Borderaux', async () => {
    localStorage.clear();
    render(
      <SessionProvider client={mockClient}>
        <AppProvider>
          <OpportunityFlowHarness />
        </AppProvider>
      </SessionProvider>
    );

    // Ensure Bar 1 has an owned venue registered (blank slate starts with 0 venues)
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });

    // 1. Login as Musician 1 and create + publish an opportunity
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('open-create-opportunity-btn'));
    });

    fireEvent.change(screen.getByTestId('opp-title-input'), {
      target: { value: 'Noche Experimental en Baires' },
    });
    fireEvent.change(screen.getByTestId('opp-description-input'), {
      target: { value: 'Buscamos sala con piano para estreno de repertorio.' },
    });

    // Enable negotiable percentage mode
    fireEvent.click(screen.getByTestId('opp-econ-pct-negotiable'));

    await act(async () => {
      fireEvent.click(screen.getByTestId('opp-publish-btn'));
    });

    // Opportunity should now appear under Mis Oportunidades and NOT in Cartelera
    assert.ok(screen.getByText('Noche Experimental en Baires'));
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // 2. Switch to Bar 1, open Oportunidades de Músicos, and submit formal proposal with owned venue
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
    const proposeBtn = screen.getByRole('button', { name: /Enviar propuesta con mi local/i });
    await act(async () => {
      fireEvent.click(proposeBtn);
    });

    // Bar proposal modal is open — verify owned venue selector and submit concrete 70% proposal
    assert.ok(screen.getByTestId('proposal-venue-select'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('submit-bar-proposal-btn'));
    });

    // 3. Switch back to Musician 1 -> counter-offer v2 -> Bar accepts v2 -> Musician confirms v2
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });

    const counterBtn = screen.getByRole('button', { name: /Contraofertar/i });
    await act(async () => {
      fireEvent.click(counterBtn);
    });

    // Switch counter-offer to Mixto, enter fixed amount & note, and submit v2
    fireEvent.click(screen.getByTestId('prop-econ-mode-mixto'));
    fireEvent.change(screen.getByTestId('prop-econ-fixed-cachet'), {
      target: { value: '35000' },
    });
    fireEvent.change(screen.getByTestId('proposal-note-input'), {
      target: { value: 'Preferimos mixto de $35.000 + porcentaje' },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('submit-bar-proposal-btn'));
    });

    assert.ok(screen.getAllByText(/v2/i).length >= 1);

    // Switch to Bar 1 -> Acuerdos -> Oportunidades -> Bar accepts v2 (partial confirmation)
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-acuerdos'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('agreements-tab-opportunities'));
    });

    const barAcceptBtn = screen.getByRole('button', { name: /Aceptar condiciones v2/i });
    await act(async () => {
      fireEvent.click(barAcceptBtn);
    });

    // Still NOT in Cartelera until Musician completes bilateral confirmation AND Bar publishes!
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // Switch to Musician 1 -> complete final confirmation on v2
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-mus1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('convocatorias-mode-musician-opps'));
    });
    const musConfirmBtn = screen.getByRole('button', { name: /Confirmación final v2/i });
    await act(async () => {
      fireEvent.click(musConfirmBtn);
    });

    // Bilateral confirmation creates EventProposal in para_publicar — MUST STILL BE EXCLUDED from Cartelera!
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.equal(screen.queryByText('Noche Experimental en Baires'), null);

    // 4. Switch to Bar 1 -> Mis Eventos (para_publicar) -> Publish manually -> appears in Cartelera & Borderaux
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    fireEvent.click(screen.getByTestId('nav-convocatorias'));
    assert.ok(screen.getByText('Noche Experimental en Baires'));
    assert.ok(screen.getByText(/Origen: Oportunidad de Músico/i));

    const publishEventBtn = screen.getByRole('button', { name: /Publicar en Cartelera/i });
    await act(async () => {
      fireEvent.click(publishEventBtn);
    });

    // Now it MUST appear in public Cartelera!
    fireEvent.click(screen.getByTestId('nav-cartelera'));
    assert.ok(screen.getByText('Noche Experimental en Baires'));

    // Verify Borderaux & Balance reflects musician origin and percentage/fixed breakdown
    fireEvent.click(screen.getByTestId('nav-perfil'));
    fireEvent.click(screen.getByRole('button', { name: /Borderaux & Balance/i }));
    assert.ok(screen.getByText('Noche Experimental en Baires'));
    assert.ok(screen.getByText(/Origen: Músico \(Oportunidad • v2\)/i));
  });
});
