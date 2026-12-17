import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { OpenCallsView } from '../../src/components/OpenCallsView.tsx';
import { AgreementsAndReviewsView } from '../../src/components/AgreementsAndReviewsView.tsx';
import { CreateEventProposalModal } from '../../src/components/modals/CreateEventProposalModal.tsx';
import { Header } from '../../src/components/Header.tsx';
import { offsetIsoDate } from '../../src/utils/bookingLogic.ts';
import { getSentEmails } from '../../src/lib/emailService.ts';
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

const TestHarness: React.FC<{ initialCreateModal?: boolean; onCloseCreateModal?: () => void }> = ({
  initialCreateModal = false,
  onCloseCreateModal,
}) => {
  const {
    setRole,
    setActiveMusicianId,
    loginAsAccount,
    loginWithCustomAccount,
    updateEventProposal,
    role,
    currentMusician,
    userDisplayName,
  } = useApp();
  const [createOpen, setCreateOpen] = React.useState(initialCreateModal);
  return (
    <div>
      <Header
        isMobileFrame={false}
        setIsMobileFrame={() => {}}
        onOpenNotifications={() => {}}
        onSelectTab={() => {}}
      />
      <div data-testid="active-actor">
        {role}:{currentMusician?.id}:{userDisplayName}
      </div>
      <button
        type="button"
        onClick={() => {
          setRole('musico');
          setActiveMusicianId('mus-1');
        }}
      >
        SwitchToMusico1
      </button>
      <button
        type="button"
        onClick={() => {
          setRole('musico');
          setActiveMusicianId('mus-2');
        }}
      >
        SwitchToMusico2
      </button>
      <button
        type="button"
        onClick={() => {
          loginWithCustomAccount({
            role: 'musico',
            email: 'musicoqa1@degira-custom.com',
            displayName: 'Músico QA 1',
            remember24h: true,
          });
        }}
      >
        LoginCustomMusicoQA1
      </button>
      <button
        type="button"
        onClick={() => {
          loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-mus-2')!);
        }}
      >
        LoginAccountMusico2
      </button>
      <button
        type="button"
        onClick={() => {
          setRole('bar');
        }}
      >
        SwitchToBar
      </button>
      <button
        type="button"
        onClick={() => {
          updateEventProposal('ev-4slots-ronda', { status: 'publicada' });
        }}
      >
        PublishViaUpdate
      </button>
      <OpenCallsView onViewVenue={() => {}} onViewMusician={() => {}} />
      <AgreementsAndReviewsView
        onOpenReviewModal={() => {}}
        onViewVenue={() => {}}
        onViewMusician={() => {}}
      />
      <CreateEventProposalModal
        isOpen={createOpen}
        onClose={() => {
          setCreateOpen(false);
          onCloseCreateModal?.();
        }}
      />
    </div>
  );
};

function seedFourSlotEvent() {
  localStorage.clear();
  localStorage.setItem('suena_ba_v3_role', 'musico');
  localStorage.setItem('suena_ba_v3_activeMusicianId', 'mus-1');
  localStorage.setItem('suena_ba_v3_activeVenueId', 'venue-1');
  localStorage.setItem(
    'suena_ba_v3_venues',
    JSON.stringify([
      {
        id: 'venue-1',
        name: 'El templo de Palermo',
        type: 'Club de Jazz',
        address: 'Honduras 4800',
        neighborhood: 'Palermo Hollywood',
        coverPhoto: 'https://example.com/v1.jpg',
        photos: ['https://example.com/v1.jpg'],
        bio: 'Sala de prueba',
        capacity: 80,
        backline: ['Batería'],
        acousticCharacteristics: 'Acústica',
        hospitality: 'Camarín',
        rating: 5,
        reviewCount: 0,
        ratingBreakdown: { soundQuality: 5, paymentReliability: 5, hospitality: 5, respect: 5 },
        reviews: [],
      },
    ])
  );
  localStorage.setItem(
    'suena_ba_v3_eventProposals',
    JSON.stringify([
      {
        id: 'ev-4slots-ronda',
        eventCode: 'DG-RONDA-01',
        venueId: 'venue-1',
        venueName: 'El templo de Palermo',
        venueNeighborhood: 'Palermo Hollywood',
        venueAddress: 'Honduras 4800',
        title: 'Ronda de canciones (4 Slots)',
        date: offsetIsoDate(15),
        startTime: '20:00',
        endTime: '00:00',
        totalCapacity: 80,
        remainingCapacity: 80,
        ticketPriceARS: 5000,
        baseCachetARS: 50000,
        musicianPaymentMode: 'cachet_fijo',
        status: 'propuesta',
        rider: {
          stageSize: '6x4 metros',
          soundSystem: 'Consola digital 16 canales',
          lighting: 'Tachos LED RGB',
          dressingRoom: true,
        },
        slots: [
          { id: 'slot-r1', startTime: '20:00', endTime: '21:00', requiredMusicians: 2, status: 'libre' },
          { id: 'slot-r2', startTime: '21:00', endTime: '22:00', requiredMusicians: 1, status: 'libre' },
          { id: 'slot-r3', startTime: '22:00', endTime: '23:00', requiredMusicians: 1, status: 'libre' },
          { id: 'slot-r4', startTime: '23:00', endTime: '00:00', requiredMusicians: 1, status: 'libre' },
        ],
        createdAt: '2026-11-18 20:00',
      },
    ])
  );
  localStorage.setItem('suena_ba_v3_slotBids', JSON.stringify([]));
}

