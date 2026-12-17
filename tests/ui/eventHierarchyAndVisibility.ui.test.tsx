import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { AppProvider } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { AgreementsAndReviewsView } from '../../src/components/AgreementsAndReviewsView.tsx';
import { OpenCallsView } from '../../src/components/OpenCallsView.tsx';
import { ProfileView } from '../../src/components/ProfileView.tsx';
import { CatalogView } from '../../src/components/CatalogView.tsx';
import { offsetIsoDate } from '../../src/utils/bookingLogic.ts';
import type {
  EventProposal,
  MusicianSlotBid,
  NeighborhoodBA,
  PublicEventReservation,
  VenueOpenCall,
  VenueProfile,
} from '../../src/types/index.ts';

const mockClient = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  },
} as any;

const storagePrefix = 'suena_ba_v3_';

function makeVenue(id: string, name: string, neighborhood: NeighborhoodBA): VenueProfile {
  return {
    id,
    name,
    address: `${name} 100`,
    neighborhood,
    coverPhoto: 'https://example.com/v.jpg',
    photos: ['https://example.com/v.jpg'],
    capacity: 100,
    type: 'Club de Jazz',
    bio: `${name} bio`,
    backline: ['PA'],
    acousticCharacteristics: 'Sala acustizada',
    hospitality: 'Camarín',
    rating: 4.8,
    reviewCount: 10,
    ratingBreakdown: {
      soundQuality: 4.8,
      paymentReliability: 4.9,
      hospitality: 4.8,
      respect: 4.9,
    },
    reviews: [],
  };
}

const defaultRider = {
  stageSize: '4x3m',
  soundSystem: 'PA 2 vías',
  micCount: 4,
  backline: ['Ampli guitarra'],
  lighting: 'LED',
};

