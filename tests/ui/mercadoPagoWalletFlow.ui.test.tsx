import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { CatalogView } from '../../src/components/CatalogView.tsx';
import App from '../../src/App.tsx';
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

const WalletHarness: React.FC = () => {
  const {
    loginAsAccount,
    addNewVenue,
    createEventProposal,
    eventProposals,
    publicEventReservations,
  } = useApp();

  return (
    <div>
      <div data-testid="wallet-harness-state">
        {eventProposals.map((e) => `${e.id}:${e.remainingCapacity}`).join('|')}__
        {publicEventReservations.map((r) => `${r.id}:${r.status}:${r.mpPaymentId || 'none'}`).join('|')}
      </div>
      <button
        type="button"
        data-testid="w-login-bar1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-bar-1')!)}
      >
        LoginBar1
      </button>
      <button
        type="button"
        data-testid="w-login-pub1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-pub-1')!)}
      >
        LoginPub1
      </button>
      <button
        type="button"
        data-testid="w-create-venue"
        onClick={() =>
          addNewVenue({
            name: 'Club Wallet MP',
            address: 'Gorriti 4500',
            neighborhood: 'Palermo Soho',
            coverPhoto: 'https://example.com/v.jpg',
            photos: ['https://example.com/v.jpg'],
            capacity: 40,
            type: 'Club de Jazz',
            bio: 'Venue wallet test',
            backline: ['Batería'],
            acousticCharacteristics: 'Buena',
            hospitality: 'Camarín',
            venueCbuAlias: 'clubwallet.mp',
          })
        }
      >
        CreateVenue
      </button>
      <button
        type="button"
        data-testid="w-create-event"
        onClick={() => {
          const d = new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0];
          createEventProposal({
            venueId: 'venue-1',
            venueName: 'Club Wallet MP',
            venueAddress: 'Gorriti 4500',
            venueNeighborhood: 'Palermo Soho',
            venuePhoto: 'https://example.com/v.jpg',
            title: 'Show Billetera MP',
            date: d,
            startTime: '21:00',
            endTime: '23:00',
            totalCapacity: 40,
            baseCachetARS: 0,
            cachetType: 'fijo',
            publicEntryMode: 'paga',
            ticketPriceARS: 7500,
            originType: 'bar',
            targetGenres: ['Jazz'],
            slots: [
              {
                id: 'slot-w-1',
                startTime: '21:00',
                endTime: '23:00',
                requiredMusicians: 2,
                assignedMusicianId: 'mus-1',
                assignedMusicianName: 'Músico Test 1',
                status: 'confirmado',
              },
            ],
            rider: {
              stageSize: '4x3',
              soundSystem: 'PA',
              micCount: 2,
              backline: ['Batería'],
              lighting: 'LED',
            },
            status: 'publicada',
          });
        }}
      >
        CreateEvent
      </button>
      <CatalogView onViewVenue={() => {}} onViewMusician={() => {}} />
    </div>
  );
};

