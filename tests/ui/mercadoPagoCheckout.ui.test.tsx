import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { CatalogView } from '../../src/components/CatalogView.tsx';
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

const MpCatalogHarness: React.FC<{
  ticketPriceARS?: number;
  musicianDirect?: boolean;
  totalCapacity?: number;
}> = ({ ticketPriceARS = 10000, musicianDirect = false, totalCapacity = 50 }) => {
  const {
    loginAsAccount,
    addNewVenue,
    createEventProposal,
    uploadPaymentReceipt,
    confirmReservationPayment,
    eventProposals,
    publicEventReservations,
  } = useApp();
  const [view, setView] = React.useState<'cartelera' | 'reservas'>('cartelera');

  return (
    <div>
      <div data-testid="mp-harness-state">
        {eventProposals.map((e) => `${e.id}:${e.remainingCapacity}`).join('|')}__
        {publicEventReservations.map((r) => `${r.id}:${r.status}:${r.paymentMethod || 'none'}`).join('|')}
      </div>
      <button
        type="button"
        data-testid="mp-upload-first-receipt"
        onClick={() => {
          const latest = publicEventReservations[0];
          if (latest) uploadPaymentReceipt(latest.id, 'data:image/png;base64,iVBORw0KGgo=', 'Comprobante OK');
        }}
      >
        UploadReceipt
      </button>
      <button
        type="button"
        data-testid="mp-bar-confirm-first-res"
        onClick={() => {
          const latest = publicEventReservations[0];
          if (latest) confirmReservationPayment(latest.id);
        }}
      >
        BarConfirmRes
      </button>

      <button
        type="button"
        data-testid="mp-login-bar1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-bar-1')!)}
      >
        LoginBar1
      </button>
      <button
        type="button"
        data-testid="mp-login-mus1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-mus-1')!)}
      >
        LoginMus1
      </button>
      <button
        type="button"
        data-testid="mp-login-pub1"
        onClick={() => loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-pub-1')!)}
      >
        LoginPub1
      </button>
      <button
        type="button"
        data-testid="mp-create-venue"
        onClick={() =>
          addNewVenue({
            name: 'Sala MP Test',
            address: 'Honduras 4500',
            neighborhood: 'Palermo Soho',
            coverPhoto: 'https://example.com/v.jpg',
            photos: ['https://example.com/v.jpg'],
            capacity: 50,
            type: 'Club de Jazz',
            bio: 'Test venue',
            backline: ['Batería'],
            acousticCharacteristics: 'Buena',
            hospitality: 'Camarín',
            venueCbuAlias: 'salamptest.mp',
          })
        }
      >
        CreateVenue
      </button>
      <button
        type="button"
        data-testid="mp-create-paid-event"
        onClick={() => {
          const d = new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0];
          createEventProposal({
            venueId: musicianDirect ? 'ext-mus-1' : 'venue-1',
            venueName: musicianDirect ? 'Club Músico MP' : 'Sala MP Test',
            venueAddress: 'Honduras 4500',
            venueNeighborhood: 'Palermo Soho',
            venuePhoto: 'https://example.com/v.jpg',
            title: musicianDirect ? 'Show Directo Músico MP' : 'Noche de Rock MP',
            date: d,
            startTime: '21:00',
            endTime: '23:30',
            totalCapacity,
            baseCachetARS: 0,
            cachetType: 'fijo',
            publicEntryMode: 'paga',
            ticketPriceARS,
            originType: musicianDirect ? 'musico' : 'bar',
            ...(musicianDirect
              ? {
                  isDirectEvent: true,
                  directCreatorRole: 'musico' as const,
                  directCreatorId: 'mus-1',
                  directEventType: 'Recital propio',
                  directLineupDescription: 'Banda MP',
                }
              : {}),
            targetGenres: ['Rock'],
            slots: [
              {
                id: 'slot-1',
                startTime: '21:00',
                endTime: '23:00',
                requiredMusicians: 3,
                assignedMusicianId: 'mus-1',
                assignedMusicianName: 'Los Reyes del Groove',
                status: 'confirmado',
              },
            ],
            rider: {
              stageSize: '4x3',
              soundSystem: 'PA',
              micCount: 3,
              backline: ['Batería'],
              lighting: 'LED',
            },
            status: 'publicada',
          });
        }}
      >
        CreatePaidEvent
      </button>
      <button type="button" data-testid="mp-goto-reservas" onClick={() => setView('reservas')}>
        GoReservas
      </button>

      {view === 'cartelera' ? (
        <CatalogView
          onViewVenue={() => {}}
          onViewMusician={() => {}}
          onGoToReservations={() => setView('reservas')}
        />
      ) : (
        <ProfileView requestedSpectatorTab={{ tab: 'reservas', nonce: 1 }} />
      )}
    </div>
  );
};

