import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import { markSessionConfirmedInCurrentTab } from '../../src/lib/degiraSession.ts';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import App from '../../src/App.tsx';
import { AppProvider } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { OnboardingFlow } from '../../src/components/flow/OnboardingFlow.tsx';
import { ProfileView } from '../../src/components/ProfileView.tsx';

const mockClient = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  },
} as any;

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
}

function futureIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
}

describe('Cuenta y Orden, 1h Post-Show Popup, Borderaux Lock, Onboarding & Airbnb Refunds UI', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    cleanup();
    localStorage.clear();
    globalThis.fetch = originalFetch;
  });

  it('shows 1h post-show popup for Bar, keeps Borderaux locked until confirmed with description, then unlocks 10% settlement + payouts + manual Bar invoice', async () => {
    localStorage.clear();
    const seededSession = {
      role: 'bar' as const,
      userName: 'Bar Test 1',
      userEmail: 'bar1@degira.com.ar',
      remember24h: true,
      expiresAt: Date.now() + 3600_000,
      loginTimestamp: Date.now(),
    };
    localStorage.setItem('degira:active_session:v2', JSON.stringify(seededSession));
    markSessionConfirmedInCurrentTab(seededSession);
    localStorage.setItem('suena_ba_v3_role', 'bar');
    localStorage.setItem('suena_ba_v3_activeVenueId', 'venue-1');
    localStorage.setItem('suena_ba_v3_activeBarAccountId', 'venue-1');
    localStorage.setItem(
      'suena_ba_v3_venues',
      JSON.stringify([
        {
          id: 'venue-1',
          ownerBarId: 'venue-1',
          name: 'Bar Test 1',
          type: 'Club de Jazz',
          address: 'Gorriti 4500',
          neighborhood: 'Palermo Soho',
          coverPhoto: 'https://example.com/v1.jpg',
          photos: ['https://example.com/v1.jpg'],
          bio: 'Bar principal de pruebas',
          capacity: 110,
          backline: ['Batería', 'Amplificador'],
          acousticCharacteristics: 'Acústica tratada',
          hospitality: 'Camarín y cena',
          rating: 4.9,
          reviewCount: 5,
          ratingBreakdown: { soundQuality: 5, paymentReliability: 5, hospitality: 5, respect: 5 },
          reviews: [],
          cancellationPolicy: 'moderada',
          cuentaYOrdenEnabled: true,
        },
      ])
    );
    localStorage.setItem(
      'suena_ba_v3_eventProposals',
      JSON.stringify([
        {
          id: 'ev-postshow-1',
          eventCode: 'DG-BAR1-9001',
          venueId: 'venue-1',
          venueName: 'Bar Test 1',
          venueAddress: 'Gorriti 4500',
          venueNeighborhood: 'Palermo Soho',
          title: 'Show Anoche Cuenta y Orden',
          date: daysAgoIso(3),
          startTime: '21:00',
          endTime: '23:30',
          totalCapacity: 80,
          remainingCapacity: 78,
          baseCachetARS: 10000,
          cachetType: 'fijo',
          publicEntryMode: 'paga',
          ticketPriceARS: 10000,
          platformFeePercent: 10,
          cancellationPolicy: 'moderada',
          mpEscrowCustody: true,
          targetGenres: ['Jazz'],
          rider: { stageSize: '5x4', soundSystem: 'Consola', micCount: 4, backline: [], lighting: 'LED' },
          status: 'publicada',
          slots: [
            {
              id: 'slot-ps-1',
              startTime: '21:30',
              endTime: '23:00',
              requiredMusicians: 2,
              status: 'confirmado',
              assignedMusicianId: 'mus-1',
              assignedMusicianName: 'Músico Test 1',
              agreedCachetARS: 10000,
            },
          ],
          createdAt: new Date(Date.now() - 96 * 3600_000).toISOString(),
        },
      ])
    );
    localStorage.setItem(
      'suena_ba_v3_publicEventReservations',
      JSON.stringify([
        {
          id: 'res-ps-1',
          eventId: 'ev-postshow-1',
          eventTitle: 'Show Anoche Cuenta y Orden',
          eventCode: 'DG-BAR1-9001',
          venueId: 'venue-1',
          venueName: 'Bar Test 1',
          eventDate: daysAgoIso(3),
          eventStartTime: '21:00',
          eventEndTime: '23:30',
          userId: 'user-pub-1',
          userName: 'Espectador Test 1',
          userEmail: 'publico1@degira.com.ar',
          partySize: 2,
          totalARS: 20000,
          expiresAt: Date.now() + 600_000,
          status: 'confirmada',
          paymentMethod: 'mercadopago',
          mpPaymentId: 'MP-LIVE-111',
          createdAt: new Date(Date.now() - 80 * 3600_000).toISOString(),
        },
      ])
    );

    globalThis.fetch = (async (url: string | URL | Request) => {
      if (String(url).includes('/api/dev/github-push/status')) {
        return new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    }) as any;

    await act(async () => {
      render(<App />);
    });

    // 1. 1-hour post-show confirmation popup MUST appear automatically
    screen.getByTestId('post-show-confirmation-modal');
    screen.getByText(/Confirmá si finalizó correctamente/i);

    // Dismissing temporarily closes modal and shows persistent banner + keeps Borderaux LOCKED
    await act(async () => {
      fireEvent.click(screen.getByTestId('post-show-postpone-btn'));
    });
    assert.strictEqual(screen.queryByTestId('post-show-confirmation-modal'), null);
    screen.getByTestId('post-show-confirmation-banner');

    // Navigate to Mi Cuenta -> Mis Eventos -> Borderaux & Balance -> Verify hard lock
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Mi Cuenta/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-events-tab'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-borderaux-ev-postshow-1'));
    });
    screen.getByTestId('borderaux-postshow-lock-ev-postshow-1');

    // Re-open popup from Borderaux unlock button, validate description >= 5 chars, then submit
    await act(async () => {
      fireEvent.click(screen.getByTestId('borderaux-open-postshow-ev-postshow-1'));
    });
    screen.getByTestId('post-show-confirmation-modal');

    await act(async () => {
      fireEvent.change(screen.getByTestId('post-show-desc-ev-postshow-1'), {
        target: { value: 'ok' },
      });
      fireEvent.click(screen.getByTestId('post-show-submit-ev-postshow-1'));
    });
    screen.getByTestId('post-show-error-ev-postshow-1');

    await act(async () => {
      fireEvent.change(screen.getByTestId('post-show-desc-ev-postshow-1'), {
        target: { value: 'Show completado a horario con excelente sonido y público completo.' },
      });
      fireEvent.click(screen.getByTestId('post-show-submit-ev-postshow-1'));
    });

    // Popup disappears AND recurring banner disappears
    assert.strictEqual(screen.queryByTestId('post-show-confirmation-modal'), null);
    assert.strictEqual(screen.queryByTestId('post-show-confirmation-banner'), null);

    // Emails sent to participating musician + Ariel & Matías
    const sentEmails = JSON.parse(localStorage.getItem('degira:sent_emails:v1') || '[]') as Array<{
      to: string;
      type: string;
    }>;
    const postShowEmails = sentEmails.filter((e) => e.type === 'post_show_confirmation');
    assert.ok(postShowEmails.some((e) => e.to === 'musico1@degira.com.ar'));
    assert.ok(postShowEmails.some((e) => e.to === 'ariel.najlis@gmail.com'));
    assert.ok(postShowEmails.some((e) => e.to === 'matiasnamad@gmail.com'));

    // Borderaux is now UNLOCKED showing 10% commission + Bar & Musician transfer destinations!
    const unlockedCard = screen.getByTestId('borderaux-settlement-unlocked-ev-postshow-1');
    assert.match(unlockedCard.textContent || '', /10%/);
    assert.match(unlockedCard.textContent || '', /bar\.test1\.mp/i);
    assert.match(unlockedCard.textContent || '', /musico1\.mp/i);

    // Bar loads manual invoice for ticket sales (Cuenta y Orden)
    await act(async () => {
      fireEvent.click(screen.getByTestId('open-invoice-form-ev-postshow-1'));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('invoice-pv-ev-postshow-1'), {
        target: { value: '0001' },
      });
      fireEvent.change(screen.getByTestId('invoice-num-ev-postshow-1'), {
        target: { value: '00001234' },
      });
      fireEvent.change(screen.getByTestId('invoice-amount-ev-postshow-1'), {
        target: { value: '20000' },
      });
      fireEvent.click(screen.getByTestId('submit-invoice-ev-postshow-1'));
    });

    assert.ok(document.querySelector('[data-testid^="bar-invoice-row-"]'));
    assert.match(unlockedCard.textContent || '', /0001-00001234/);
  });

  it('requires Airbnb + Cuenta y Orden fields for new Bar signup and Trust + Payout fields for new Musician signup in OnboardingFlow', async () => {
    localStorage.clear();

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <OnboardingFlow
              initialRole="bar"
              onComplete={() => {}}
            />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Soy Anfitrión/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Crear nueva cuenta/i }));
    });

    screen.getByTestId('signup-bar-airbnb-section');
    assert.equal(document.querySelector('[data-testid="signup-bar-airbnb-cuit"]'), null);
    assert.equal(document.querySelector('[data-testid="signup-bar-airbnb-razon-social"]'), null);
    assert.equal(document.querySelector('[data-testid="signup-bar-airbnb-iva"]'), null);
    assert.equal(document.querySelector('[data-testid="signup-bar-airbnb-punto-venta"]'), null);
    const barPreview = screen.getByTestId('signup-bar-airbnb-photo-preview') as HTMLImageElement;
    assert.match(barPreview.getAttribute('src') || '', /\/images\/default-bar\.jpg$/);
    // Verify Bar cannot submit without completing lightweight onboarding fields
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(/Ej: Mi Espacio Cultural/i), {
        target: { value: 'Nuevo Bar Airbnb' },
      });
      fireEvent.change(screen.getByPlaceholderText(/tunombre@ejemplo\.com/i), {
        target: { value: 'nuevo.bar@test.com' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Mínimo 6 caracteres/i), {
        target: { value: 'degira2026' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Crear Cuenta y Continuar/i }));
    });
    screen.getByText(/Falta nombre y apellido del titular/i);

    cleanup();
    localStorage.clear();

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <OnboardingFlow
              initialRole="musico"
              onComplete={() => {}}
            />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Soy Músico o Banda/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Crear nueva cuenta/i }));
    });

    screen.getByTestId('signup-musician-trust-section');
    assert.equal(document.querySelector('[data-testid="signup-musician-trust-cuil"]'), null);
    assert.equal(document.querySelector('[data-testid="signup-musician-trust-fiscal-condition"]'), null);
    const musPreview = screen.getByTestId('signup-musician-trust-photo-preview') as HTMLImageElement;
    assert.match(musPreview.getAttribute('src') || '', /\/images\/default-musician\.jpg$/);
    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(/Ej: Músico Test 1/i), {
        target: { value: 'Trío Confianza Test' },
      });
      fireEvent.change(screen.getByPlaceholderText(/tunombre@ejemplo\.com/i), {
        target: { value: 'nuevo.musico@test.com' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Mínimo 6 caracteres/i), {
        target: { value: 'degira2026' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Crear Cuenta y Continuar/i }));
    });
    screen.getByText(/Ingresá nombre y apellido del músico/i);
  });

  it('shows Airbnb cancellation policy, live refund preview, and triggers Mercado Pago refund in Mis Reservas', async () => {
    localStorage.clear();
    localStorage.setItem('suena_ba_v3_role', 'espectador');
    localStorage.setItem('suena_ba_v3_activePublicUserId', 'user-pub-1');
    localStorage.setItem(
      'suena_ba_v3_eventProposals',
      JSON.stringify([
        {
          id: 'ev-refund-1',
          eventCode: 'DG-BAR1-7777',
          venueId: 'venue-1',
          venueName: 'Bar Test 1',
          venueAddress: 'Gorriti 4500',
          venueNeighborhood: 'Palermo Soho',
          title: 'Show Política Moderada',
          date: futureIso(10),
          startTime: '21:00',
          endTime: '23:30',
          totalCapacity: 80,
          remainingCapacity: 78,
          baseCachetARS: 50000,
          cachetType: 'fijo',
          publicEntryMode: 'paga',
          ticketPriceARS: 8000,
          cancellationPolicy: 'moderada',
          mpEscrowCustody: true,
          targetGenres: ['Rock'],
          rider: { stageSize: '5x4', soundSystem: 'Consola', micCount: 4, backline: [], lighting: 'LED' },
          status: 'publicada',
          slots: [],
          createdAt: '2026-12-01T12:00:00.000Z',
        },
      ])
    );
    localStorage.setItem(
      'suena_ba_v3_publicEventReservations',
      JSON.stringify([
        {
          id: 'res-refund-1',
          eventId: 'ev-refund-1',
          eventTitle: 'Show Política Moderada',
          eventCode: 'DG-BAR1-7777',
          venueId: 'venue-1',
          venueName: 'Bar Test 1',
          eventDate: futureIso(10),
          eventStartTime: '21:00',
          eventEndTime: '23:30',
          userId: 'user-pub-1',
          userName: 'Espectador Test 1',
          userEmail: 'publico1@degira.com.ar',
          partySize: 2,
          totalARS: 16000,
          expiresAt: Date.now() + 600_000,
          status: 'confirmada',
          paymentMethod: 'mercadopago',
          mpPaymentId: 'MP-PAID-999',
          qrTicketCode: 'DG-QR-RES-REFUND-1',
          createdAt: '2026-12-01T12:00:00.000Z',
        },
      ])
    );

    let refundCalledWith: any = null;
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes('/api/mercadopago/refund')) {
        refundCalledWith = init?.body ? JSON.parse(String(init.body)) : {};
        return new Response(
          JSON.stringify({
            ok: true,
            refundId: 'RF-MP-555',
            status: 'approved',
            amountARS: 16000,
            message: 'Reembolso procesado en Mercado Pago.',
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 200 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <ProfileView requestedSpectatorTab={{ tab: 'reservas', nonce: 1 }} />
          </AppProvider>
        </SessionProvider>
      );
    });

    const policyBlock = screen.getByTestId('res-policy-res-refund-1');
    assert.match(policyBlock.textContent || '', /Moderada/i);

    await act(async () => {
      fireEvent.click(screen.getByTestId('cancel-res-res-refund-1'));
    });

    const confirmCancelBtn = screen.getByTestId('confirm-cancel-res-res-refund-1');
    assert.match(confirmCancelBtn.parentElement?.textContent || '', /16\.000/);

    await act(async () => {
      fireEvent.click(confirmCancelBtn);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    assert.equal(refundCalledWith?.paymentId, 'MP-PAID-999');
    assert.equal(refundCalledWith?.reservationId, 'res-refund-1');
    assert.equal(refundCalledWith?.amountARS, 16000);

    const badge = screen.getByTestId('res-refund-badge-res-refund-1');
    assert.match(badge.textContent || '', /Reembolso MP/i);
    assert.match(badge.textContent || '', /16\.000/);
  });
});