describe('Mercado Pago Dinero en cuenta / Billetera flow', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    cleanup();
    localStorage.clear();
    globalThis.fetch = originalFetch;
    delete (window as any).MercadoPago;
    window.history.replaceState({}, document.title, '/');
  });

  it('initializes Payment Brick with preferenceId + mercadoPago:"all", shows wallet link, and confirms wallet payment via status check', async () => {
    let capturedBrickOptions: any = null;
    let statusApproved = false;

    (window as any).MercadoPago = class MockMercadoPago {
      constructor(_pk: string) {}
      bricks() {
        return {
          create: async (_type: string, _containerId: string, options: any) => {
            capturedBrickOptions = options;
            options.callbacks?.onReady?.();
            return { unmount: () => {} };
          },
        };
      }
    };

    globalThis.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/mercadopago/config')) {
        return new Response(
          JSON.stringify({
            enabled: true,
            hasAccessToken: true,
            hasWebhookSecret: true,
            publicKey: 'TEST-WALLET-PK',
            isSandbox: true,
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/mercadopago/create-preference')) {
        return new Response(
          JSON.stringify({
            ok: true,
            preferenceId: 'PREF-WALLET-999',
            initPoint: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF-WALLET-999',
            sandboxInitPoint: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF-WALLET-999',
            transactionAmount: 15000,
            reservationId: 'res-wallet-ui',
            isSandbox: true,
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/mercadopago/payment-status/')) {
        if (statusApproved) {
          return new Response(
            JSON.stringify({
              found: true,
              paymentId: 'ACC-MONEY-777',
              status: 'approved',
              statusDetail: 'accredited',
              transactionAmount: 15000,
              paidAt: '2026-12-12T12:00:00.000Z',
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ found: false }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <WalletHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('w-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('w-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('w-create-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('w-login-pub1'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    assert.equal(capturedBrickOptions?.initialization?.preferenceId, 'PREF-WALLET-999');
    assert.equal(capturedBrickOptions?.customization?.paymentMethods?.mercadoPago, 'all');

    const brickContainer = screen.getByTestId('mp-payment-brick-container');
    assert.equal(brickContainer.getAttribute('data-preference-id'), 'PREF-WALLET-999');

    const walletLink = screen.getByTestId('mp-wallet-direct-link') as HTMLAnchorElement;
    assert.equal(
      walletLink.getAttribute('href'),
      'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF-WALLET-999'
    );
    assert.equal(walletLink.getAttribute('target'), '_blank');

    // User can copy the exact Checkout Pro link to open it in an incognito window
    let copiedUrl = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (txt: string) => {
          copiedUrl = txt;
        },
      },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-copy-wallet-link-btn'));
    });
    assert.equal(
      copiedUrl,
      'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF-WALLET-999'
    );
    screen.getByText(/Link copiado \(pegar en incógnito\)/i);

    // User clicks direct wallet link, completes payment in MP, and clicks Verificar estado
    await act(async () => {
      fireEvent.click(walletLink);
    });
    screen.getByTestId('mp-payment-info');

    statusApproved = true;
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-check-status-btn'));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    screen.getByText(/¡Pago Aprobado con Mercado Pago!/i);
    assert.ok(screen.getByText(/Comprobante MP #ACC-MONEY-777/i));
    assert.ok(screen.getByTestId('wallet-harness-state').textContent?.includes(':38__'));
    assert.ok(screen.getByTestId('wallet-harness-state').textContent?.includes(':confirmada:ACC-MONEY-777'));
  });

  it('App verifies Mercado Pago wallet return URL server-side, confirms reservation, deducts capacity, and renders status banner', async () => {
    const futureDate = new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0];

    localStorage.setItem(
      'degira:active_session:v2',
      JSON.stringify({
        role: 'espectador',
        userName: 'Espectador Test 1',
        userEmail: 'publico1@degira.com.ar',
        remember24h: true,
        expiresAt: Date.now() + 3600_000,
        loginTimestamp: Date.now(),
      })
    );
    localStorage.setItem('suena_ba_v3_role', 'espectador');
    localStorage.setItem('suena_ba_v3_activePublicUserId', 'user-pub-1');
    localStorage.setItem(
      'suena_ba_v3_eventProposals',
      JSON.stringify([
        {
          id: 'ev-ret-1',
          eventCode: 'DG-RET-1001',
          venueId: 'venue-1',
          venueName: 'Club Retorno',
          venueAddress: 'Corrientes 1234',
          venueNeighborhood: 'Palermo',
          venuePhoto: 'https://example.com/v.jpg',
          title: 'Recital Retorno Wallet',
          date: futureDate,
          startTime: '21:00',
          endTime: '23:00',
          totalCapacity: 50,
          remainingCapacity: 50,
          baseCachetARS: 0,
          ticketPriceARS: 8000,
          targetGenres: ['Rock'],
          rider: { stageSize: '4x3', soundSystem: 'PA', micCount: 2, backline: [], lighting: 'LED' },
          status: 'publicada',
          slots: [
            {
              id: 'slot-ret-1',
              startTime: '21:00',
              endTime: '23:00',
              requiredMusicians: 2,
              assignedMusicianId: 'mus-1',
              assignedMusicianName: 'Músico Test 1',
              status: 'confirmado',
            },
          ],
          createdAt: '2026-12-01',
        },
      ])
    );
    localStorage.setItem(
      'suena_ba_v3_publicEventReservations',
      JSON.stringify([
        {
          id: 'res-return-99',
          eventId: 'ev-ret-1',
          eventCode: 'DG-RET-1001',
          userId: 'user-pub-1',
          userName: 'Espectador Test 1',
          userEmail: 'publico1@degira.com.ar',
          partySize: 2,
          totalARS: 16000,
          status: 'pendiente_pago',
          expiresAt: Date.now() + 480_000,
          createdAt: new Date().toISOString(),
        },
      ])
    );

    window.history.replaceState(
      {},
      document.title,
      '/?mp_return=success&reservation_id=res-return-99&payment_id=MP-WALLET-555'
    );

    globalThis.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/mercadopago/payment-status/res-return-99')) {
        return new Response(
          JSON.stringify({
            found: true,
            paymentId: 'MP-WALLET-555',
            reservationId: 'res-return-99',
            status: 'approved',
            statusDetail: 'accredited',
            transactionAmount: 16000,
            paidAt: '2026-12-12T12:15:00.000Z',
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/dev/github-push/status')) {
        return new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(<App />);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const banner = screen.getByTestId('mp-return-status-banner');
    assert.ok(banner.textContent?.includes('MP-WALLET-555'));
    assert.equal(window.location.search, '');
    assert.equal(screen.queryByText(/¿Cómo vas a ingresar a DeGira\?/i), null);
    screen.getByText(/Pagado con Mercado Pago/i);

    const storedRes = JSON.parse(
      localStorage.getItem('suena_ba_v3_publicEventReservations') || '[]'
    );
    const updatedRes = storedRes.find((r: any) => r.id === 'res-return-99');
    assert.equal(updatedRes?.status, 'confirmada');
    assert.equal(updatedRes?.mpPaymentId, 'MP-WALLET-555');

    const storedEvents = JSON.parse(
      localStorage.getItem('suena_ba_v3_eventProposals') || '[]'
    );
    const updatedEvent = storedEvents.find((e: any) => e.id === 'ev-ret-1');
    assert.equal(updatedEvent?.remainingCapacity, 48);
  });
});