describe('Event Hierarchy, Musician Per-Local View, Spectator Visibility & Free+Cachet Borderaux (UI)', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('Musician sees interactions by Local -> Event State (incl. A calificar) -> Event -> Bid Status in AgreementsAndReviewsView and ProfileView', async () => {
    localStorage.clear();
    const pastDate = offsetIsoDate(-3);
    const futureDate = offsetIsoDate(6);

    const customVenue = makeVenue('venue-sala-sur', 'Sala Sur Club', 'Villa Crespo');
    localStorage.setItem(
      `${storagePrefix}venues`,
      JSON.stringify([
        makeVenue('venue-1', 'Bar Test 1', 'Palermo Soho'),
        makeVenue('venue-2', 'Bar Test 2', 'San Telmo'),
        customVenue,
      ])
    );

    const events: EventProposal[] = [
      {
        id: 'ev-past-rate',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Noche Pasada A Calificar',
        date: pastDate,
        startTime: '20:00',
        endTime: '22:30',
        targetGenres: ['Jazz'],
        totalCapacity: 80,
        remainingCapacity: 40,
        ticketPriceARS: 5000,
        baseCachetARS: 70000,
        cachetType: 'fijo',
        status: 'publicada',
        eventCode: 'EV-PAST-01',
        slots: [
          {
            id: 'slot-past-1',
            startTime: '20:30',
            endTime: '21:30',
            requiredMusicians: 3,
            status: 'confirmado',
            assignedMusicianId: 'mus-1',
            assignedMusicianName: 'Músico Test 1',
            agreedCachetARS: 70000,
            agreedCachetType: 'fijo',
          },
        ],
        rider: defaultRider,
        createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
      },
      {
        id: 'ev-sur-open',
        venueId: 'venue-sala-sur',
        venueName: 'Sala Sur Club',
        venueAddress: 'Corrientes 5200',
        venueNeighborhood: 'Villa Crespo',
        venuePhoto: 'https://example.com/sur.jpg',
        title: 'Ciclo Indie Villa Crespo',
        date: futureDate,
        startTime: '21:00',
        endTime: '23:30',
        targetGenres: ['Indie'],
        totalCapacity: 100,
        remainingCapacity: 100,
        ticketPriceARS: 0,
        baseCachetARS: 60000,
        cachetType: 'fijo',
        status: 'propuesta',
        eventCode: 'EV-SUR-01',
        slots: [
          {
            id: 'slot-sur-1',
            startTime: '21:30',
            endTime: '22:30',
            requiredMusicians: 3,
            status: 'negociando',
          },
        ],
        rider: defaultRider,
        createdAt: new Date().toISOString(),
      },
    ];

    const bids: MusicianSlotBid[] = [
      {
        id: 'bid-past-acc',
        eventId: 'ev-past-rate',
        slotId: 'slot-past-1',
        musicianId: 'mus-1',
        musicianName: 'Músico Test 1',
        musicianAvatar: 'https://example.com/m1.jpg',
        proposedCachetARS: 70000,
        cachetType: 'fijo',
        musiciansCount: 3,
        equipmentProvided: 'Guitarras y voz',
        equipmentNeeded: 'Monitores',
        status: 'aceptada',
        history: [],
        createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      },
      {
        id: 'bid-sur-counter',
        eventId: 'ev-sur-open',
        slotId: 'slot-sur-1',
        musicianId: 'mus-1',
        musicianName: 'Músico Test 1',
        musicianAvatar: 'https://example.com/m1.jpg',
        proposedCachetARS: 60000,
        cachetType: 'fijo',
        musiciansCount: 3,
        equipmentProvided: 'Instrumentos propios',
        equipmentNeeded: 'Consola',
        status: 'contraoferta_bar',
        history: [],
        createdAt: new Date().toISOString(),
      },
    ];

    const legacyCalls: VenueOpenCall[] = [
      {
        id: 'oc-bar2',
        venueId: 'venue-2',
        venueName: 'Bar Test 2',
        venueAvatar: 'https://example.com/v2.jpg',
        venueNeighborhood: 'San Telmo',
        date: futureDate,
        soundcheckTime: '20:00 hs',
        showTime: '22:00 hs',
        targetGenres: ['Rock'],
        targetFormats: ['Trío'],
        cachetType: 'fijo',
        cachetAmountARS: 50000,
        cachetDetails: 'Cachet fijo',
        providedBackline: ['PA'],
        specialNotes: 'Convocatoria San Telmo',
        status: 'abierta',
        applications: [
          {
            id: 'app-m1-bar2',
            callId: 'oc-bar2',
            musicianId: 'mus-1',
            musicianName: 'Músico Test 1',
            musicianAvatar: 'https://example.com/m1.jpg',
            genres: ['Rock'],
            format: 'Trío',
            proposedCachetARS: 55000,
            note: 'Postulación directa',
            demoTrackTitle: 'Demo vivo',
            status: 'pendiente',
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
    ];

    localStorage.setItem(`${storagePrefix}role`, 'musico');
    localStorage.setItem(`${storagePrefix}activeMusicianId`, 'mus-1');
    localStorage.setItem(`${storagePrefix}eventProposals`, JSON.stringify(events));
    localStorage.setItem(`${storagePrefix}slotBids`, JSON.stringify(bids));
    localStorage.setItem(`${storagePrefix}openCalls`, JSON.stringify(legacyCalls));
    localStorage.setItem(`${storagePrefix}reviews360`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}liveShows`, JSON.stringify([]));

    let reviewed360Title = '';

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <AgreementsAndReviewsView
              onOpenReviewModal={() => {}}
              onOpenReview360={(ev) => {
                reviewed360Title = ev.title;
              }}
              onViewVenue={() => {}}
              onViewMusician={() => {}}
            />
            <ProfileView
              onOpenReviewModal={() => {}}
              onOpenReview360={(ev) => {
                reviewed360Title = ev.title;
              }}
              onSelectTab={() => {}}
            />
          </SessionProvider>
        </AppProvider>
      );
    });

    // 1. AgreementsAndReviewsView -> Mis Postulaciones
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Mis Postulaciones/i }));
    });

    const bar1Group = screen.getByTestId('musician-venue-group-venue-1');
    const surGroup = screen.getByTestId('musician-venue-group-venue-sala-sur');
    const bar2Group = screen.getByTestId('musician-venue-group-venue-2');

    within(bar1Group).getByText('Bar Test 1');
    within(bar1Group).getByTestId('musician-venue-venue-1-state-a_calificar');
    assert.ok(within(bar1Group).getAllByText('Noche Pasada A Calificar').length >= 1);

    within(surGroup).getByText('Sala Sur Club');
    assert.ok(within(surGroup).getAllByText('Ciclo Indie Villa Crespo').length >= 1);
    within(surGroup).getByText('Contraoferta del Anfitrión (Tu turno)');

    assert.ok(within(bar2Group).getAllByText('Bar Test 2').length >= 1);
    within(bar2Group).getByText('Convocatoria del Anfitrión');

    // Filter by Local -> Sala Sur Club via cascading dropdown & verify child dropdowns update
    const musicianVenueSelect = screen.getByTestId('musician-venue-select') as HTMLSelectElement;
    const musicianEventStateSelect = screen.getByTestId('musician-event-state-select') as HTMLSelectElement;
    const musicianEventSelect = screen.getByTestId('musician-event-select') as HTMLSelectElement;
    const musicianStatusSelect = screen.getByTestId('musician-status-select') as HTMLSelectElement;

    await act(async () => {
      fireEvent.change(musicianVenueSelect, { target: { value: 'venue-sala-sur' } });
    });
    assert.strictEqual(screen.queryByTestId('musician-venue-group-venue-1'), null);
    screen.getByTestId('musician-venue-group-venue-sala-sur');
    assert.ok(
      Array.from(musicianEventSelect.options).some((o) =>
        o.textContent?.includes('Ciclo Indie Villa Crespo')
      )
    );
    assert.ok(
      !Array.from(musicianEventSelect.options).some((o) =>
        o.textContent?.includes('Noche Pasada A Calificar')
      )
    );
    assert.ok(
      Array.from(musicianEventStateSelect.options).some(
        (o) => o.value === 'a_calificar' && o.textContent?.includes('(0)')
      )
    );

    // Reset local filter and verify Calificar ahora on A calificar event
    await act(async () => {
      fireEvent.change(musicianVenueSelect, { target: { value: 'todos' } });
      fireEvent.change(musicianStatusSelect, { target: { value: 'a_calificar' } });
    });
    const rateBtn = screen.getByTestId('musician-rate-event-ev-past-rate');
    await act(async () => {
      fireEvent.click(rateBtn);
    });
    assert.strictEqual(reviewed360Title, 'Noche Pasada A Calificar');

    // 2. Musician ProfileView -> Mis Eventos & Bares tab
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-musician-events-tab'));
    });

    const profBar1 = screen.getByTestId('profile-musician-venue-group-venue-1');
    const profSur = screen.getByTestId('profile-musician-venue-group-venue-sala-sur');
    const profBar2 = screen.getByTestId('profile-musician-venue-group-venue-2');

    within(profBar1).getByTestId('profile-musician-venue-venue-1-state-a_calificar');
    within(profSur).getByText('Ciclo Indie Villa Crespo');
    within(profBar2).getByText('Bar Test 2');

    const profileMusicianStatusSelect = screen.getByTestId('profile-musician-status-select') as HTMLSelectElement;
    await act(async () => {
      fireEvent.change(profileMusicianStatusSelect, { target: { value: 'a_calificar' } });
    });
    screen.getByTestId('profile-musician-rate-event-ev-past-rate');
    assert.strictEqual(screen.queryByTestId('profile-musician-venue-group-venue-sala-sur'), null);
  });

  it('Bar sees events grouped by status (incl. A calificar), bids grouped under parent Event, and accurate Borderaux for free $0 + cachet/gorra events', async () => {
    localStorage.clear();
    const pastDate = offsetIsoDate(-2);
    const futureFreeFixed = offsetIsoDate(5);
    const futureFreeGorra = offsetIsoDate(8);

    const events: EventProposal[] = [
      {
        id: 'ev-bar-past',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Show Finalizado Bar',
        date: pastDate,
        startTime: '20:00',
        endTime: '22:00',
        targetGenres: ['Jazz'],
        totalCapacity: 60,
        remainingCapacity: 20,
        ticketPriceARS: 5000,
        baseCachetARS: 60000,
        cachetType: 'fijo',
        status: 'publicada',
        eventCode: 'EV-BP-1',
        slots: [
          {
            id: 'slot-bp-1',
            startTime: '20:30',
            endTime: '21:30',
            requiredMusicians: 2,
            status: 'confirmado',
            assignedMusicianId: 'mus-1',
            assignedMusicianName: 'Músico Test 1',
            agreedCachetARS: 60000,
            agreedCachetType: 'fijo',
          },
        ],
        rider: defaultRider,
        createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      },
      {
        id: 'ev-free-paid-cachet',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Entrada Gratis Cachet Fijo',
        date: futureFreeFixed,
        startTime: '21:00',
        endTime: '23:00',
        targetGenres: ['Rock'],
        totalCapacity: 80,
        remainingCapacity: 76,
        ticketPriceARS: 0,
        baseCachetARS: 40000,
        cachetType: 'fijo',
        status: 'publicada',
        eventCode: 'EV-FF-1',
        slots: [
          {
            id: 'slot-ff-1',
            startTime: '21:30',
            endTime: '22:30',
            requiredMusicians: 2,
            status: 'confirmado',
            assignedMusicianId: 'mus-1',
            assignedMusicianName: 'Músico Test 1',
            agreedCachetARS: 65000,
            agreedCachetType: 'fijo',
          },
        ],
        rider: defaultRider,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ev-free-gorra',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Entrada Gratis A La Gorra',
        date: futureFreeGorra,
        startTime: '21:00',
        endTime: '23:00',
        targetGenres: ['Acústico'],
        totalCapacity: 50,
        remainingCapacity: 50,
        ticketPriceARS: 0,
        baseCachetARS: 0,
        cachetType: 'a_la_gorra',
        status: 'propuesta',
        eventCode: 'EV-FG-1',
        slots: [
          {
            id: 'slot-fg-1',
            startTime: '21:30',
            endTime: '22:30',
            requiredMusicians: 2,
            status: 'negociando',
          },
        ],
        rider: defaultRider,
        createdAt: new Date().toISOString(),
      },
    ];

    const bids: MusicianSlotBid[] = [
      {
        id: 'bid-fg-pending',
        eventId: 'ev-free-gorra',
        slotId: 'slot-fg-1',
        musicianId: 'mus-2',
        musicianName: 'Músico Test 2',
        musicianAvatar: 'https://example.com/m2.jpg',
        proposedCachetARS: 0,
        cachetType: 'a_la_gorra',
        musiciansCount: 2,
        equipmentProvided: 'Guitarra acústica',
        equipmentNeeded: '2 micrófonos',
        status: 'pendiente_bar',
        history: [],
        createdAt: new Date().toISOString(),
      },
    ];

    const reservations: PublicEventReservation[] = [
      {
        id: 'res-free-1',
        eventId: 'ev-free-paid-cachet',
        eventTitle: 'Entrada Gratis Cachet Fijo',
        eventCode: 'EV-FF-1',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        eventDate: futureFreeFixed,
        eventStartTime: '21:00',
        eventEndTime: '23:00',
        userId: 'pub-1',
        userName: 'Publico 1',
        userEmail: 'pub1@degira.com',
        partySize: 4,
        totalARS: 0,
        status: 'confirmada',
        createdAt: new Date(Date.now() - 60000).toISOString(),
        expiresAt: Date.now() + 600000,
      },
    ];

    localStorage.setItem(`${storagePrefix}role`, 'bar');
    localStorage.setItem(`${storagePrefix}activeVenueId`, 'venue-1');
    localStorage.setItem(`${storagePrefix}activeBarAccountId`, 'venue-1');
    localStorage.setItem(
      `${storagePrefix}venues`,
      JSON.stringify([makeVenue('venue-1', 'Bar Test 1', 'Palermo Soho')])
    );
    localStorage.setItem(`${storagePrefix}eventProposals`, JSON.stringify(events));
    localStorage.setItem(`${storagePrefix}slotBids`, JSON.stringify(bids));
    localStorage.setItem(`${storagePrefix}publicEventReservations`, JSON.stringify(reservations));
    localStorage.setItem(`${storagePrefix}reviews360`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}liveShows`, JSON.stringify([]));

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <OpenCallsView onViewVenue={() => {}} onViewMusician={() => {}} />
            <AgreementsAndReviewsView
              onOpenReviewModal={() => {}}
              onOpenReview360={() => {}}
              onViewVenue={() => {}}
              onViewMusician={() => {}}
            />
            <ProfileView onOpenReview360={() => {}} onSelectTab={() => {}} />
          </SessionProvider>
        </AppProvider>
      );
    });

    // OpenCallsView: events grouped by state including A calificar + cascading dropdowns
    screen.getByTestId('bar-events-status-select');
    screen.getByTestId('bar-events-event-select');
    screen.getByTestId('bar-events-tab-a_calificar');
    screen.getByTestId('bar-events-group-a_calificar');
    screen.getByTestId('bar-events-group-publicada');
    screen.getByTestId('bar-events-group-propuesta');

    // AgreementsAndReviewsView: bid grouped under parent Event + cascading dropdowns
    screen.getByTestId('bar-bids-event-state-select');
    screen.getByTestId('bar-bids-event-select');
    screen.getByTestId('bar-bids-status-select');
    const barEvGroup = screen.getByTestId('bar-bids-event-group-ev-free-gorra');
    within(barEvGroup).getByText('Pendientes de tu revisión');
    assert.ok(within(barEvGroup).getAllByText('Músico Test 2').length >= 1);

    // ProfileView: Mis Eventos & Estados tab
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-events-tab'));
    });
    screen.getByTestId('profile-bar-event-state-select');
    screen.getByTestId('profile-bar-event-select');
    screen.getByTestId('profile-bar-bid-status-select');
    screen.getByTestId('profile-bar-state-group-a_calificar');
    const profGorraCard = screen.getByTestId('profile-bar-event-ev-free-gorra');
    within(profGorraCard).getByTestId('profile-bar-event-ev-free-gorra-bid-status-pendientes');

    // ProfileView: per-event Borderaux accuracy for free $0 event with $65.000 fixed slot cachet
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-borderaux-ev-free-paid-cachet'));
    });
    const freeFixedCard = screen.getByTestId('borderaux-event-ev-free-paid-cachet');
    within(freeFixedCard).getByText('Gratis ($ 0)');
    within(freeFixedCard).getByText('$ 65.000');
    within(freeFixedCard).getByText('$ -65.000');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar borderaux' }));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-bar-borderaux-ev-free-gorra'));
    });
    const freeGorraCard = screen.getByTestId('borderaux-event-ev-free-gorra');
    within(freeGorraCard).getByText('A la gorra');
  });

  it('Spectator only sees published Cartelera events (incl. Últimos 10) and sees Mis Reservas grouped by Event -> Status + A calificar', async () => {
    localStorage.clear();
    const pastDate = offsetIsoDate(-3);
    const futureDate = offsetIsoDate(7);

    const events: EventProposal[] = [
      {
        id: 'ev-pub-live',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Show Publicado Visible',
        date: futureDate,
        startTime: '21:00',
        endTime: '23:30',
        targetGenres: ['Jazz'],
        totalCapacity: 80,
        remainingCapacity: 70,
        ticketPriceARS: 7500,
        baseCachetARS: 60000,
        cachetType: 'fijo',
        status: 'publicada',
        eventCode: 'EV-PUB-1',
        slots: [
          {
            id: 's1',
            startTime: '21:30',
            endTime: '22:30',
            requiredMusicians: 2,
            status: 'confirmado',
            assignedMusicianId: 'mus-1',
            assignedMusicianName: 'Músico Test 1',
          },
        ],
        rider: defaultRider,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ev-secret-draft',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Borrador Interno Secreto',
        date: futureDate,
        startTime: '22:00',
        endTime: '23:59',
        targetGenres: ['Rock'],
        totalCapacity: 80,
        remainingCapacity: 80,
        ticketPriceARS: 5000,
        baseCachetARS: 50000,
        cachetType: 'fijo',
        status: 'para_publicar',
        eventCode: 'EV-SEC-1',
        slots: [],
        rider: defaultRider,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ev-past-spectator',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        venuePhoto: 'https://example.com/v1.jpg',
        title: 'Show Pasado Para Reseñar',
        date: pastDate,
        startTime: '20:00',
        endTime: '22:00',
        targetGenres: ['Jazz'],
        totalCapacity: 80,
        remainingCapacity: 20,
        ticketPriceARS: 6000,
        baseCachetARS: 50000,
        cachetType: 'fijo',
        status: 'publicada',
        eventCode: 'EV-PS-1',
        slots: [
          {
            id: 'sp1',
            startTime: '20:30',
            endTime: '21:30',
            requiredMusicians: 2,
            status: 'confirmado',
            assignedMusicianId: 'mus-1',
            assignedMusicianName: 'Músico Test 1',
          },
        ],
        rider: defaultRider,
        createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      },
    ];

    const reservations: PublicEventReservation[] = [
      {
        id: 'res-spec-1',
        eventId: 'ev-pub-live',
        eventTitle: 'Show Publicado Visible',
        eventCode: 'EV-PUB-1',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        eventDate: futureDate,
        eventStartTime: '21:00',
        eventEndTime: '23:30',
        userId: 'pub-1',
        userName: 'Espectador 1',
        userEmail: 'pub1@degira.com',
        partySize: 2,
        totalARS: 15000,
        status: 'pendiente_pago',
        createdAt: new Date(Date.now() - 30000).toISOString(),
        expiresAt: Date.now() + 420000,
      },
      {
        id: 'res-spec-2',
        eventId: 'ev-pub-live',
        eventTitle: 'Show Publicado Visible',
        eventCode: 'EV-PUB-1',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        eventDate: futureDate,
        eventStartTime: '21:00',
        eventEndTime: '23:30',
        userId: 'pub-1',
        userName: 'Espectador 1',
        userEmail: 'pub1@degira.com',
        partySize: 1,
        totalARS: 7500,
        status: 'confirmada',
        createdAt: new Date(Date.now() - 90000).toISOString(),
        expiresAt: Date.now() + 300000,
      },
      {
        id: 'res-spec-past',
        eventId: 'ev-past-spectator',
        eventTitle: 'Show Pasado Para Reseñar',
        eventCode: 'EV-PS-1',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        eventDate: pastDate,
        eventStartTime: '20:00',
        eventEndTime: '22:00',
        userId: 'pub-1',
        userName: 'Espectador 1',
        userEmail: 'pub1@degira.com',
        partySize: 2,
        totalARS: 12000,
        status: 'confirmada',
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        expiresAt: Date.now() - 86400000 * 3 + 480000,
      },
    ];

    localStorage.setItem(`${storagePrefix}role`, 'espectador');
    localStorage.setItem(`${storagePrefix}activePublicUserId`, 'pub-1');
    localStorage.setItem(`${storagePrefix}eventProposals`, JSON.stringify(events));
    localStorage.setItem(`${storagePrefix}publicEventReservations`, JSON.stringify(reservations));
    localStorage.setItem(`${storagePrefix}reservations`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}reviews360`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}liveShows`, JSON.stringify([]));

    let openedSpectatorReview = '';

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <CatalogView onSelectShow={() => {}} onViewVenue={() => {}} onViewMusician={() => {}} />
            <ProfileView
              onOpenReview360={(ev) => {
                openedSpectatorReview = ev.title;
              }}
              onSelectTab={() => {}}
            />
          </SessionProvider>
        </AppProvider>
      );
    });

    // CatalogView strictly shows published Cartelera event and hides para_publicar
    assert.ok(screen.getAllByText('Show Publicado Visible').length >= 1);
    assert.strictEqual(screen.queryByText('Borrador Interno Secreto'), null);

    // Inspect "Reseñas & Info" -> "Últimos 10 Eventos" modal — must NOT leak para_publicar
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Reseñas & Info/i })[0]);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Últimos 10 Eventos/i }));
    });
    assert.strictEqual(screen.queryByText('Borrador Interno Secreto'), null);

    // ProfileView: Mis Reservas grouped under Parent Event -> Status
    const pubGroup = screen.getByTestId('spectator-res-event-group-ev:ev-pub-live');
    within(pubGroup).getByTestId('spectator-res-status-ev:ev-pub-live-confirmada');
    within(pubGroup).getByTestId('spectator-res-status-ev:ev-pub-live-pendiente_pago');

    const pastGroup = screen.getByTestId('spectator-res-event-group-ev:ev-past-spectator');
    within(pastGroup).getByText('A calificar');
    await act(async () => {
      fireEvent.click(within(pastGroup).getByTestId('spectator-rate-event-ev-past-spectator'));
    });
    assert.strictEqual(openedSpectatorReview, 'Show Pasado Para Reseñar');

    // CatalogView cascading dropdowns work
    screen.getByTestId('catalog-neighborhood-select');
    screen.getByTestId('catalog-venue-select');
    screen.getByTestId('catalog-genre-select');

    // Filter reservations by "A calificar" via cascading dropdown
    const specResStatusSelect = screen.getByTestId('spectator-res-status-select') as HTMLSelectElement;
    screen.getByTestId('spectator-res-event-state-select');
    screen.getByTestId('spectator-res-event-select');
    await act(async () => {
      fireEvent.change(specResStatusSelect, { target: { value: 'a_calificar' } });
    });
    assert.strictEqual(screen.queryByTestId('spectator-res-event-group-ev:ev-pub-live'), null);
    screen.getByTestId('spectator-res-event-group-ev:ev-past-spectator');
  });

  it('Past-date openCall application (e.g. 20 Nov) is classified as Vencida • Archivada instead of Pendiente', async () => {
    localStorage.clear();
    const pastCallDate = offsetIsoDate(-11);
    const pastCalls: VenueOpenCall[] = [
      {
        id: 'call-past-nov20',
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueNeighborhood: 'Palermo Soho',
        venueAvatar: 'https://example.com/v1.jpg',
        date: pastCallDate,
        soundcheckTime: '19:00',
        showTime: '21:30',
        targetGenres: ['Jazz'],
        targetFormats: ['Trío'],
        cachetType: 'fijo',
        cachetAmountARS: 120000,
        cachetDetails: '$ 120.000',
        providedBackline: ['PA'],
        specialNotes: 'Convocatoria vieja',
        status: 'abierta',
        applications: [
          {
            id: 'app-nov20',
            callId: 'call-past-nov20',
            musicianId: 'mus-1',
            musicianName: 'Músico Test 1',
            musicianAvatar: '',
            genres: ['Jazz'],
            format: 'Trío',
            proposedCachetARS: 120000,
            note: 'Listos para tocar esa fecha pasada.',
            demoTrackTitle: 'Midnight Sessions (Live Demo)',
            status: 'pendiente',
            createdAt: offsetIsoDate(-15),
          },
        ],
        createdAt: offsetIsoDate(-16),
      },
    ];

    localStorage.setItem(`${storagePrefix}role`, 'musico');
    localStorage.setItem(`${storagePrefix}activeMusicianId`, 'mus-1');
    localStorage.setItem(`${storagePrefix}openCalls`, JSON.stringify(pastCalls));
    localStorage.setItem(`${storagePrefix}eventProposals`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}slotBids`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}liveShows`, JSON.stringify([]));
    localStorage.setItem(`${storagePrefix}reviews360`, JSON.stringify([]));

    await act(async () => {
      render(
        <AppProvider>
          <SessionProvider client={mockClient}>
            <AgreementsAndReviewsView
              onOpenReviewModal={() => {}}
              onViewVenue={() => {}}
              onViewMusician={() => {}}
            />
          </SessionProvider>
        </AppProvider>
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Mis Postulaciones/i }));
    });

    const statusSelect = screen.getByTestId('musician-status-select') as HTMLSelectElement;
    const pendOpt = Array.from(statusSelect.options).find((o) => o.value === 'pendientes');
    const archOpt = Array.from(statusSelect.options).find((o) => o.value === 'cerradas_archivadas');
    assert.ok(pendOpt?.textContent?.includes('(0)'));
    assert.ok(archOpt?.textContent?.includes('(1)'));

    // Switching to Pendientes shows 0 items (no longer shows 'En evaluación por el bar')
    await act(async () => {
      fireEvent.change(statusSelect, { target: { value: 'pendientes' } });
    });
    assert.strictEqual(screen.queryByText(/En evaluación por el anfitrión/i), null);

    // Switching to Cerradas / Archivadas shows Vencida • Archivada
    await act(async () => {
      fireEvent.change(statusSelect, { target: { value: 'cerradas_archivadas' } });
    });
    screen.getByText(/Vencida • Archivada/i);
  });
});
