import { MusicianProfile, PublicUserProfile, UserRole, VenueProfile } from '../types/index.ts';
import { findTestAccountByEmail } from '../data/testAccounts.ts';

function stableHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function resolveCustomAccountEntityId(
  role: UserRole,
  email: string,
  displayName = ''
): string {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail) {
    const testAccount = findTestAccountByEmail(cleanEmail);
    if (testAccount && testAccount.role === role) {
      return testAccount.entityId;
    }
    if (testAccount && testAccount.role !== role) {
      // Same test email logged under another role must never collide with another entity ID
      return `${role === 'bar' ? 'venue' : role === 'musico' ? 'mus' : 'user-pub'}-acc-${stableHash(`${role}:${cleanEmail}`)}`;
    }
  }

  const seed = cleanEmail || `${role}:${displayName.trim().toLowerCase() || 'guest'}`;
  const hash = stableHash(`${role}:${seed}`);
  if (role === 'bar') return `venue-acc-${hash}`;
  if (role === 'musico') return `mus-acc-${hash}`;
  return `user-pub-acc-${hash}`;
}

export function buildFallbackMusicianProfile(
  musicianId: string,
  stageName?: string
): MusicianProfile {
  const cleanName = stageName?.trim() || (musicianId === 'mus-2' ? 'Músico Test 2' : musicianId === 'mus-1' ? 'Músico Test 1' : `Músico (${musicianId})`);
  return {
    id: musicianId,
    stageName: cleanName,
    format: 'Dúo',
    genres: ['Rock', 'Indie'],
    bio: `${cleanName} — Perfil artístico en DeGira.`,
    avatarUrl:
      'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80',
    ],
    membersCount: 2,
    instagramHandle: `@${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'degira'}`,
    minCachetDefault: 80000,
    technicalRider: 'Equipamiento estándar de sala y micrófono vocal.',
    rating: 5.0,
    reviewCount: 0,
    ratingBreakdown: {
      punctuality: 5,
      liveSound: 5,
      crowdDrawing: 5,
      professionalism: 5,
    },
    reviews: [],
  };
}

export function buildFallbackPublicUserProfile(
  userId: string,
  name?: string,
  email?: string
): PublicUserProfile {
  const cleanName = name?.trim() || 'Usuario Público';
  return {
    id: userId,
    name: cleanName,
    email: email?.trim() || `${userId}@degira.com.ar`,
    avatarUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    favoriteGenres: ['Jazz', 'Rock'],
    preferredNeighborhoods: ['Palermo Soho'],
    createdAt: new Date().toISOString().split('T')[0],
  };
}

export function buildFallbackVenueProfile(
  venueId: string,
  ownerBarId: string,
  name?: string
): VenueProfile {
  const cleanName = name?.trim() || 'Bar DeGira';
  return {
    id: venueId,
    ownerBarId,
    name: cleanName,
    type: 'Espacio Cultural',
    address: 'Buenos Aires',
    neighborhood: 'Palermo Soho',
    coverPhoto:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop&q=80',
    ],
    bio: `${cleanName} — Sala de música en vivo en DeGira.`,
    capacity: 80,
    backline: ['Consola digital', 'Micrófonos vocales'],
    acousticCharacteristics: 'Sala acondicionada para shows en vivo.',
    hospitality: 'Camarín y prueba de sonido previa.',
    rating: 5.0,
    reviewCount: 0,
    ratingBreakdown: {
      soundQuality: 5,
      paymentReliability: 5,
      hospitality: 5,
      respect: 5,
    },
    reviews: [],
  };
}

export function mergeWithSeedProfiles<T extends { id: string }>(
  seedItems: T[],
  storedItems: T[]
): T[] {
  const byId = new Map<string, T>();
  seedItems.forEach((item) => byId.set(item.id, item));
  storedItems.forEach((item) => {
    if (item && typeof item.id === 'string' && item.id.trim()) {
      byId.set(item.id, item);
    }
  });
  return Array.from(byId.values());
}

export function resolveCurrentMusicianStrict(params: {
  musicians: MusicianProfile[];
  activeMusicianId: string;
  fallbackStageName?: string;
}): MusicianProfile {
  const { musicians, activeMusicianId, fallbackStageName } = params;
  const cleanId = activeMusicianId.trim() || 'mus-1';
  const found = musicians.find((m) => m.id === cleanId);
  if (found) return found;
  // Never fall back to musicians[0] ('mus-1') when activeMusicianId is another ID!
  return buildFallbackMusicianProfile(cleanId, fallbackStageName);
}