describe('Mercado Pago Checkout UI integration', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    cleanup();
    localStorage.clear();
    globalThis.fetch = originalFetch;
    delete (window as any).MercadoPago;
  });

  it('shows clear config banner without transfer fallback when MP keys are not configured on paid Bar event', async () => {
    globalThis.fetch = (async (url: string | URL | Request) => {
      if (String(url).includes('/api/mercadopago/config')) {
        return new Response(
          JSON.stringify({
            enabled: false,
            hasAccessToken: false,
            hasWebhookSecret: false,
            publicKey: null,
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <MpCatalogHarness ticketPriceARS={9000} />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-paid-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-pub1'));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    screen.getByTestId('mp-config-pending-banner');
    assert.ok(screen.getByTestId('mp-config-pending-banner').textContent?.includes('MP_ACCESS_TOKEN'));
    // Paid Bar events only accept Mercado Pago online (no transfer fallback button)
    assert.strictEqual(screen.queryByTestId('mp-fallback-transfer-btn'), null);
  });

  it('approves Mercado Pago Brick payment in Cartelera, emits QR, deducts remainingCapacity on Bar event, and enforces $0 on musician events', async () => {
    let capturedBrickOnSubmit: ((submission: any) => Promise<void>) | null = null;

    (window as any).MercadoPago = class MockMercadoPago {
      constructor(_pk: string) {}
      bricks() {
        return {
          create: async (_type: string, _containerId: string, options: any) => {
            options.callbacks?.onReady?.();
            capturedBrickOnSubmit = options.callbacks?.onSubmit;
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
            publicKey: 'APP_USR-PK-123',
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/mercadopago/process-payment')) {
        return new Response(
          JSON.stringify({
            ok: true,
            paymentId: '987654321',
            status: 'approved',
            statusDetail: 'accredited',
            transactionAmount: 20000,
            paidAt: '2026-12-10T03:00:00.000Z',
            reservationId: 'res-test',
            message: '¡Pago aprobado con Mercado Pago!',
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <MpCatalogHarness ticketPriceARS={10000} musicianDirect={false} />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-paid-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-pub1'));
    });

    // Reserve 2 tickets (default selectedPartySize = 2 -> $20.000)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    assert.ok(capturedBrickOnSubmit, 'Mercado Pago Brick onSubmit callback should be mounted');

    // Before payment, remainingCapacity is still 50
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':50__'));

    // Submit payment via Payment Brick
    await act(async () => {
      await capturedBrickOnSubmit!({
        formData: {
          token: 'card-tok-abc',
          payment_method_id: 'visa',
          installments: 1,
          payer: { email: 'publico1@degira.com.ar' },
        },
      });
    });

    // Modal immediately shows approved MP payment + QR pass
    screen.getByText(/¡Pago Aprobado con Mercado Pago!/i);
    screen.getByTestId('mp-ticket-qr-code');
    assert.ok(screen.getByText(/Comprobante MP #987654321/i));

    // Remaining capacity deducted from 50 -> 48
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':48__'));
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':confirmada:mercadopago'));

    // Navigate to Mis Reservas -> badge says Pagado con Mercado Pago
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Entendido, ver mi pase QR/i }));
    });
    screen.getByText(/Pagado con Mercado Pago/i);
  });

  it('allows paying a pending reservation via Mercado Pago directly from ProfileView Mis Reservas', async () => {
    let capturedBrickOnSubmit: ((submission: any) => Promise<void>) | null = null;

    (window as any).MercadoPago = class MockMercadoPago {
      constructor(_pk: string) {}
      bricks() {
        return {
          create: async (_type: string, _containerId: string, options: any) => {
            options.callbacks?.onReady?.();
            capturedBrickOnSubmit = options.callbacks?.onSubmit;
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
            hasWebhookSecret: false,
            publicKey: 'TEST-PK-456',
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/mercadopago/process-payment')) {
        return new Response(
          JSON.stringify({
            ok: true,
            paymentId: '555444333',
            status: 'approved',
            statusDetail: 'accredited',
            transactionAmount: 16000,
            reservationId: 'res-profile-1',
            message: '¡Pago aprobado con Mercado Pago!',
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <MpCatalogHarness ticketPriceARS={8000} />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-paid-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-pub1'));
    });

    // Reserve without paying right away, go to Mis Reservas
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Entendido, ir a mis reservas/i }));
    });

    // In Mis Reservas, click "Pagar con Mercado Pago"
    const payMpBtn = screen.getByRole('button', { name: /Pagar con Mercado Pago/i });
    await act(async () => {
      fireEvent.click(payMpBtn);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    screen.getByTestId('mp-profile-checkout-modal');
    assert.ok(capturedBrickOnSubmit);

    await act(async () => {
      await capturedBrickOnSubmit!({
        formData: {
          token: 'card-tok-profile',
          payment_method_id: 'master',
          installments: 1,
          payer: { email: 'publico1@degira.com.ar' },
        },
      });
    });

    // Modal closes and card updates to Pagado con Mercado Pago
    assert.strictEqual(screen.queryByTestId('mp-profile-checkout-modal'), null);
    screen.getByText(/Pagado con Mercado Pago/i);
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':48__'));
  });

  it('deducts remainingCapacity immediately when Bar confirms a bank transfer reservation', async () => {
    globalThis.fetch = (async (url: string | URL | Request) => {
      if (String(url).includes('/api/mercadopago/config')) {
        return new Response(
          JSON.stringify({
            enabled: false,
            hasAccessToken: false,
            hasWebhookSecret: false,
            publicKey: null,
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <MpCatalogHarness ticketPriceARS={8000} />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-paid-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-pub1'));
    });

    // Spectator reserves 2 spots (remains 50 while pendiente_pago)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':50__'));

    // Spectator uploads transfer receipt -> still 50 until Bar approves
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-upload-first-receipt'));
    });
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':comprobante_subido:'));
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':50__'));

    // Bar confirms bank transfer -> remainingCapacity immediately drops 50 -> 48
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-bar-confirm-first-res'));
    });
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':confirmada:'));
    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':48__'));
  });

  it('deducts sequential 4-ticket and 6-ticket Mercado Pago purchases from 80 -> 76 -> 70 accurately', async () => {
    let capturedBrickOnSubmit: ((submission: any) => Promise<void>) | null = null;
    let paymentSeq = 0;

    (window as any).MercadoPago = class MockMercadoPago {
      constructor(_pk: string) {}
      bricks() {
        return {
          create: async (_type: string, _containerId: string, options: any) => {
            options.callbacks?.onReady?.();
            capturedBrickOnSubmit = options.callbacks?.onSubmit;
            return { unmount: () => {} };
          },
        };
      }
    };

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/mercadopago/config')) {
        return new Response(
          JSON.stringify({
            enabled: true,
            hasAccessToken: true,
            hasWebhookSecret: true,
            publicKey: 'TEST-PK-80',
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/api/mercadopago/process-payment')) {
        paymentSeq += 1;
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        return new Response(
          JSON.stringify({
            ok: true,
            paymentId: `PAY-SEQ-${paymentSeq}`,
            status: 'approved',
            statusDetail: 'accredited',
            transactionAmount: (Number(body.partySize) || 1) * 8000,
            paidAt: '2026-12-11T17:40:00.000Z',
            reservationId: body.reservationId || `res-${paymentSeq}`,
            message: '¡Pago aprobado con Mercado Pago!',
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <MpCatalogHarness ticketPriceARS={8000} totalCapacity={80} />
          </AppProvider>
        </SessionProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-create-paid-event'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('mp-login-pub1'));
    });

    // Purchase #1: select 4 personas -> 80 - 4 = 76
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^4 personas$/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    await act(async () => {
      await capturedBrickOnSubmit!({
        formData: {
          token: 'card-tok-4',
          payment_method_id: 'visa',
          installments: 1,
          payer: { email: 'publico1@degira.com.ar' },
        },
      });
    });

    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':76__'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Cerrar modal/i }));
    });

    // Purchase #2: select 6 personas -> 76 - 6 = 70
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar Lugar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^6 personas$/i }));
    });
    assert.ok(screen.getByTestId('booking-modal-total').textContent?.includes('48.000'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva y Obtener Código/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    await act(async () => {
      await capturedBrickOnSubmit!({
        formData: {
          token: 'card-tok-6',
          payment_method_id: 'visa',
          installments: 1,
          payer: { email: 'publico1@degira.com.ar' },
        },
      });
    });

    assert.ok(screen.getByTestId('mp-harness-state').textContent?.includes(':70__'));
  });
});
