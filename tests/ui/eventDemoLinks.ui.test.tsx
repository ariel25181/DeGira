import './setup.ts';
import React from 'react';
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext.tsx';
import { SessionProvider } from '../../src/context/SessionContext.tsx';
import { OpenCallsView } from '../../src/components/OpenCallsView.tsx';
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

const DemoLinksHarness: React.FC = () => {
  const { role, loginAsAccount, addNewVenue, createEventProposal, currentVenue, eventProposals } = useApp();
  const [tab, setTab] = React.useState<'convocatorias' | 'cartelera' | 'perfil'>('convocatorias');
  const [viewingTarget, setViewingTarget] = React.useState<{ type: 'musician' | 'venue'; id: string } | null>(null);

  return (
    <div>
      <div data-testid="demo-links-harness-state">
        {role}|{tab}|{eventProposals.map((e) => e.id).join(',')}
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
        data-testid="harness-login-pub1"
        onClick={() => {
          loginAsAccount(TEST_ACCOUNTS.find((a) => a.id === 'account-pub-1')!);
          setTab('cartelera');
          setViewingTarget(null);
        }}
      >
        LoginPub1
      </button>
      <button
        type="button"
        data-testid="harness-create-bar1-venue"
        onClick={() =>
          addNewVenue({
            name: 'Bar Demos Club',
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
      <button
        type="button"
        data-testid="harness-create-published-blues"
        onClick={() => {
          const d = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
          createEventProposal({
            venueId: currentVenue?.id || 'venue-1',
            venueName: currentVenue?.name || 'Bar Demos Club',
            venueAddress: currentVenue?.address || 'Thames 1800',
            venueNeighborhood: currentVenue?.neighborhood || 'Palermo Soho',
            venuePhoto: currentVenue?.coverPhoto || 'https://example.com/v1.jpg',
            title: 'Noche de blues',
            date: d,
            startTime: '21:00',
            endTime: '23:00',
            targetGenres: ['Jazz'],
            totalCapacity: 80,
            baseCachetARS: 120000,
            ticketPriceARS: 8000,
            rider: {
              stageSize: '6x4m',
              soundSystem: 'PA 1000W',
              micCount: 4,
              backline: ['Batería'],
              lighting: 'LED',
            },
            slots: [
              {
                id: 'slot-blues-1',
                startTime: '21:00',
                endTime: '23:00',
                requiredMusicians: 1,
                agreedCachetARS: 120000,
                agreedCachetType: 'fijo',
                status: 'confirmado',
                assignedMusicianId: 'mus-1',
                assignedMusicianName: 'Músico Test 1',
              },
            ],
            status: 'publicada',
          });
        }}
      >
        CreatePublishedBlues
      </button>
      <button type="button" data-testid="nav-convocatorias" onClick={() => { setViewingTarget(null); setTab('convocatorias'); }}>
        Convocatorias
      </button>
      <button type="button" data-testid="nav-cartelera" onClick={() => { setViewingTarget(null); setTab('cartelera'); }}>
        Cartelera
      </button>

      {tab === 'convocatorias' && (
        <OpenCallsView
          onViewVenue={(venueId) => {
            setViewingTarget({ type: 'venue', id: venueId });
            setTab('perfil');
          }}
          onViewMusician={(musicianId) => {
            setViewingTarget({ type: 'musician', id: musicianId });
            setTab('perfil');
          }}
        />
      )}
      {tab === 'cartelera' && (
        <CatalogView
          onViewVenue={(venueId) => {
            setViewingTarget({ type: 'venue', id: venueId });
            setTab('perfil');
          }}
          onViewMusician={(musicianId) => {
            setViewingTarget({ type: 'musician', id: musicianId });
            setTab('perfil');
          }}
        />
      )}
      {tab === 'perfil' && (
        <ProfileView
          viewingTarget={viewingTarget}
          onClearTarget={() => setViewingTarget(null)}
          onSelectTab={(nextTab) => setTab(nextTab as 'convocatorias' | 'cartelera' | 'perfil')}
        />
      )}
    </div>
  );
};

describe('Event Spotify/YouTube demo links: defaults, add, modify, delete, inline edit, and Cartelera display', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('Musician preloads defaults, deletes/modifies/adds links in creation and inline during event, and Bar cannot edit musician event links', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DemoLinksHarness />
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

    // Defaults preloaded from Músico Test 1 profile
    const defaultInput0 = screen.getByTestId('direct-mus-demos-input-0') as HTMLInputElement;
    const defaultInput1 = screen.getByTestId('direct-mus-demos-input-1') as HTMLInputElement;
    assert.equal(defaultInput0.value, 'https://open.spotify.com/artist/degira-mus-1');
    assert.equal(defaultInput1.value, 'https://youtube.com/@musicotest1');

    // Delete first default (Spotify), delete Bandcamp/SoundCloud so only YouTube remains, modify YouTube, and add new Spotify link
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-demos-remove-0'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-demos-remove-2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-mus-demos-remove-1'));
    });

    const modifiedYoutubeInput = screen.getByTestId('direct-mus-demos-input-0') as HTMLInputElement;
    assert.equal(modifiedYoutubeInput.value, 'https://youtube.com/@musicotest1');

    await act(async () => {
      fireEvent.change(modifiedYoutubeInput, {
        target: { value: 'https://youtu.be/nuevoDemoShow' },
      });
      fireEvent.click(screen.getByTestId('direct-mus-demos-add-btn'));
    });

    const addedSpotifyInput = screen.getByTestId('direct-mus-demos-input-1') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(addedSpotifyInput, {
        target: { value: 'https://open.spotify.com/track/fiestaClapperLive' },
      });
    });

    // Fill required event fields and submit
    await act(async () => {
      fireEvent.change(screen.getByTestId('direct-mus-title-input'), {
        target: { value: 'Show con Demos Editados' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-type-input'), {
        target: { value: 'Fecha Propia' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-lineup-input'), {
        target: { value: 'Músico Test 1 + Invitados' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-name'), {
        target: { value: 'Lucero Club' },
      });
      fireEvent.change(screen.getByTestId('direct-mus-venue-address'), {
        target: { value: 'Gorriti 5500' },
      });
      fireEvent.click(screen.getByTestId('direct-mus-submit-btn'));
    });

    const stateText = screen.getByTestId('demo-links-harness-state').textContent || '';
    const eventId = stateText.split('|')[2].split(',').find(Boolean)!;
    assert.ok(eventId, 'Expected created event ID');

    // Verify saved demo chips on OpenCallsView card
    const chip0 = screen.getByTestId(`event-demo-link-chip-${eventId}-0`) as HTMLAnchorElement;
    const chip1 = screen.getByTestId(`event-demo-link-chip-${eventId}-1`) as HTMLAnchorElement;
    assert.equal(chip0.href, 'https://youtu.be/nuevoDemoShow');
    assert.equal(chip1.href, 'https://open.spotify.com/track/fiestaClapperLive');

    // Verify public Cartelera displays those exact links
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    const catLink0 = screen.getByTestId(`catalog-demo-link-${eventId}-0`) as HTMLAnchorElement;
    const catLink1 = screen.getByTestId(`catalog-demo-link-${eventId}-1`) as HTMLAnchorElement;
    assert.equal(catLink0.href, 'https://youtu.be/nuevoDemoShow');
    assert.equal(catLink1.href, 'https://open.spotify.com/track/fiestaClapperLive');

    // Go back to OpenCallsView and edit links inline during the event: delete all defaults & add new one
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`edit-event-demos-btn-${eventId}`));
    });
    // Delete both links so it becomes empty, save, verify empty state & hidden from Cartelera
    await act(async () => {
      fireEvent.click(screen.getByTestId(`event-edit-demos-${eventId}-remove-0`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`event-edit-demos-${eventId}-remove-0`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`save-event-demos-btn-${eventId}`));
    });
    screen.getByTestId(`event-demo-links-empty-${eventId}`);

    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    assert.strictEqual(screen.queryByTestId(`catalog-demo-links-${eventId}`), null);

    // Edit again and restore defaults + add extra YouTube link
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`edit-event-demos-btn-${eventId}`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`event-edit-demos-${eventId}-restore-defaults-btn`));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`save-event-demos-btn-${eventId}`));
    });
    const restoredChip0 = screen.getByTestId(`event-demo-link-chip-${eventId}-0`) as HTMLAnchorElement;
    assert.equal(restoredChip0.href, 'https://open.spotify.com/artist/degira-mus-1');

    // Switch to Bar account -> Bar must NOT see edit button on Musician's direct event
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    assert.strictEqual(screen.queryByTestId(`edit-event-demos-btn-${eventId}`), null);
  });

  it('Bar adds, modifies, and edits Spotify/YouTube demo links on a Bar direct event and sees them in Cartelera', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DemoLinksHarness />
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

    // Bar adds 2 demo links in creation modal
    await act(async () => {
      fireEvent.click(screen.getByTestId('bar-event-demos-add-first-btn'));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('bar-event-demos-input-0'), {
        target: { value: 'https://open.spotify.com/artist/barShowcase' },
      });
      fireEvent.click(screen.getByTestId('bar-event-demos-add-btn'));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('bar-event-demos-input-1'), {
        target: { value: 'https://youtube.com/watch?v=barSession1' },
      });
    });

    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText(/Noche de Jazz & Blues en Palermo/i), {
        target: { value: 'Ciclo Bar con Spotify' },
      });
      fireEvent.change(screen.getByTestId('bar-direct-event-type'), {
        target: { value: 'Ciclo Indie' },
      });
      fireEvent.change(screen.getByTestId('bar-direct-lineup'), {
        target: { value: 'Trío Invitado' },
      });
      fireEvent.click(screen.getByTestId('bar-create-event-submit'));
    });

    const stateText = screen.getByTestId('demo-links-harness-state').textContent || '';
    const eventId = stateText.split('|')[2].split(',').find(Boolean)!;
    assert.ok(eventId, 'Expected Bar direct event ID');

    // Verify Cartelera shows Bar's added links
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-cartelera'));
    });
    const catSpotify = screen.getByTestId(`catalog-demo-link-${eventId}-0`) as HTMLAnchorElement;
    const catYoutube = screen.getByTestId(`catalog-demo-link-${eventId}-1`) as HTMLAnchorElement;
    assert.equal(catSpotify.href, 'https://open.spotify.com/artist/barShowcase');
    assert.equal(catYoutube.href, 'https://youtube.com/watch?v=barSession1');

    // Bar edits inline on OpenCallsView to modify YouTube link
    await act(async () => {
      fireEvent.click(screen.getByTestId('nav-convocatorias'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`edit-event-demos-btn-${eventId}`));
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId(`event-edit-demos-${eventId}-input-1`), {
        target: { value: 'https://youtu.be/updatedSession2' },
      });
      fireEvent.click(screen.getByTestId(`save-event-demos-btn-${eventId}`));
    });

    const updatedChip = screen.getByTestId(`event-demo-link-chip-${eventId}-1`) as HTMLAnchorElement;
    assert.equal(updatedChip.href, 'https://youtu.be/updatedSession2');
  });

  it('Public spectator uses Ver mi música next to musician and clicks musician name to open public musician profile', async () => {
    await act(async () => {
      render(
        <SessionProvider client={mockClient}>
          <AppProvider>
            <DemoLinksHarness />
          </AppProvider>
        </SessionProvider>
      );
    });

    // Bar creates venue and published event featuring Músico Test 1
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-bar1'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-bar1-venue'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-create-published-blues'));
    });

    const stateText = screen.getByTestId('demo-links-harness-state').textContent || '';
    const eventId = stateText.split('|')[2].split(',').find(Boolean)!;
    assert.ok(eventId, 'Expected published event ID');

    // Switch to public spectator in Cartelera
    await act(async () => {
      fireEvent.click(screen.getByTestId('harness-login-pub1'));
    });

    // Click "Ver mi música" next to Músico Test 1
    const verMusicaBtn = screen.getByTestId(`catalog-ver-musica-btn-${eventId}-slot-blues-1`);
    assert.match(verMusicaBtn.textContent || '', /Ver mi música/i);
    await act(async () => {
      fireEvent.click(verMusicaBtn);
    });

    // Music modal shows Músico Test 1 featured demo and Spotify/YouTube links
    screen.getByTestId('catalog-musician-music-modal');
    assert.match(
      screen.getByTestId('music-modal-featured-demo').textContent || '',
      /Midnight Sessions \(Live Demo\)/i
    );
    const modalSpotify = screen.getByTestId('music-modal-artist-link-0') as HTMLAnchorElement;
    const modalYoutube = screen.getByTestId('music-modal-artist-link-1') as HTMLAnchorElement;
    assert.equal(modalSpotify.href, 'https://open.spotify.com/artist/degira-mus-1');
    assert.equal(modalYoutube.href, 'https://youtube.com/@musicotest1');

    // Close modal, then click Músico Test 1 name directly on Cartelera card
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar modal de música' }));
    });
    assert.strictEqual(screen.queryByTestId('catalog-musician-music-modal'), null);

    const musicianProfileBtn = screen.getByTestId(`catalog-musician-profile-btn-${eventId}-slot-blues-1`);
    assert.equal(musicianProfileBtn.textContent?.trim(), 'Músico Test 1');
    await act(async () => {
      fireEvent.click(musicianProfileBtn);
    });

    // Public spectator now sees Músico Test 1 public profile with streaming links and "Música & Próximos Shows" tab (no B2B Rider Técnico)
    screen.getByRole('heading', { name: 'Músico Test 1' });
    screen.getByTestId('public-musician-header-music');
    assert.equal(
      (screen.getByTestId('profile-musician-music-link-0') as HTMLAnchorElement).href,
      'https://open.spotify.com/artist/degira-mus-1'
    );
    assert.strictEqual(screen.queryByRole('button', { name: /Rider Técnico/i }), null);

    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-musician-public-music-tab'));
    });
    const publicShowsTab = screen.getByTestId('public-musician-music-shows-tab');
    assert.match(publicShowsTab.textContent || '', /Noche de blues/i);

    // Clicking "← Volver a Cartelera" returns spectator to Cartelera
    await act(async () => {
      fireEvent.click(screen.getByTestId('profile-back-cartelera-btn'));
    });
    assert.match(screen.getByTestId('demo-links-harness-state').textContent || '', /^espectador\|cartelera\|/);
  });
});