describe('4-Slot Locking, Rejection Reopen & Partial Event Visibility', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('locks proposed slot for musico1 and musico2, leaves remaining 3 open, reopens on rejection, and stays visible when one slot is accepted', async () => {
    seedFourSlotEvent();

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <TestHarness />
          </SessionProvider>
        </AppProvider>
      );
    });

    // 1. musico1 initially sees all 4 open slots for Ronda de canciones
    screen.getByText('Ronda de canciones (4 Slots)');
    let applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    assert.strictEqual(applyButtons.length, 4);

    // 2. musico1 bids on Slot 1 (20:00 - 21:00)
    await act(async () => {
      fireEvent.click(applyButtons[0]);
    });
    const sendBtn = screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i });
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    // Wait for modal auto-close timeout or check immediately after close
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    // Slot 1 is now locked for musico1; only 3 "Cubrir este Horario" buttons remain
    screen.getByText(/Ya te postulaste • Horario bloqueado mientras se revisa tu propuesta/i);
    applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    assert.strictEqual(applyButtons.length, 3);

    // 3. Switch to musico2: Slot 1 is locked, Slots 2-4 stay open
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico2' }));
    });
    screen.getByText(/Horario bloqueado • Propuesta de otro músico en revisión/i);
    applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    assert.strictEqual(applyButtons.length, 3);

    // 4. Switch to Bar and reject musico1's bid -> Slot 1 reopens free for everyone
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    const rejectBtn = screen.getAllByRole('button', { name: /Rechazar/i })[0];
    await act(async () => {
      fireEvent.click(rejectBtn);
    });

    // Switch back to musico1: all 4 slots are open again and Slot 1 can be bid again
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico1' }));
    });
    applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    assert.strictEqual(applyButtons.length, 4);

    // 5. musico1 bids Slot 1 again and Bar accepts it -> event moves to para_publicar
    await act(async () => {
      fireEvent.click(applyButtons[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    const acceptBtn = screen.getAllByRole('button', { name: /Aceptar Propuesta/i })[0];
    await act(async () => {
      fireEvent.click(acceptBtn);
    });
    screen.getByText(/LISTA PARA PUBLICAR/i);

    // 6. Switch to musico2: MUST STILL SEE the event in Convocatorias with 3 available slots!
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico2' }));
    });
    screen.getByText('Ronda de canciones (4 Slots)');
    screen.getByText(/Horario reservado/i);
    applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    assert.strictEqual(applyButtons.length, 3);
  });

  it('preserves musiciansCount selection when switching to counter-proposal, strips leading zero on cachet input, and renders singular 1 músico en escenario', async () => {
    seedFourSlotEvent();

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <TestHarness />
          </SessionProvider>
        </AppProvider>
      );
    });

    const applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    await act(async () => {
      fireEvent.click(applyButtons[0]);
    });

    // Select 1 músico BEFORE switching to counterproposal
    const btn1Musician = screen.getByTestId('musician-count-btn-1');
    await act(async () => {
      fireEvent.click(btn1Musician);
    });
    assert.strictEqual(btn1Musician.getAttribute('aria-pressed'), 'true');

    // Click Contraproponer Monto Fijo
    await act(async () => {
      fireEvent.click(screen.getByTestId('cachet-mode-counter'));
    });

    // 1 músico MUST still be selected after switching to counter-proposal!
    assert.strictEqual(screen.getByTestId('musician-count-btn-1').getAttribute('aria-pressed'), 'true');

    // Clear input completely -> value must become "" (no stuck "0")
    const cachetInput = document.getElementById('musician-bid-counter-input') as HTMLInputElement;
    assert.ok(cachetInput);
    await act(async () => {
      fireEvent.change(cachetInput, { target: { value: '' } });
    });
    assert.strictEqual(cachetInput.value, '');

    // Type '080000' -> leading zero stripped to '80000'
    await act(async () => {
      fireEvent.change(cachetInput, { target: { value: '080000' } });
    });
    assert.strictEqual(cachetInput.value, '80000');

    // Live summary reflects 1 músico & $ 80.000
    const summary = screen.getByTestId('musician-bid-summary');
    assert.match(summary.textContent || '', /1 músico/);
    assert.match(summary.textContent || '', /\$ 80\.000/);

    // Submit and wait auto-close
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    // Verify stored bid kept musiciansCount === 1 and proposedCachetARS === 80000
    const storedBids = JSON.parse(localStorage.getItem('suena_ba_v3_slotBids') || '[]');
    assert.strictEqual(storedBids.length, 1);
    assert.strictEqual(storedBids[0].musiciansCount, 1);
    assert.strictEqual(storedBids[0].proposedCachetARS, 80000);

    // Expand Ver Negociaciones de Músicos -> verify singular "(1 músico en escenario)"
    const negotiationsToggle = screen.getByRole('button', { name: /Ver Negociaciones de Músicos/i });
    await act(async () => {
      fireEvent.click(negotiationsToggle);
    });
    screen.getByText(/\(1 músico en escenario\)/);
  });

  it('supports proposing A la gorra in MusicianBidModal, inline musician counteroffer with A la gorra + musiciansCount update, and Bar creating A la gorra events', async () => {
    seedFourSlotEvent();

    let closeTriggered = false;
    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <TestHarness initialCreateModal={true} onCloseCreateModal={() => { closeTriggered = true; }} />
          </SessionProvider>
        </AppProvider>
      );
    });

    // Switch to Bar and create an event with "🎩 A la gorra" mode
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('create-event-cachet-gorra'));
    });

    const baseCachetInput = screen.getByTestId('create-event-base-cachet-input') as HTMLInputElement;
    const ticketPriceInput = screen.getByTestId('create-event-ticket-price-input') as HTMLInputElement;
    const paidEntryBtn = screen.getByTestId('create-event-ticket-paid') as HTMLButtonElement;
    assert.strictEqual(baseCachetInput.disabled, true);
    assert.strictEqual(baseCachetInput.value, '0');
    assert.strictEqual(ticketPriceInput.disabled, true);
    assert.strictEqual(ticketPriceInput.value, '0');
    assert.strictEqual(paidEntryBtn.disabled, true);

    const titleInput = screen.getByPlaceholderText(/Noche de Jazz/i);
    await act(async () => {
      fireEvent.change(titleInput, { target: { value: 'Peña A La Gorra Test' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Crear Propuesta de Evento/i }));
    });
    assert.strictEqual(closeTriggered, true);

    const createdEvents = JSON.parse(localStorage.getItem('suena_ba_v3_eventProposals') || '[]');
    const gorraEv = createdEvents.find((e: any) => e.title === 'Peña A La Gorra Test');
    assert.ok(gorraEv);
    assert.strictEqual(gorraEv.cachetType, 'a_la_gorra');
    assert.strictEqual(gorraEv.baseCachetARS, 0);
    assert.strictEqual(gorraEv.ticketPriceARS, 0);

    // Switch to Musico1 -> newly created event displays "A la gorra"
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico1' }));
    });
    assert.ok(screen.getAllByText(/A la gorra/i).length >= 1);

    // Open MusicianBidModal on the first fixed event (Ronda de canciones) and propose "🎩 Proponer A la Gorra"
    const applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    const targetApply = applyButtons[applyButtons.length - 1];
    await act(async () => {
      fireEvent.click(targetApply);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('musician-count-btn-2'));
      fireEvent.click(screen.getByTestId('cachet-mode-gorra'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    const bidsAfterSubmit = JSON.parse(localStorage.getItem('suena_ba_v3_slotBids') || '[]');
    assert.strictEqual(bidsAfterSubmit.length, 1);
    assert.strictEqual(bidsAfterSubmit[0].cachetType, 'a_la_gorra');
    assert.strictEqual(bidsAfterSubmit[0].proposedCachetARS, 0);

    // Bar sends fixed counteroffer -> Musico1 inline counters back switching to A la gorra & 3 musicians
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    // Expand negotiations in Bar's Ronda de canciones card if collapsed, or use Bar's Contraproponer button
    const negBarToggle = screen.queryAllByRole('button', { name: /Ver Negociaciones de Músicos \(1\)/i })[0];
    if (negBarToggle && screen.queryAllByRole('button', { name: /Contraproponer/i }).length === 0) {
      await act(async () => {
        fireEvent.click(negBarToggle);
      });
    }
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Contraproponer/i })[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Monto Fijo/i })[0]);
    });
    const barCounterInput = document.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(barCounterInput, { target: { value: '65000' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Contraoferta/i }));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico1' }));
    });
    const musNegToggles = screen.queryAllByRole('button', { name: /Ver Negociaciones de Músicos \(1\)/i });
    if (musNegToggles.length > 0 && screen.queryAllByRole('button', { name: /Contraproponer/i }).length === 0) {
      await act(async () => {
        fireEvent.click(musNegToggles[0]);
      });
    }
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Contraproponer/i })[0]);
    });
    // Switch inline counteroffer to A la gorra and 3 músicos
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Proponer A la gorra/i })[0]);
      fireEvent.click(screen.getAllByRole('button', { name: /^3 músicos$/i })[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Contraoferta/i }));
    });

    const finalBids = JSON.parse(localStorage.getItem('suena_ba_v3_slotBids') || '[]');
    assert.strictEqual(finalBids[0].cachetType, 'a_la_gorra');
    assert.strictEqual(finalBids[0].musiciansCount, 3);
    assert.strictEqual(finalBids[0].status, 'contraoferta_musico');
  });

  it('keeps custom musician QA 1 and Músico Test 2 completely isolated (header, banner, slot lock, negotiations) even if localStorage lacks mus-2', async () => {
    seedFourSlotEvent();
    // Simulate stale localStorage that only stored mus-1 with renamed stageName
    localStorage.setItem(
      'suena_ba_v3_musicians',
      JSON.stringify([
        {
          id: 'mus-1',
          stageName: 'Músico Test 1',
          format: 'Trío',
          genres: ['Jazz'],
          bio: 'Bio',
          avatarUrl: '',
          photos: [],
          membersCount: 3,
          instagramHandle: '@mus1',
          minCachetDefault: 60000,
          technicalRider: '',
          rating: 5,
          reviewCount: 0,
          ratingBreakdown: { punctuality: 5, liveSound: 5, crowdDrawing: 5, professionalism: 5 },
          reviews: [],
        },
      ])
    );

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <TestHarness />
          </SessionProvider>
        </AppProvider>
      );
    });

    // 1. Login as custom musician "Músico QA 1" -> gets unique entity ID != mus-1/mus-2
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'LoginCustomMusicoQA1' }));
    });
    assert.match(
      screen.getByText(/Mostrando convocatorias abiertas para/i).textContent || '',
      /Músico QA 1/i
    );

    // Músico QA 1 bids on Slot 1
    const applyButtons = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    await act(async () => {
      fireEvent.click(applyButtons[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });
    screen.getByText(/Ya te postulaste • Horario bloqueado mientras se revisa tu propuesta/i);

    // 2. Switch to Músico Test 2 via test account login
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'LoginAccountMusico2' }));
    });

    // Actor, header & banner MUST all reflect Músico Test 2 (mus-2)
    assert.strictEqual(screen.getByTestId('active-actor').textContent, 'musico:mus-2:Músico Test 2');
    assert.match(
      screen.getByText(/Mostrando convocatorias abiertas para/i).textContent || '',
      /Músico Test 2/i
    );
    assert.strictEqual(screen.queryByText(/Mostrando convocatorias abiertas para Músico QA 1/i), null);

    // Músico Test 2 MUST NOT see "Ya te postulaste" or Músico QA 1's negotiation panel!
    assert.strictEqual(screen.queryByText(/Ya te postulaste/i), null);
    assert.strictEqual(screen.queryByRole('button', { name: /Ver Negociaciones de Músicos/i }), null);
    screen.getByText(/Horario bloqueado • Propuesta de otro músico en revisión/i);
    assert.ok(screen.getAllByText(/^Bloqueado$/i).length >= 1);
  });

  it('annuls unagreed musician negotiations on event publish (including updateEventProposal status=publicada) and emails both musician and bar', async () => {
    seedFourSlotEvent();
    localStorage.removeItem('degira:sent_emails:v1');

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <TestHarness />
          </SessionProvider>
        </AppProvider>
      );
    });

    // 1. Músico 1 bids Slot 1 -> Bar accepts Slot 1 (event becomes para_publicar)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico1' }));
    });
    let applyBtns = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    await act(async () => {
      fireEvent.click(applyBtns[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Aceptar Propuesta/i })[0]);
    });

    // 2. Músico 2 bids Slot 2 (stays unagreed in pendiente_bar)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToMusico2' }));
    });
    applyBtns = screen.getAllByRole('button', { name: /Cubrir este Horario/i });
    await act(async () => {
      fireEvent.click(applyBtns[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Enviar Propuesta al Anfitrión/i }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1700));
    });

    // 3. Bar publishes via updateEventProposal({ status: 'publicada' }) (or Publicar en Cartelera)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SwitchToBar' }));
    });
    localStorage.removeItem('degira:sent_emails:v1');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'PublishViaUpdate' }));
    });

    // Verify slotBids: mus-1 remains aceptada, mus-2 becomes rechazada with annulment note
    const storedBids = JSON.parse(localStorage.getItem('suena_ba_v3_slotBids') || '[]');
    const bidMus1 = storedBids.find((b: any) => b.musicianId === 'mus-1');
    const bidMus2 = storedBids.find((b: any) => b.musicianId === 'mus-2');
    assert.strictEqual(bidMus1?.status, 'aceptada');
    assert.strictEqual(bidMus2?.status, 'rechazada');
    assert.match(bidMus2?.history?.slice(-1)?.[0]?.note || '', /anulada/i);

    // Verify Slot 2 was reset from 'negociando' back to 'libre'
    const storedEvents = JSON.parse(localStorage.getItem('suena_ba_v3_eventProposals') || '[]');
    const ev = storedEvents.find((e: any) => e.id === 'ev-4slots-ronda');
    assert.strictEqual(ev?.status, 'publicada');
    assert.strictEqual(ev?.slots?.[0]?.status, 'confirmado');
    assert.strictEqual(ev?.slots?.[1]?.status, 'libre');

    // Verify emails sent: published email to Músico 1, annulled email to Músico 2, AND annulled summary email to Bar 1!
    const emails = getSentEmails();
    const publishedToMus1 = emails.find(
      (e) => e.type === 'event_published_musician' && e.targetRole === 'musico' && e.targetEntityId === 'mus-1'
    );
    const annulledToMus2 = emails.find(
      (e) => e.type === 'negotiation_annulled_publish' && e.targetRole === 'musico' && e.targetEntityId === 'mus-2'
    );
    const annulledToBar = emails.find(
      (e) => e.type === 'negotiation_annulled_publish' && e.targetRole === 'bar' && e.targetEntityId === 'venue-1'
    );

    assert.ok(publishedToMus1, 'Expected event_published_musician email to Músico 1');
    assert.ok(annulledToMus2, 'Expected negotiation_annulled_publish email to Músico 2');
    assert.strictEqual(annulledToMus2.to, 'musico2@degira.com.ar');
    assert.ok(annulledToBar, 'Expected negotiation_annulled_publish email to Bar 1');
    assert.strictEqual(annulledToBar.to, 'bar1@degira.com.ar');
    assert.match(annulledToBar.bodyText, /Músico Test 2/);
  });
});


