import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  INITIAL_VENUES,
  INITIAL_MUSICIANS,
  INITIAL_OPEN_CALLS,
  INITIAL_MUSICIAN_AVAILABILITIES,
  INITIAL_LIVE_SHOWS,
  INITIAL_PUBLIC_USERS,
  INITIAL_SPECTATOR_RESERVATIONS,
  INITIAL_EVENT_PROPOSALS,
  INITIAL_SLOT_BIDS,
  INITIAL_EVENT_RESERVATIONS,
  INITIAL_REVIEWS_360,
} from '../data/seedData.ts';
import {
  ADMIN_PROMO_CATALOG_IDS,
  hydrateAdminPromoSeedVisuals,
  mergeAdminPromoCatalogEvents,
} from '../data/adminPromoCatalog.ts';
import {
  UserRole,
  VenueProfile,
  MusicianProfile,
  VenueOpenCall,
  MusicianAvailability,
  LiveShowConfirmed,
  Review,
  Application,
  DirectOffer,
  MusicGenre,
  NeighborhoodBA,
  PublicUserProfile,
  SpectatorReservation,
  EventProposal,
  EventSlot,
  EventRider,
  MusicianSlotBid,
  PublicEventReservation,
  ReservationStatus,
  EventReview360,
  MusicianMusicLinks,
  MusicianInputChannel,
  SpectatorBenefit,
  CachetMode,
  MusicianOpportunity,
  BarOpportunityProposal,
  EconomicTerms,
  PublicEntryMode,
  OpportunityVisibility,
  VenueFiscalProfile,
  MusicianTrustProfile,
  PostShowConfirmation,
  BarManualInvoice,
  PostShowOutcome,
  AirbnbCancellationTier,
} from '../types/index.ts';
import {
  DEFAULT_CANCELLATION_POLICY,
  PLATFORM_COMMISSION_PERCENT,
  isAdminEmail,
} from '../config/platformConfig.ts';
import { cleanTicketUrl } from '../utils/ticketLinks.ts';
import {
  applyMusicianProfileImmutableLocks,
  applyVenueProfileImmutableLocks,
  calculateAirbnbTicketRefund,
  canBarPublishEventToCartelera,
  canMusicianUseEntryMode,
  computeCuentaYOrdenSettlement,
  createLightweightMusicianRegistration,
  createLightweightVenueRegistration,
  getEventStartDateTimeMs,
  validateBarManualInvoice,
} from '../domain/cuentaYOrdenRules.ts';
import { requestMercadoPagoRefund } from '../utils/mercadoPago.ts';
import {
  calculateNewRating,
  calculateNewBreakdown,
  formatARS,
  offsetIsoDate,
} from '../utils/bookingLogic.ts';
import { getEventAgreedCachetTotal } from '../utils/eventHierarchy.ts';
import { formatEventOrBidRemuneration } from '../utils/musicianOpportunities.ts';
import {
  autoPublishPromoEventToWebhook,
  enqueuePendingInstagramCloudSync,
  markInstagramEventPublished,
  readPendingInstagramCloudSync,
  removePendingInstagramCloudSync,
} from '../utils/instagramShare.ts';
import {
  applyPaymentConfirmationToEvent,
  restoreCapacityOnReservationRelease,
} from '../utils/capacityLogic.ts';
import {
  REVIEW_UNLOCK_DELAY_MS,
  getEventEndTimestampMs,
} from '../utils/reviewEligibility.ts';
import {
  canSubmitBidForSlot,
  isActiveSlotBid,
  isEventArchived,
  archivePastEvents,
  applyBidSubmissionTransition,
  applyBidResponseTransition,
  applyBidRetractionTransition,
  applyPublishEventTransition,
  applyCancelEventTransition,
  applyReopenEventTransition,
  findVenueDateConflicts,
  formatVenueDateConflictMessage,
  findMusicianDirectDateConflicts,
  formatMusicianDateConflictMessage,
  getBarCancellationPolicyState,
  getMusicianCancellationPolicyState,
  ADMIN_URGENCY_EMAIL,
  makeUniqueId,
} from '../utils/slotBidding.ts';
import {
  acceptProposalVersionTransition,
  closeOpportunityWithoutAgreementTransition,
  computeExtendedBorderaux,
  counterBarProposalTransition,
  createMusicianOpportunityState,
  expireStaleOpportunitiesAndProposals,
  formatEconomicTermsSummary,
  parseIsoWithDefaultOffsetMs,
  publishMusicianOpportunityTransition,
  rejectBarProposalTransition,
  sanitizeEconomicTermsForMode,
  submitBarProposalTransition,
  withdrawBarProposalTransition,
  withdrawMusicianOpportunityTransition,
  type CreateOpportunityInput,
} from '../utils/musicianOpportunities.ts';
import {
  canActorEditEventDemoLinks,
  isValidDemoLinkUrl,
  normalizeDemoLinkInput,
  sanitizeEventDemoLinks,
  validateEventDemoLinkInputs,
} from '../utils/eventDemoLinks.ts';
import {
  canActorEditEventPhoto,
  DEFAULT_BAR_PHOTO,
  DEFAULT_MUSICIAN_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../utils/eventPhoto.ts';
import { ACCOUNTS_BLANK_SLATE_ISO } from '../utils/blankSlate.ts';
import {
  auth,
  testFirestoreConnection,
  pauseFirestoreNetwork,
  resumeFirestoreNetwork,
  connectWithGoogle,
  disconnectFromGoogle,
} from '../lib/firebase.ts';
import {
  ensureFreshAuthToken,
  getFriendlyCloudSyncError,
  isBrowserOnline,
  isTransientNetworkError,
} from '../utils/cloudSyncResilience.ts';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  subscribeToCloudState,
  subscribeToPublicPromoEvents,
  mergeByIdWithCloudPriority,
  pushLocalCustomItemsToCloud,
  purgeLegacyCloudDocs,
  clearCloudWorkspace,
  clearHostEventsFromCloud,
  syncVenueCreate,
  syncVenuePhotoUpdate,
  syncVenueDetailsUpdate,
  syncVenueRiderUpdate,
  syncEventProposalCreate,
  syncEventProposalSlotsAndStatus,
  syncEventProposalBarUpdate,
  syncAdminPromoEventUpdate,
  deleteAdminPromoEventFromCloud,
  syncEventCapacityOrWaitlist,
  syncSlotBidCreate,
  syncSlotBidMusicianUpdate,
  syncSlotBidBarResponse,
  syncReservationCreate,
  syncReservationSpectatorUpdate,
  syncReservationMercadoPagoConfirm,
  syncReservationBarUpdate,
  syncReview360Create,
  syncMusicianOpportunityCreate,
  syncMusicianOpportunityUpdate,
  syncBarOpportunityProposalCreate,
  syncBarOpportunityProposalUpdate,
  syncVenueFiscalProfile,
  syncMusicianTrustProfile,
} from '../services/firestoreSync.ts';
import {
  sendQrTicketEmail,
  sendPaymentUploadedAlertToBar,
  sendEventPublishedToMusician,
  sendReviewReminderEmail,
  sendProposalReceivedEmailToBar,
  sendNegotiationUpdateEmailToMusician,
  sendReservationCreatedEmail,
  sendReservationExpiredEmail,
  sendEventCancelledEmail,
  sendAdminUrgencyEmail,
  sendNegotiationAnnulledOnPublishToMusician,
  sendNegotiationAnnulledOnPublishToBar,
  sendPostShowConfirmationEmails,
  registerEmailAuthTokenProvider,
} from '../lib/emailService.ts';
import { sendPushNotification } from '../lib/push.ts';
import { clearActiveSession, saveActiveSession } from '../lib/degiraSession.ts';
import { TestAccount } from '../data/testAccounts.ts';
import {
  mergeSlotBidsMonotonic,
  mergeEventProposalsMonotonic,
  mergeReservationsMonotonic,
  mergeMusicianOpportunitiesMonotonic,
  mergeBarProposalsMonotonic,
  type PendingCapacityOverride,
} from '../utils/cloudMerge.ts';
import {
  resolveVenueEmail,
  resolveMusicianEmail,
  resolvePublicUserEmail,
  resolveActiveProfileIdentity,
  isNotificationVisibleToProfile,
} from '../utils/notificationScoping.ts';
import {
  getVenuesOwnedByBar,
  normalizeCloudVenue,
  normalizeCloudEventProposal,
  resolveBarOwnerId,
} from '../utils/venueOwnership.ts';
import {
  resolveCustomAccountEntityId,
  buildFallbackMusicianProfile,
  buildFallbackPublicUserProfile,
  buildFallbackVenueProfile,
  mergeWithSeedProfiles,
  resolveCurrentMusicianStrict,
} from '../utils/accountIdentity.ts';
import {
  canConvertDirectEventToCall,
  countActiveReservationsForEvent,
} from '../utils/directEvents.ts';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'application' | 'offer' | 'confirmed' | 'review' | 'system';
  targetRole?: UserRole;
  targetEntityId?: string;
  targetEmail?: string;
}

interface AppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeMusicianId: string;
  setActiveMusicianId: (id: string) => void;
  activeVenueId: string;
  setActiveVenueId: (id: string) => void;
  activeBarAccountId: string;
  activePublicUserId: string;
  setActivePublicUserId: (id: string) => void;

  venues: VenueProfile[];
  ownedVenues: VenueProfile[];
  musicians: MusicianProfile[];
  publicUsers: PublicUserProfile[];
  openCalls: VenueOpenCall[];
  musicianAvailabilities: MusicianAvailability[];
  liveShows: LiveShowConfirmed[];
  notifications: NotificationItem[];
  reservations: SpectatorReservation[];

  // Nuevas entidades DeGira
  eventProposals: EventProposal[];
  slotBids: MusicianSlotBid[];
  publicEventReservations: PublicEventReservation[];
  reviews360: EventReview360[];
  musicianOpportunities: MusicianOpportunity[];
  barOpportunityProposals: BarOpportunityProposal[];
  venueFiscalProfiles: Record<string, VenueFiscalProfile>;
  musicianTrustProfiles: Record<string, MusicianTrustProfile>;

  currentMusician: MusicianProfile | undefined;
  currentVenue: VenueProfile | undefined;
  currentPublicUser: PublicUserProfile | undefined;
  userDisplayName: string;
  setUserDisplayName: (name: string) => void;

  // Actions
  publishOpenCall: (callData: Omit<VenueOpenCall, 'id' | 'applications' | 'createdAt' | 'status'>) => void;
  applyToOpenCall: (callId: string, application: Omit<Application, 'id' | 'callId' | 'status' | 'createdAt'>) => void;
  acceptApplication: (callId: string, applicationId: string) => void;
  rejectApplication: (callId: string, applicationId: string) => void;

  publishAvailability: (availData: Omit<MusicianAvailability, 'id' | 'directOffers' | 'createdAt' | 'status'>) => void;
  sendDirectOffer: (availabilityId: string, offer: Omit<DirectOffer, 'id' | 'availabilityId' | 'status' | 'createdAt'>) => void;
  acceptDirectOffer: (availabilityId: string, offerId: string) => void;
  rejectDirectOffer: (availabilityId: string, offerId: string) => void;

  submitReview: (reviewData: Omit<Review, 'id' | 'createdAt'>, showIdToComplete?: string) => void;
  markNotificationsAsRead: () => void;
  markSingleNotificationAsRead: (id: string) => void;
  resetAllData: () => void;
  clearAllEvents: () => Promise<{ ok: boolean; count: number }>;

  // Spectator & Mercado Pago Reservations
  createReservation: (data: Omit<SpectatorReservation, 'id' | 'createdAt'>) => SpectatorReservation;
  payReservation: (reservationId: string, mpPaymentId?: string) => void;
  cancelReservation: (reservationId: string) => void;

  // Acciones DeGira Eventos, Propuestas, Bids, Comprobantes y Calificaciones 360
  createEventProposal: (data: Omit<EventProposal, 'id' | 'createdAt' | 'eventCode' | 'remainingCapacity'>) => EventProposal;
  updateEventProposal: (id: string, updates: Partial<EventProposal>) => void;
  updateEventDemoLinks: (eventId: string, rawLinks: string[]) => { ok: boolean; message?: string };
  updateEventPhoto: (eventId: string, rawPhotoUrl: string) => { ok: boolean; message?: string };
  publishEventProposal: (id: string) => { ok: boolean; message?: string };
  approveAndPublishEvent: (proposalId: string) => void;
  cancelEventProposal: (eventId: string, reason?: string) => { ok: boolean; message?: string };
  reopenEventProposal: (eventId: string) => { ok: boolean; message?: string };
  editEventProposalDetails: (
    eventId: string,
    updates: Partial<EventProposal> & { reopenToProposal?: boolean; clearCancelDaysBefore?: boolean }
  ) => { ok: boolean; message?: string };
  convertBarDirectEventToCall: (eventId: string) => { ok: boolean; message?: string };
  sendAdminUrgency: (params: { eventId: string; bidId?: string; reason: string }) => { ok: boolean; message: string };
  addNewVenue: (venueData: Omit<VenueProfile, 'id' | 'rating' | 'reviewCount' | 'reviews' | 'ratingBreakdown'>) => VenueProfile;
  saveVenueRiderTemplate: (venueId: string, template: EventRider) => void;
  updateVenueDetails: (
    venueId: string,
    updates: { backline?: string[]; acousticCharacteristics?: string; hospitality?: string }
  ) => void;
  saveVenueFiscalProfile: (profile: VenueFiscalProfile) => void;
  saveMusicianTrustProfile: (profile: MusicianTrustProfile) => void;
  submitPostShowConfirmation: (
    eventId: string,
    params: { outcome: PostShowOutcome; description: string }
  ) => { ok: boolean; message?: string };
  registerBarManualInvoice: (
    eventId: string,
    invoice: Omit<BarManualInvoice, 'id' | 'createdAt' | 'createdByUserId'>
  ) => { ok: boolean; message?: string; invoice?: BarManualInvoice };
  liquidateMusicianCachet: (proposalId: string) => void;
  submitSlotBid: (data: {
    eventId: string;
    slotId: string;
    proposedCachetARS: number;
    cachetType?: CachetMode;
    musiciansCount: number;
    equipmentProvided: string;
    equipmentNeeded: string;
    musicLinks?: MusicianMusicLinks;
    inputList?: MusicianInputChannel[];
    initialNote?: string;
    cancelDaysBefore?: number;
  }) => { ok: boolean; message?: string };
  updateMusicianMusicLinks: (musicianId: string, links: MusicianMusicLinks, inputList?: MusicianInputChannel[]) => void;
  sendMusicianProposalReminder: (bidId: string) => { success: boolean; message: string };
  retractMusicianSlotBid: (bidId: string) => { success: boolean; message: string };
  respondToSlotBid: (
    bidId: string,
    action: 'accept' | 'reject' | 'counter',
    counterCachet?: number,
    note?: string,
    options?: { cachetType?: CachetMode; musiciansCount?: number }
  ) => { ok: boolean; message?: string };
  createPublicEventReservation: (
    eventId: string,
    partySize: number,
    userName?: string,
    userEmail?: string
  ) => PublicEventReservation;
  cancelPublicEventReservation: (reservationId: string) => void;
  updatePublicUserProfile: (updates: Partial<PublicUserProfile>) => void;
  uploadPaymentReceipt: (reservationId: string, imageDataUrl: string, ocrNotes?: string) => void;
  confirmReservationPayment: (reservationId: string) => void;
  confirmMercadoPagoReservationPayment: (params: {
    reservationId: string;
    paymentId: string;
    status: string;
    statusDetail?: string;
    paidAt?: string;
  }) => PublicEventReservation | null;
  getAuthIdToken: () => Promise<string | null>;
  rejectReservationPayment: (reservationId: string, reason: string) => void;
  expireReservation: (reservationId: string) => void;
  checkInReservation: (qrCodeOrReservationId: string) => { success: boolean; message: string; reservation?: PublicEventReservation };
  joinEventWaitlist: (proposalId: string, email: string) => { success: boolean; message: string };
  triggerOneHourPostEventFeedback: (eventId: string) => void;
  submitReview360: (reviewData: Omit<EventReview360, 'id' | 'createdAt'>) => void;
  spectatorBenefits: SpectatorBenefit[];
  addSpectatorBenefit: (benefit: SpectatorBenefit) => void;

  // Oportunidades creadas por Músicos y Propuestas de Bares (BRD v1.1)
  createMusicianOpportunity: (
    input: Omit<CreateOpportunityInput, 'musicianId' | 'musicianName' | 'musicianAvatar' | 'ownerUid'>
  ) => { ok: boolean; opportunity?: MusicianOpportunity; message?: string };
  publishMusicianOpportunity: (opportunityId: string) => { ok: boolean; message?: string };
  withdrawMusicianOpportunity: (opportunityId: string, reason?: string) => { ok: boolean; message?: string };
  closeOpportunityWithoutAgreement: (opportunityId: string, reason?: string) => { ok: boolean; message?: string };
  submitBarOpportunityProposal: (params: {
    opportunityId: string;
    venueId: string;
    proposedDate: string;
    proposedStartTime: string;
    proposedEndTime: string;
    publicEntryMode: PublicEntryMode;
    ticketPriceARS: number;
    economicTerms: EconomicTerms;
    additionalConditions: string;
    expiresAt: string;
    note?: string;
    barDecision?: 'aceptar_todo' | 'contraofertar_pago';
  }) => { ok: boolean; proposal?: BarOpportunityProposal; message?: string };
  counterBarOpportunityProposal: (params: {
    proposalId: string;
    proposedDate: string;
    proposedStartTime: string;
    proposedEndTime: string;
    publicEntryMode: PublicEntryMode;
    ticketPriceARS: number;
    economicTerms: EconomicTerms;
    additionalConditions: string;
    expiresAt?: string;
    note: string;
  }) => { ok: boolean; proposal?: BarOpportunityProposal; message?: string };
  rejectBarOpportunityProposal: (proposalId: string, reason?: string) => { ok: boolean; message?: string };
  withdrawBarOpportunityProposal: (proposalId: string, reason?: string) => { ok: boolean; message?: string };
  acceptBarOpportunityProposalVersion: (
    proposalId: string,
    targetVersion: number
  ) => { ok: boolean; bilaterallyConfirmed?: boolean; createdEvent?: EventProposal; message?: string };

  // Session & Authentication & Cloud Sync
  loginTriggerCount: number;
  markUserLoggedIn: () => void;
  loginAsAccount: (account: TestAccount, options?: { remember24h?: boolean }) => void;
  loginWithCustomAccount: (params: {
    role: UserRole;
    email: string;
    displayName: string;
    remember24h?: boolean;
    venueFiscalProfile?: Partial<VenueFiscalProfile>;
    musicianTrustProfile?: Partial<MusicianTrustProfile>;
  }) => void;
  logout: () => void;
  firebaseUser: User | null;
  isAdminUser: boolean;
  createAdminPromoEvent: (params: {
    title: string;
    directLineupDescription: string;
    directEventType?: string;
    venueName: string;
    venueAddress: string;
    venueNeighborhood: NeighborhoodBA;
    venuePhoto?: string;
    date: string;
    startTime: string;
    endTime: string;
    targetGenres: MusicGenre[];
    publicEntryMode?: PublicEntryMode;
    ticketPriceARS?: number;
    youtubeUrl?: string;
    spotifyUrl?: string;
    ticketUrl?: string;
    promoNote?: string;
    contributorName?: string;
    publishImmediately?: boolean;
  }) => Promise<{ ok: boolean; event?: EventProposal; pendingApproval?: boolean; message?: string }>;
  updateAdminPromoEvent: (
    eventId: string,
    params: {
      title: string;
      directLineupDescription: string;
      directEventType?: string;
      venueName: string;
      venueAddress: string;
      venueNeighborhood: NeighborhoodBA;
      venuePhoto?: string;
      date: string;
      startTime: string;
      endTime: string;
      targetGenres: MusicGenre[];
      publicEntryMode?: PublicEntryMode;
      ticketPriceARS?: number;
      youtubeUrl?: string;
      spotifyUrl?: string;
      ticketUrl?: string;
      promoNote?: string;
    }
  ) => { ok: boolean; event?: EventProposal; message?: string };
  setAdminPromoEventStatus: (
    eventId: string,
    status: 'propuesta' | 'publicada' | 'cancelada'
  ) => { ok: boolean; message?: string };
  deleteAdminPromoEvent: (eventId: string) => Promise<{ ok: boolean; message?: string }>;
  markPromoInstagramPublished: (
    eventId: string,
    meta?: { mediaId?: string; permalink?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  cloudSyncStatus: 'checking' | 'local_only' | 'syncing' | 'connected' | 'error';
  cloudSyncError: string | null;
  connectCloudWithGoogle: () => Promise<boolean>;
  retryCloudSync: () => Promise<boolean>;
  disconnectCloud: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'suena_ba_v3_';
export const BLANK_SLATE_VERSION_KEY = 'degira:blank_slate_v1';
const CLOUD_PURGED_VERSION_KEY = 'degira:cloud_purged_v4';
export const EVENTS_PROPOSALS_RESET_VERSION_KEY = 'degira:events_proposals_reset_20261216_v1';
export const ACCOUNTS_LIGHTWEIGHT_RESET_VERSION_KEY = 'degira:accounts_lightweight_reset_20261216_v1';

// Limpieza única al pasar a inicio en blanco (borra eventos, locales y sesiones previas en caché)
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(BLANK_SLATE_VERSION_KEY)) {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('suena_ba_v1_') ||
          key.startsWith('suena_ba_v2_') ||
          key.startsWith('suena_ba_v3_') ||
          key.startsWith('suenaba:') ||
          key.startsWith('degira:'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(BLANK_SLATE_VERSION_KEY, '1');
  }
} catch {
  // ignore
}

// Limpieza única de eventos y propuestas previas de músicos y bares (preserva locales/bares registrados y cuentas)
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(EVENTS_PROPOSALS_RESET_VERSION_KEY)) {
    const keysToWipe = [
      `${STORAGE_KEY_PREFIX}openCalls`,
      `${STORAGE_KEY_PREFIX}availabilities`,
      `${STORAGE_KEY_PREFIX}liveShows`,
      `${STORAGE_KEY_PREFIX}reservations`,
      `${STORAGE_KEY_PREFIX}eventProposals`,
      `${STORAGE_KEY_PREFIX}slotBids`,
      `${STORAGE_KEY_PREFIX}publicEventReservations`,
      `${STORAGE_KEY_PREFIX}reviews360`,
      `${STORAGE_KEY_PREFIX}musicianOpportunities`,
      `${STORAGE_KEY_PREFIX}barProposals`,
      `${STORAGE_KEY_PREFIX}spectatorBenefits`,
      `${STORAGE_KEY_PREFIX}notifications`,
      'degira:cancel_alerts_sent:v1',
      'degira:cloud_purged_v1',
      'degira:cloud_purged_v2',
      'degira:events_proposals_reset_20261206_v1',
    ];
    keysToWipe.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(EVENTS_PROPOSALS_RESET_VERSION_KEY, '1');
  }
} catch {
  // ignore
}

// Limpieza única de cuentas y perfiles previos de bares y músicos para recrearlos con el alta liviana
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(ACCOUNTS_LIGHTWEIGHT_RESET_VERSION_KEY)) {
    const accountKeysToWipe = [
      `${STORAGE_KEY_PREFIX}venues`,
      `${STORAGE_KEY_PREFIX}musicians`,
      `${STORAGE_KEY_PREFIX}venueFiscalProfiles`,
      `${STORAGE_KEY_PREFIX}musicianTrustProfiles`,
      `${STORAGE_KEY_PREFIX}role`,
      `${STORAGE_KEY_PREFIX}activeMusicianId`,
      `${STORAGE_KEY_PREFIX}activeVenueId`,
      `${STORAGE_KEY_PREFIX}activeBarAccountId`,
      `${STORAGE_KEY_PREFIX}userDisplayName`,
      `${STORAGE_KEY_PREFIX}userName`,
      'degira:active_session:v2',
      'degira:logged_user_name',
      'degira:user_role',
      'degira:onboarding_completed:v1',
      'degira:cloud_purged_v3',
    ];
    accountKeysToWipe.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(ACCOUNTS_LIGHTWEIGHT_RESET_VERSION_KEY, '1');
  }
} catch {
  // ignore
}

// Limpieza única de marcas instagramPublishedAt cacheadas en localStorage dentro de eventProposals
const EVENTS_IG_CACHE_RESET_VERSION_KEY = 'degira:event_proposals_ig_reset_20270101_v1';
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(EVENTS_IG_CACHE_RESET_VERSION_KEY)) {
    const eventsKey = `${STORAGE_KEY_PREFIX}eventProposals`;
    const rawEvents = localStorage.getItem(eventsKey);
    if (rawEvents) {
      const parsed = JSON.parse(rawEvents);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.map((ev: any) => {
          if (!ev || typeof ev !== 'object' || !ev.isPromoOnly) return ev;
          const copy = { ...ev };
          delete copy.instagramPublishedAt;
          delete copy.instagramMediaId;
          delete copy.instagramPermalink;
          return copy;
        });
        localStorage.setItem(eventsKey, JSON.stringify(cleaned));
      }
    }
    localStorage.setItem(EVENTS_IG_CACHE_RESET_VERSION_KEY, '1');
  }
} catch {
  // ignore
}

const DEFAULT_SEED_VENUE_FISCAL_PROFILES: Record<string, VenueFiscalProfile> = {
  'venue-1': createLightweightVenueRegistration({
    venueId: 'venue-1',
    ownerUserId: 'venue-1',
    ownerFullName: 'Responsable Bar Test 1',
    ownerDni: '30111222',
    ownerPhone: '+54 9 11 4000-1111',
    photoUrl: DEFAULT_BAR_PHOTO,
    cuit: '30-71112223-4',
    razonSocial: 'Bar Test 1 S.R.L.',
    ivaCondition: 'responsable_inscripto',
    puntoVenta: '0001',
    payoutAccountType: 'mercadopago',
    payoutCbuOrAlias: 'bar.test1.mp',
    payoutHolderName: 'Responsable Bar Test 1',
    defaultCancellationPolicy: DEFAULT_CANCELLATION_POLICY,
    mandateAccepted: true,
    mandateAcceptedAt: ACCOUNTS_BLANK_SLATE_ISO,
    address: 'Gorriti 4500',
    neighborhood: 'Palermo Soho',
    capacity: 110,
    photoCount: 1,
    houseRules: 'Prueba de sonido 19:00 hs, apertura de puertas 20:30 hs.',
    backlineSummary:
      'Consola digital 16 canales, PA estéreo, 3 micrófonos, 2 monitores, ampli guitarra 40W y batería 4 cuerpos.',
    jurisdiction: 'caba',
    spaceType: 'local_comercial',
    tenureType: 'titular',
    licenseNumber: 'CABA-HAB-2026-0111',
    insuranceProvider: 'La Caja Seguros',
    insurancePolicyNumber: 'POL-RC-1104500',
    insuranceExpiresAt: '2027-12-31',
    existing: { complianceVerificationStatus: 'verificado' },
    nowIso: ACCOUNTS_BLANK_SLATE_ISO,
  }),
  'venue-2': createLightweightVenueRegistration({
    venueId: 'venue-2',
    ownerUserId: 'venue-2',
    ownerFullName: 'Responsable Bar Test 2',
    ownerDni: '31222333',
    ownerPhone: '+54 9 11 4000-2222',
    photoUrl: DEFAULT_BAR_PHOTO,
    cuit: '30-72223334-5',
    razonSocial: 'Bar Test 2 S.A.',
    ivaCondition: 'monotributo',
    puntoVenta: '0002',
    payoutAccountType: 'banco',
    payoutBankName: 'Banco Galicia',
    payoutBankAccountType: 'caja_ahorro',
    payoutCbuOrAlias: 'bar.test2.banco',
    payoutHolderName: 'Responsable Bar Test 2',
    defaultCancellationPolicy: DEFAULT_CANCELLATION_POLICY,
    mandateAccepted: true,
    mandateAcceptedAt: ACCOUNTS_BLANK_SLATE_ISO,
    address: 'Defensa 850',
    neighborhood: 'San Telmo',
    capacity: 85,
    photoCount: 1,
    houseRules: 'Carga por ingreso principal, backline básico incluido.',
    backlineSummary:
      'Consola 12 canales, 2 bafles potenciados 15", 2 micrófonos, 2 cajas directas (DI), ampli bajo 100W y pie de teclado.',
    jurisdiction: 'caba',
    spaceType: 'local_comercial',
    tenureType: 'inquilino',
    licenseNumber: 'CABA-HAB-2026-0222',
    insuranceProvider: 'Sancor Seguros',
    insurancePolicyNumber: 'POL-RC-850850',
    insuranceExpiresAt: '2027-12-31',
    ownerAuthorizationDeclared: true,
    existing: { complianceVerificationStatus: 'verificado' },
    nowIso: ACCOUNTS_BLANK_SLATE_ISO,
  }),
};

const TEST_VENUE_DEFAULT_DETAILS: Record<
  string,
  {
    bio: string;
    address: string;
    neighborhood: NeighborhoodBA;
    capacity: number;
    backline: string[];
    acousticCharacteristics: string;
    hospitality: string;
    defaultRiderTemplate: {
      stageSize: string;
      soundSystem: string;
      micCount: number;
      backline: string[];
      lighting: string;
    };
  }
> = {
  'venue-1': {
    bio: 'Club de Jazz y música acústica en vivo en Palermo Soho con sonido profesional y programación semanal.',
    address: 'Gorriti 4500',
    neighborhood: 'Palermo Soho',
    capacity: 110,
    backline: [
      'Consola digital 16 canales + PA estéreo 2x12"',
      '3 micrófonos dinámicos de voz con pie y cable',
      '2 monitores de piso activos',
      'Amplificador de guitarra valvular 40W',
      'Batería acústica 4 cuerpos (sin platos ni tambor)',
    ],
    acousticCharacteristics:
      'Sala cerrada con tratamiento acústico básico y escenario elevado de 4m x 2.5m. Límite sugerido 95 dB.',
    hospitality: '2 bebidas de cortesía por integrante + camarín compartido con agua fría.',
    defaultRiderTemplate: {
      stageSize: '4x2.5 metros',
      soundSystem: 'Consola digital 16 canales + PA estéreo 2x12"',
      micCount: 3,
      backline: [
        '2 monitores de piso activos',
        'Amplificador de guitarra valvular 40W',
        'Batería acústica 4 cuerpos',
      ],
      lighting: 'Tachos LED cálidos dimeables para escenario',
    },
  },
  'venue-2': {
    bio: 'Escenario íntimo y cervecería artesanal en San Telmo para ciclos de rock, indie y formatos acústicos.',
    address: 'Defensa 850',
    neighborhood: 'San Telmo',
    capacity: 85,
    backline: [
      'Consola 12 canales + 2 bafles potenciados 15"',
      '2 micrófonos de voz + 2 cajas directas (DI)',
      'Amplificador de bajo 100W',
      'Pie de teclado doble',
    ],
    acousticCharacteristics:
      'Salón íntimo estilo bodegón con cortinado acústico, ideal para formatos acústicos, dúos y tríos.',
    hospitality: 'Consumición de cortesía para la banda y espacio para guardar instrumentos durante la noche.',
    defaultRiderTemplate: {
      stageSize: '3.5x2 metros',
      soundSystem: 'Consola 12 canales + 2 bafles potenciados 15"',
      micCount: 2,
      backline: [
        '2 cajas directas (DI)',
        'Amplificador de bajo 100W',
        'Pie de teclado doble',
      ],
      lighting: 'Luces cálidas de sala y reflector frontal de escenario',
    },
  },
};

const DEFAULT_SEED_MUSICIAN_TRUST_PROFILES: Record<string, MusicianTrustProfile> = {
  'mus-1': createLightweightMusicianRegistration({
    musicianId: 'mus-1',
    ownerUserId: 'mus-1',
    responsibleFullName: 'Músico Test 1',
    dni: '33444555',
    phone: '+54 9 11 5000-1111',
    photoUrl: DEFAULT_MUSICIAN_PHOTO,
    streamingOrSocialUrl: 'https://open.spotify.com/artist/degira-mus-1',
    technicalRiderSummary: 'Trío acústico/eléctrico con 3 voces y 2 líneas DI.',
    payoutAccountType: 'mercadopago',
    payoutCbuOrAlias: 'musico1.mp',
    payoutHolderName: 'Músico Test 1',
    payoutCuil: '20-33444555-3',
    fiscalCondition: 'monotributo',
    baseZone: 'caba',
    trustAccepted: true,
    adultAndMediaConsentAccepted: true,
    nowIso: ACCOUNTS_BLANK_SLATE_ISO,
  }),
  'mus-2': createLightweightMusicianRegistration({
    musicianId: 'mus-2',
    ownerUserId: 'mus-2',
    responsibleFullName: 'Músico Test 2',
    dni: '34555666',
    phone: '+54 9 11 5000-2222',
    photoUrl: DEFAULT_MUSICIAN_PHOTO,
    streamingOrSocialUrl: 'https://open.spotify.com/artist/degira-mus-2',
    technicalRiderSummary: 'Dúo eléctrico, guitarras + sintetizadores + voz.',
    payoutAccountType: 'banco',
    payoutBankName: 'Banco Santander',
    payoutBankAccountType: 'caja_ahorro',
    payoutCbuOrAlias: 'musico2.banco',
    payoutHolderName: 'Músico Test 2',
    payoutCuil: '20-34555666-7',
    fiscalCondition: 'monotributo',
    baseZone: 'caba',
    trustAccepted: true,
    adultAndMediaConsentAccepted: true,
    nowIso: ACCOUNTS_BLANK_SLATE_ISO,
  }),
};

function mergeMissingSeedFields<T extends Record<string, any>>(seed: T, current: T): T {
  const merged: Record<string, any> = { ...current };
  for (const [key, seedVal] of Object.entries(seed)) {
    if (seedVal === undefined || seedVal === '') continue;
    // Do not backfill bank-only fields if the stored profile explicitly switched to Mercado Pago
    if (
      (key === 'payoutBankName' || key === 'payoutBankAccountType') &&
      current.payoutAccountType &&
      current.payoutAccountType !== 'banco'
    ) {
      continue;
    }
    const curVal = current[key];
    if (curVal === undefined || curVal === null || curVal === '') {
      merged[key] = seedVal;
    }
  }
  return merged as T;
}

function reconcileSeedProfiles<T extends Record<string, any>>(
  seeds: Record<string, T>,
  stored: Record<string, T>
): Record<string, T> {
  const result: Record<string, T> = { ...seeds, ...stored };
  for (const [id, seed] of Object.entries(seeds)) {
    if (stored[id]) {
      result[id] = mergeMissingSeedFields(seed, stored[id]);
    }
  }
  return result;
}

function resolveHostSeedKeyForVenue(venue: Pick<VenueProfile, 'id' | 'ownerBarId'>): string {
  if (DEFAULT_SEED_VENUE_FISCAL_PROFILES[venue.id]) return venue.id;
  const owner = String(venue.ownerBarId || '').trim();
  if (owner === 'venue-2' || owner === 'bar-2') return 'venue-2';
  if (owner === 'venue-1' || owner === 'bar-1') return 'venue-1';
  if (owner && DEFAULT_SEED_VENUE_FISCAL_PROFILES[owner]) return owner;
  // Legacy or custom host venues without explicit seed mapping fall back to venue-1 seed defaults
  return 'venue-1';
}

function hasMissingFiscalFields(
  existing: VenueFiscalProfile | undefined,
  completed: VenueFiscalProfile
): boolean {
  if (!existing) return true;
  return Object.entries(completed).some(([k, val]) => {
    const cur = (existing as Record<string, any>)[k];
    return (cur === undefined || cur === null || cur === '') && val !== undefined && val !== '';
  });
}

function buildCompleteVenueFiscalFromHostSeed(
  venue: VenueProfile,
  existing?: VenueFiscalProfile
): VenueFiscalProfile {
  const seedKey = resolveHostSeedKeyForVenue(venue);
  const hostSeed = DEFAULT_SEED_VENUE_FISCAL_PROFILES[seedKey] || DEFAULT_SEED_VENUE_FISCAL_PROFILES['venue-1'];
  const adaptedSeed: VenueFiscalProfile = {
    ...hostSeed,
    venueId: venue.id,
    ownerUserId: venue.ownerBarId || seedKey,
    photoUrl: resolveEventPhotoUrl(venue.coverPhoto || venue.photos?.[0] || hostSeed.photoUrl, DEFAULT_BAR_PHOTO),
    address: String(venue.address || '').trim() || hostSeed.address,
    neighborhood: String(venue.neighborhood || '').trim() || hostSeed.neighborhood,
    capacity:
      Number.isFinite(Number(venue.capacity)) && Number(venue.capacity) > 0
        ? Number(venue.capacity)
        : hostSeed.capacity,
    houseRules: String(venue.hospitality || '').trim() || hostSeed.houseRules,
    payoutCbuOrAlias: String(venue.venueCbuAlias || '').trim() || hostSeed.payoutCbuOrAlias,
    defaultCancellationPolicy: venue.cancellationPolicy || hostSeed.defaultCancellationPolicy,
  };
  if (!existing) {
    return adaptedSeed;
  }
  return mergeMissingSeedFields(adaptedSeed, existing);
}

function hydrateTestVenueDefaults(venue: VenueProfile): VenueProfile {
  const seedFiscal = DEFAULT_SEED_VENUE_FISCAL_PROFILES[venue.id];
  const testDetails = TEST_VENUE_DEFAULT_DETAILS[venue.id];
  let next = venue;
  if (seedFiscal && !next.venueCbuAlias && seedFiscal.payoutCbuOrAlias) {
    next = { ...next, venueCbuAlias: seedFiscal.payoutCbuOrAlias };
  }
  if (seedFiscal && !next.cancellationPolicy && seedFiscal.defaultCancellationPolicy) {
    next = { ...next, cancellationPolicy: seedFiscal.defaultCancellationPolicy };
  }
  if (testDetails) {
    const needsBio = !String(next.bio || '').trim();
    const needsAddress = !String(next.address || '').trim() || next.address === 'Buenos Aires';
    const needsCapacity = !Number.isFinite(Number(next.capacity)) || Number(next.capacity) <= 0;
    const needsBackline = !Array.isArray(next.backline) || next.backline.length === 0;
    const needsAcoustics = !String(next.acousticCharacteristics || '').trim();
    const needsHospitality = !String(next.hospitality || '').trim();
    const needsRider = !next.defaultRiderTemplate;
    if (
      needsBio ||
      needsAddress ||
      needsCapacity ||
      needsBackline ||
      needsAcoustics ||
      needsHospitality ||
      needsRider
    ) {
      next = {
        ...next,
        ...(needsBio ? { bio: testDetails.bio } : {}),
        ...(needsAddress
          ? { address: testDetails.address, neighborhood: testDetails.neighborhood }
          : {}),
        ...(needsCapacity ? { capacity: testDetails.capacity } : {}),
        ...(needsBackline ? { backline: [...testDetails.backline] } : {}),
        ...(needsAcoustics ? { acousticCharacteristics: testDetails.acousticCharacteristics } : {}),
        ...(needsHospitality ? { hospitality: testDetails.hospitality } : {}),
        ...(needsRider ? { defaultRiderTemplate: { ...testDetails.defaultRiderTemplate, backline: [...testDetails.defaultRiderTemplate.backline] } } : {}),
      };
    }
  }
  return next;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}role`);
    return (saved as UserRole) || 'espectador';
  });

  const [activeMusicianId, setActiveMusicianId] = useState<string>(() => {
    return localStorage.getItem(`${STORAGE_KEY_PREFIX}activeMusicianId`) || 'mus-1';
  });

  const [activeVenueId, setActiveVenueId] = useState<string>(() => {
    return localStorage.getItem(`${STORAGE_KEY_PREFIX}activeVenueId`) || 'venue-1';
  });

  const [activeBarAccountId, setActiveBarAccountId] = useState<string>(() => {
    const savedOwner = localStorage.getItem(`${STORAGE_KEY_PREFIX}activeBarAccountId`);
    if (savedOwner) return savedOwner;
    const savedVenue = localStorage.getItem(`${STORAGE_KEY_PREFIX}activeVenueId`);
    return savedVenue === 'venue-2' ? 'venue-2' : 'venue-1';
  });

  const [activePublicUserId, setActivePublicUserId] = useState<string>(() => {
    return localStorage.getItem(`${STORAGE_KEY_PREFIX}activePublicUserId`) || 'user-pub-1';
  });

  const hasLegacyString = (str: string) =>
    str.includes('Thelonious') || str.includes('Julieta') || str.includes('Café Berlín');

  const [venues, setVenues] = useState<VenueProfile[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}venues`);
    if (saved && !hasLegacyString(saved)) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => hydrateTestVenueDefaults(normalizeCloudVenue(v)));
        }
      } catch {}
    }
    return INITIAL_VENUES.map(hydrateTestVenueDefaults);
  });

  const [musicians, setMusicians] = useState<MusicianProfile[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}musicians`);
    if (saved && !hasLegacyString(saved)) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeWithSeedProfiles(INITIAL_MUSICIANS, parsed);
        }
      } catch {}
    }
    return INITIAL_MUSICIANS;
  });

  const [publicUsers, setPublicUsers] = useState<PublicUserProfile[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}publicUsers`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeWithSeedProfiles(INITIAL_PUBLIC_USERS, parsed);
        }
      } catch {}
    }
    return INITIAL_PUBLIC_USERS;
  });

  const [openCalls, setOpenCalls] = useState<VenueOpenCall[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}openCalls`);
    if (saved && !hasLegacyString(saved)) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_OPEN_CALLS;
  });

  const [musicianAvailabilities, setMusicianAvailabilities] = useState<MusicianAvailability[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}availabilities`);
    if (saved && !hasLegacyString(saved)) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_MUSICIAN_AVAILABILITIES;
  });

  const [liveShows, setLiveShows] = useState<LiveShowConfirmed[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}liveShows`);
    if (saved && !hasLegacyString(saved)) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_LIVE_SHOWS;
  });

  const [reservations, setReservations] = useState<SpectatorReservation[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}reservations`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_SPECTATOR_RESERVATIONS;
  });

  const [storedUserName, setStoredUserName] = useState<string>(() => {
    return localStorage.getItem('suenaba:logged_user_name') || '';
  });
  const [loginTriggerCount, setLoginTriggerCount] = useState<number>(0);

  const markUserLoggedIn = () => {
    setLoginTriggerCount((c) => c + 1);
  };

  const readDeletedAdminPromoSeedIds = (): Set<string> => {
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}deletedAdminPromoSeeds`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set<string>(parsed.filter((x) => typeof x === 'string'));
      }
    } catch {}
    return new Set<string>();
  };

  // Entidades principales de la nueva arquitectura DeGira
  const [eventProposals, setEventProposals] = useState<EventProposal[]>(() => {
    const deletedSeedIds = readDeletedAdminPromoSeedIds();
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}eventProposals`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const normalized = parsed.map((ev: EventProposal) => normalizeCloudEventProposal(ev));
          return archivePastEvents(mergeAdminPromoCatalogEvents(normalized, deletedSeedIds)).events;
        }
      } catch {}
    }
    return archivePastEvents(mergeAdminPromoCatalogEvents(INITIAL_EVENT_PROPOSALS, deletedSeedIds)).events;
  });

  const [slotBids, setSlotBids] = useState<MusicianSlotBid[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}slotBids`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_SLOT_BIDS;
  });

  const [publicEventReservations, setPublicEventReservations] = useState<PublicEventReservation[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}publicEventReservations`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_EVENT_RESERVATIONS;
  });

  const [reviews360, setReviews360] = useState<EventReview360[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}reviews360`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_REVIEWS_360;
  });

  const [spectatorBenefits, setSpectatorBenefits] = useState<SpectatorBenefit[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}spectatorBenefits`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [musicianOpportunities, setMusicianOpportunities] = useState<MusicianOpportunity[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}musicianOpportunities`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [barOpportunityProposals, setBarOpportunityProposals] = useState<BarOpportunityProposal[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}barProposals`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}notifications`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [venueFiscalProfiles, setVenueFiscalProfiles] = useState<Record<string, VenueFiscalProfile>>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}venueFiscalProfiles`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return reconcileSeedProfiles(DEFAULT_SEED_VENUE_FISCAL_PROFILES, parsed);
        }
      } catch {}
    }
    return DEFAULT_SEED_VENUE_FISCAL_PROFILES;
  });

  const [musicianTrustProfiles, setMusicianTrustProfiles] = useState<Record<string, MusicianTrustProfile>>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}musicianTrustProfiles`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return reconcileSeedProfiles(DEFAULT_SEED_MUSICIAN_TRUST_PROFILES, parsed);
        }
      } catch {}
    }
    return DEFAULT_SEED_MUSICIAN_TRUST_PROFILES;
  });

  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const isAdminUser = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified === true &&
      isAdminEmail(firebaseUser.email)
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'checking' | 'local_only' | 'syncing' | 'connected' | 'error'>('checking');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const retryCloudSyncRef = useRef<(() => Promise<boolean>) | null>(null);
  const hasPendingWriteErrorRef = useRef<boolean>(false);
  const pendingIgFlushingRef = useRef<Set<string>>(new Set());
  const triedPendingIgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    registerEmailAuthTokenProvider(async () => {
      const user = firebaseUser || auth.currentUser;
      if (!user) return null;
      try {
        return await user.getIdToken();
      } catch {
        return null;
      }
    });
    return () => {
      registerEmailAuthTokenProvider(null);
    };
  }, [firebaseUser]);

  const venuesRef = useRef<VenueProfile[]>(venues);
  const eventProposalsRef = useRef<EventProposal[]>(eventProposals);
  const slotBidsRef = useRef<MusicianSlotBid[]>(slotBids);
  const publicEventReservationsRef = useRef<PublicEventReservation[]>(publicEventReservations);
  const reviews360Ref = useRef<EventReview360[]>(reviews360);
  const musicianOpportunitiesRef = useRef<MusicianOpportunity[]>(musicianOpportunities);
  const barOpportunityProposalsRef = useRef<BarOpportunityProposal[]>(barOpportunityProposals);
  const venueFiscalProfilesRef = useRef<Record<string, VenueFiscalProfile>>(venueFiscalProfiles);
  const backfilledVenueFiscalIdsRef = useRef<Set<string>>(new Set());
  const pendingCapacityOverridesRef = useRef<Map<string, PendingCapacityOverride>>(new Map());
  const getEventTsSeconds = (ev?: any): number => {
    const ts = ev?.updatedAtTimestamp;
    if (ts && typeof ts.seconds === 'number') return ts.seconds;
    if (ts && typeof ts.toMillis === 'function') return Math.floor(ts.toMillis() / 1000);
    return 0;
  };
  const recordPendingCapacityOverride = (ev: EventProposal) => {
    pendingCapacityOverridesRef.current.set(ev.id, {
      remainingCapacity: ev.remainingCapacity,
      status: ev.status,
      baseCloudTs: getEventTsSeconds(ev),
      updatedAtMs: Date.now(),
    });
  };
  const clearPendingCapacityOverrideIfMatched = (cloudEvents: EventProposal[]) => {
    cloudEvents.forEach((cloudEv) => {
      const pending = pendingCapacityOverridesRef.current.get(cloudEv.id);
      if (!pending) return;
      if (
        cloudEv.remainingCapacity === pending.remainingCapacity ||
        Date.now() - pending.updatedAtMs > 30000
      ) {
        pendingCapacityOverridesRef.current.delete(cloudEv.id);
      }
    });
  };
  const applyCloudCapacityResult = (
    eventId: string,
    result: { remainingCapacity: number; status: EventProposal['status'] } | null | undefined
  ) => {
    if (!result) return;
    const current = eventProposalsRef.current.find((e) => e.id === eventId);
    if (!current) return;
    pendingCapacityOverridesRef.current.set(eventId, {
      remainingCapacity: result.remainingCapacity,
      status: result.status,
      baseCloudTs: getEventTsSeconds(current),
      updatedAtMs: Date.now(),
    });
    if (
      current.remainingCapacity !== result.remainingCapacity ||
      current.status !== result.status
    ) {
      const synced = eventProposalsRef.current.map((ev) =>
        ev.id === eventId
          ? { ...ev, remainingCapacity: result.remainingCapacity, status: result.status }
          : ev
      );
      eventProposalsRef.current = synced;
      setEventProposals(synced);
    }
  };
  const sentCancelAlertsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = localStorage.getItem('degira:cancel_alerts_sent:v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set<string>(parsed);
        }
      } catch {
        // ignore
      }
      return new Set<string>();
    })()
  );

  // Sync to localStorage & refs
  useEffect(() => {
    venuesRef.current = venues;
  }, [venues]);

  useEffect(() => {
    eventProposalsRef.current = eventProposals;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}eventProposals`, JSON.stringify(eventProposals));
  }, [eventProposals]);

  useEffect(() => {
    slotBidsRef.current = slotBids;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}slotBids`, JSON.stringify(slotBids));
  }, [slotBids]);

  useEffect(() => {
    publicEventReservationsRef.current = publicEventReservations;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}publicEventReservations`, JSON.stringify(publicEventReservations));
  }, [publicEventReservations]);

  useEffect(() => {
    reviews360Ref.current = reviews360;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}reviews360`, JSON.stringify(reviews360));
  }, [reviews360]);

  useEffect(() => {
    musicianOpportunitiesRef.current = musicianOpportunities;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}musicianOpportunities`, JSON.stringify(musicianOpportunities));
  }, [musicianOpportunities]);

  useEffect(() => {
    barOpportunityProposalsRef.current = barOpportunityProposals;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}barProposals`, JSON.stringify(barOpportunityProposals));
  }, [barOpportunityProposals]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}spectatorBenefits`, JSON.stringify(spectatorBenefits));
  }, [spectatorBenefits]);

  useEffect(() => {
    venueFiscalProfilesRef.current = venueFiscalProfiles;
    localStorage.setItem(`${STORAGE_KEY_PREFIX}venueFiscalProfiles`, JSON.stringify(venueFiscalProfiles));
  }, [venueFiscalProfiles]);

  useEffect(() => {
    if (venues.length === 0) return;
    const updates: Record<string, VenueFiscalProfile> = {};
    venues.forEach((v) => {
      if (!v?.id) return;
      const existing = venueFiscalProfilesRef.current[v.id];
      const completed = buildCompleteVenueFiscalFromHostSeed(v, existing);
      if (hasMissingFiscalFields(existing, completed)) {
        updates[v.id] = completed;
      }
    });
    const updateKeys = Object.keys(updates);
    if (updateKeys.length === 0) return;
    setVenueFiscalProfiles((prev) => {
      const next = { ...prev, ...updates };
      venueFiscalProfilesRef.current = next;
      return next;
    });
  }, [venues, venueFiscalProfiles]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}musicianTrustProfiles`, JSON.stringify(musicianTrustProfiles));
  }, [musicianTrustProfiles]);

  // Auth-gated, offline-resilient Firestore sync & connectivity check
  useEffect(() => {
    let unmounted = false;
    let runCounter = 0;
    let unsubCloud: (() => void) | null = null;
    let unsubPublicPromos: (() => void) | null = null;
    let firestoreActivated = false;
    let firestorePaused = false;
    let hasTestedConnection = false;
    let activeUser: User | null = null;

    const detachPublicPromos = () => {
      if (unsubPublicPromos) {
        unsubPublicPromos();
        unsubPublicPromos = null;
      }
    };

    const detachCloud = () => {
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }
    };

    const attachPublicPromos = () => {
      if (unsubPublicPromos || !isBrowserOnline()) return;
      unsubPublicPromos = subscribeToPublicPromoEvents(
        (cloudPromos) => {
          if (unmounted) return;
          const cloudById = new Map(cloudPromos.map((ev) => [ev.id, ev]));
          const merged = mergeByIdWithCloudPriority(
            eventProposalsRef.current,
            cloudPromos
          ).map((ev) => {
            const cloudEv = cloudById.get(ev.id);
            if (!cloudEv || !cloudEv.isPromoOnly) return ev;
            const copy = { ...ev };
            if (!cloudEv.instagramPublishedAt) delete copy.instagramPublishedAt;
            if (!cloudEv.instagramMediaId) delete copy.instagramMediaId;
            if (!cloudEv.instagramPermalink) delete copy.instagramPermalink;
            return copy;
          });
          const { events: nextEvents } = archivePastEvents(
            hydrateAdminPromoSeedVisuals(merged)
          );
          eventProposalsRef.current = nextEvents;
          setEventProposals(nextEvents);
        },
        (err) => {
          console.warn('[PublicPromos] No se pudieron cargar difusiones públicas:', err);
        }
      );
    };

    const isStale = (runId: number, uid: string) =>
      unmounted || runId !== runCounter || activeUser?.uid !== uid;

    const flushPendingInstagramCloudSync = (user: User, runId: number) => {
      if (isStale(runId, user.uid)) return;
      if (user.emailVerified !== true || !isAdminEmail(user.email)) return;
      const pendingIg = readPendingInstagramCloudSync().filter(
        (item) =>
          !pendingIgFlushingRef.current.has(item.eventId) &&
          !triedPendingIgIdsRef.current.has(item.eventId)
      );
      if (pendingIg.length === 0) return;

      pendingIg.forEach((item) => {
        const ev = eventProposalsRef.current.find((e) => e.id === item.eventId);
        if (!ev || !ev.isPromoOnly) return;
        pendingIgFlushingRef.current.add(item.eventId);
        triedPendingIgIdsRef.current.add(item.eventId);
        const patched: EventProposal = {
          ...ev,
          instagramPublishedAt: item.publishedAt,
          ...(item.mediaId ? { instagramMediaId: item.mediaId } : {}),
          ...(item.permalink ? { instagramPermalink: item.permalink } : {}),
        };
        void syncAdminPromoEventUpdate(
          item.eventId,
          {
            instagramPublishedAt: item.publishedAt,
            ...(item.mediaId ? { instagramMediaId: item.mediaId } : {}),
            ...(item.permalink ? { instagramPermalink: item.permalink } : {}),
            ...(ev.status === 'publicada' ? { status: 'publicada' as const } : {}),
          },
          patched,
          user.uid
        )
          .then(() => {
            if (unmounted) return;
            removePendingInstagramCloudSync(item.eventId);
            markInstagramEventPublished(item.eventId);
            const nextEvents = eventProposalsRef.current.map((cur) =>
              cur.id === item.eventId
                ? {
                    ...cur,
                    instagramPublishedAt: item.publishedAt,
                    ...(item.mediaId ? { instagramMediaId: item.mediaId } : {}),
                    ...(item.permalink ? { instagramPermalink: item.permalink } : {}),
                  }
                : cur
            );
            eventProposalsRef.current = nextEvents;
            setEventProposals(nextEvents);
            if (readPendingInstagramCloudSync().length === 0) {
              hasPendingWriteErrorRef.current = false;
              if (isBrowserOnline()) {
                setCloudSyncStatus('connected');
                setCloudSyncError(null);
              }
            }
          })
          .catch((err) => {
            if (unmounted) return;
            let detail = 'Error de sincronización';
            if (err instanceof Error && err.message) {
              try {
                const parsed = JSON.parse(err.message) as { error?: string };
                if (parsed?.error) detail = parsed.error;
              } catch {
                detail = err.message;
              }
            }
            hasPendingWriteErrorRef.current = true;
            setCloudSyncStatus('error');
            setCloudSyncError(`No se pudo sincronizar una marca de IG pendiente (${detail}).`);
            console.error('[IG Cloud Sync] Error reintentando marca pendiente:', item.eventId, detail);
          })
          .finally(() => {
            pendingIgFlushingRef.current.delete(item.eventId);
          });
      });
    };

    const startCloudSyncForUser = async (user: User): Promise<boolean> => {
      const runId = ++runCounter;
      triedPendingIgIdsRef.current.clear();
      detachPublicPromos();
      detachCloud();
      activeUser = user;

      if (unmounted) return false;
      setFirebaseUser(user);
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);

      // Verify connectivity and refresh expired ID token BEFORE invoking Firestore,
      // preventing Firestore's internal CredentialsProvider from logging auth/network-request-failed.
      const tokenRes = await ensureFreshAuthToken({
        getIdToken: (forceRefresh) => user.getIdToken(forceRefresh),
      });
      if (isStale(runId, user.uid)) return false;

      if (!tokenRes.ok) {
        if (tokenRes.kind === 'expired') {
          setCloudSyncStatus('local_only');
          setCloudSyncError('Tu sesión de Google venció. Volvé a conectarla para sincronizar.');
          void disconnectFromGoogle().catch(() => {});
          return false;
        }
        if (!firestorePaused) {
          firestorePaused = true;
          void pauseFirestoreNetwork();
        }
        setCloudSyncStatus('error');
        setCloudSyncError(
          getFriendlyCloudSyncError(
            tokenRes.error ??
              Object.assign(new Error('auth/network-request-failed'), {
                code: 'auth/network-request-failed',
              })
          )
        );
        return false;
      }

      if (firestorePaused) {
        await resumeFirestoreNetwork();
        firestorePaused = false;
        if (isStale(runId, user.uid)) return false;
      }

      firestoreActivated = true;
      if (!hasTestedConnection) {
        const reachable = await testFirestoreConnection();
        if (isStale(runId, user.uid)) return false;
        if (!reachable) {
          setCloudSyncStatus('error');
          setCloudSyncError(
            'Sin conexión con la nube. Seguís en modo local y se reconectará al volver la red.'
          );
          return false;
        }
        hasTestedConnection = true;
      }

      try {
        if (typeof localStorage !== 'undefined' && !localStorage.getItem(CLOUD_PURGED_VERSION_KEY)) {
          const purged = await purgeLegacyCloudDocs(user.uid);
          if (isStale(runId, user.uid)) return false;
          if (purged) {
            localStorage.setItem(CLOUD_PURGED_VERSION_KEY, '1');
          }
        }
      } catch {
        // Ignore and retry on next sync
      }

      try {
        await pushLocalCustomItemsToCloud({
          uid: user.uid,
          venues: venuesRef.current,
          eventProposals: eventProposalsRef.current,
          slotBids: slotBidsRef.current,
          reviews360: reviews360Ref.current,
          publicEventReservations: publicEventReservationsRef.current,
          musicianOpportunities: musicianOpportunitiesRef.current,
          barOpportunityProposals: barOpportunityProposalsRef.current,
          skipEventIds: ADMIN_PROMO_CATALOG_IDS,
        });
      } catch (err) {
        if (isStale(runId, user.uid)) return false;
        if (isTransientNetworkError(err)) {
          setCloudSyncStatus('error');
          setCloudSyncError(getFriendlyCloudSyncError(err));
          return false;
        }
        console.warn('Error subiendo borradores locales a la nube:', err);
      }

      if (isStale(runId, user.uid)) return false;

      try {
        unsubCloud = subscribeToCloudState({
          uid: user.uid,
          onError: (err) => {
            if (unmounted || activeUser?.uid !== user.uid) return;
            if (!isBrowserOnline() && firestoreActivated && !firestorePaused) {
              firestorePaused = true;
              void pauseFirestoreNetwork();
            }
            setCloudSyncStatus('error');
            setCloudSyncError(getFriendlyCloudSyncError(err));
          },
          onVenues: (cloudVenues) => {
            const normalizedCloud = cloudVenues.map((v) =>
              hydrateTestVenueDefaults(normalizeCloudVenue(v))
            );
            setVenues((prev) => {
              const merged = mergeByIdWithCloudPriority(prev, normalizedCloud);
              venuesRef.current = merged;
              return merged;
            });
            const toBackfill: VenueFiscalProfile[] = [];
            const patchMap: Record<string, VenueFiscalProfile> = {};
            normalizedCloud.forEach((v) => {
              if (!v?.id) return;
              const existing = venueFiscalProfilesRef.current[v.id];
              const completed = buildCompleteVenueFiscalFromHostSeed(v, existing);
              if (hasMissingFiscalFields(existing, completed)) {
                patchMap[v.id] = completed;
                if (!backfilledVenueFiscalIdsRef.current.has(v.id)) {
                  backfilledVenueFiscalIdsRef.current.add(v.id);
                  toBackfill.push(completed);
                }
              }
            });
            if (Object.keys(patchMap).length > 0) {
              setVenueFiscalProfiles((prev) => {
                const next = { ...prev, ...patchMap };
                venueFiscalProfilesRef.current = next;
                return next;
              });
            }
            if (toBackfill.length > 0) {
              toBackfill.forEach((prof) => {
                syncVenueFiscalProfile(prof, user.uid).catch(() => {});
              });
            }
            if (isBrowserOnline()) {
              setCloudSyncError(null);
            }
          },
            onEventProposals: (cloudEvents) => {
              const normalizedCloud = cloudEvents.map(normalizeCloudEventProposal);
              clearPendingCapacityOverrideIfMatched(normalizedCloud);
              const cloudIdSet = new Set(normalizedCloud.map((ev) => ev.id));
              const deletedSeedsFromCloud = normalizedCloud.filter(
                (ev) =>
                  ev.isPromoOnly &&
                  ev.status === 'archivado' &&
                  ev.lastActionSummary === 'Eliminado por administrador' &&
                  ADMIN_PROMO_CATALOG_IDS.has(ev.id)
              );
              if (deletedSeedsFromCloud.length > 0) {
                const nextDeleted = readDeletedAdminPromoSeedIds();
                let changedDeleted = false;
                deletedSeedsFromCloud.forEach((ev) => {
                  if (!nextDeleted.has(ev.id)) {
                    nextDeleted.add(ev.id);
                    changedDeleted = true;
                  }
                });
                if (changedDeleted) {
                  try {
                    localStorage.setItem(
                      `${STORAGE_KEY_PREFIX}deletedAdminPromoSeeds`,
                      JSON.stringify(Array.from(nextDeleted))
                    );
                  } catch {}
                }
              }
              const nowMs = Date.now();
              const prunedLocal =
                normalizedCloud.length > 0
                  ? eventProposalsRef.current.filter((ev) => {
                      if (!ev.isPromoOnly) return true;
                      if (ADMIN_PROMO_CATALOG_IDS.has(ev.id)) return true;
                      if (cloudIdSet.has(ev.id)) return true;
                      // Preserve freshly created local promo events while their write is still in flight
                      const createdMs = ev.createdAt ? Date.parse(ev.createdAt) : 0;
                      return createdMs > 0 && nowMs - createdMs < 15000;
                    })
                  : eventProposalsRef.current;
              const merged = mergeEventProposalsMonotonic(
                prunedLocal,
                normalizedCloud,
                slotBidsRef.current,
                publicEventReservationsRef.current,
                pendingCapacityOverridesRef.current
              );
              const { events: nextEvents, archivedEvents } = archivePastEvents(
                hydrateAdminPromoSeedVisuals(merged)
              );
              eventProposalsRef.current = nextEvents;
              setEventProposals(nextEvents);
              if (archivedEvents.length > 0) {
                archivedEvents.forEach((archivedEv) => {
                  syncEventProposalBarUpdate(
                    archivedEv.id,
                    {
                      status: 'archivado',
                      lastActionAt: archivedEv.lastActionAt,
                      lastActionActor: archivedEv.lastActionActor,
                      lastActionSummary: archivedEv.lastActionSummary,
                    },
                    archivedEv,
                    user.uid
                  ).catch(() => {});
                });
              }
              if (isBrowserOnline() && !hasPendingWriteErrorRef.current) {
                setCloudSyncStatus('connected');
                setCloudSyncError(null);
              }
              flushPendingInstagramCloudSync(user, runId);
            },
            onSlotBids: (cloudBids) => {
              const nextBids = mergeSlotBidsMonotonic(slotBidsRef.current, cloudBids);
              slotBidsRef.current = nextBids;
              setSlotBids(nextBids);
              const reconciledEvents = mergeEventProposalsMonotonic(
                eventProposalsRef.current,
                eventProposalsRef.current,
                nextBids,
                publicEventReservationsRef.current,
                pendingCapacityOverridesRef.current
              );
              const { events: nextEvents } = archivePastEvents(reconciledEvents);
              eventProposalsRef.current = nextEvents;
              setEventProposals(nextEvents);
            },
            onReservations: (cloudRes) => {
              const nextReservations = mergeReservationsMonotonic(
                publicEventReservationsRef.current,
                cloudRes
              );
              publicEventReservationsRef.current = nextReservations;
              setPublicEventReservations(nextReservations);

              const reconciledEvents = mergeEventProposalsMonotonic(
                eventProposalsRef.current,
                eventProposalsRef.current,
                slotBidsRef.current,
                nextReservations,
                pendingCapacityOverridesRef.current
              );
              const capacityChanged = reconciledEvents.some((ev, i) => {
                const prevEv = eventProposalsRef.current[i];
                return (
                  !prevEv ||
                  prevEv.id !== ev.id ||
                  prevEv.remainingCapacity !== ev.remainingCapacity ||
                  prevEv.status !== ev.status
                );
              });
              if (capacityChanged) {
                eventProposalsRef.current = reconciledEvents;
                setEventProposals(reconciledEvents);
              }
            },
            onReviews360: (cloudRevs) => {
              setReviews360((prev) => mergeByIdWithCloudPriority(prev, cloudRevs));
            },
            onMusicianOpportunities: (cloudOpps) => {
              const mergedOpps = mergeMusicianOpportunitiesMonotonic(
                musicianOpportunitiesRef.current,
                cloudOpps
              );
              const expired = expireStaleOpportunitiesAndProposals({
                opportunities: mergedOpps,
                proposals: barOpportunityProposalsRef.current,
              });
              musicianOpportunitiesRef.current = expired.opportunities;
              setMusicianOpportunities(expired.opportunities);
              if (expired.changed) {
                barOpportunityProposalsRef.current = expired.proposals;
                setBarOpportunityProposals(expired.proposals);
              }
            },
            onBarOpportunityProposals: (cloudProps) => {
              const mergedProps = mergeBarProposalsMonotonic(
                barOpportunityProposalsRef.current,
                cloudProps
              );
              const expired = expireStaleOpportunitiesAndProposals({
                opportunities: musicianOpportunitiesRef.current,
                proposals: mergedProps,
              });
              barOpportunityProposalsRef.current = expired.proposals;
              setBarOpportunityProposals(expired.proposals);
              if (expired.changed) {
                musicianOpportunitiesRef.current = expired.opportunities;
                setMusicianOpportunities(expired.opportunities);
              }
            },
            onVenueFiscalProfiles: (cloudProfiles) => {
              if (cloudProfiles.length === 0) return;
              const aliasByVenue = new Map<string, string>();
              const cloudToRepair: VenueFiscalProfile[] = [];
              const mergedByVenueId: Record<string, VenueFiscalProfile> = {};
              cloudProfiles.forEach((p) => {
                if (!p?.venueId) return;
                const matchingVenue = venuesRef.current.find((v) => v.id === p.venueId);
                const merged = matchingVenue
                  ? buildCompleteVenueFiscalFromHostSeed(matchingVenue, p)
                  : mergeMissingSeedFields(
                      DEFAULT_SEED_VENUE_FISCAL_PROFILES[p.venueId] ||
                        DEFAULT_SEED_VENUE_FISCAL_PROFILES['venue-1'],
                      p
                    );
                mergedByVenueId[p.venueId] = merged;
                if (
                  hasMissingFiscalFields(p, merged) &&
                  !backfilledVenueFiscalIdsRef.current.has(p.venueId)
                ) {
                  backfilledVenueFiscalIdsRef.current.add(p.venueId);
                  cloudToRepair.push(merged);
                }
                if (merged.payoutCbuOrAlias) {
                  aliasByVenue.set(p.venueId, merged.payoutCbuOrAlias);
                }
              });
              setVenueFiscalProfiles((prev) => {
                const next = { ...prev, ...mergedByVenueId };
                venueFiscalProfilesRef.current = next;
                return next;
              });
              if (cloudToRepair.length > 0) {
                cloudToRepair.forEach((prof) => {
                  syncVenueFiscalProfile(prof, user.uid).catch(() => {});
                });
              }
              if (aliasByVenue.size > 0) {
                setVenues((prev) =>
                  prev.map((v) => {
                    const alias = aliasByVenue.get(v.id);
                    if (!alias || v.venueCbuAlias === alias) return v;
                    return { ...v, venueCbuAlias: alias };
                  })
                );
              }
            },
            onMusicianTrustProfiles: (cloudProfiles) => {
              if (cloudProfiles.length === 0) return;
              setMusicianTrustProfiles((prev) => {
                const next = { ...prev };
                cloudProfiles.forEach((p) => {
                  if (!p?.musicianId) return;
                  const seed = DEFAULT_SEED_MUSICIAN_TRUST_PROFILES[p.musicianId];
                  next[p.musicianId] = seed ? mergeMissingSeedFields(seed, p) : p;
                });
                return next;
              });
              const photoByMusician = new Map<string, string>();
              cloudProfiles.forEach((p) => {
                if (p?.musicianId && p.photoUrl) {
                  photoByMusician.set(p.musicianId, resolveEventPhotoUrl(p.photoUrl, DEFAULT_MUSICIAN_PHOTO));
                }
              });
              if (photoByMusician.size > 0) {
                setMusicians((prev) =>
                  prev.map((m) => {
                    const cloudPhoto = photoByMusician.get(m.id);
                    if (!cloudPhoto || m.avatarUrl === cloudPhoto) return m;
                    return {
                      ...m,
                      avatarUrl: cloudPhoto,
                      photos: [cloudPhoto, ...(m.photos || []).filter((p) => p && p !== cloudPhoto && p !== m.avatarUrl)],
                    };
                  })
                );
              }
            },
          });
        hasPendingWriteErrorRef.current = false;
        setCloudSyncStatus('connected');
        setCloudSyncError(null);
        flushPendingInstagramCloudSync(user, runId);
        return true;
      } catch (err) {
        if (!isStale(runId, user.uid)) {
          setCloudSyncStatus('error');
          setCloudSyncError(getFriendlyCloudSyncError(err));
        }
        return false;
      }
    };

    retryCloudSyncRef.current = async () => {
      const targetUser = auth.currentUser || activeUser;
      if (!targetUser) return false;
      return startCloudSyncForUser(targetUser);
    };

    const handleOffline = () => {
      if (unmounted) return;
      if (firestoreActivated && !firestorePaused) {
        firestorePaused = true;
        void pauseFirestoreNetwork();
      }
      if (auth.currentUser || activeUser) {
        setCloudSyncStatus('error');
        setCloudSyncError(
          'Sin conexión con la nube. Seguís en modo local y se reconectará al volver la red.'
        );
      }
    };

    const handleOnline = () => {
      if (unmounted) return;
      const targetUser = auth.currentUser || activeUser;
      if (!targetUser) return;
      if (!unsubCloud || firestorePaused) {
        void startCloudSyncForUser(targetUser);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('offline', handleOffline);
      window.addEventListener('online', handleOnline);
    }

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (!user) {
        runCounter += 1;
        detachCloud();
        activeUser = null;
        hasTestedConnection = false;
        setFirebaseUser(null);
        setCloudSyncStatus('local_only');
        attachPublicPromos();
        return;
      }
      void startCloudSyncForUser(user);
    });

    return () => {
      unmounted = true;
      runCounter += 1;
      retryCloudSyncRef.current = null;
      unsubAuth();
      detachPublicPromos();
      detachCloud();
      if (typeof window !== 'undefined') {
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('online', handleOnline);
      }
    };
  }, []);

  const connectCloudWithGoogle = async (): Promise<boolean> => {
    try {
      setCloudSyncError(null);
      setCloudSyncStatus('syncing');
      await connectWithGoogle();
      return true;
    } catch (err: any) {
      setCloudSyncStatus(firebaseUser ? 'connected' : 'local_only');
      setCloudSyncError(getFriendlyCloudSyncError(err, { isSignInAttempt: true }));
      return false;
    }
  };

  const retryCloudSync = async (): Promise<boolean> => {
    if (!retryCloudSyncRef.current) return false;
    return retryCloudSyncRef.current();
  };

  const disconnectCloud = async (): Promise<void> => {
    try {
      await disconnectFromGoogle();
      setCloudSyncStatus('local_only');
      setCloudSyncError(null);
    } catch (err) {
      console.error('Error al desconectar Google:', err);
    }
  };

  // Cronómetro de expiración de reservas (8 minutos exactos)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setPublicEventReservations((prev) => {
        let hasChanges = false;
        const updated = prev.map((res) => {
          if (res.status === 'pendiente_pago' && now > res.expiresAt) {
            hasChanges = true;
            return {
              ...res,
              status: 'expirada' as const,
            };
          }
          return res;
        });
        return hasChanges ? updated : prev;
      });
    }, 4000);

    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}role`, role);
  }, [role]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}activeMusicianId`, activeMusicianId);
  }, [activeMusicianId]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}activeVenueId`, activeVenueId);
  }, [activeVenueId]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}activeBarAccountId`, activeBarAccountId);
  }, [activeBarAccountId]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}activePublicUserId`, activePublicUserId);
  }, [activePublicUserId]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}venues`, JSON.stringify(venues));
  }, [venues]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}musicians`, JSON.stringify(musicians));
  }, [musicians]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}publicUsers`, JSON.stringify(publicUsers));
  }, [publicUsers]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}openCalls`, JSON.stringify(openCalls));
  }, [openCalls]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}availabilities`, JSON.stringify(musicianAvailabilities));
  }, [musicianAvailabilities]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}liveShows`, JSON.stringify(liveShows));
  }, [liveShows]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}reservations`, JSON.stringify(reservations));
  }, [reservations]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}notifications`, JSON.stringify(notifications));
  }, [notifications]);

  const resolvedBarOwnerId = resolveBarOwnerId({
    activeBarAccountId,
    activeVenueId,
    venues,
  });
  const ownedVenues = getVenuesOwnedByBar({
    venues,
    barOwnerId: resolvedBarOwnerId,
  });

  const currentMusician = resolveCurrentMusicianStrict({
    musicians,
    activeMusicianId,
    fallbackStageName: role === 'musico' ? storedUserName : undefined,
  });
  const currentVenue =
    ownedVenues.find((v) => v.id === activeVenueId) ||
    ownedVenues[0] ||
    venues.find((v) => v.id === activeVenueId) ||
    (venues.length > 0
      ? buildFallbackVenueProfile(activeVenueId, resolvedBarOwnerId, role === 'bar' ? storedUserName : undefined)
      : undefined);
  const currentPublicUser =
    publicUsers.find((u) => u.id === activePublicUserId) ||
    buildFallbackPublicUserProfile(activePublicUserId, role === 'espectador' ? storedUserName : undefined);

  const setUserDisplayName = (name: string) => {
    setStoredUserName(name);
    try {
      if (name) {
        localStorage.setItem('suenaba:logged_user_name', name);
      } else {
        localStorage.removeItem('suenaba:logged_user_name');
      }
    } catch {
      // ignore
    }
  };

  const selectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole !== role) {
      setUserDisplayName('');
    }
  };

  const selectActiveMusicianId = (id: string) => {
    setActiveMusicianId(id);
    const target = resolveCurrentMusicianStrict({ musicians, activeMusicianId: id });
    if (role === 'musico') {
      setUserDisplayName(target.stageName);
    } else if (storedUserName) {
      setUserDisplayName('');
    }
  };

  const selectActiveVenueId = (id: string) => {
    setActiveVenueId(id);
    const targetVenue = venues.find((v) => v.id === id);
    const targetOwner =
      targetVenue?.ownerBarId || (id === 'venue-2' ? 'venue-2' : id === 'venue-1' ? 'venue-1' : undefined);
    if (targetOwner && targetOwner !== activeBarAccountId) {
      setActiveBarAccountId(targetOwner);
    }
    if (role === 'bar' && targetVenue) {
      setUserDisplayName(targetVenue.name);
    } else if (storedUserName && role !== 'bar') {
      setUserDisplayName('');
    }
  };

  const selectActivePublicUserId = (id: string) => {
    setActivePublicUserId(id);
    const target = publicUsers.find((u) => u.id === id) || buildFallbackPublicUserProfile(id);
    if (role === 'espectador') {
      setUserDisplayName(target.name);
    } else if (storedUserName) {
      setUserDisplayName('');
    }
  };

  const userDisplayName = storedUserName || (
    role === 'espectador'
      ? (currentPublicUser?.name || 'Usuario Público 1')
      : role === 'musico'
      ? (currentMusician?.stageName || 'Músico Test 1')
      : (currentVenue?.name || 'Anfitrión')
  );

  const publishOpenCall = (callData: Omit<VenueOpenCall, 'id' | 'applications' | 'createdAt' | 'status'>) => {
    const newCall: VenueOpenCall = {
      ...callData,
      id: `call-${Date.now()}`,
      status: 'abierta',
      applications: [],
      createdAt: new Date().toISOString().split('T')[0],
    };
    setOpenCalls((prev) => [newCall, ...prev]);

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: 'Convocatoria publicada con éxito',
        message: `Tu fecha para el ${newCall.date} ya está visible para los músicos de Buenos Aires.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'bar',
        targetEntityId: callData.venueId || currentVenue?.id,
      },
      ...prev,
    ]);
  };

  const applyToOpenCall = (callId: string, applicationData: Omit<Application, 'id' | 'callId' | 'status' | 'createdAt'>) => {
    const newApp: Application = {
      ...applicationData,
      id: `app-${Date.now()}`,
      callId,
      status: 'pendiente',
      createdAt: new Date().toISOString().split('T')[0],
    };

    setOpenCalls((prev) =>
      prev.map((c) => {
        if (c.id === callId) {
          return {
            ...c,
            applications: [newApp, ...c.applications],
          };
        }
        return c;
      })
    );

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '¡Postulación enviada!',
        message: `Te postulaste a la fecha en ${applicationData.musicianName}. El anfitrión revisará tu propuesta.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'musico',
        targetEntityId: applicationData.musicianId || currentMusician?.id,
      },
      ...prev,
    ]);
  };

  const acceptApplication = (callId: string, applicationId: string) => {
    let acceptedMusicianId = '';
    let targetCall: VenueOpenCall | undefined;

    setOpenCalls((prev) =>
      prev.map((call) => {
        if (call.id === callId) {
          targetCall = call;
          const updatedApps = call.applications.map((app) => {
            if (app.id === applicationId) {
              acceptedMusicianId = app.musicianId;
              return { ...app, status: 'aceptada' as const };
            }
            return { ...app, status: 'rechazada' as const };
          });
          const acceptedApp = updatedApps.find((a) => a.id === applicationId);
          return {
            ...call,
            status: 'cerrada_confirmada' as const,
            confirmedMusicianId: acceptedMusicianId,
            confirmedMusicianName: acceptedApp?.musicianName,
            applications: updatedApps,
          };
        }
        return call;
      })
    );

    if (targetCall) {
      const musician = musicians.find((m) => m.id === acceptedMusicianId);
      const venue = venues.find((v) => v.id === targetCall?.venueId);

      if (musician && venue) {
        // Create confirmed live show on public catalog
        const newShow: LiveShowConfirmed = {
          id: `show-${Date.now()}`,
          date: targetCall.date,
          time: targetCall.showTime.split(' ')[0] + ' hs',
          venueId: venue.id,
          venueName: venue.name,
          venueAddress: venue.address,
          venueNeighborhood: venue.neighborhood,
          venuePhoto: venue.coverPhoto,
          musicianId: musician.id,
          musicianName: musician.stageName,
          musicianGenres: musician.genres,
          musicianFormat: musician.format,
          musicianAvatar: musician.avatarUrl,
          ticketType: 'consumicion_minima',
          ticketPriceARS: 7000,
          description: `Show en vivo confirmado a través de DeGira. ${targetCall.specialNotes}`,
          isCompleted: false,
          venueReviewed: false,
          musicianReviewed: false,
        };

        setLiveShows((prev) => [newShow, ...prev]);

        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-bar'),
            title: '🎉 ¡Acuerdo Confirmado & Show Publicado!',
            message: `La fecha del ${targetCall?.date} en ${venue.name} con ${musician.stageName} ya está en la cartelera de Buenos Aires.`,
            timestamp: 'Recién',
            read: false,
            type: 'confirmed',
            targetRole: 'bar',
            targetEntityId: venue.id,
          },
          {
            id: makeUniqueId('notif-mus'),
            title: '🎉 ¡Acuerdo Confirmado & Show Publicado!',
            message: `Confirmaste fecha para el ${targetCall?.date} en ${venue.name}.`,
            timestamp: 'Recién',
            read: false,
            type: 'confirmed',
            targetRole: 'musico',
            targetEntityId: musician.id,
          },
          ...prev,
        ]);
      }
    }
  };

  const rejectApplication = (callId: string, applicationId: string) => {
    setOpenCalls((prev) =>
      prev.map((call) => {
        if (call.id === callId) {
          return {
            ...call,
            applications: call.applications.map((app) =>
              app.id === applicationId ? { ...app, status: 'rechazada' as const } : app
            ),
          };
        }
        return call;
      })
    );
  };

  const publishAvailability = (availData: Omit<MusicianAvailability, 'id' | 'directOffers' | 'createdAt' | 'status'>) => {
    const newAvail: MusicianAvailability = {
      ...availData,
      id: `avail-${Date.now()}`,
      status: 'disponible',
      directOffers: [],
      createdAt: new Date().toISOString().split('T')[0],
    };
    setMusicianAvailabilities((prev) => [newAvail, ...prev]);

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: 'Disponibilidad publicada',
        message: `Anfitriones y espacios de CABA ya pueden ver tu fecha libre del ${newAvail.date}.`,
        timestamp: 'Recién',
        read: false,
        type: 'offer',
        targetRole: 'musico',
        targetEntityId: availData.musicianId || currentMusician?.id,
      },
      ...prev,
    ]);
  };

  const sendDirectOffer = (availabilityId: string, offerData: Omit<DirectOffer, 'id' | 'availabilityId' | 'status' | 'createdAt'>) => {
    const targetItem = musicianAvailabilities.find((item) => item.id === availabilityId);
    if (!targetItem) return;
    const alreadyPending = targetItem.directOffers.some(
      (o) => o.venueId === offerData.venueId && o.status === 'pendiente'
    );
    if (alreadyPending) return;

    const targetMusicianId = targetItem.musicianId;
    const newOffer: DirectOffer = {
      ...offerData,
      id: `offer-${Date.now()}`,
      availabilityId,
      status: 'pendiente',
      createdAt: new Date().toISOString().split('T')[0],
    };

    setMusicianAvailabilities((prev) =>
      prev.map((item) => {
        if (item.id === availabilityId) {
          if (item.directOffers.some((o) => o.venueId === offerData.venueId && o.status === 'pendiente')) {
            return item;
          }
          return {
            ...item,
            directOffers: [newOffer, ...item.directOffers],
          };
        }
        return item;
      })
    );

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-bar'),
        title: '¡Oferta enviada al músico!',
        message: `Enviaste una propuesta de ${offerData.venueName} para la fecha indicada.`,
        timestamp: 'Recién',
        read: false,
        type: 'offer',
        targetRole: 'bar',
        targetEntityId: offerData.venueId || currentVenue?.id,
      },
      ...(targetMusicianId
        ? [
            {
              id: makeUniqueId('notif-mus'),
              title: '¡Propuesta directa recibida!',
              message: `${offerData.venueName} te envió una oferta directa para tocar el ${offerData.date}.`,
              timestamp: 'Recién',
              read: false,
              type: 'offer' as const,
              targetRole: 'musico' as const,
              targetEntityId: targetMusicianId,
            },
          ]
        : []),
      ...prev,
    ]);
  };

  const acceptDirectOffer = (availabilityId: string, offerId: string) => {
    let acceptedOffer: DirectOffer | undefined;
    let targetAvail: MusicianAvailability | undefined;

    setMusicianAvailabilities((prev) =>
      prev.map((item) => {
        if (item.id === availabilityId) {
          targetAvail = item;
          const updatedOffers = item.directOffers.map((o) => {
            if (o.id === offerId) {
              acceptedOffer = o;
              return { ...o, status: 'aceptada' as const };
            }
            return { ...o, status: 'rechazada' as const };
          });
          return {
            ...item,
            status: 'reservado' as const,
            directOffers: updatedOffers,
          };
        }
        return item;
      })
    );

    if (acceptedOffer && targetAvail) {
      const musician = musicians.find((m) => m.id === targetAvail?.musicianId);
      const venue = venues.find((v) => v.id === acceptedOffer?.venueId);

      if (musician && venue) {
        const newShow: LiveShowConfirmed = {
          id: `show-${Date.now()}`,
          date: acceptedOffer.date,
          time: '21:30 hs',
          venueId: venue.id,
          venueName: venue.name,
          venueAddress: venue.address,
          venueNeighborhood: venue.neighborhood,
          venuePhoto: venue.coverPhoto,
          musicianId: musician.id,
          musicianName: musician.stageName,
          musicianGenres: musician.genres,
          musicianFormat: musician.format,
          musicianAvatar: musician.avatarUrl,
          ticketType: 'entrada_libre',
          ticketPriceARS: 0,
          description: `Acuerdo directo concretado en DeGira. ¡Música en vivo en ${venue.neighborhood}!`,
          isCompleted: false,
          venueReviewed: false,
          musicianReviewed: false,
        };

        setLiveShows((prev) => [newShow, ...prev]);

        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-mus'),
            title: '🎉 ¡Oferta Aceptada!',
            message: `Acordaste fecha para el ${acceptedOffer?.date} en ${venue.name}. Se sumó a la cartelera.`,
            timestamp: 'Recién',
            read: false,
            type: 'confirmed',
            targetRole: 'musico',
            targetEntityId: musician.id,
          },
          {
            id: makeUniqueId('notif-bar'),
            title: '🎉 ¡Oferta Aceptada!',
            message: `${musician.stageName} aceptó tocar el ${acceptedOffer?.date} en ${venue.name}.`,
            timestamp: 'Recién',
            read: false,
            type: 'confirmed',
            targetRole: 'bar',
            targetEntityId: venue.id,
          },
          ...prev,
        ]);
      }
    }
  };

  const rejectDirectOffer = (availabilityId: string, offerId: string) => {
    setMusicianAvailabilities((prev) =>
      prev.map((item) => {
        if (item.id === availabilityId) {
          return {
            ...item,
            directOffers: item.directOffers.map((o) =>
              o.id === offerId ? { ...o, status: 'rechazada' as const } : o
            ),
          };
        }
        return item;
      })
    );
  };

  const submitReview = (reviewData: Omit<Review, 'id' | 'createdAt'>, showIdToComplete?: string) => {
    const newReview: Review = {
      ...reviewData,
      id: `rev-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
    };

    if (reviewData.targetType === 'venue') {
      setVenues((prev) =>
        prev.map((v) => {
          if (v.id === reviewData.targetId) {
            const { rating, count } = calculateNewRating(v.rating, v.reviewCount, reviewData.rating);
            const breakdown = calculateNewBreakdown(v.ratingBreakdown, v.reviewCount, reviewData.criteriaBreakdown);
            return {
              ...v,
              rating,
              reviewCount: count,
              ratingBreakdown: breakdown as any,
              reviews: [newReview, ...v.reviews],
            };
          }
          return v;
        })
      );
    } else {
      setMusicians((prev) =>
        prev.map((m) => {
          if (m.id === reviewData.targetId) {
            const { rating, count } = calculateNewRating(m.rating, m.reviewCount, reviewData.rating);
            const breakdown = calculateNewBreakdown(m.ratingBreakdown, m.reviewCount, reviewData.criteriaBreakdown);
            return {
              ...m,
              rating,
              reviewCount: count,
              ratingBreakdown: breakdown as any,
              reviews: [newReview, ...m.reviews],
            };
          }
          return m;
        })
      );
    }

    if (showIdToComplete) {
      setLiveShows((prev) =>
        prev.map((s) => {
          if (s.id === showIdToComplete) {
            if (reviewData.authorType === 'musician') {
              return { ...s, venueReviewed: true };
            } else {
              return { ...s, musicianReviewed: true };
            }
          }
          return s;
        })
      );
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '⭐ ¡Reseña bilateral publicada!',
        message: `Calificaste al ${reviewData.targetType === 'venue' ? 'anfitrión' : 'músico'} con ${reviewData.rating} estrellas. Su reputación fue actualizada.`,
        timestamp: 'Recién',
        read: false,
        type: 'review',
        targetRole: reviewData.authorType === 'musician' ? 'musico' : 'bar',
        targetEntityId: reviewData.authorType === 'musician' ? currentMusician?.id : currentVenue?.id,
      },
      ...prev,
    ]);
  };

  const activeProfileIdentity = resolveActiveProfileIdentity({
    role,
    currentVenue,
    currentMusician,
    currentPublicUser,
    venues,
    publicUsers,
  });

  const scopedNotifications = notifications.filter((n) =>
    isNotificationVisibleToProfile(n, activeProfileIdentity)
  );

  const markNotificationsAsRead = () => {
    setNotifications((prev) =>
      prev.map((n) =>
        isNotificationVisibleToProfile(n, activeProfileIdentity) ? { ...n, read: true } : n
      )
    );
  };

  const markSingleNotificationAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const createReservation = (data: Omit<SpectatorReservation, 'id' | 'createdAt'>): SpectatorReservation => {
    const newRes: SpectatorReservation = {
      ...data,
      id: `res-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setReservations((prev) => [newRes, ...prev]);

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '🎫 ¡Nueva reserva registrada!',
        message: `Mesa reservada para ${data.partySize} personas en ${data.venueName}. Show: ${data.musicianName}.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'espectador',
        targetEntityId: activePublicUserId,
      },
      ...prev,
    ]);

    return newRes;
  };

  const payReservation = (reservationId: string, mpPaymentId?: string) => {
    const paymentId = mpPaymentId || `MP-${Math.floor(10000000 + Math.random() * 90000000)}`;
    setReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId
          ? {
              ...r,
              paymentStatus: 'pagado_mp' as const,
              mpPaymentId: paymentId,
            }
          : r
      )
    );

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '💳 ¡Pago recibido por Mercado Pago!',
        message: `Se confirmó el pago con Mercado Pago (ID: ${paymentId}). Mostrá tu código de reserva en el ingreso.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'espectador',
        targetEntityId: activePublicUserId,
      },
      ...prev,
    ]);
  };

  const cancelReservation = (reservationId: string) => {
    setReservations((prev) => prev.filter((r) => r.id !== reservationId));
  };

  const createEventProposal = (
    data: Omit<EventProposal, 'id' | 'createdAt' | 'eventCode' | 'remainingCapacity'>
  ): EventProposal => {
    const codeNumber = Math.floor(1000 + Math.random() * 9000);
    const barTag = data.venueId === 'venue-2' ? 'BAR2' : data.venueId === 'venue-1' ? 'BAR1' : 'BAR';
    const nowIso = new Date().toISOString();
    const isDirect = Boolean(data.isDirectEvent);
    const directCreatorRole =
      data.directCreatorRole || (isDirect ? (data.originType === 'musico' ? 'musico' : 'bar') : undefined);
    const isMusicianCreator =
      directCreatorRole === 'musico' || (role === 'musico' && data.originType === 'musico');

    let publicEntryMode: PublicEntryMode =
      data.publicEntryMode ||
      (data.cachetType === 'a_la_gorra' ? 'a_la_gorra' : data.ticketPriceARS === 0 ? 'gratuita' : 'paga');
    if (isMusicianCreator && publicEntryMode === 'paga') {
      publicEntryMode = 'a_la_gorra';
    }

    const sanitizedEconomicTerms = data.agreedEconomicTerms
      ? sanitizeEconomicTermsForMode(data.agreedEconomicTerms, publicEntryMode)
      : undefined;
    const normalizedCachetType: CachetMode =
      data.cachetType === 'a_la_gorra' || sanitizedEconomicTerms?.remunerationMode === 'a_la_gorra'
        ? 'a_la_gorra'
        : 'fijo';
    const normalizedBaseCachet =
      normalizedCachetType === 'a_la_gorra'
        ? 0
        : Math.max(0, Number(sanitizedEconomicTerms?.fixedCachetARS ?? data.baseCachetARS) || 0);
    const normalizedTicketPrice =
      isMusicianCreator || publicEntryMode === 'a_la_gorra' || publicEntryMode === 'gratuita'
        ? 0
        : data.ticketPriceARS !== undefined && Number.isFinite(Number(data.ticketPriceARS))
        ? Math.max(0, Number(data.ticketPriceARS))
        : 8000;
    const normalizedCancelDays =
      typeof data.cancelDaysBefore === 'number' &&
      Number.isFinite(data.cancelDaysBefore) &&
      data.cancelDaysBefore >= 0
        ? Math.min(365, Math.floor(data.cancelDaysBefore))
        : undefined;
    const { cancelDaysBefore: _ignoredCancelDays, ...restProposalData } = data;
    const directCreatorId =
      data.directCreatorId ||
      (isDirect ? (directCreatorRole === 'musico' ? currentMusician?.id : data.venueId) : undefined);

    const normalizedDemoLinks =
      data.demoLinks !== undefined ? sanitizeEventDemoLinks(data.demoLinks) : undefined;

    const fiscalForVenue = venueFiscalProfilesRef.current[data.venueId];
    const resolvedCancellationPolicy: AirbnbCancellationTier =
      data.cancellationPolicy ||
      fiscalForVenue?.defaultCancellationPolicy ||
      venuesRef.current.find((v) => v.id === data.venueId)?.cancellationPolicy ||
      DEFAULT_CANCELLATION_POLICY;

    let resolvedStatus = data.status || (isDirect ? 'publicada' : 'propuesta');
    let gateBlockMessage: string | undefined;
    if (resolvedStatus === 'publicada' && !isMusicianCreator) {
      const barGate = canBarPublishEventToCartelera({
        creatorRole: 'bar',
        publicEntryMode,
        ticketPriceARS: normalizedTicketPrice,
        onlinePaymentEnabled: true,
        venueFiscalProfile: fiscalForVenue,
        requireVenueDetails: false,
      });
      if (!barGate.ok) {
        resolvedStatus = 'para_publicar';
        gateBlockMessage = barGate.errors[0];
      }
    }

    const newProposal: EventProposal = {
      ...restProposalData,
      cachetType: normalizedCachetType,
      baseCachetARS: normalizedBaseCachet,
      publicEntryMode,
      ...(sanitizedEconomicTerms ? { agreedEconomicTerms: sanitizedEconomicTerms } : {}),
      originType: data.originType || (directCreatorRole === 'musico' ? 'musico' : 'bar'),
      ...(isDirect ? { isDirectEvent: true, directCreatorRole, directCreatorId } : {}),
      ...(normalizedDemoLinks !== undefined ? { demoLinks: normalizedDemoLinks } : {}),
      ticketPriceARS: normalizedTicketPrice,
      platformFeePercent: data.platformFeePercent ?? PLATFORM_COMMISSION_PERCENT,
      cancellationPolicy: resolvedCancellationPolicy,
      mpEscrowCustody: publicEntryMode === 'paga' && normalizedTicketPrice > 0,
      ...(normalizedCancelDays !== undefined ? { cancelDaysBefore: normalizedCancelDays } : {}),
      id: makeUniqueId('ev'),
      eventCode: `DG-${barTag}-${codeNumber}`,
      remainingCapacity: data.totalCapacity,
      status: resolvedStatus,
      createdAt: nowIso,
      lastActionAt: nowIso,
      lastActionActor:
        directCreatorRole === 'musico' && currentMusician
          ? currentMusician.stageName
          : data.venueName,
      lastActionSummary:
        resolvedStatus === 'publicada'
          ? 'Publicado directo en Cartelera (sin convocatoria)'
          : gateBlockMessage
          ? 'Guardado como borrador pendiente de requisitos Cuenta y Orden'
          : 'Convocatoria abierta para músicos',
    };
    const nextEvents = [newProposal, ...eventProposalsRef.current];
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalCreate(newProposal, firebaseUser.uid).catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif'),
        title: gateBlockMessage
          ? '⚠️ Guardado sin publicar en Cartelera'
          : resolvedStatus === 'publicada' && isDirect
          ? '🎟️ Evento publicado directo en Cartelera'
          : '📋 Propuesta de Evento creada',
        message: gateBlockMessage
          ? gateBlockMessage
          : isDirect
          ? `Publicaste "${newProposal.title}" en Cartelera y Ticketera (${newProposal.eventCode}) sin convocatoria abierta.`
          : `Has creado la propuesta "${newProposal.title}" con código ${newProposal.eventCode}.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: directCreatorRole === 'musico' ? 'musico' : 'bar',
        targetEntityId:
          directCreatorRole === 'musico' ? directCreatorId || newProposal.venueId : newProposal.venueId,
      },
      ...prev,
    ]);
    return newProposal;
  };

  const canManageMusicianOriginEvent = (target: EventProposal): boolean => {
    if (role === 'bar') {
      if (target.isDirectEvent && target.directCreatorRole === 'musico') {
        return false;
      }
      const refVenues = venuesRef.current;
      const ownedFromRef = getVenuesOwnedByBar({
        venues: refVenues,
        barOwnerId: resolvedBarOwnerId,
      });
      if (ownedFromRef.length > 0) {
        return ownedFromRef.some((v) => v.id === target.venueId);
      }
      if (ownedVenues.length > 0) {
        return ownedVenues.some((v) => v.id === target.venueId);
      }
      return !currentVenue || target.venueId === currentVenue.id;
    }
    if (role === 'musico' && currentMusician) {
      if (
        target.isDirectEvent &&
        target.directCreatorRole === 'musico' &&
        target.directCreatorId === currentMusician.id
      ) {
        return true;
      }
      return (
        target.originType === 'musico' &&
        !target.isDirectEvent &&
        target.slots.some((s) => s.assignedMusicianId === currentMusician.id)
      );
    }
    return false;
  };

  const executePublishEventTransition = (
    id: string,
    options?: { isApproval?: boolean }
  ): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((ev) => ev.id === id);
    if (!target) {
      return { ok: false, message: 'No se encontró el evento que intentás publicar.' };
    }
    if (!canManageMusicianOriginEvent(target)) {
      const msg = 'No tenés permisos para publicar este evento en Cartelera.';
      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-pub-blocked-perm'),
          title: '⚠️ Publicación en Cartelera bloqueada',
          message: msg,
          timestamp: 'Recién',
          read: false,
          type: 'system',
          targetRole: role === 'musico' ? 'musico' : 'bar',
          targetEntityId: role === 'musico' ? currentMusician?.id : target.venueId,
        },
        ...prev,
      ]);
      return { ok: false, message: msg };
    }

    const resolvedEntryMode =
      target.publicEntryMode ||
      (target.cachetType === 'a_la_gorra'
        ? 'a_la_gorra'
        : Number(target.ticketPriceARS || 0) === 0
        ? 'gratuita'
        : 'paga');
    const resolvedPrice = Number(target.ticketPriceARS ?? 0);

    if (role === 'musico') {
      const musCheck = canMusicianUseEntryMode(resolvedEntryMode, resolvedPrice);
      if (!musCheck.ok) {
        const msg =
          musCheck.reason ||
          'Los músicos solo pueden publicar fechas gratuitas o a la gorra ($ 0).';
        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-pub-blocked-mus'),
            title: '⚠️ Publicación en Cartelera bloqueada',
            message: msg,
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'musico',
            targetEntityId: currentMusician?.id,
          },
          ...prev,
        ]);
        return { ok: false, message: msg };
      }
    } else if (role === 'bar') {
      const barCheck = canBarPublishEventToCartelera({
        creatorRole: 'bar',
        publicEntryMode: resolvedEntryMode,
        ticketPriceARS: resolvedPrice,
        onlinePaymentEnabled: true,
        venueFiscalProfile: venueFiscalProfilesRef.current[target.venueId],
        requireVenueDetails: false,
      });
      if (!barCheck.ok) {
        const msg = barCheck.errors[0];
        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-pub-blocked-bar'),
            title: '⚠️ No se puede publicar en Cartelera',
            message: msg,
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'bar',
            targetEntityId: target.venueId,
          },
          ...prev,
        ]);
        return { ok: false, message: msg };
      }
    }

    const isMusicianDirectPublish = Boolean(
      target.isDirectEvent && target.directCreatorRole === 'musico'
    );
    const publishConflicts = isMusicianDirectPublish
      ? findMusicianDirectDateConflicts({
          musicianId: target.directCreatorId || currentMusician?.id || '',
          date: target.date,
          startTime: target.startTime,
          endTime: target.endTime,
          eventProposals: eventProposalsRef.current,
          excludeEventId: target.id,
        })
      : findVenueDateConflicts({
          venueId: target.venueId,
          date: target.date,
          startTime: target.startTime,
          endTime: target.endTime,
          eventProposals: eventProposalsRef.current,
          excludeEventId: target.id,
        });
    if (publishConflicts.length > 0) {
      const msg = isMusicianDirectPublish
        ? formatMusicianDateConflictMessage(publishConflicts[0])
        : formatVenueDateConflictMessage(publishConflicts[0]);
      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-pub-blocked-clash'),
          title: '⚠️ Conflicto de fecha y horario',
          message: msg,
          timestamp: 'Recién',
          read: false,
          type: 'system',
          targetRole: role === 'musico' ? 'musico' : 'bar',
          targetEntityId: role === 'musico' ? currentMusician?.id : target.venueId,
        },
        ...prev,
      ]);
      return { ok: false, message: msg };
    }

    const actorLabel =
      role === 'musico' && currentMusician
        ? currentMusician.stageName
        : currentVenue?.name || target.venueName;

    const transition = applyPublishEventTransition({
      eventProposals: eventProposalsRef.current,
      slotBids: slotBidsRef.current,
      eventId: id,
      actorLabel,
    });
    if (!transition.ok) {
      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-pub-failed'),
          title: '⚠️ No se pudo publicar en Cartelera',
          message: transition.message,
          timestamp: 'Recién',
          read: false,
          type: 'system',
          targetRole: role === 'musico' ? 'musico' : 'bar',
          targetEntityId: role === 'musico' ? currentMusician?.id : target.venueId,
        },
        ...prev,
      ]);
      return { ok: false, message: transition.message };
    }

    const venueEmail = resolveVenueEmail(target.venueId, venuesRef.current);

    transition.updatedEvent.slots.forEach((slot) => {
      if (slot.assignedMusicianId) {
        const musician = musicians.find((m) => m.id === slot.assignedMusicianId);
        sendEventPublishedToMusician({
          musicianEmail: resolveMusicianEmail(slot.assignedMusicianId),
          musicianName: slot.assignedMusicianName || musician?.stageName || 'Músico',
          eventTitle: transition.updatedEvent.title,
          venueName: transition.updatedEvent.venueName,
          eventDate: transition.updatedEvent.date,
          slotTime: `${slot.startTime} - ${slot.endTime}`,
          agreedCachetARS: slot.agreedCachetARS ?? transition.updatedEvent.baseCachetARS,
          agreedCachetType: slot.agreedCachetType ?? transition.updatedEvent.cachetType,
          targetEntityId: slot.assignedMusicianId,
          senderEntityId: transition.updatedEvent.venueId,
          fromEmail: venueEmail,
        });
      }
    });

    if (transition.closedBids.length > 0) {
      const annulledSummary: Array<{
        musicianName: string;
        slotTime: string;
        cachetLabel: string;
      }> = [];

      transition.closedBids.forEach((closedBid) => {
        const slot = transition.updatedEvent.slots.find((s) => s.id === closedBid.slotId);
        const slotTime = slot ? `${slot.startTime} - ${slot.endTime}` : 'Horario solicitado';
        const cachetLabel = formatEventOrBidRemuneration({
          economicTerms: slot?.agreedEconomicTerms || transition.updatedEvent.agreedEconomicTerms,
          amountARS: closedBid.proposedCachetARS,
          cachetType: closedBid.cachetType,
        });
        const musician = musicians.find((m) => m.id === closedBid.musicianId);
        const musicianName = closedBid.musicianName || musician?.stageName || 'Músico';

        sendNegotiationAnnulledOnPublishToMusician({
          musicianEmail: resolveMusicianEmail(closedBid.musicianId),
          musicianName,
          venueName: transition.updatedEvent.venueName,
          eventTitle: transition.updatedEvent.title,
          eventDate: transition.updatedEvent.date,
          slotTime,
          proposedCachetARS: closedBid.proposedCachetARS,
          cachetType: closedBid.cachetType,
          targetEntityId: closedBid.musicianId,
          senderEntityId: transition.updatedEvent.venueId,
          fromEmail: venueEmail,
        });

        annulledSummary.push({
          musicianName,
          slotTime,
          cachetLabel,
        });
      });

      sendNegotiationAnnulledOnPublishToBar({
        barEmail: venueEmail,
        venueName: transition.updatedEvent.venueName,
        eventTitle: transition.updatedEvent.title,
        eventDate: transition.updatedEvent.date,
        annulledNegotiations: annulledSummary,
        targetEntityId: transition.updatedEvent.venueId,
      });
    }

    slotBidsRef.current = transition.slotBids;
    setSlotBids(transition.slotBids);
    eventProposalsRef.current = transition.eventProposals;
    setEventProposals(transition.eventProposals);

    if (firebaseUser) {
      Promise.all(
        transition.closedBids.map((closedBid) =>
          syncSlotBidBarResponse(closedBid, target, firebaseUser.uid)
        )
      )
        .then(() =>
          syncEventProposalBarUpdate(
            id,
            {
              status: 'publicada',
              slots: transition.updatedEvent.slots,
              lastActionAt: transition.updatedEvent.lastActionAt,
              lastActionActor: transition.updatedEvent.lastActionActor,
              lastActionSummary: transition.updatedEvent.lastActionSummary,
            },
            transition.updatedEvent,
            firebaseUser.uid
          )
        )
        .catch(() => setCloudSyncStatus('error'));
    }

    const confirmedMusicians = target.slots
      .map((s) => s.assignedMusicianId)
      .filter((mId): mId is string => Boolean(mId));

    const annulledCount = transition.closedBids.length;
    const annulledSuffix =
      annulledCount > 0
        ? ` Se anularon ${annulledCount} ${
            annulledCount === 1 ? 'negociación no acordada' : 'negociaciones no acordadas'
          } y se envió correo a músicos y anfitrión.`
        : '';

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-bar'),
        title: options?.isApproval
          ? '🎉 Evento Aprobado y Publicado en Cartelera'
          : '🎉 Evento Publicado en Cartelera',
        message: `"${target.title}" ya está disponible para que el público general reserve entradas.${annulledSuffix}`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'bar',
        targetEntityId: target.venueId,
      },
      ...confirmedMusicians.map((mId) => ({
        id: makeUniqueId('notif-mus'),
        title: '🎉 ¡Tu show ya está en Cartelera!',
        message: `${target.venueName} publicó "${target.title}" (${target.date}).`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed' as const,
        targetRole: 'musico' as const,
        targetEntityId: mId,
      })),
      ...transition.closedBids.map((closedBid) => ({
        id: makeUniqueId('notif-mus-annul'),
        title: '🚫 Negociación anulada por publicación',
        message: `${target.venueName} publicó "${target.title}" (${target.date}) en Cartelera. Tu negociación sin acuerdo quedó anulada y te enviamos un correo informativo.`,
        timestamp: 'Recién',
        read: false,
        type: 'system' as const,
        targetRole: 'musico' as const,
        targetEntityId: closedBid.musicianId,
      })),
      ...prev,
    ]);

    if (options?.isApproval) {
      sendPushNotification({
        title: '🎉 ¡Show publicado en Cartelera DeGira!',
        body: `"${target.title}" en ${target.venueName} fue aprobado y ya está disponible para reservas.`,
      });
    }
    return { ok: true, message: `"${target.title}" publicada en Cartelera.` };
  };

  const updateEventProposal = (id: string, updates: Partial<EventProposal>) => {
    const target = eventProposalsRef.current.find((ev) => ev.id === id);
    if (!target) return;
    if (!canManageMusicianOriginEvent(target)) return;

    if (updates.status === 'publicada' && target.status !== 'publicada') {
      executePublishEventTransition(id);
      return;
    }

    if (updates.status === 'propuesta' && target.status === 'cancelada') {
      reopenEventProposal(id);
      return;
    }

    const updateKeys = Object.keys(updates) as (keyof EventProposal)[];
    const allowedPostShowKeys = new Set<keyof EventProposal>(['cachetPaid', 'cachetPaidAt', 'feedbackSentAt']);
    const isStrictlyPostShowUpdate =
      updateKeys.length > 0 && updateKeys.every((k) => allowedPostShowKeys.has(k));
    if ((isEventArchived(target) || target.status === 'cancelada') && !isStrictlyPostShowUpdate) {
      return;
    }

    const nowIso = new Date().toISOString();
    const actorName =
      role === 'musico' && currentMusician
        ? currentMusician.stageName
        : currentVenue?.name || target.venueName;
    const derivedSummary =
      updates.lastActionSummary ||
      (updates.status === 'para_publicar'
        ? 'Marcada como lista para publicar'
        : updates.status === 'propuesta'
        ? 'Pausada / devuelta a propuesta'
        : updates.cachetPaid
        ? 'Cachet liquidado a los músicos'
        : updates.feedbackSentAt
        ? 'Recordatorio post-show de calificación enviado'
        : 'Actualización del evento');

    const auditedUpdates: Partial<EventProposal> = {
      ...updates,
      lastActionAt: updates.lastActionAt || nowIso,
      lastActionActor: updates.lastActionActor || actorName,
      lastActionSummary: derivedSummary,
    };

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === id ? { ...ev, ...auditedUpdates } : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);
    if (firebaseUser && target) {
      syncEventProposalBarUpdate(
        id,
        {
          ...(auditedUpdates.slots ? { slots: auditedUpdates.slots } : {}),
          ...(auditedUpdates.status ? { status: auditedUpdates.status } : {}),
          ...(auditedUpdates.venuePhoto !== undefined ? { venuePhoto: auditedUpdates.venuePhoto } : {}),
          ...(auditedUpdates.demoLinks !== undefined ? { demoLinks: auditedUpdates.demoLinks } : {}),
          ...(auditedUpdates.remainingCapacity !== undefined ? { remainingCapacity: auditedUpdates.remainingCapacity } : {}),
          ...(auditedUpdates.cachetPaid !== undefined ? { cachetPaid: auditedUpdates.cachetPaid } : {}),
          ...(auditedUpdates.cachetPaidAt !== undefined ? { cachetPaidAt: auditedUpdates.cachetPaidAt } : {}),
          ...(auditedUpdates.feedbackSentAt !== undefined ? { feedbackSentAt: auditedUpdates.feedbackSentAt } : {}),
          ...(auditedUpdates.lastActionAt ? { lastActionAt: auditedUpdates.lastActionAt } : {}),
          ...(auditedUpdates.lastActionActor ? { lastActionActor: auditedUpdates.lastActionActor } : {}),
          ...(auditedUpdates.lastActionSummary ? { lastActionSummary: auditedUpdates.lastActionSummary } : {}),
        },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }
  };

  const updateEventDemoLinks = (
    eventId: string,
    rawLinks: string[]
  ): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target) {
      return { ok: false, message: 'No se encontró el evento seleccionado.' };
    }
    if (
      !canActorEditEventDemoLinks({
        event: target,
        role,
        venueId: currentVenue?.id,
        musicianId: currentMusician?.id,
      })
    ) {
      return {
        ok: false,
        message: 'Solo el creador del evento puede modificar o eliminar los links de demos.',
      };
    }

    const validation = validateEventDemoLinkInputs(rawLinks);
    if (!validation.valid) {
      return {
        ok: false,
        message: validation.error || 'Revisá los links ingresados.',
      };
    }

    const nowIso = new Date().toISOString();
    const actorName =
      role === 'musico' && currentMusician
        ? currentMusician.stageName
        : currentVenue?.name || target.venueName;
    const summary =
      validation.sanitized.length > 0
        ? `Links de demos actualizados (${validation.sanitized.length})`
        : 'Links de demos eliminados';

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId
        ? {
            ...ev,
            demoLinks: validation.sanitized,
            lastActionAt: nowIso,
            lastActionActor: actorName,
            lastActionSummary: summary,
          }
        : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          demoLinks: validation.sanitized,
          lastActionAt: nowIso,
          lastActionActor: actorName,
          lastActionSummary: summary,
        },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    return { ok: true, message: summary };
  };

  const updateEventPhoto = (
    eventId: string,
    rawPhotoUrl: string
  ): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target) {
      return { ok: false, message: 'No se encontró el evento seleccionado.' };
    }
    if (
      !canActorEditEventPhoto({
        event: target,
        role,
        venueId: currentVenue?.id,
        musicianId: currentMusician?.id,
      })
    ) {
      return {
        ok: false,
        message: 'Solo el creador o el anfitrión del evento puede modificar la foto.',
      };
    }

    const validation = validateEventPhotoInput(rawPhotoUrl);
    if (!validation.valid || !validation.sanitized) {
      return {
        ok: false,
        message: validation.error || 'Revisá la foto ingresada.',
      };
    }

    const nowIso = new Date().toISOString();
    const actorName =
      role === 'musico' && currentMusician
        ? currentMusician.stageName
        : currentVenue?.name || target.venueName;
    const summary = 'Foto del evento actualizada';

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId
        ? {
            ...ev,
            venuePhoto: validation.sanitized!,
            lastActionAt: nowIso,
            lastActionActor: actorName,
            lastActionSummary: summary,
          }
        : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          venuePhoto: validation.sanitized,
          lastActionAt: nowIso,
          lastActionActor: actorName,
          lastActionSummary: summary,
        },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    return { ok: true, message: summary };
  };

  const publishEventProposal = (id: string) => {
    return executePublishEventTransition(id);
  };

  const saveVenueRiderTemplate = (venueId: string, template: EventRider) => {
    setVenues((prev) =>
      prev.map((v) => (v.id === venueId ? { ...v, defaultRiderTemplate: template } : v))
    );
    if (firebaseUser) {
      syncVenueRiderUpdate(venueId, template).catch(() => setCloudSyncStatus('error'));
    }
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '📋 Ficha Técnica de Sala Guardada',
        message: 'Tu configuración de escenario, consola, micrófonos y luces quedó guardada para futuros eventos.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: venueId,
      },
      ...prev,
    ]);
  };

  const saveVenueFiscalProfile = (profile: VenueFiscalProfile) => {
    const existingFiscal = venueFiscalProfilesRef.current[profile.venueId];
    const resolvedPhoto = profile.photoUrl
      ? resolveEventPhotoUrl(profile.photoUrl, DEFAULT_BAR_PHOTO)
      : existingFiscal?.photoUrl
      ? resolveEventPhotoUrl(existingFiscal.photoUrl, DEFAULT_BAR_PHOTO)
      : undefined;
    const normalized: VenueFiscalProfile = applyVenueProfileImmutableLocks(
      {
        ...profile,
        ...(resolvedPhoto ? { photoUrl: resolvedPhoto } : {}),
        updatedAt: new Date().toISOString(),
      },
      existingFiscal
    );
    venueFiscalProfilesRef.current = {
      ...venueFiscalProfilesRef.current,
      [normalized.venueId]: normalized,
    };
    setVenueFiscalProfiles((prev) => {
      const next = {
        ...prev,
        [normalized.venueId]: normalized,
      };
      venueFiscalProfilesRef.current = next;
      return next;
    });
    const existingVenue = venuesRef.current.find((v) => v.id === normalized.venueId);
    setVenues((prev) =>
      prev.map((v) =>
        v.id === normalized.venueId
          ? {
              ...v,
              cancellationPolicy: normalized.defaultCancellationPolicy,
              cuentaYOrdenEnabled: normalized.mandateAccepted,
              venueCbuAlias: normalized.payoutCbuOrAlias,
              ...(resolvedPhoto
                ? {
                    coverPhoto: resolvedPhoto,
                    photos: [
                      resolvedPhoto,
                      ...(v.photos || []).filter(
                        (p) => p && p !== resolvedPhoto && p !== v.coverPhoto
                      ),
                    ],
                  }
                : {}),
            }
          : v
      )
    );
    if (firebaseUser) {
      syncVenueFiscalProfile(normalized, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
      if (resolvedPhoto && existingVenue && existingVenue.coverPhoto !== resolvedPhoto) {
        syncVenuePhotoUpdate(normalized.venueId, resolvedPhoto, existingVenue, firebaseUser.uid).catch(
          () => setCloudSyncStatus('error')
        );
      }
      if (
        normalized.payoutCbuOrAlias &&
        existingVenue &&
        existingVenue.venueCbuAlias !== normalized.payoutCbuOrAlias
      ) {
        syncVenueDetailsUpdate(
          normalized.venueId,
          { venueCbuAlias: normalized.payoutCbuOrAlias },
          existingVenue,
          firebaseUser.uid
        ).catch(() => setCloudSyncStatus('error'));
      }
    }
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-fiscal'),
        title: '✅ Alta de Anfitrión Guardada',
        message: 'Se actualizó tu foto, datos de perfil y cuenta de cobro.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: normalized.venueId,
      },
      ...prev,
    ]);
  };

  const updateVenueDetails = (
    venueId: string,
    updates: { backline?: string[]; acousticCharacteristics?: string; hospitality?: string }
  ) => {
    const cleaned: { backline?: string[]; acousticCharacteristics?: string; hospitality?: string } = {};
    if (updates.backline !== undefined) {
      cleaned.backline = updates.backline.map((item) => String(item || '').trim()).filter(Boolean);
    }
    if (updates.acousticCharacteristics !== undefined) {
      cleaned.acousticCharacteristics = String(updates.acousticCharacteristics || '').trim();
    }
    if (updates.hospitality !== undefined) {
      cleaned.hospitality = String(updates.hospitality || '').trim();
    }
    const existingVenue = venuesRef.current.find((v) => v.id === venueId);
    setVenues((prev) =>
      prev.map((v) => (v.id === venueId ? { ...v, ...cleaned } : v))
    );
    if (firebaseUser && existingVenue) {
      syncVenueDetailsUpdate(venueId, cleaned, existingVenue, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }
  };

  const saveMusicianTrustProfile = (profile: MusicianTrustProfile) => {
    const existingTrust = musicianTrustProfiles[profile.musicianId];
    const resolvedPhoto = profile.photoUrl
      ? resolveEventPhotoUrl(profile.photoUrl, DEFAULT_MUSICIAN_PHOTO)
      : existingTrust?.photoUrl
      ? resolveEventPhotoUrl(existingTrust.photoUrl, DEFAULT_MUSICIAN_PHOTO)
      : undefined;
    const normalized: MusicianTrustProfile = applyMusicianProfileImmutableLocks(
      {
        ...profile,
        ...(resolvedPhoto ? { photoUrl: resolvedPhoto } : {}),
        updatedAt: new Date().toISOString(),
      },
      existingTrust
    );
    setMusicianTrustProfiles((prev) => ({
      ...prev,
      [normalized.musicianId]: normalized,
    }));
    if (resolvedPhoto) {
      setMusicians((prev) =>
        prev.map((m) =>
          m.id === normalized.musicianId
            ? {
                ...m,
                avatarUrl: resolvedPhoto,
                photos: [
                  resolvedPhoto,
                  ...(m.photos || []).filter(
                    (p) => p && p !== resolvedPhoto && p !== m.avatarUrl
                  ),
                ],
              }
            : m
        )
      );
    }
    if (firebaseUser) {
      syncMusicianTrustProfile(normalized, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-trust'),
        title: '✅ Alta de Músico Guardada',
        message: 'Se actualizó tu foto, datos de perfil y cuenta de cobro.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: normalized.musicianId,
      },
      ...prev,
    ]);
  };

  const submitPostShowConfirmation = (
    eventId: string,
    params: { outcome: PostShowOutcome; description: string }
  ): { ok: boolean; message?: string } => {
    if (role !== 'bar') {
      return { ok: false, message: 'Solo el anfitrión puede confirmar la realización del show.' };
    }
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target) {
      return { ok: false, message: 'No se encontró el evento.' };
    }
    if (currentVenue && target.venueId !== currentVenue.id) {
      return { ok: false, message: 'Este show pertenece a otro local.' };
    }
    const cleanDescription = params.description.trim();
    if (cleanDescription.length < 5) {
      return {
        ok: false,
        message: 'Ingresá una descripción obligatoria (mín. 5 caracteres) sobre cómo finalizó el show.',
      };
    }

    const nowIso = new Date().toISOString();
    const confirmation: PostShowConfirmation = {
      confirmed: true,
      outcome: params.outcome,
      description: cleanDescription,
      confirmedAt: nowIso,
      confirmedByUserId: currentVenue?.ownerBarId || activeBarAccountId || target.venueId,
      notifiedMusiciansAt: nowIso,
      notifiedAdminsAt: nowIso,
    };

    const lastActionActor = currentVenue?.name || target.venueName;
    const lastActionSummary =
      params.outcome === 'completed_ok'
        ? 'Show confirmado como finalizado OK (+1 h)'
        : 'Show confirmado con observaciones (+1 h)';

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId
        ? {
            ...ev,
            postShowConfirmation: confirmation,
            lastActionAt: nowIso,
            lastActionActor,
            lastActionSummary,
          }
        : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          postShowConfirmation: confirmation,
          lastActionAt: nowIso,
          lastActionActor,
          lastActionSummary,
        },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    const participantSlots = target.slots.filter((s) => Boolean(s.assignedMusicianId));
    const musicianRecipients = Array.from(
      new Map(
        participantSlots.map((s) => [
          s.assignedMusicianId!,
          {
            musicianId: s.assignedMusicianId!,
            email: resolveMusicianEmail(s.assignedMusicianId!),
            name: s.assignedMusicianName || 'Músico participante',
          },
        ])
      ).values()
    );

    const musicianNotifs: NotificationItem[] = musicianRecipients.map((m) => ({
      id: makeUniqueId('notif-postshow-mus'),
      title:
        params.outcome === 'completed_ok'
          ? '✅ El anfitrión confirmó la realización del show'
          : '⚠️ El anfitrión registró observaciones post-show',
      message: `${target.venueName} confirmó "${target.title}": "${cleanDescription}". Se habilitó el cálculo de liquidación.`,
      timestamp: 'Recién',
      read: false,
      type: 'confirmed',
      targetRole: 'musico',
      targetEntityId: m.musicianId,
      targetEmail: m.email,
    }));

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-postshow-bar'),
        title: '✅ Confirmación Post-Show Registrada',
        message: `Confirmaste "${target.title}". Se desbloqueó el Borderaux y se notificó a músicos, Ariel y Matías.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'bar',
        targetEntityId: target.venueId,
      },
      ...musicianNotifs,
      ...prev,
    ]);

    const extBorderaux = computeExtendedBorderaux(target, publicEventReservationsRef.current);
    const cachetInfo = getEventAgreedCachetTotal(target);
    const cyoSettlement = computeCuentaYOrdenSettlement({
      grossCollectedARS: extBorderaux.grossRevenueARS,
      refundsARS: target.refundsARS || 0,
      musicianFeeFixedARS:
        target.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas'
          ? 0
          : target.agreedEconomicTerms?.fixedCachetARS ?? cachetInfo.totalFixedARS,
      musicianSharePercent:
        target.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas' ||
        target.agreedEconomicTerms?.remunerationMode === 'mixto'
          ? target.agreedEconomicTerms.percentageConfig?.percentage || 0
          : 0,
      commissionPercent: target.platformFeePercent,
      postShowConfirmation: confirmation,
    });

    sendPostShowConfirmationEmails({
      venueId: target.venueId,
      venueName: target.venueName,
      barCuit: venueFiscalProfiles[target.venueId]?.cuit,
      eventTitle: target.title,
      eventDate: target.date,
      outcome: params.outcome,
      description: cleanDescription,
      grossCollectedARS: cyoSettlement.grossCollectedARS,
      refundsARS: cyoSettlement.refundsARS,
      commissionARS: cyoSettlement.commissionARS,
      musicianPayoutARS: cyoSettlement.musicianPayoutARS,
      barPayoutARS: cyoSettlement.barPayoutARS,
      musicians: musicianRecipients.map((m) => ({
        id: m.musicianId,
        name: m.name,
        email: m.email,
      })),
    });

    return { ok: true };
  };

  const registerBarManualInvoice = (
    eventId: string,
    invoiceInput: Omit<BarManualInvoice, 'id' | 'createdAt' | 'createdByUserId'>
  ): { ok: boolean; message?: string; invoice?: BarManualInvoice } => {
    if (role !== 'bar') {
      return { ok: false, message: 'Solo el anfitrión puede registrar su factura.' };
    }
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target) {
      return { ok: false, message: 'Evento no encontrado.' };
    }
    const check = validateBarManualInvoice(invoiceInput);
    if (!check.ok) {
      return { ok: false, message: check.errors[0] };
    }
    const nowIso = new Date().toISOString();
    const createdInvoice: BarManualInvoice = {
      id: makeUniqueId('inv'),
      invoiceType: invoiceInput.invoiceType,
      puntoVenta: String(invoiceInput.puntoVenta).padStart(4, '0'),
      invoiceNumber: String(invoiceInput.invoiceNumber).padStart(8, '0'),
      issuedDate: invoiceInput.issuedDate,
      amountARS: Math.round(Number(invoiceInput.amountARS)),
      ...(invoiceInput.notes?.trim() ? { notes: invoiceInput.notes.trim() } : {}),
      createdAt: nowIso,
      createdByUserId: currentVenue?.id || target.venueId,
    };
    const nextInvoices = [createdInvoice, ...(target.barInvoices || [])];
    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId ? { ...ev, barInvoices: nextInvoices } : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        { barInvoices: nextInvoices },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    return { ok: true, invoice: createdInvoice };
  };

  const liquidateMusicianCachet = (proposalId: string) => {
    const target = eventProposalsRef.current.find((ev) => ev.id === proposalId);
    if (target) {
      const hasPostShowConf =
        target.postShowConfirmation?.confirmed === true &&
        String(target.postShowConfirmation.description || '').trim().length > 0;
      if (!hasPostShowConf) {
        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-liq-postshow-lock'),
            title: '🔒 Liquidación bloqueada (+1 h post-show)',
            message:
              'Confirmá primero en el popup post-show si el evento finalizó correctamente y agregá una descripción obligatoria.',
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'bar',
            targetEntityId: target.venueId || currentVenue?.id,
          },
          ...prev,
        ]);
        return;
      }

      const borderaux = computeExtendedBorderaux(target, publicEventReservationsRef.current);
      if (!borderaux.canLiquidate) {
        setNotifications((prev) => [
          {
            id: makeUniqueId('notif-liq-blocked'),
            title: '⚠️ Liquidación bloqueada',
            message: borderaux.liquidationBlockReason || 'El evento no cumple las condiciones económicas para liquidarse.',
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'bar',
            targetEntityId: target.venueId || currentVenue?.id,
          },
          ...prev,
        ]);
        return;
      }
    }
    const cachetPaidAt = new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
    const nowIso = new Date().toISOString();
    const actorName = currentVenue?.name || target?.venueName || 'Anfitrión';
    const lastActionSummary = 'Cachet liquidado a los músicos';
    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === proposalId
        ? {
            ...ev,
            cachetPaid: true,
            cachetPaidAt,
            lastActionAt: nowIso,
            lastActionActor: actorName,
            lastActionSummary,
          }
        : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);
    if (firebaseUser && target) {
      syncEventProposalBarUpdate(
        proposalId,
        {
          cachetPaid: true,
          cachetPaidAt,
          lastActionAt: nowIso,
          lastActionActor: actorName,
          lastActionSummary,
        },
        target,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '💰 Cachet Liquidado',
        message: 'Se registró el pago del cachet acordado a los músicos del show.',
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'bar',
        targetEntityId: target?.venueId || currentVenue?.id,
      },
      ...prev,
    ]);
  };

  const updateMusicianMusicLinks = (
    musicianId: string,
    links: MusicianMusicLinks,
    inputList?: MusicianInputChannel[]
  ) => {
    setMusicians((prev) =>
      prev.map((m) =>
        m.id === musicianId
          ? {
              ...m,
              musicLinks: { ...m.musicLinks, ...links },
              defaultInputList: inputList || m.defaultInputList,
            }
          : m
      )
    );
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '🎸 Perfil Musical Actualizado',
        message: 'Se actualizaron tus enlaces musicales (Spotify/YouTube) y tu lista de canales (Input List).',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: musicianId,
      },
      ...prev,
    ]);
  };

  const submitSlotBid = (data: {
    eventId: string;
    slotId: string;
    proposedCachetARS: number;
    cachetType?: CachetMode;
    musiciansCount: number;
    equipmentProvided: string;
    equipmentNeeded: string;
    musicLinks?: MusicianMusicLinks;
    inputList?: MusicianInputChannel[];
    initialNote?: string;
    cancelDaysBefore?: number;
  }): { ok: boolean; message?: string } => {
    const mus = currentMusician;
    const targetEvent = eventProposalsRef.current.find((e) => e.id === data.eventId);
    const targetSlot = targetEvent?.slots.find((s) => s.id === data.slotId);
    const effectiveCachetType: CachetMode =
      data.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
    const effectiveCachetARS = effectiveCachetType === 'a_la_gorra' ? 0 : data.proposedCachetARS;
    const normalizedCancelDays =
      typeof data.cancelDaysBefore === 'number' &&
      Number.isFinite(data.cancelDaysBefore) &&
      data.cancelDaysBefore >= 0
        ? Math.min(365, Math.floor(data.cancelDaysBefore))
        : undefined;

    const newBid: MusicianSlotBid = {
      id: makeUniqueId('bid'),
      eventId: data.eventId,
      slotId: data.slotId,
      musicianId: mus.id,
      musicianName: mus.stageName,
      musicianAvatar: mus.avatarUrl,
      proposedCachetARS: effectiveCachetARS,
      cachetType: effectiveCachetType,
      musiciansCount: data.musiciansCount,
      equipmentProvided: data.equipmentProvided,
      equipmentNeeded: data.equipmentNeeded,
      musicLinks: data.musicLinks || mus.musicLinks,
      inputList: data.inputList || mus.defaultInputList,
      ...(normalizedCancelDays !== undefined ? { cancelDaysBefore: normalizedCancelDays } : {}),
      status: 'pendiente_bar',
      history: [
        {
          id: makeUniqueId('h'),
          actor: 'musico',
          actorName: mus.stageName,
          cachetARS: effectiveCachetARS,
          cachetType: effectiveCachetType,
          note:
            data.initialNote ||
            (effectiveCachetType === 'a_la_gorra'
              ? 'Postulación enviada con propuesta de caché a la gorra y equipamiento.'
              : 'Postulación enviada con propuesta de caché y equipamiento.'),
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    };

    const transition = applyBidSubmissionTransition({
      eventProposals: eventProposalsRef.current,
      slotBids: slotBidsRef.current,
      bid: newBid,
    });
    if (!transition.ok) {
      return { ok: false, message: transition.message };
    }

    slotBidsRef.current = transition.slotBids;
    setSlotBids(transition.slotBids);
    eventProposalsRef.current = transition.eventProposals;
    setEventProposals(transition.eventProposals);

    if (firebaseUser) {
      syncSlotBidCreate(transition.newBid, targetEvent, firebaseUser.uid)
        .then(() => {
          return syncEventProposalSlotsAndStatus(transition.updatedEvent, firebaseUser.uid);
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    const barEmail = resolveVenueEmail(targetEvent?.venueId, venuesRef.current);
    const musEmail = resolveMusicianEmail(mus.id);
    const cachetSummary = formatEventOrBidRemuneration({
      economicTerms: targetSlot?.agreedEconomicTerms || targetEvent?.agreedEconomicTerms,
      amountARS: effectiveCachetARS,
      cachetType: effectiveCachetType,
    });

    sendProposalReceivedEmailToBar({
      barEmail,
      venueName: targetEvent?.venueName || 'Anfitrión DeGira',
      musicianName: mus.stageName,
      eventTitle: targetEvent?.title || 'Show en Vivo',
      slotTime: targetSlot ? `${targetSlot.startTime} - ${targetSlot.endTime}` : '21:00',
      cachetARS: effectiveCachetARS,
      cachetType: effectiveCachetType,
      targetEntityId: targetEvent?.venueId,
      senderEntityId: mus.id,
      fromEmail: musEmail,
    });

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-mus'),
        title: '🎵 Propuesta enviada al anfitrión',
        message: `Tu propuesta para "${targetEvent?.title || 'el evento'}" fue enviada a ${targetEvent?.venueName || 'el anfitrión'}.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'musico',
        targetEntityId: mus.id,
      },
      {
        id: makeUniqueId('notif-bar'),
        title: '🎸 Nueva Postulación de Músico',
        message: `${mus.stageName} envió una propuesta (${cachetSummary}) para "${targetEvent?.title || 'tu fecha'}".`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'bar',
        targetEntityId: targetEvent?.venueId,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const sendMusicianProposalReminder = (bidId: string): { success: boolean; message: string } => {
    const bid = slotBidsRef.current.find((b) => b.id === bidId);
    if (!bid) return { success: false, message: 'Propuesta no encontrada.' };

    const event = eventProposalsRef.current.find((e) => e.id === bid.eventId);
    const updatedCount = (bid.reminderCount || 0) + 1;
    const updatedBid: MusicianSlotBid = {
      ...bid,
      reminderSentAt: new Date().toISOString(),
      reminderCount: updatedCount,
    };

    const nextBids = slotBidsRef.current.map((b) => (b.id === bidId ? updatedBid : b));
    slotBidsRef.current = nextBids;
    setSlotBids(nextBids);

    if (firebaseUser) {
      syncSlotBidMusicianUpdate(updatedBid, event, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-mus'),
        title: '🔔 Recordatorio enviado al Anfitrión',
        message: `Le enviaste un recordatorio a ${event?.venueName || 'el anfitrión'} para que revise tu propuesta para "${event?.title || 'el evento'}".`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: bid.musicianId,
      },
      {
        id: makeUniqueId('notif-bar'),
        title: '🔔 Recordatorio de Propuesta Recibida',
        message: `${bid.musicianName} te envió un recordatorio sobre su propuesta pendiente para "${event?.title || 'tu fecha'}".`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'bar',
        targetEntityId: event?.venueId,
      },
      ...prev,
    ]);

    sendPushNotification({
      title: '🔔 Recordatorio de propuesta musical',
      body: `${bid.musicianName} te recuerda responder a su propuesta para "${event?.title || 'tu fecha'}".`,
      targetRole: 'bar',
    });

    return { success: true, message: `Recordatorio enviado a ${event?.venueName || 'el anfitrión'} con éxito.` };
  };

  const retractMusicianSlotBid = (bidId: string): { success: boolean; message: string } => {
    const transition = applyBidRetractionTransition({
      eventProposals: eventProposalsRef.current,
      slotBids: slotBidsRef.current,
      bidId,
      actorMusicianId: currentMusician?.id,
    });

    if (!transition.ok) {
      return { success: false, message: transition.message };
    }

    slotBidsRef.current = transition.slotBids;
    setSlotBids(transition.slotBids);
    eventProposalsRef.current = transition.eventProposals;
    setEventProposals(transition.eventProposals);

    if (firebaseUser) {
      syncSlotBidMusicianUpdate(transition.updatedBid, transition.event, firebaseUser.uid)
        .then(() => syncEventProposalSlotsAndStatus(transition.updatedEvent, firebaseUser.uid))
        .catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-retract'),
        title: '↩️ Propuesta Retractada',
        message: `Te retractaste con éxito de la fecha en ${transition.event.venueName} (${transition.event.date}). El horario quedó disponible nuevamente.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: transition.updatedBid.musicianId,
      },
      {
        id: makeUniqueId('notif-bar-retract'),
        title: '↩️ Un músico se retractó del horario',
        message: `${transition.updatedBid.musicianName} se retractó de su horario para "${transition.event.title}" dentro del plazo de cancelación. El slot quedó libre para recibir nuevas propuestas.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'bar',
        targetEntityId: transition.event.venueId,
      },
      ...prev,
    ]);

    sendPushNotification({
      title: '↩️ Músico se retractó de la fecha',
      body: `${transition.updatedBid.musicianName} se retractó del show "${transition.event.title}". El horario quedó libre.`,
      targetRole: 'bar',
    });

    return { success: true, message: 'Te has retractado de la propuesta exitosamente. El horario ha quedado disponible.' };
  };

  const respondToSlotBid = (
    bidId: string,
    action: 'accept' | 'reject' | 'counter',
    counterCachet?: number,
    note?: string,
    options?: { cachetType?: CachetMode; musiciansCount?: number }
  ): { ok: boolean; message?: string } => {
    const actorEntityId = role === 'bar' ? currentVenue?.id : role === 'musico' ? currentMusician?.id : undefined;

    const transition = applyBidResponseTransition({
      eventProposals: eventProposalsRef.current,
      slotBids: slotBidsRef.current,
      bidId,
      actorRole: role,
      actorEntityId,
      action,
      counterCachet,
      counterCachetType: options?.cachetType,
      counterMusiciansCount: options?.musiciansCount,
      note,
    });

    if (!transition.ok) {
      return { ok: false, message: transition.message };
    }

    const { updatedBid, updatedEvent, event, autoRejectedBids } = transition;
    const newProposedCachet = updatedBid.proposedCachetARS;
    const newCachetLabel = formatEventOrBidRemuneration({
      economicTerms: event.agreedEconomicTerms,
      amountARS: newProposedCachet,
      cachetType: updatedBid.cachetType,
    });

    slotBidsRef.current = transition.slotBids;
    setSlotBids(transition.slotBids);

    if (updatedEvent) {
      eventProposalsRef.current = transition.eventProposals;
      setEventProposals(transition.eventProposals);
    }

    const targetPushUrl = role === 'bar' ? '/#acuerdos' : '/#convocatorias';
    if (action === 'accept') {
      sendPushNotification({
        title: '🎸 ¡Propuesta de Fecha Aceptada!',
        body: `${role === 'bar' ? event.venueName : updatedBid.musicianName} aceptó el acuerdo para el show "${event.title}".`,
        targetRole: role === 'bar' ? 'musico' : 'bar',
        url: targetPushUrl,
      });
    } else if (action === 'reject') {
      sendPushNotification({
        title: 'Fecha no concertada',
        body: `Propuesta rechazada para "${event.title}". El horario volvió a quedar disponible.`,
        targetRole: role === 'bar' ? 'musico' : 'bar',
        url: targetPushUrl,
      });
    } else if (action === 'counter') {
      sendPushNotification({
        title: '💬 Nueva Contraoferta de Caché',
        body: `${role === 'bar' ? event.venueName : updatedBid.musicianName} propuso ${newCachetLabel}.`,
        targetRole: role === 'bar' ? 'musico' : 'bar',
        url: targetPushUrl,
      });
    }

    if (firebaseUser) {
      const syncPromise =
        role === 'bar'
          ? Promise.all([
              syncSlotBidBarResponse(updatedBid, event, firebaseUser.uid),
              ...autoRejectedBids.map((rejBid) =>
                syncSlotBidBarResponse(rejBid, event, firebaseUser.uid)
              ),
            ])
          : Promise.all([
              syncSlotBidMusicianUpdate(updatedBid, event, firebaseUser.uid),
              ...autoRejectedBids.map((rejBid) =>
                syncSlotBidBarResponse(rejBid, event, firebaseUser.uid)
              ),
            ]);

      syncPromise
        .then(() => {
          if (updatedEvent) {
            return role === 'bar'
              ? syncEventProposalBarUpdate(
                  updatedEvent.id,
                  {
                    slots: updatedEvent.slots,
                    status: updatedEvent.status,
                    lastActionAt: updatedEvent.lastActionAt,
                    lastActionActor: updatedEvent.lastActionActor,
                    lastActionSummary: updatedEvent.lastActionSummary,
                  },
                  updatedEvent,
                  firebaseUser.uid
                )
              : syncEventProposalSlotsAndStatus(updatedEvent, firebaseUser.uid);
          }
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    const musEmail = resolveMusicianEmail(updatedBid.musicianId);
    const barEmail = resolveVenueEmail(event.venueId, venuesRef.current);
    sendNegotiationUpdateEmailToMusician({
      musicianEmail: musEmail,
      musicianName: updatedBid.musicianName,
      venueName: event.venueName,
      eventTitle: event.title,
      action,
      newCachetARS: newProposedCachet,
      cachetType: updatedBid.cachetType,
      note,
      toEmail: role === 'bar' ? musEmail : barEmail,
      targetRole: role === 'bar' ? 'musico' : 'bar',
      targetEntityId: role === 'bar' ? updatedBid.musicianId : event.venueId,
      senderRole: role === 'bar' ? 'bar' : 'musico',
      senderEntityId: role === 'bar' ? event.venueId : updatedBid.musicianId,
      fromEmail: role === 'bar' ? barEmail : musEmail,
    });

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-neg-bar'),
        title:
          action === 'accept'
            ? '🎉 Acuerdo Confirmado'
            : action === 'counter'
            ? '💬 Contraoferta Registrada'
            : '🔓 Horario Liberado tras Rechazo',
        message:
          action === 'accept'
            ? `Se confirmó el acuerdo con ${updatedBid.musicianName} (${newCachetLabel}) para "${event.title}".`
            : action === 'counter'
            ? `${role === 'bar' ? 'Enviaste contraoferta' : `${updatedBid.musicianName} contrapropuso`} (${newCachetLabel}) para "${event.title}".`
            : `La propuesta de ${updatedBid.musicianName} para "${event.title}" fue rechazada y el horario volvió a quedar libre.`,
        timestamp: 'Recién',
        read: false,
        type: action === 'accept' ? 'confirmed' : 'application',
        targetRole: 'bar',
        targetEntityId: event.venueId,
      },
      {
        id: makeUniqueId('notif-neg-mus'),
        title:
          action === 'accept'
            ? '🎉 ¡Tu Fecha Quedó Confirmada!'
            : action === 'counter'
            ? '💬 Contraoferta en Negociación'
            : '🔓 Propuesta Cerrada • Horario Libre',
        message:
          action === 'accept'
            ? `Acuerdo confirmado con ${event.venueName} (${newCachetLabel}) para "${event.title}".`
            : action === 'counter'
            ? `${role === 'musico' ? 'Enviaste contraoferta' : `${event.venueName} contrapropuso`} (${newCachetLabel}) para "${event.title}".`
            : `La negociación en ${event.venueName} para "${event.title}" fue rechazada y el horario volvió a abrirse.`,
        timestamp: 'Recién',
        read: false,
        type: action === 'accept' ? 'confirmed' : 'application',
        targetRole: 'musico',
        targetEntityId: updatedBid.musicianId,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const approveAndPublishEvent = (proposalId: string) => {
    executePublishEventTransition(proposalId, { isApproval: true });
  };

  const cancelEventProposal = (eventId: string, reason?: string): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((e) => e.id === eventId);
    if (!target) {
      return { ok: false, message: 'Evento no encontrado.' };
    }

    const isMusicianDirect = Boolean(
      target.isDirectEvent && target.directCreatorRole === 'musico'
    );

    if (isMusicianDirect) {
      if (role !== 'musico' || !currentMusician || target.directCreatorId !== currentMusician.id) {
        return { ok: false, message: 'Solo el músico creador puede cancelar este evento directo.' };
      }
    } else {
      if (role !== 'bar') {
        return { ok: false, message: 'Solo el anfitrión puede cancelar este evento.' };
      }
      if (currentVenue && target.venueId !== currentVenue.id) {
        return { ok: false, message: 'No podés cancelar un evento de otro anfitrión.' };
      }
    }

    const transition = applyCancelEventTransition({
      eventProposals: eventProposalsRef.current,
      slotBids: slotBidsRef.current,
      eventId,
      actorVenueId: role === 'bar' ? currentVenue?.id : undefined,
      actorMusicianId: isMusicianDirect ? currentMusician?.id : undefined,
      actorLabel: isMusicianDirect
        ? currentMusician?.stageName || target.directLineupDescription || 'Banda / Músico'
        : currentVenue?.name || target.venueName,
      reason,
      reservations: publicEventReservationsRef.current,
    });
    if (!transition.ok) {
      return { ok: false, message: transition.message };
    }

    slotBidsRef.current = transition.slotBids;
    setSlotBids(transition.slotBids);
    eventProposalsRef.current = transition.eventProposals;
    setEventProposals(transition.eventProposals);

    const nowIso = new Date().toISOString();
    const cancelActorLabel = isMusicianDirect ? 'la banda/músico' : 'el anfitrión';
    const cancellationReason = reason?.trim()
      ? `Evento cancelado por ${cancelActorLabel}: ${reason.trim()}`
      : `Evento cancelado por ${cancelActorLabel}`;
    const affectedReservations = publicEventReservationsRef.current.filter(
      (r) => r.eventId === eventId && r.status !== 'cancelada' && r.status !== 'expirada'
    );
    let totalBarRefundsAddedARS = 0;
    const refundedReservationsMap = new Map<string, PublicEventReservation>();
    affectedReservations.forEach((r) => {
      const isPaidMp = r.status === 'confirmada' && r.paymentMethod === 'mercadopago' && r.totalARS > 0;
      const refundCalc = isPaidMp
        ? calculateAirbnbTicketRefund({
            policy: target.cancellationPolicy || DEFAULT_CANCELLATION_POLICY,
            ticketTotalARS: r.totalARS,
            eventStartIso: nowIso,
            cancelledAtIso: nowIso,
            cancelledBy: 'bar',
          })
        : null;
      const refundAmount = refundCalc ? refundCalc.refundAmountARS : 0;
      if (refundAmount > 0) {
        totalBarRefundsAddedARS += refundAmount;
        if (r.mpPaymentId) {
          requestMercadoPagoRefund({
            paymentId: r.mpPaymentId,
            reservationId: r.id,
            amountARS: refundAmount,
            reason: `Cancelación del evento por el anfitrión: ${cancellationReason}`,
          }).catch(() => {});
        }
      }
      refundedReservationsMap.set(r.id, {
        ...r,
        status: 'cancelada' as const,
        rejectionReason: cancellationReason,
        cancelledAt: nowIso,
        cancelledBy: 'bar',
        ...(refundAmount > 0 ? { refundStatus: 'full' as const, refundAmountARS: refundAmount } : {}),
      });
    });

    if (affectedReservations.length > 0) {
      const nextReservations = publicEventReservationsRef.current.map(
        (r) => refundedReservationsMap.get(r.id) || r
      );
      publicEventReservationsRef.current = nextReservations;
      setPublicEventReservations(nextReservations);
    }

    if (totalBarRefundsAddedARS > 0) {
      const nextRefundTotal = (target.refundsARS || 0) + totalBarRefundsAddedARS;
      const nextWithRefunds = eventProposalsRef.current.map((ev) =>
        ev.id === eventId ? { ...ev, refundsARS: nextRefundTotal } : ev
      );
      eventProposalsRef.current = nextWithRefunds;
      setEventProposals(nextWithRefunds);
    }

    if (firebaseUser) {
      Promise.all([
        ...transition.closedBids.map((closedBid) =>
          syncSlotBidBarResponse(closedBid, target, firebaseUser.uid)
        ),
        ...Array.from(refundedReservationsMap.values()).map((res) =>
          syncReservationBarUpdate(res, target, firebaseUser.uid)
        ),
      ])
        .then(() =>
          syncEventProposalBarUpdate(
            eventId,
            {
              status: 'cancelada',
              cancelledAt: transition.updatedEvent.cancelledAt,
              ...(totalBarRefundsAddedARS > 0
                ? { refundsARS: (target.refundsARS || 0) + totalBarRefundsAddedARS }
                : {}),
              lastActionAt: transition.updatedEvent.lastActionAt,
              lastActionActor: transition.updatedEvent.lastActionActor,
              lastActionSummary: transition.updatedEvent.lastActionSummary,
            },
            transition.updatedEvent,
            firebaseUser.uid
          )
        )
        .catch(() => setCloudSyncStatus('error'));
    }

    const affectedMusicianIds = isMusicianDirect
      ? []
      : Array.from(
          new Set([
            ...target.slots.map((s) => s.assignedMusicianId).filter((id): id is string => Boolean(id)),
            ...transition.closedBids.map((b) => b.musicianId),
          ])
        );
    const venueEmail = resolveVenueEmail(target.venueId, venuesRef.current);

    affectedMusicianIds.forEach((mId) => {
      const musician = musicians.find((m) => m.id === mId);
      sendEventCancelledEmail({
        toEmail: resolveMusicianEmail(mId),
        recipientName: musician?.stageName || 'Músico',
        targetRole: 'musico',
        eventTitle: target.title,
        venueName: target.venueName,
        eventDate: target.date,
        reason,
        targetEntityId: mId,
        senderEntityId: target.venueId,
        fromEmail: venueEmail,
      });
    });

    affectedReservations.forEach((r) => {
      sendEventCancelledEmail({
        toEmail: r.userEmail,
        recipientName: r.userName,
        targetRole: 'espectador',
        eventTitle: target.title,
        venueName: target.venueName,
        eventDate: target.date,
        reason,
        hadPaidTicket: r.totalARS > 0,
        targetEntityId: r.userId,
        senderEntityId: target.venueId,
        fromEmail: venueEmail,
      });
    });

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-cancel-owner'),
        title: '🚫 Evento Cancelado',
        message: `Cancelaste "${target.title}". Pasó a modo lectura y se notificó al público con reserva.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: isMusicianDirect ? 'musico' : 'bar',
        targetEntityId: isMusicianDirect ? target.directCreatorId : target.venueId,
      },
      ...affectedMusicianIds.map((mId) => ({
        id: makeUniqueId('notif-cancel-mus'),
        title: '🚫 Evento Cancelado por el Anfitrión',
        message: `${target.venueName} canceló "${target.title}" (${target.date}). Tu horario quedó liberado.${reason?.trim() ? ` Motivo: ${reason.trim()}` : ''}`,
        timestamp: 'Recién',
        read: false,
        type: 'system' as const,
        targetRole: 'musico' as const,
        targetEntityId: mId,
      })),
      ...affectedReservations.map((r) => ({
        id: makeUniqueId('notif-cancel-esp'),
        title: isMusicianDirect ? '🚫 Show Cancelado' : '🚫 Show Cancelado por el Anfitrión',
        message: `${target.venueName} canceló "${target.title}" (${target.date}). Tu reserva (${r.eventCode}) fue cancelada.${reason?.trim() ? ` Motivo: ${reason.trim()}` : ''}`,
        timestamp: 'Recién',
        read: false,
        type: 'system' as const,
        targetRole: 'espectador' as const,
        targetEntityId: r.userId,
        targetEmail: r.userEmail,
      })),
      ...prev,
    ]);

    return { ok: true };
  };

  const reopenEventProposal = (eventId: string): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((e) => e.id === eventId);
    if (!target) {
      return { ok: false, message: 'Evento no encontrado.' };
    }
    const isMusicianDirect = Boolean(
      target.isDirectEvent && target.directCreatorRole === 'musico'
    );
    if (isMusicianDirect) {
      if (role !== 'musico' || !currentMusician || target.directCreatorId !== currentMusician.id) {
        return { ok: false, message: 'Solo el músico creador puede reabrir este evento directo.' };
      }
    } else {
      if (role !== 'bar') {
        return { ok: false, message: 'Solo el anfitrión puede volver este evento a propuesta.' };
      }
      if (currentVenue && target.venueId !== currentVenue.id) {
        return { ok: false, message: 'No podés reabrir un evento de otro anfitrión.' };
      }
    }

    if (!isMusicianDirect) {
      const reopenConflicts = findVenueDateConflicts({
        venueId: target.venueId,
        date: target.date,
        startTime: target.startTime,
        endTime: target.endTime,
        eventProposals: eventProposalsRef.current,
        excludeEventId: target.id,
      });
      if (reopenConflicts.length > 0) {
        return {
          ok: false,
          message: `${formatVenueDateConflictMessage(reopenConflicts[0])} Usá "Editar y reabrir" para cambiar la fecha u horario.`,
        };
      }
    } else {
      const musReopenConflicts = findMusicianDirectDateConflicts({
        musicianId: target.directCreatorId || currentMusician?.id || '',
        date: target.date,
        startTime: target.startTime,
        endTime: target.endTime,
        eventProposals: eventProposalsRef.current,
        excludeEventId: target.id,
      });
      if (musReopenConflicts.length > 0) {
        return {
          ok: false,
          message: `${formatMusicianDateConflictMessage(musReopenConflicts[0])} Usá "Editar y reabrir" para cambiar la fecha u horario.`,
        };
      }
    }

    const transition = applyReopenEventTransition({
      eventProposals: eventProposalsRef.current,
      eventId,
      actorVenueId: role === 'bar' ? currentVenue?.id : undefined,
      actorMusicianId: isMusicianDirect ? currentMusician?.id : undefined,
      actorLabel: isMusicianDirect
        ? currentMusician?.stageName || target.directLineupDescription || 'Banda / Músico'
        : currentVenue?.name || target.venueName,
    });
    if (!transition.ok) {
      return { ok: false, message: transition.message };
    }

    eventProposalsRef.current = transition.eventProposals;
    setEventProposals(transition.eventProposals);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          status: 'propuesta',
          slots: transition.updatedEvent.slots,
          clearCancelledAt: true,
          lastActionAt: transition.updatedEvent.lastActionAt,
          lastActionActor: transition.updatedEvent.lastActionActor,
          lastActionSummary: transition.updatedEvent.lastActionSummary,
        },
        transition.updatedEvent,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-reopen-owner'),
        title: '↩️ Evento devuelto a Propuesta',
        message: `"${target.title}" volvió a estado Propuesta. Ya podés editar sus datos o volver a publicarlo en Cartelera.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: isMusicianDirect ? 'musico' : 'bar',
        targetEntityId: isMusicianDirect ? target.directCreatorId : target.venueId,
      },
      ...prev,
    ]);

    return {
      ok: true,
      message: `"${target.title}" volvió a Propuesta. Ya podés editarlo o publicarlo nuevamente.`,
    };
  };

  const editEventProposalDetails = (
    eventId: string,
    updates: Partial<EventProposal> & { reopenToProposal?: boolean; clearCancelDaysBefore?: boolean }
  ): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((e) => e.id === eventId);
    if (!target) {
      return { ok: false, message: 'Evento no encontrado.' };
    }
    const isMusicianDirectEdit = Boolean(
      target.isDirectEvent && target.directCreatorRole === 'musico'
    );
    if (isMusicianDirectEdit && role === 'musico') {
      if (!currentMusician || target.directCreatorId !== currentMusician.id) {
        return { ok: false, message: 'No podés editar un evento directo de otro músico.' };
      }
    } else {
      if (role !== 'bar') {
        return { ok: false, message: 'Solo el anfitrión puede editar los datos de este evento.' };
      }
      if (currentVenue && target.venueId !== currentVenue.id) {
        return { ok: false, message: 'No podés editar un evento de otro anfitrión.' };
      }
    }
    if (isEventArchived(target)) {
      return { ok: false, message: 'Los eventos finalizados y archivados no se pueden editar.' };
    }

    const { reopenToProposal, clearCancelDaysBefore, ...rawFields } = updates;
    const nextDate = rawFields.date ?? target.date;
    const nextStartTime = rawFields.startTime ?? target.startTime;
    const nextEndTime = rawFields.endTime ?? target.endTime;
    if (isMusicianDirectEdit && role === 'musico') {
      const musCheck = canMusicianUseEntryMode(
        rawFields.publicEntryMode ?? target.publicEntryMode ?? 'a_la_gorra',
        Number(rawFields.ticketPriceARS ?? target.ticketPriceARS ?? 0)
      );
      if (!musCheck.ok) {
        return {
          ok: false,
          message: musCheck.reason || 'Los músicos solo pueden publicar fechas gratuitas o a la gorra ($ 0).',
        };
      }
      const musEditConflicts = findMusicianDirectDateConflicts({
        musicianId: target.directCreatorId || currentMusician?.id || '',
        date: nextDate,
        startTime: nextStartTime,
        endTime: nextEndTime,
        eventProposals: eventProposalsRef.current,
        excludeEventId: target.id,
      });
      if (musEditConflicts.length > 0) {
        return { ok: false, message: formatMusicianDateConflictMessage(musEditConflicts[0]) };
      }
    } else {
      const editConflicts = findVenueDateConflicts({
        venueId: target.venueId,
        date: nextDate,
        startTime: nextStartTime,
        endTime: nextEndTime,
        eventProposals: eventProposalsRef.current,
        excludeEventId: target.id,
      });
      if (editConflicts.length > 0) {
        return { ok: false, message: formatVenueDateConflictMessage(editConflicts[0]) };
      }
    }

    const shouldReopen = Boolean(reopenToProposal || target.status === 'cancelada');
    const occupiedSeats = publicEventReservationsRef.current
      .filter((r) => r.eventId === eventId && r.status !== 'cancelada' && r.status !== 'expirada')
      .reduce((sum, r) => sum + (Number(r.partySize) || 0), 0);
    const nextTotalCapacity =
      rawFields.totalCapacity !== undefined
        ? Math.max(1, Math.min(10000, Number(rawFields.totalCapacity) || target.totalCapacity))
        : target.totalCapacity;
    if (nextTotalCapacity < occupiedSeats) {
      return {
        ok: false,
        message: `La capacidad no puede ser menor a las ${occupiedSeats} entradas ya reservadas.`,
      };
    }
    const nextRemainingCapacity = Math.max(0, nextTotalCapacity - occupiedSeats);

    const nextSlots = rawFields.slots
      ? rawFields.slots
      : shouldReopen && target.status === 'cancelada'
      ? target.slots.map((s) => ({
          ...s,
          status: 'libre' as const,
          assignedMusicianId: undefined,
          assignedMusicianName: undefined,
          agreedCachetARS: undefined,
          agreedCachetType: undefined,
        }))
      : target.slots;

    const nowIso = new Date().toISOString();
    const actorName =
      isMusicianDirectEdit && role === 'musico'
        ? currentMusician?.stageName || target.directLineupDescription || 'Banda / Músico'
        : currentVenue?.name || target.venueName;
    const summary =
      target.status === 'cancelada' && shouldReopen
        ? 'Evento reabierto como propuesta y editado'
        : shouldReopen && target.status !== 'propuesta'
        ? 'Evento editado y devuelto a propuesta'
        : 'Datos del evento actualizados';

    const nextStatus: EventProposal['status'] = shouldReopen ? 'propuesta' : target.status;

    const updatedEvent: EventProposal = {
      ...target,
      ...rawFields,
      status: nextStatus,
      totalCapacity: nextTotalCapacity,
      remainingCapacity: nextRemainingCapacity,
      slots: nextSlots,
      ...(clearCancelDaysBefore ? { cancelDaysBefore: undefined } : {}),
      ...(shouldReopen && target.status === 'cancelada' ? { cancelledAt: undefined } : {}),
      lastActionAt: nowIso,
      lastActionActor: actorName,
      lastActionSummary: summary,
    };

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId ? updatedEvent : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          ...(rawFields.title !== undefined ? { title: updatedEvent.title } : {}),
          ...(rawFields.venueName !== undefined ? { venueName: updatedEvent.venueName } : {}),
          ...(rawFields.venueAddress !== undefined ? { venueAddress: updatedEvent.venueAddress } : {}),
          ...(rawFields.venueNeighborhood !== undefined ? { venueNeighborhood: updatedEvent.venueNeighborhood } : {}),
          ...(rawFields.date !== undefined ? { date: updatedEvent.date } : {}),
          ...(rawFields.startTime !== undefined ? { startTime: updatedEvent.startTime } : {}),
          ...(rawFields.endTime !== undefined ? { endTime: updatedEvent.endTime } : {}),
          totalCapacity: updatedEvent.totalCapacity,
          remainingCapacity: updatedEvent.remainingCapacity,
          ...(rawFields.baseCachetARS !== undefined ? { baseCachetARS: updatedEvent.baseCachetARS } : {}),
          ...(rawFields.cachetType !== undefined ? { cachetType: updatedEvent.cachetType } : {}),
          ...(rawFields.publicEntryMode !== undefined ? { publicEntryMode: updatedEvent.publicEntryMode } : {}),
          ...(rawFields.agreedEconomicTerms !== undefined ? { agreedEconomicTerms: updatedEvent.agreedEconomicTerms } : {}),
          ...(rawFields.isDirectEvent !== undefined ? { isDirectEvent: updatedEvent.isDirectEvent } : {}),
          ...(rawFields.directEventType !== undefined ? { directEventType: updatedEvent.directEventType } : {}),
          ...(rawFields.directLineupDescription !== undefined ? { directLineupDescription: updatedEvent.directLineupDescription } : {}),
          ...(rawFields.directPaymentSummary !== undefined ? { directPaymentSummary: updatedEvent.directPaymentSummary } : {}),
          ...(rawFields.demoLinks !== undefined ? { demoLinks: updatedEvent.demoLinks } : {}),
          ...(rawFields.venuePhoto !== undefined ? { venuePhoto: updatedEvent.venuePhoto } : {}),
          ...(rawFields.ticketPriceARS !== undefined ? { ticketPriceARS: updatedEvent.ticketPriceARS } : {}),
          ...(clearCancelDaysBefore
            ? { clearCancelDaysBefore: true }
            : rawFields.cancelDaysBefore !== undefined
            ? { cancelDaysBefore: updatedEvent.cancelDaysBefore }
            : {}),
          ...(rawFields.cancellationPolicy !== undefined ? { cancellationPolicy: updatedEvent.cancellationPolicy } : {}),
          ...(rawFields.platformFeePercent !== undefined ? { platformFeePercent: updatedEvent.platformFeePercent } : {}),
          ...(rawFields.mpEscrowCustody !== undefined ? { mpEscrowCustody: updatedEvent.mpEscrowCustody } : {}),
          ...(rawFields.targetGenres !== undefined ? { targetGenres: updatedEvent.targetGenres } : {}),
          ...(rawFields.rider !== undefined ? { rider: updatedEvent.rider } : {}),
          slots: updatedEvent.slots,
          status: updatedEvent.status,
          ...(shouldReopen && target.status === 'cancelada' ? { clearCancelledAt: true } : {}),
          lastActionAt: nowIso,
          lastActionActor: actorName,
          lastActionSummary: summary,
        },
        updatedEvent,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-edit-event'),
        title: shouldReopen && target.status === 'cancelada'
          ? '✅ Evento reabierto y actualizado'
          : '✏️ Evento actualizado',
        message: `"${updatedEvent.title}" se guardó correctamente${
          shouldReopen ? ' en estado Propuesta.' : '.'
        }`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: target.venueId,
      },
      ...prev,
    ]);

    return {
      ok: true,
      message:
        shouldReopen && target.status === 'cancelada'
          ? `Se reabrió y guardó "${updatedEvent.title}" como Propuesta.`
          : shouldReopen
          ? `Se guardó "${updatedEvent.title}" en estado Propuesta.`
          : `Se actualizaron los datos de "${updatedEvent.title}".`,
    };
  };

  const sanitizeOptionalMediaUrl = (raw?: string): string | undefined => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return undefined;
    const normalized = normalizeDemoLinkInput(trimmed);
    return isValidDemoLinkUrl(normalized) ? normalized : undefined;
  };

  const resolveCurrentCommunityContributorName = (): string => {
    if (isAdminUser) return 'Admin';
    if (role === 'bar') return currentVenue?.name?.trim() || firebaseUser?.displayName?.trim() || 'Anfitrión';
    if (role === 'musico') return currentMusician?.stageName?.trim() || firebaseUser?.displayName?.trim() || 'Músico';
    return currentPublicUser?.name?.trim() || firebaseUser?.displayName?.trim() || 'Usuario';
  };

  const canManagePromoEvent = (target: EventProposal): boolean => {
    if (!firebaseUser) return false;
    if (isAdminUser) return true;
    return target.directCreatorId === firebaseUser.uid;
  };

  const createAdminPromoEvent = async (params: {
    title: string;
    directLineupDescription: string;
    directEventType?: string;
    venueName: string;
    venueAddress: string;
    venueNeighborhood: NeighborhoodBA;
    venuePhoto?: string;
    date: string;
    startTime: string;
    endTime: string;
    targetGenres: MusicGenre[];
    publicEntryMode?: PublicEntryMode;
    ticketPriceARS?: number;
    youtubeUrl?: string;
    spotifyUrl?: string;
    ticketUrl?: string;
    promoNote?: string;
    contributorName?: string;
    publishImmediately?: boolean;
  }): Promise<{ ok: boolean; event?: EventProposal; pendingApproval?: boolean; message?: string }> => {
    const isGuest = !firebaseUser;
    const cleanTitle = params.title.trim();
    const cleanLineup = params.directLineupDescription.trim();
    const cleanVenueName = params.venueName.trim();
    const cleanAddress = params.venueAddress.trim();
    if (!cleanTitle || !cleanLineup || !cleanVenueName || !params.date) {
      return { ok: false, message: 'Completá título, quién toca, lugar y fecha.' };
    }
    const entryMode: PublicEntryMode =
      params.publicEntryMode === 'paga' || params.publicEntryMode === 'a_la_gorra'
        ? params.publicEntryMode
        : 'gratuita';
    const rawPrice = Math.round(Number(params.ticketPriceARS) || 0);
    if (entryMode === 'paga' && (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > 10000000)) {
      return { ok: false, message: 'Ingresá un valor de entrada mayor a $ 0 en pesos argentinos.' };
    }
    const ticketPriceARS = entryMode === 'paga' ? rawPrice : 0;
    if (params.youtubeUrl?.trim() && !sanitizeOptionalMediaUrl(params.youtubeUrl)) {
      return { ok: false, message: 'El enlace de YouTube no es una URL válida.' };
    }
    if (params.spotifyUrl?.trim() && !sanitizeOptionalMediaUrl(params.spotifyUrl)) {
      return { ok: false, message: 'El enlace de Spotify no es una URL válida.' };
    }
    if (params.ticketUrl?.trim() && !cleanTicketUrl(params.ticketUrl)) {
      return { ok: false, message: 'El enlace de entradas no es una URL válida.' };
    }

    const GUEST_RATE_KEY = 'degira_guest_promo_submissions_v1';
    const GUEST_MAX_PER_HOUR = 5;
    if (isGuest && typeof window !== 'undefined') {
      try {
        const nowMs = Date.now();
        const raw = window.localStorage.getItem(GUEST_RATE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const recent = Array.isArray(parsed)
          ? parsed.filter((t): t is number => typeof t === 'number' && nowMs - t < 60 * 60 * 1000)
          : [];
        if (recent.length >= GUEST_MAX_PER_HOUR) {
          return {
            ok: false,
            message: 'Ya enviaste varios eventos en la última hora. Esperá un rato o iniciá sesión con Google.',
          };
        }
      } catch {
        // Ignore storage errors
      }
    }

    const rawPhoto = (params.venuePhoto || '').trim();
    if (isGuest && rawPhoto && !rawPhoto.startsWith('/images/') && !rawPhoto.startsWith('https://')) {
      return {
        ok: false,
        message: 'Sin iniciar sesión solo podés usar la portada por defecto o un enlace https://. Para subir una imagen desde tu dispositivo, conectá Google.',
      };
    }
    if (isGuest && rawPhoto.length > 1000) {
      return {
        ok: false,
        message: 'El enlace de la imagen es demasiado largo. Usá una URL más corta o dejá la portada por defecto.',
      };
    }

    const youtubeUrl = sanitizeOptionalMediaUrl(params.youtubeUrl);
    const spotifyUrl = sanitizeOptionalMediaUrl(params.spotifyUrl);
    const ticketUrl = cleanTicketUrl(params.ticketUrl);
    const demoLinks = sanitizeEventDemoLinks([
      ...(youtubeUrl ? [youtubeUrl] : []),
      ...(spotifyUrl ? [spotifyUrl] : []),
    ]);
    const nowIso = new Date().toISOString();
    const codeNumber = Math.floor(1000 + Math.random() * 9000);
    const status: EventProposal['status'] = isGuest
      ? 'propuesta'
      : params.publishImmediately === false
      ? 'propuesta'
      : 'publicada';
    const guestName = (params.contributorName || '').trim().slice(0, 80);
    const contributorName = isGuest
      ? guestName || 'Comunidad'
      : resolveCurrentCommunityContributorName();
    const creatorRole: NonNullable<EventProposal['directCreatorRole']> = isGuest
      ? 'espectador'
      : isAdminUser
      ? 'admin'
      : role;
    const ownerUid = isGuest ? 'guest-community' : firebaseUser.uid;
    const safeVenuePhoto = isGuest
      ? rawPhoto || DEFAULT_BAR_PHOTO
      : resolveEventPhotoUrl(params.venuePhoto, DEFAULT_BAR_PHOTO);

    const newPromo: EventProposal = {
      id: makeUniqueId('ev-promo'),
      venueId: 'admin-promo',
      venueName: cleanVenueName,
      venueAddress: cleanAddress || params.venueNeighborhood,
      venueNeighborhood: params.venueNeighborhood,
      venuePhoto: safeVenuePhoto,
      title: cleanTitle,
      date: params.date,
      startTime: params.startTime || '21:00',
      endTime: params.endTime || '23:30',
      totalCapacity: 1,
      remainingCapacity: 1,
      baseCachetARS: 0,
      cachetType: 'a_la_gorra',
      publicEntryMode: entryMode,
      originType: 'bar',
      isDirectEvent: true,
      isPromoOnly: true,
      directCreatorRole: creatorRole,
      directCreatorId: ownerUid,
      ...(params.directEventType?.trim() ? { directEventType: params.directEventType.trim() } : {}),
      directLineupDescription: cleanLineup,
      ...(youtubeUrl ? { youtubeUrl } : {}),
      ...(spotifyUrl ? { spotifyUrl } : {}),
      ...(ticketUrl ? { ticketUrl } : {}),
      ...(params.promoNote?.trim() ? { promoNote: params.promoNote.trim() } : {}),
      promoContributorName: contributorName,
      promoContributedAt: nowIso,
      demoLinks,
      ticketPriceARS,
      targetGenres: params.targetGenres,
      slots: [
        {
          id: makeUniqueId('promo-slot'),
          startTime: params.startTime || '21:00',
          endTime: params.endTime || '23:30',
          requiredMusicians: 1,
          status: 'confirmado',
        },
      ],
      rider: {
        stageSize: 'Solo difusión',
        soundSystem: 'Solo difusión',
        micCount: 0,
        backline: [],
        lighting: 'Solo difusión',
      },
      status,
      eventCode: `DG-COM-${codeNumber}`,
      createdAt: nowIso,
      lastActionAt: nowIso,
      lastActionActor: contributorName,
      lastActionSummary: isGuest
        ? `Evento de solo difusión enviado sin login por ${contributorName} (pendiente de aprobación)`
        : status === 'publicada'
        ? `Evento de solo difusión aportado a la comunidad por ${contributorName}`
        : `Evento de solo difusión guardado en borrador por ${contributorName}`,
    };

    try {
      await syncEventProposalCreate(newPromo, ownerUid);
    } catch {
      if (!isGuest) {
        setCloudSyncStatus('error');
      }
      return {
        ok: false,
        message: 'No pudimos guardar el evento en la nube. Revisá tu conexión e intentá nuevamente.',
      };
    }

    if (isGuest && typeof window !== 'undefined') {
      try {
        const nowMs = Date.now();
        const raw = window.localStorage.getItem(GUEST_RATE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const recent = Array.isArray(parsed)
          ? parsed.filter((t): t is number => typeof t === 'number' && nowMs - t < 60 * 60 * 1000)
          : [];
        window.localStorage.setItem(GUEST_RATE_KEY, JSON.stringify([...recent, nowMs]));
      } catch {
        // Ignore storage errors
      }
    }

    const nextEvents = [newPromo, ...eventProposalsRef.current];
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    const activeAdminUser = firebaseUser || auth.currentUser;
    const isVerifiedCloudAdmin = Boolean(
      activeAdminUser &&
        activeAdminUser.emailVerified === true &&
        isAdminEmail(activeAdminUser.email)
    );
    if (!isGuest && status === 'publicada' && isVerifiedCloudAdmin) {
      void autoPublishPromoEventToWebhook(newPromo, getAuthIdToken).then(async (autoRes) => {
        if (autoRes.sent || autoRes.duplicate) {
          const saveRes = await markPromoInstagramPublished(newPromo.id, {
            mediaId: autoRes.mediaId,
            permalink: autoRes.permalink,
          });
          if (saveRes.ok) {
            markInstagramEventPublished(newPromo.id);
          }
        }
      });
    }

    return {
      ok: true,
      event: newPromo,
      pendingApproval: isGuest,
      message: isGuest
        ? `¡Gracias! "${newPromo.title}" quedó pendiente de aprobación. Un administrador lo revisará para publicarlo en Cartelera y enviarlo a Instagram.`
        : status === 'publicada'
        ? `"${newPromo.title}" ya está visible en Cartelera (solo difusión).`
        : `"${newPromo.title}" guardado como borrador.`,
    };
  };

  const updateAdminPromoEvent = (
    eventId: string,
    params: {
      title: string;
      directLineupDescription: string;
      directEventType?: string;
      venueName: string;
      venueAddress: string;
      venueNeighborhood: NeighborhoodBA;
      venuePhoto?: string;
      date: string;
      startTime: string;
      endTime: string;
      targetGenres: MusicGenre[];
      publicEntryMode?: PublicEntryMode;
      ticketPriceARS?: number;
      youtubeUrl?: string;
      spotifyUrl?: string;
      ticketUrl?: string;
      promoNote?: string;
    }
  ): { ok: boolean; event?: EventProposal; message?: string } => {
    if (!firebaseUser) {
      return { ok: false, message: 'Iniciá sesión con Google para editar este evento.' };
    }
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target || !target.isPromoOnly) {
      return { ok: false, message: 'Evento de solo difusión no encontrado.' };
    }
    if (!canManagePromoEvent(target)) {
      return { ok: false, message: 'Solo quien aportó este evento o Admin pueden editarlo.' };
    }
    const entryMode: PublicEntryMode =
      params.publicEntryMode === 'paga' || params.publicEntryMode === 'a_la_gorra'
        ? params.publicEntryMode
        : params.publicEntryMode === 'gratuita'
        ? 'gratuita'
        : target.publicEntryMode || 'gratuita';
    const rawPrice =
      params.ticketPriceARS !== undefined
        ? Math.round(Number(params.ticketPriceARS) || 0)
        : Math.round(Number(target.ticketPriceARS) || 0);
    if (entryMode === 'paga' && (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > 10000000)) {
      return { ok: false, message: 'Ingresá un valor de entrada mayor a $ 0 en pesos argentinos.' };
    }
    const ticketPriceARS = entryMode === 'paga' ? rawPrice : 0;
    if (params.youtubeUrl?.trim() && !sanitizeOptionalMediaUrl(params.youtubeUrl)) {
      return { ok: false, message: 'El enlace de YouTube no es una URL válida.' };
    }
    if (params.spotifyUrl?.trim() && !sanitizeOptionalMediaUrl(params.spotifyUrl)) {
      return { ok: false, message: 'El enlace de Spotify no es una URL válida.' };
    }
    if (params.ticketUrl?.trim() && !cleanTicketUrl(params.ticketUrl)) {
      return { ok: false, message: 'El enlace de entradas no es una URL válida.' };
    }

    const youtubeUrl = sanitizeOptionalMediaUrl(params.youtubeUrl) || '';
    const spotifyUrl = sanitizeOptionalMediaUrl(params.spotifyUrl) || '';
    const ticketUrl = cleanTicketUrl(params.ticketUrl) || '';
    const demoLinks = sanitizeEventDemoLinks([
      ...(youtubeUrl ? [youtubeUrl] : []),
      ...(spotifyUrl ? [spotifyUrl] : []),
    ]);
    const nowIso = new Date().toISOString();
    const actorLabel = resolveCurrentCommunityContributorName();
    const nextSlots = target.slots.map((s) => ({
      ...s,
      startTime: params.startTime || s.startTime,
      endTime: params.endTime || s.endTime,
    }));

    const updated: EventProposal = {
      ...target,
      title: params.title.trim(),
      directLineupDescription: params.directLineupDescription.trim(),
      directEventType: params.directEventType?.trim() || '',
      venueName: params.venueName.trim(),
      venueAddress: params.venueAddress.trim() || params.venueNeighborhood,
      venueNeighborhood: params.venueNeighborhood,
      venuePhoto: resolveEventPhotoUrl(params.venuePhoto, target.venuePhoto || DEFAULT_BAR_PHOTO),
      date: params.date,
      startTime: params.startTime || '21:00',
      endTime: params.endTime || '23:30',
      targetGenres: params.targetGenres,
      publicEntryMode: entryMode,
      ticketPriceARS,
      youtubeUrl,
      spotifyUrl,
      ticketUrl,
      promoNote: params.promoNote?.trim() || '',
      demoLinks,
      slots: nextSlots,
      lastActionAt: nowIso,
      lastActionActor: actorLabel,
      lastActionSummary: `Evento de solo difusión actualizado por ${actorLabel}`,
    };

    const nextEvents = eventProposalsRef.current.map((ev) => (ev.id === eventId ? updated : ev));
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    syncAdminPromoEventUpdate(
      eventId,
      {
        title: updated.title,
        directLineupDescription: updated.directLineupDescription,
        directEventType: updated.directEventType,
        venueName: updated.venueName,
        venueAddress: updated.venueAddress,
        venueNeighborhood: updated.venueNeighborhood,
        venuePhoto: updated.venuePhoto,
        date: updated.date,
        startTime: updated.startTime,
        endTime: updated.endTime,
        targetGenres: updated.targetGenres,
        publicEntryMode: updated.publicEntryMode,
        ticketPriceARS: updated.ticketPriceARS,
        youtubeUrl: updated.youtubeUrl,
        spotifyUrl: updated.spotifyUrl,
        ticketUrl: updated.ticketUrl,
        promoNote: updated.promoNote,
        demoLinks: updated.demoLinks,
        slots: updated.slots,
        lastActionAt: nowIso,
        lastActionActor: actorLabel,
        lastActionSummary: updated.lastActionSummary,
      },
      updated,
      firebaseUser.uid
    ).catch(() => setCloudSyncStatus('error'));

    return { ok: true, event: updated, message: `"${updated.title}" actualizado.` };
  };

  const markPromoInstagramPublished = async (
    eventId: string,
    meta?: { mediaId?: string; permalink?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target || !target.isPromoOnly) {
      return { ok: false, error: 'Evento de difusión no encontrado.' };
    }
    const publishedAt = target.instagramPublishedAt || new Date().toISOString();
    const updated: EventProposal = {
      ...target,
      instagramPublishedAt: publishedAt,
      ...(meta?.mediaId ? { instagramMediaId: meta.mediaId } : {}),
      ...(meta?.permalink ? { instagramPermalink: meta.permalink } : {}),
    };

    const activeUser = firebaseUser || auth.currentUser;
    const isVerifiedAdmin = Boolean(
      activeUser && activeUser.emailVerified === true && isAdminEmail(activeUser.email)
    );
    if (!activeUser || !isVerifiedAdmin) {
      const msg = 'No hay sesión de administrador verificada para guardar la marca en la nube.';
      hasPendingWriteErrorRef.current = true;
      setCloudSyncStatus('error');
      setCloudSyncError(msg);
      return { ok: false, error: msg };
    }

    try {
      await syncAdminPromoEventUpdate(
        eventId,
        {
          instagramPublishedAt: publishedAt,
          ...(meta?.mediaId ? { instagramMediaId: meta.mediaId } : {}),
          ...(meta?.permalink ? { instagramPermalink: meta.permalink } : {}),
          ...(target.status === 'publicada' ? { status: 'publicada' as const } : {}),
        },
        updated,
        activeUser.uid
      );
      const nextEvents = eventProposalsRef.current.map((ev) => (ev.id === eventId ? updated : ev));
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
      removePendingInstagramCloudSync(eventId);
      if (readPendingInstagramCloudSync().length === 0) {
        hasPendingWriteErrorRef.current = false;
        if (isBrowserOnline()) {
          setCloudSyncStatus('connected');
          setCloudSyncError(null);
        }
      }
      return { ok: true };
    } catch (err) {
      let detail = 'Error de sincronización';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          detail = err.message;
        }
      }
      const friendly = `No se pudo guardar en la nube (${detail}).`;
      enqueuePendingInstagramCloudSync({
        eventId,
        publishedAt,
        ...(meta?.mediaId ? { mediaId: meta.mediaId } : {}),
        ...(meta?.permalink ? { permalink: meta.permalink } : {}),
      });
      hasPendingWriteErrorRef.current = true;
      setCloudSyncStatus('error');
      setCloudSyncError(friendly);
      console.error('[IG Cloud Sync] Error guardando estado en Firestore:', eventId, detail);
      return { ok: false, error: detail };
    }
  };

  const setAdminPromoEventStatus = (
    eventId: string,
    status: 'propuesta' | 'publicada' | 'cancelada'
  ): { ok: boolean; message?: string } => {
    if (!firebaseUser) {
      return { ok: false, message: 'Iniciá sesión con Google para cambiar el estado.' };
    }
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target || !target.isPromoOnly) {
      return { ok: false, message: 'Evento de solo difusión no encontrado.' };
    }
    if (!canManagePromoEvent(target)) {
      return { ok: false, message: 'Solo quien aportó este evento o Admin pueden modificar su estado.' };
    }
    const nowIso = new Date().toISOString();
    const actorLabel = resolveCurrentCommunityContributorName();
    const summary =
      status === 'publicada'
        ? 'Evento de solo difusión publicado en Cartelera'
        : status === 'cancelada'
        ? `Evento de solo difusión cancelado por ${actorLabel}`
        : 'Evento de solo difusión movido a borrador';

    const updated: EventProposal = {
      ...target,
      status,
      cancelledAt: status === 'cancelada' ? nowIso : undefined,
      lastActionAt: nowIso,
      lastActionActor: actorLabel,
      lastActionSummary: summary,
    };
    const nextEvents = eventProposalsRef.current.map((ev) => (ev.id === eventId ? updated : ev));
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    syncAdminPromoEventUpdate(
      eventId,
      {
        status,
        ...(status === 'cancelada' ? { cancelledAt: nowIso } : { clearCancelledAt: true }),
        lastActionAt: nowIso,
        lastActionActor: actorLabel,
        lastActionSummary: summary,
      },
      updated,
      firebaseUser.uid
    ).catch(() => setCloudSyncStatus('error'));

    return { ok: true, message: summary };
  };

  const deleteAdminPromoEvent = async (
    eventId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    if (!firebaseUser) {
      return { ok: false, message: 'Iniciá sesión con Google para eliminar este evento.' };
    }
    const target = eventProposalsRef.current.find((ev) => ev.id === eventId);
    if (!target || !target.isPromoOnly) {
      return { ok: false, message: 'Evento de solo difusión no encontrado.' };
    }
    if (!canManagePromoEvent(target)) {
      return { ok: false, message: 'Solo quien aportó este evento o Admin pueden eliminarlo.' };
    }
    const isSeedEvent = ADMIN_PROMO_CATALOG_IDS.has(eventId);
    const prevEvents = eventProposalsRef.current;
    const nowIso = new Date().toISOString();

    try {
      if (isSeedEvent) {
        // Persist a cloud tombstone so deleted catalog seed events stay hidden on every device
        const tombstone: EventProposal = {
          ...target,
          status: 'archivado',
          lastActionAt: nowIso,
          lastActionSummary: 'Eliminado por administrador',
          lastActionActor: firebaseUser.email || (isAdminUser ? 'Admin DeGira' : 'Comunidad'),
        };
        const nextEvents = prevEvents.map((ev) => (ev.id === eventId ? tombstone : ev));
        eventProposalsRef.current = nextEvents;
        setEventProposals(nextEvents);
        await syncAdminPromoEventUpdate(
          eventId,
          {
            status: 'archivado',
            lastActionAt: tombstone.lastActionAt,
            lastActionSummary: tombstone.lastActionSummary,
            lastActionActor: tombstone.lastActionActor,
          },
          target,
          firebaseUser.uid
        );
        const nextDeleted = readDeletedAdminPromoSeedIds();
        nextDeleted.add(eventId);
        try {
          localStorage.setItem(
            `${STORAGE_KEY_PREFIX}deletedAdminPromoSeeds`,
            JSON.stringify(Array.from(nextDeleted))
          );
        } catch {}
      } else {
        const nextEvents = prevEvents.filter((ev) => ev.id !== eventId);
        eventProposalsRef.current = nextEvents;
        setEventProposals(nextEvents);
        await deleteAdminPromoEventFromCloud(eventId);
      }
      return { ok: true, message: `"${target.title}" eliminado.` };
    } catch {
      eventProposalsRef.current = prevEvents;
      setEventProposals(prevEvents);
      setCloudSyncStatus('error');
      return {
        ok: false,
        message: 'No se pudo eliminar el evento en la nube. Verificá tu conexión o sesión e intentá de nuevo.',
      };
    }
  };

  const convertBarDirectEventToCall = (
    eventId: string
  ): { ok: boolean; message?: string } => {
    const target = eventProposalsRef.current.find((e) => e.id === eventId);
    if (!target) {
      return { ok: false, message: 'Evento no encontrado.' };
    }
    const activeResCount = countActiveReservationsForEvent(
      eventId,
      publicEventReservationsRef.current
    );
    const check = canConvertDirectEventToCall({
      event: target,
      activeReservationsCount: activeResCount,
      actorRole: role,
      actorVenueId: currentVenue?.id,
      actorMusicianId: currentMusician?.id,
    });
    if (!check.allowed) {
      return { ok: false, message: check.reason || 'No se puede abrir convocatoria.' };
    }
    if (role !== 'bar' || target.directCreatorRole === 'musico') {
      return {
        ok: false,
        message: 'Para eventos de músicos usá la opción de crear oportunidad para anfitriones.',
      };
    }

    const nowIso = new Date().toISOString();
    const reopenedSlots = target.slots.map((s) => ({
      ...s,
      status: 'libre' as const,
      assignedMusicianId: undefined,
      assignedMusicianName: undefined,
      agreedCachetARS: undefined,
      agreedCachetType: undefined,
    }));

    const updatedEvent: EventProposal = {
      ...target,
      isDirectEvent: false,
      status: 'propuesta',
      slots: reopenedSlots,
      lastActionAt: nowIso,
      lastActionActor: currentVenue?.name || target.venueName,
      lastActionSummary: 'Convocatoria de músicos activada desde evento directo',
    };

    const nextEvents = eventProposalsRef.current.map((ev) =>
      ev.id === eventId ? updatedEvent : ev
    );
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncEventProposalBarUpdate(
        eventId,
        {
          isDirectEvent: false,
          status: 'propuesta',
          slots: reopenedSlots,
          lastActionAt: nowIso,
          lastActionActor: updatedEvent.lastActionActor,
          lastActionSummary: updatedEvent.lastActionSummary,
        },
        updatedEvent,
        firebaseUser.uid
      ).catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-convert-call'),
        title: '📢 Convocatoria a músicos abierta',
        message: `"${target.title}" pasó a modalidad de propuestas y negociación para que los músicos se postulen.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: target.venueId,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const sendAdminUrgency = (params: {
    eventId: string;
    bidId?: string;
    reason: string;
  }): { ok: boolean; message: string } => {
    if (role !== 'bar' && role !== 'musico') {
      return { ok: false, message: 'Solo anfitriones o músicos pueden enviar una urgencia al administrador.' };
    }
    const trimmedReason = params.reason.trim();
    if (!trimmedReason) {
      return { ok: false, message: 'Describí el motivo de la urgencia antes de enviar.' };
    }
    const targetEvent = eventProposalsRef.current.find((e) => e.id === params.eventId);
    if (!targetEvent) {
      return { ok: false, message: 'Evento no encontrado.' };
    }
    const targetBid = params.bidId
      ? slotBidsRef.current.find((b) => b.id === params.bidId)
      : undefined;

    const senderRole: 'bar' | 'musico' = role;
    const senderName =
      senderRole === 'bar'
        ? currentVenue?.name || targetEvent.venueName
        : currentMusician?.stageName || targetBid?.musicianName || 'Músico DeGira';
    const senderEntityId =
      senderRole === 'bar'
        ? currentVenue?.id || targetEvent.venueId
        : currentMusician?.id || targetBid?.musicianId || 'mus-1';
    const senderEmail =
      senderRole === 'bar'
        ? resolveVenueEmail(senderEntityId, venuesRef.current)
        : resolveMusicianEmail(senderEntityId);

    sendAdminUrgencyEmail({
      senderRole,
      senderName,
      senderEmail,
      senderEntityId,
      eventTitle: targetEvent.title,
      venueName: targetEvent.venueName,
      eventDate: targetEvent.date,
      reason: trimmedReason,
    });

    if (senderRole === 'bar' && !isEventArchived(targetEvent) && targetEvent.status !== 'cancelada') {
      const nowIso = new Date().toISOString();
      const summary = 'Urgencia enviada al administrador';
      const nextEvents = eventProposalsRef.current.map((ev) =>
        ev.id === targetEvent.id
          ? {
              ...ev,
              lastActionAt: nowIso,
              lastActionActor: senderName,
              lastActionSummary: summary,
            }
          : ev
      );
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
      if (firebaseUser) {
        syncEventProposalBarUpdate(
          targetEvent.id,
          {
            lastActionAt: nowIso,
            lastActionActor: senderName,
            lastActionSummary: summary,
          },
          targetEvent,
          firebaseUser.uid
        ).catch(() => setCloudSyncStatus('error'));
      }
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-urgency'),
        title: '🚨 Urgencia enviada al administrador',
        message: `Se envió tu solicitud urgente por "${targetEvent.title}" a ${ADMIN_URGENCY_EMAIL}.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: senderRole,
        targetEntityId: senderEntityId,
        targetEmail: senderEmail,
      },
      ...prev,
    ]);

    return {
      ok: true,
      message: `Urgencia enviada al administrador (${ADMIN_URGENCY_EMAIL}).`,
    };
  };

  const addNewVenue = (
    venueData: Omit<VenueProfile, 'id' | 'rating' | 'reviewCount' | 'reviews' | 'ratingBreakdown'>
  ): VenueProfile => {
    const newVenue: VenueProfile = {
      ...venueData,
      id: `venue-${Date.now()}`,
      ownerBarId: venueData.ownerBarId || resolvedBarOwnerId,
      rating: 0,
      reviewCount: 0,
      reviews: [],
      ratingBreakdown: {
        soundQuality: 0,
        paymentReliability: 0,
        hospitality: 0,
        respect: 0,
      },
    };

    venuesRef.current = [...venuesRef.current, newVenue];
    setVenues((prev) => {
      const next = [...prev, newVenue];
      venuesRef.current = next;
      return next;
    });
    setActiveVenueId(newVenue.id);

    const completeFiscalForNewVenue = buildCompleteVenueFiscalFromHostSeed(newVenue);
    if (completeFiscalForNewVenue) {
      venueFiscalProfilesRef.current = {
        ...venueFiscalProfilesRef.current,
        [newVenue.id]: completeFiscalForNewVenue,
      };
      setVenueFiscalProfiles((prev) => {
        if (prev[newVenue.id]) return prev;
        const next = {
          ...prev,
          [newVenue.id]: completeFiscalForNewVenue,
        };
        venueFiscalProfilesRef.current = next;
        return next;
      });
    }

    if (firebaseUser) {
      syncVenueCreate(newVenue, firebaseUser.uid).catch(() => setCloudSyncStatus('error'));
      if (completeFiscalForNewVenue) {
        syncVenueFiscalProfile(completeFiscalForNewVenue, firebaseUser.uid).catch(() =>
          setCloudSyncStatus('error')
        );
      }
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '🏢 Nuevo Local / Sala Registrado',
        message: `Has registrado "${newVenue.name}" en ${newVenue.neighborhood} como local anfitrión disponible.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: newVenue.id,
      },
      ...prev,
    ]);

    return newVenue;
  };

  const createPublicEventReservation = (
    eventId: string,
    partySize: number,
    userName?: string,
    userEmail?: string
  ): PublicEventReservation => {
    const event =
      eventProposalsRef.current.find((e) => e.id === eventId) ||
      eventProposals.find((e) => e.id === eventId);
    const resolvedName = userName || userDisplayName || currentPublicUser?.name || 'Usuario Público 1';
    const resolvedEmail = userEmail || currentPublicUser?.email || 'publico1@degira.com.ar';
    const resolvedUserId = currentPublicUser?.id || 'user-pub-1';
    const unitPrice = event?.ticketPriceARS ?? 8000;
    const totalARS = unitPrice * partySize;
    const isFree = unitPrice === 0;
    const resolvedEventCode =
      event?.eventCode || `DG-BAR-${Math.floor(1000 + Math.random() * 9000)}`;
    const qrTicketCode = isFree
      ? `DeGira:Reserva:${eventId}:${resolvedEventCode}:${resolvedUserId}:${partySize}p`
      : undefined;

    const newReservation: PublicEventReservation = {
      id: `res-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      eventId,
      eventTitle: event?.title || 'Show en Vivo',
      eventCode: resolvedEventCode,
      venueId: event?.venueId || 'venue-custom',
      venueName: event?.venueName || 'Local DeGira',
      venueAddress: event?.venueAddress || 'Buenos Aires',
      venueNeighborhood: event?.venueNeighborhood || 'Palermo Soho',
      eventDate: event?.date || offsetIsoDate(5),
      eventStartTime: event?.startTime || '21:00',
      eventEndTime: event?.endTime || '01:00',
      userId: resolvedUserId,
      userName: resolvedName,
      userEmail: resolvedEmail,
      partySize,
      totalARS,
      expiresAt: Date.now() + 8 * 60 * 1000,
      status: isFree ? 'confirmada' : 'pendiente_pago',
      ...(qrTicketCode
        ? {
            qrTicketCode,
            qrEmailSent: true,
            checkInStatus: 'pending' as const,
          }
        : {}),
      createdAt: new Date().toISOString(),
    };

    const nextReservations = [newReservation, ...publicEventReservationsRef.current];
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    let updatedEventForCapacity: EventProposal | undefined;
    if (isFree && event) {
      updatedEventForCapacity = applyPaymentConfirmationToEvent(
        event,
        partySize,
        'pendiente_pago'
      );
      recordPendingCapacityOverride(updatedEventForCapacity);
      const nextEvents = eventProposalsRef.current.map((ev) =>
        ev.id === eventId ? updatedEventForCapacity! : ev
      );
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
    }

    if (firebaseUser) {
      syncReservationCreate(newReservation, event, firebaseUser.uid)
        .then(() => {
          if (isFree && updatedEventForCapacity) {
            return syncEventCapacityOrWaitlist(updatedEventForCapacity, firebaseUser.uid, {
              seatDelta: -partySize,
            }).then((capRes) => applyCloudCapacityResult(eventId, capRes));
          }
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    if (isFree && qrTicketCode) {
      sendQrTicketEmail({
        toEmail: resolvedEmail,
        userName: resolvedName,
        eventTitle: event?.title || 'Show en Vivo',
        venueName: event?.venueName || 'Local DeGira',
        venueAddress: event?.venueAddress || 'Buenos Aires',
        eventDate: event?.date || offsetIsoDate(5),
        eventTime: `${event?.startTime || '21:00'} hs`,
        partySize,
        qrTicketCode,
        isFree: true,
        targetEntityId: resolvedUserId,
        senderEntityId: event?.venueId,
        fromEmail: resolveVenueEmail(event?.venueId, venuesRef.current),
      });

      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-free-qr'),
          title: '🎟️ Entrada Gratis Confirmada & Pase QR Emitido',
          message: `Tu entrada gratuita para "${event?.title || 'Show en Vivo'}" (${partySize} pers.) fue confirmada al instante. Código QR: ${qrTicketCode}`,
          timestamp: 'Recién',
          read: false,
          type: 'confirmed',
          targetRole: 'espectador',
          targetEntityId: resolvedUserId,
          targetEmail: resolvedEmail,
        },
        ...prev,
      ]);
    } else {
      sendReservationCreatedEmail({
        userEmail: resolvedEmail,
        userName: resolvedName,
        eventTitle: event?.title || 'Show en Vivo',
        venueName: event?.venueName || 'Anfitrión DeGira',
        partySize,
        totalARS,
        eventCode: newReservation.eventCode,
        targetEntityId: newReservation.userId,
      });

      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title: '⏱️ Tenés 8 minutos para pagar',
          message: `Realizá el pago con código ${newReservation.eventCode} y subí tu comprobante en Mi Perfil & Reservas. Te enviamos los detalles por correo.`,
          timestamp: 'Recién',
          read: false,
          type: 'system',
          targetRole: 'espectador',
          targetEntityId: newReservation.userId,
          targetEmail: resolvedEmail,
        },
        ...prev,
      ]);
    }

    return newReservation;
  };

  const uploadPaymentReceipt = (reservationId: string, imageDataUrl: string, ocrNotes?: string) => {
    const targetRes = publicEventReservationsRef.current.find((r) => r.id === reservationId);
    if (!targetRes) return;

    const updatedResForCloud: PublicEventReservation = {
      ...targetRes,
      receiptImage: imageDataUrl,
      receiptUploadTime: new Date().toISOString(),
      receiptOcrNotes: ocrNotes || 'Comprobante recibido. Aguarda confirmación del anfitrión.',
      status: 'comprobante_subido',
    };

    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === reservationId ? updatedResForCloud : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    sendPaymentUploadedAlertToBar({
      barEmail: resolveVenueEmail(updatedResForCloud.venueId, venuesRef.current),
      venueName: updatedResForCloud.venueName,
      eventTitle: updatedResForCloud.eventTitle,
      eventCode: updatedResForCloud.eventCode,
      userName: updatedResForCloud.userName,
      amountARS: updatedResForCloud.totalARS,
      targetEntityId: updatedResForCloud.venueId,
      senderEntityId: updatedResForCloud.userId,
      fromEmail: updatedResForCloud.userEmail,
    });

    const ev = eventProposalsRef.current.find((e) => e.id === updatedResForCloud.eventId);

    if (firebaseUser) {
      syncReservationSpectatorUpdate(updatedResForCloud, ev, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    const isMusicianDirectOwner = Boolean(
      ev?.isDirectEvent && ev.directCreatorRole === 'musico' && ev.directCreatorId
    );
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-pub'),
        title: '📄 Comprobante enviado al anfitrión',
        message: `El anfitrión de ${updatedResForCloud.venueName} recibió tu comprobante y confirmará el pago en breve.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'espectador',
        targetEntityId: updatedResForCloud.userId,
        targetEmail: updatedResForCloud.userEmail,
      },
      {
        id: makeUniqueId('notif-bar'),
        title: '🔔 Nuevo Comprobante Recibido',
        message: `${updatedResForCloud.userName} subió su comprobante ($${updatedResForCloud.totalARS.toLocaleString('es-AR')}) para ${updatedResForCloud.eventTitle}.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: isMusicianDirectOwner ? 'musico' : 'bar',
        targetEntityId: isMusicianDirectOwner ? ev!.directCreatorId : updatedResForCloud.venueId,
      },
      ...prev,
    ]);
  };

  const confirmReservationPayment = (reservationId: string) => {
    const targetRes = publicEventReservationsRef.current.find((r) => r.id === reservationId);
    if (!targetRes || targetRes.status === 'confirmada') {
      return;
    }

    const previousStatus = targetRes.status;
    const qrCode = `DeGira:Reserva:${targetRes.eventId}:${targetRes.eventCode}:${targetRes.userId}:${targetRes.partySize}p`;
    const updatedRes: PublicEventReservation = {
      ...targetRes,
      status: 'confirmada' as const,
      qrTicketCode: qrCode,
      qrEmailSent: true,
    };

    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === reservationId && res.status !== 'confirmada' ? updatedRes : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    let updatedEventForCloud: EventProposal | undefined;
    const nextEvents = eventProposalsRef.current.map((ev) => {
      if (ev.id === targetRes.eventId) {
        const updatedEv = applyPaymentConfirmationToEvent(ev, targetRes.partySize, previousStatus);
        updatedEventForCloud = updatedEv;
        return updatedEv;
      }
      return ev;
    });
    if (updatedEventForCloud) {
      recordPendingCapacityOverride(updatedEventForCloud);
    }
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncReservationBarUpdate(updatedRes, updatedEventForCloud, firebaseUser.uid)
        .then(() => {
          if (updatedEventForCloud) {
            return syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid, {
              seatDelta: -targetRes.partySize,
            }).then((capRes) => applyCloudCapacityResult(targetRes.eventId, capRes));
          }
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    sendQrTicketEmail({
      toEmail: targetRes.userEmail,
      userName: targetRes.userName,
      eventTitle: targetRes.eventTitle,
      venueName: targetRes.venueName,
      venueAddress: targetRes.venueAddress,
      eventDate: targetRes.eventDate,
      eventTime: targetRes.eventStartTime,
      partySize: targetRes.partySize,
      qrTicketCode: qrCode,
      targetEntityId: targetRes.userId,
      senderEntityId: targetRes.venueId,
      fromEmail: resolveVenueEmail(targetRes.venueId, venuesRef.current),
    });

    const evOwner = eventProposalsRef.current.find((e) => e.id === targetRes.eventId);
    const isMusicianDirectOwner = Boolean(
      evOwner?.isDirectEvent && evOwner.directCreatorRole === 'musico' && evOwner.directCreatorId
    );
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-pub'),
        title: '🎟️ Pago Confirmado & Pase QR Emitido',
        message: `${targetRes.venueName} confirmó tu pago (${targetRes.partySize} ${targetRes.partySize === 1 ? 'persona' : 'personas'}). Ya tenés tu Pase QR disponible.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'espectador',
        targetEntityId: targetRes.userId,
        targetEmail: targetRes.userEmail,
      },
      {
        id: makeUniqueId('notif-bar'),
        title: '🎟️ Reserva Confirmada & QR Emitido',
        message: `Confirmaste el pago de ${targetRes.userName} (${targetRes.partySize} ${targetRes.partySize === 1 ? 'persona' : 'personas'}) para ${targetRes.eventTitle}.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: isMusicianDirectOwner ? 'musico' : 'bar',
        targetEntityId: isMusicianDirectOwner ? evOwner!.directCreatorId : targetRes.venueId,
      },
      ...prev,
    ]);
  };

  const confirmMercadoPagoReservationPayment = (params: {
    reservationId: string;
    paymentId: string;
    status: string;
    statusDetail?: string;
    paidAt?: string;
  }): PublicEventReservation | null => {
    const targetRes = publicEventReservationsRef.current.find(
      (r) => r.id === params.reservationId
    );
    if (!targetRes) return null;
    if (targetRes.status === 'confirmada') {
      return targetRes;
    }
    if (params.status !== 'approved' || !params.paymentId) {
      return null;
    }

    const previousStatus = targetRes.status;
    const qrCode = `DeGira:Reserva:${targetRes.eventId}:${targetRes.eventCode}:${targetRes.userId}:${targetRes.partySize}p`;
    const updatedRes: PublicEventReservation = {
      ...targetRes,
      status: 'confirmada' as const,
      paymentMethod: 'mercadopago',
      mpPaymentId: params.paymentId,
      mpStatus: params.status,
      mpStatusDetail: params.statusDetail || 'accredited',
      mpPaidAt: params.paidAt || new Date().toISOString(),
      qrTicketCode: qrCode,
      qrEmailSent: true,
      checkInStatus: 'pending',
    };

    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === params.reservationId && res.status !== 'confirmada' ? updatedRes : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    let updatedEventForCloud: EventProposal | undefined;
    const nextEvents = eventProposalsRef.current.map((ev) => {
      if (ev.id === targetRes.eventId) {
        const updatedEv = applyPaymentConfirmationToEvent(ev, targetRes.partySize, previousStatus);
        updatedEventForCloud = updatedEv;
        return updatedEv;
      }
      return ev;
    });
    if (updatedEventForCloud) {
      recordPendingCapacityOverride(updatedEventForCloud);
    }
    eventProposalsRef.current = nextEvents;
    setEventProposals(nextEvents);

    if (firebaseUser) {
      syncReservationMercadoPagoConfirm(updatedRes, updatedEventForCloud, firebaseUser.uid)
        .then(
          () => {
            if (updatedEventForCloud) {
              return syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid, {
                seatDelta: -targetRes.partySize,
              }).then((capRes) => applyCloudCapacityResult(targetRes.eventId, capRes));
            }
          },
          async (err) => {
            if (updatedEventForCloud) {
              await syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid, {
                seatDelta: -targetRes.partySize,
              })
                .then((capRes) => applyCloudCapacityResult(targetRes.eventId, capRes))
                .catch(() => {});
            }
            throw err;
          }
        )
        .catch(() => setCloudSyncStatus('error'));
    }

    sendQrTicketEmail({
      toEmail: targetRes.userEmail,
      userName: targetRes.userName,
      eventTitle: targetRes.eventTitle,
      venueName: targetRes.venueName,
      venueAddress: targetRes.venueAddress,
      eventDate: targetRes.eventDate,
      eventTime: targetRes.eventStartTime,
      partySize: targetRes.partySize,
      qrTicketCode: qrCode,
      targetEntityId: targetRes.userId,
      senderEntityId: targetRes.venueId,
      fromEmail: resolveVenueEmail(targetRes.venueId, venuesRef.current),
    });

    const evOwner = eventProposalsRef.current.find((e) => e.id === targetRes.eventId);
    const isMusicianDirectOwner = Boolean(
      evOwner?.isDirectEvent && evOwner.directCreatorRole === 'musico' && evOwner.directCreatorId
    );
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-pub-mp'),
        title: '🎟️ Pago con Mercado Pago Aprobado & Pase QR',
        message: `Se acreditó tu pago de ${formatARS(targetRes.totalARS)} para "${targetRes.eventTitle}". Ya tenés tu Pase QR listo.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: 'espectador',
        targetEntityId: targetRes.userId,
        targetEmail: targetRes.userEmail,
      },
      {
        id: makeUniqueId('notif-host-mp'),
        title: '💳 Entrada Abonada vía Mercado Pago',
        message: `${targetRes.userName} abonó ${targetRes.partySize} ${targetRes.partySize === 1 ? 'entrada' : 'entradas'} (${formatARS(targetRes.totalARS)}) por Mercado Pago para ${targetRes.eventTitle}.`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: isMusicianDirectOwner ? 'musico' : 'bar',
        targetEntityId: isMusicianDirectOwner ? evOwner!.directCreatorId : targetRes.venueId,
      },
      ...prev,
    ]);

    return updatedRes;
  };

  const getAuthIdToken = async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    try {
      return await firebaseUser.getIdToken();
    } catch {
      return null;
    }
  };

  const expireReservation = (reservationId: string) => {
    const target = publicEventReservationsRef.current.find((r) => r.id === reservationId);
    if (!target || target.status !== 'pendiente_pago') {
      return;
    }

    const updatedRes: PublicEventReservation = { ...target, status: 'expirada' as const };
    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === reservationId && res.status === 'pendiente_pago' ? updatedRes : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    if (firebaseUser) {
      const parentEvent = eventProposalsRef.current.find((e) => e.id === target.eventId);
      syncReservationSpectatorUpdate(updatedRes, parentEvent, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    if (target.userEmail) {
      sendReservationExpiredEmail({
        userEmail: target.userEmail,
        userName: target.userName,
        eventTitle: target.eventTitle,
        venueName: target.venueName,
        partySize: target.partySize,
        targetEntityId: target.userId,
      });
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}-exp`,
        title: '⌛ Reserva Expirada por Tiempo',
        message: `Se agotaron los 8 minutos de tolerancia para abonar tu reserva en "${target.venueName}".`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'espectador',
        targetEntityId: target.userId,
        targetEmail: target.userEmail,
      },
      ...prev,
    ]);
  };

  const rejectReservationPayment = (reservationId: string, reason: string) => {
    const target = publicEventReservationsRef.current.find((r) => r.id === reservationId);
    if (!target) return;

    const previousStatus = target.status;
    const updatedRes: PublicEventReservation = {
      ...target,
      status: 'cancelada' as const,
      rejectionReason: reason,
    };

    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === reservationId ? updatedRes : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    let updatedEventForCloud: EventProposal | undefined;
    const parentEvent = eventProposalsRef.current.find((e) => e.id === target.eventId);
    if (previousStatus === 'confirmada') {
      const nextEvents = eventProposalsRef.current.map((ev) => {
        if (ev.id === target.eventId) {
          const updatedEv = restoreCapacityOnReservationRelease(ev, target.partySize, previousStatus);
          updatedEventForCloud = updatedEv;
          return updatedEv;
        }
        return ev;
      });
      if (updatedEventForCloud) {
        recordPendingCapacityOverride(updatedEventForCloud);
      }
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
    }

    if (firebaseUser) {
      syncReservationBarUpdate(updatedRes, updatedEventForCloud || parentEvent, firebaseUser.uid)
        .then(() => {
          if (updatedEventForCloud) {
            return syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid, {
              seatDelta: target.partySize,
            }).then((capRes) => applyCloudCapacityResult(target.eventId, capRes));
          }
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '⚠️ Comprobante de Pago Rechazado',
        message: `El anfitrión no aceptó el comprobante: "${reason}".`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'espectador',
        targetEntityId: target.userId,
        targetEmail: target.userEmail,
      },
      ...prev,
    ]);
  };

  const checkInReservation = (
    qrCodeOrReservationId: string
  ): { success: boolean; message: string; reservation?: PublicEventReservation } => {
    const clean = qrCodeOrReservationId.trim().toUpperCase();
    const res = publicEventReservationsRef.current.find(
      (r) =>
        r.id === qrCodeOrReservationId ||
        r.qrTicketCode === qrCodeOrReservationId ||
        r.eventCode.toUpperCase() === clean ||
        (r.qrTicketCode && r.qrTicketCode.toUpperCase().includes(clean)) ||
        r.id.toUpperCase().endsWith(clean)
    );

    if (!res) {
      return {
        success: false,
        message: 'Código de entrada o QR no encontrado en DeGira.',
      };
    }

    if (res.status !== 'confirmada') {
      return {
        success: false,
        message: `La reserva está en estado "${res.status}" (pago no confirmado por el anfitrión).`,
        reservation: res,
      };
    }

    if (res.checkInStatus === 'checked_in') {
      return {
        success: false,
        message: `⚠️ ENTRADA YA UTILIZADA. Ingreso previo registrado a las ${res.checkedInAt || 'horario anterior'}.`,
        reservation: res,
      };
    }

    const checkInTime = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    const updatedRes: PublicEventReservation = {
      ...res,
      checkInStatus: 'checked_in',
      checkedInAt: checkInTime,
    };

    const nextReservations = publicEventReservationsRef.current.map((r) =>
      r.id === res.id ? updatedRes : r
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    const evCheckIn = eventProposalsRef.current.find((e) => e.id === res.eventId);

    if (firebaseUser) {
      syncReservationBarUpdate(updatedRes, evCheckIn, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }
    const isMusicianDirectOwner = Boolean(
      evCheckIn?.isDirectEvent && evCheckIn.directCreatorRole === 'musico' && evCheckIn.directCreatorId
    );
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '🚪 Check-in en Puerta Registrado',
        message: `Ingresó ${res.userName} (${res.partySize} ${res.partySize === 1 ? 'persona' : 'personas'}) a ${res.venueName}.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: isMusicianDirectOwner ? 'musico' : 'bar',
        targetEntityId: isMusicianDirectOwner ? evCheckIn!.directCreatorId : res.venueId,
      },
      ...prev,
    ]);

    return {
      success: true,
      message: `✅ Ingreso Autorizado: ${res.userName} (${res.partySize} ${res.partySize === 1 ? 'persona' : 'personas'}). ¡Bienvenidos a ${res.venueName}!`,
      reservation: updatedRes,
    };
  };

  const joinEventWaitlist = (proposalId: string, email: string): { success: boolean; message: string } => {
    const target = eventProposalsRef.current.find((e) => e.id === proposalId);
    if (!target) return { success: false, message: 'Evento no encontrado' };

    const tokenId = activePublicUserId || `wl-${Date.now()}`;
    let updatedEventForCloud: EventProposal | undefined;
    const entry = firebaseUser ? tokenId : email;
    const nextEvents = eventProposalsRef.current.map((ev) => {
      if (ev.id === proposalId) {
        const list = ev.waitlist || [];
        if (!list.includes(entry)) {
          const updatedEv = { ...ev, waitlist: [...list, entry] };
          updatedEventForCloud = updatedEv;
          return updatedEv;
        }
      }
      return ev;
    });
    if (updatedEventForCloud) {
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
    }

    if (firebaseUser && updatedEventForCloud) {
      syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '🎟️ Anotado en Lista de Espera',
        message: `Te anotaste para "${target.title}". Te avisaremos si se libera un cupo por expiración.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'espectador',
        targetEntityId: activePublicUserId,
        targetEmail: resolvePublicUserEmail(activePublicUserId, publicUsers),
      },
      ...prev,
    ]);

    return { success: true, message: '¡Te anotaste con éxito en la lista de espera!' };
  };

  const addSpectatorBenefit = (benefit: SpectatorBenefit) => {
    setSpectatorBenefits((prev) => [benefit, ...prev]);
  };

  const submitReview360 = (reviewData: Omit<EventReview360, 'id' | 'createdAt'>) => {
    const isDuplicate = reviews360Ref.current.some(
      (r) =>
        r.eventId === reviewData.eventId &&
        r.fromRole === reviewData.fromRole &&
        r.fromUserId === reviewData.fromUserId &&
        r.toType === reviewData.toType &&
        r.toId === reviewData.toId
    );
    if (isDuplicate) return;

    const newRev: EventReview360 = {
      ...reviewData,
      id: `rev360-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
    };
    setReviews360((prev) => [newRev, ...prev]);

    if (firebaseUser) {
      const parentEvent = eventProposalsRef.current.find((e) => e.id === newRev.eventId);
      syncReview360Create(newRev, parentEvent, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    if (reviewData.fromRole === 'espectador' && reviewData.toType === 'venue') {
      const reward: SpectatorBenefit = {
        badge: 'Espectador Frecuente Porteño',
        promoCode: `DEGIRA-NOCHE-${Math.floor(100 + Math.random() * 900)}`,
        discountPercent: 15,
        earnedAt: new Date().toLocaleDateString('es-AR'),
      };
      setSpectatorBenefits((prev) => [reward, ...prev]);
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '⭐ Calificación 360° registrada',
        message: `Gracias por calificar a "${reviewData.toName}". ${reviewData.fromRole === 'espectador' ? '¡Desbloqueaste un cupón de 15% de descuento!' : ''}`,
        timestamp: 'Recién',
        read: false,
        type: 'review',
        targetRole: reviewData.fromRole,
        targetEntityId: reviewData.fromUserId,
      },
      ...prev,
    ]);
  };

  const fireServerOpportunityVerification = (endpoint: string, payload: Record<string, any>) => {
    const hasLiveBackend =
      typeof window !== 'undefined' &&
      window.location.href !== 'http://localhost/' &&
      window.location.protocol.startsWith('http');
    if (!hasLiveBackend || typeof fetch !== 'function') return;
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  const createMusicianOpportunity = (
    input: Omit<
      CreateOpportunityInput,
      'musicianId' | 'musicianName' | 'musicianAvatar' | 'musicianRatingSnapshot' | 'ownerUid'
    >
  ): { ok: boolean; opportunity?: MusicianOpportunity; message?: string } => {
    if (role !== 'musico' || !currentMusician) {
      return { ok: false, message: 'Ingresá con una cuenta de Músico para crear una oportunidad.' };
    }
    const fullInput: CreateOpportunityInput = {
      ...input,
      musicianId: currentMusician.id,
      musicianName: currentMusician.stageName,
      musicianAvatar: currentMusician.avatarUrl,
      musicianRatingSnapshot: {
        rating: currentMusician.rating,
        reviewCount: currentMusician.reviewCount,
      },
      ...(firebaseUser ? { ownerUid: firebaseUser.uid } : {}),
    };
    const res = createMusicianOpportunityState({
      input: fullInput,
      actorMusicianId: currentMusician.id,
    });
    if (!res.ok || !res.opportunity) {
      return { ok: false, message: res.reason || 'No se pudo crear la oportunidad.' };
    }
    const createdOpp = res.opportunity;
    const nextOpps = [createdOpp, ...musicianOpportunitiesRef.current];
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    fireServerOpportunityVerification('/api/opportunities/validate-create', {
      input: fullInput,
      actorMusicianId: currentMusician.id,
    });

    if (firebaseUser) {
      syncMusicianOpportunityCreate(createdOpp, firebaseUser.uid).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-opp-create'),
        title: createdOpp.status === 'publicada' ? '🎤 Oportunidad publicada para anfitriones' : '📝 Borrador de oportunidad guardado',
        message:
          createdOpp.status === 'publicada'
            ? `"${createdOpp.title}" (${createdOpp.desiredDate}) ya puede recibir propuestas de anfitriones habilitados. No aparece en Cartelera.`
            : `"${createdOpp.title}" se guardó como borrador privado.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'musico',
        targetEntityId: currentMusician.id,
      },
      ...prev,
    ]);

    if (createdOpp.status === 'publicada') {
      sendPushNotification({
        title: '🎤 Nueva oportunidad musical disponible',
        body: `${currentMusician.stageName} busca anfitrión para "${createdOpp.title}" (${createdOpp.desiredDate}).`,
        targetRole: 'bar',
        url: '/#convocatorias',
      });
    }

    return { ok: true, opportunity: createdOpp };
  };

  const publishMusicianOpportunity = (opportunityId: string): { ok: boolean; message?: string } => {
    if (role !== 'musico' || !currentMusician) {
      return { ok: false, message: 'Solo el músico creador puede publicar esta oportunidad.' };
    }
    const target = musicianOpportunitiesRef.current.find((o) => o.id === opportunityId);
    if (!target) return { ok: false, message: 'Oportunidad no encontrada.' };

    const res = publishMusicianOpportunityTransition({
      opportunity: target,
      actorMusicianId: currentMusician.id,
      actorName: currentMusician.stageName,
    });
    if (!res.ok || !res.updatedOpportunity) {
      return { ok: false, message: res.reason };
    }

    const updatedOpp = res.updatedOpportunity;
    const nextOpps = musicianOpportunitiesRef.current.map((o) =>
      o.id === opportunityId ? updatedOpp : o
    );
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    fireServerOpportunityVerification('/api/opportunities/validate-publish', {
      opportunity: target,
      actorMusicianId: currentMusician.id,
      actorName: currentMusician.stageName,
    });

    if (firebaseUser) {
      syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, false).catch(() =>
        setCloudSyncStatus('error')
      );
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-opp-pub'),
        title: '📣 Oportunidad publicada para anfitriones',
        message: `"${updatedOpp.title}" ya está visible para anfitriones. Aún no es un evento confirmado ni figura en Cartelera.`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'musico',
        targetEntityId: currentMusician.id,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const withdrawMusicianOpportunity = (
    opportunityId: string,
    reason?: string
  ): { ok: boolean; message?: string } => {
    if (role !== 'musico' || !currentMusician) {
      return { ok: false, message: 'Solo el músico creador puede retirar esta oportunidad.' };
    }
    const target = musicianOpportunitiesRef.current.find((o) => o.id === opportunityId);
    if (!target) return { ok: false, message: 'Oportunidad no encontrada.' };

    const res = withdrawMusicianOpportunityTransition({
      opportunity: target,
      proposals: barOpportunityProposalsRef.current,
      actorMusicianId: currentMusician.id,
      actorName: currentMusician.stageName,
      reason,
    });
    if (!res.ok || !res.updatedOpportunity || !res.updatedProposals) {
      return { ok: false, message: res.reason };
    }

    const updatedOpp = res.updatedOpportunity;
    const nextOpps = musicianOpportunitiesRef.current.map((o) =>
      o.id === opportunityId ? updatedOpp : o
    );
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    const changedProps = res.updatedProposals.filter(
      (p, idx) => p !== barOpportunityProposalsRef.current[idx]
    );
    barOpportunityProposalsRef.current = res.updatedProposals;
    setBarOpportunityProposals(res.updatedProposals);

    if (firebaseUser) {
      syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, false).catch(() =>
        setCloudSyncStatus('error')
      );
      changedProps.forEach((p) => {
        syncBarOpportunityProposalUpdate(p, firebaseUser.uid).catch(() => {});
      });
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-opp-ret'),
        title: '📦 Oportunidad retirada y archivada',
        message: `Retiraste "${updatedOpp.title}". Quedó archivada para todos sin admitir nuevas propuestas.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: currentMusician.id,
      },
      ...changedProps.map((p) => ({
        id: makeUniqueId('notif-bar-opp-ret'),
        title: '📦 Oportunidad archivada por el músico',
        message: `${updatedOpp.musicianName} retiró "${updatedOpp.title}". La oportunidad quedó archivada para todos.`,
        timestamp: 'Recién',
        read: false,
        type: 'system' as const,
        targetRole: 'bar' as const,
        targetEntityId: p.venueId,
      })),
      ...prev,
    ]);

    return { ok: true };
  };

  const closeOpportunityWithoutAgreement = (
    opportunityId: string,
    reason?: string
  ): { ok: boolean; message?: string } => {
    if (role !== 'musico' || !currentMusician) {
      return { ok: false, message: 'Solo el músico creador puede cerrar esta oportunidad.' };
    }
    const target = musicianOpportunitiesRef.current.find((o) => o.id === opportunityId);
    if (!target) return { ok: false, message: 'Oportunidad no encontrada.' };

    const res = closeOpportunityWithoutAgreementTransition({
      opportunity: target,
      proposals: barOpportunityProposalsRef.current,
      actorMusicianId: currentMusician.id,
      actorName: currentMusician.stageName,
      reason,
    });
    if (!res.ok || !res.updatedOpportunity || !res.updatedProposals) {
      return { ok: false, message: res.reason };
    }

    const updatedOpp = res.updatedOpportunity;
    const nextOpps = musicianOpportunitiesRef.current.map((o) =>
      o.id === opportunityId ? updatedOpp : o
    );
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    const changedProps = res.updatedProposals.filter(
      (p, idx) => p !== barOpportunityProposalsRef.current[idx]
    );
    barOpportunityProposalsRef.current = res.updatedProposals;
    setBarOpportunityProposals(res.updatedProposals);

    if (firebaseUser) {
      syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, false).catch(() =>
        setCloudSyncStatus('error')
      );
      changedProps.forEach((p) => {
        syncBarOpportunityProposalUpdate(p, firebaseUser.uid).catch(() => {});
      });
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-opp-close'),
        title: '🔒 Oportunidad cerrada sin acuerdo',
        message: `Cerraste "${updatedOpp.title}" conservando la trazabilidad histórica.`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: currentMusician.id,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const submitBarOpportunityProposal = (params: {
    opportunityId: string;
    venueId: string;
    proposedDate: string;
    proposedStartTime: string;
    proposedEndTime: string;
    publicEntryMode: PublicEntryMode;
    ticketPriceARS: number;
    economicTerms: EconomicTerms;
    additionalConditions: string;
    expiresAt: string;
    note?: string;
    barDecision?: 'aceptar_todo' | 'contraofertar_pago';
  }): { ok: boolean; proposal?: BarOpportunityProposal; message?: string } => {
    if (role !== 'bar') {
      return { ok: false, message: 'Solo una cuenta de Anfitrión puede enviar propuestas.' };
    }
    const opp = musicianOpportunitiesRef.current.find((o) => o.id === params.opportunityId);
    if (!opp) return { ok: false, message: 'Oportunidad no encontrada.' };

    const targetVenue = ownedVenues.find((v) => v.id === params.venueId);
    if (!targetVenue) {
      return { ok: false, message: 'Debés elegir un local propio habilitado.' };
    }

    const ownedIds = new Set(ownedVenues.map((v) => v.id));
    const res = submitBarProposalTransition({
      opportunity: opp,
      venue: targetVenue,
      barOwnerId: resolvedBarOwnerId,
      barOwnerName: targetVenue.name,
      ...(firebaseUser ? { ownerUid: firebaseUser.uid } : {}),
      ownedVenueIds: ownedIds,
      proposedDate: params.proposedDate,
      proposedStartTime: params.proposedStartTime,
      proposedEndTime: params.proposedEndTime,
      publicEntryMode: params.publicEntryMode,
      ticketPriceARS: params.ticketPriceARS,
      economicTerms: params.economicTerms,
      additionalConditions: params.additionalConditions,
      expiresAt: params.expiresAt,
      note: params.note,
      barDecision: params.barDecision,
      eventProposals: eventProposalsRef.current,
      existingProposals: barOpportunityProposalsRef.current,
    });

    if (!res.ok || !res.proposal || !res.updatedOpportunity) {
      return { ok: false, message: res.reason };
    }

    const createdProposal = res.proposal;
    const updatedOpp = res.updatedOpportunity;

    const nextProps = [createdProposal, ...barOpportunityProposalsRef.current];
    barOpportunityProposalsRef.current = nextProps;
    setBarOpportunityProposals(nextProps);

    const nextOpps = musicianOpportunitiesRef.current.map((o) =>
      o.id === opp.id ? updatedOpp : o
    );
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    fireServerOpportunityVerification('/api/opportunities/validate-proposal', {
      opportunity: opp,
      venue: targetVenue,
      barOwnerId: resolvedBarOwnerId,
      barOwnerName: targetVenue.name,
      ownedVenueIds: Array.from(ownedIds),
      proposedDate: params.proposedDate,
      proposedStartTime: params.proposedStartTime,
      proposedEndTime: params.proposedEndTime,
      publicEntryMode: params.publicEntryMode,
      ticketPriceARS: params.ticketPriceARS,
      economicTerms: params.economicTerms,
      additionalConditions: params.additionalConditions,
      expiresAt: params.expiresAt,
      note: params.note,
      barDecision: params.barDecision,
      eventProposals: eventProposalsRef.current,
    });

    if (firebaseUser) {
      syncBarOpportunityProposalCreate(createdProposal, firebaseUser.uid)
        .then(() => syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, true))
        .catch(() => setCloudSyncStatus('error'));
    }

    const econSummary = formatEconomicTermsSummary(createdProposal.economicTerms);

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-bprop-mus'),
        title: '🏢 ¡Propuesta de anfitrión recibida!',
        message: `${targetVenue.name} envió una propuesta (${createdProposal.proposedDate} · ${econSummary}) para tu oportunidad "${opp.title}".`,
        timestamp: 'Recién',
        read: false,
        type: 'offer',
        targetRole: 'musico',
        targetEntityId: opp.musicianId,
      },
      {
        id: makeUniqueId('notif-bprop-bar'),
        title: '📤 Propuesta enviada al músico',
        message: `Enviaste una propuesta de ${targetVenue.name} para "${opp.title}" (${econSummary}).`,
        timestamp: 'Recién',
        read: false,
        type: 'application',
        targetRole: 'bar',
        targetEntityId: targetVenue.id,
      },
      ...prev,
    ]);

    sendPushNotification({
      title: '🏢 Nueva propuesta de anfitrión',
      body: `${targetVenue.name} quiere organizar "${opp.title}" (${econSummary}).`,
      targetRole: 'musico',
      url: '/#convocatorias',
    });

    return { ok: true, proposal: createdProposal };
  };

  const counterBarOpportunityProposal = (params: {
    proposalId: string;
    proposedDate: string;
    proposedStartTime: string;
    proposedEndTime: string;
    publicEntryMode: PublicEntryMode;
    ticketPriceARS: number;
    economicTerms: EconomicTerms;
    additionalConditions: string;
    expiresAt?: string;
    note: string;
  }): { ok: boolean; proposal?: BarOpportunityProposal; message?: string } => {
    const proposal = barOpportunityProposalsRef.current.find((p) => p.id === params.proposalId);
    if (!proposal) return { ok: false, message: 'Propuesta no encontrada.' };
    const opp = musicianOpportunitiesRef.current.find((o) => o.id === proposal.opportunityId);
    if (!opp) return { ok: false, message: 'Oportunidad asociada no encontrada.' };

    if (role !== 'bar' && role !== 'musico') {
      return { ok: false, message: 'Solo músicos o anfitriones pueden contraofertar.' };
    }
    const actor: 'bar' | 'musico' = role;
    const actorId = actor === 'musico' ? currentMusician?.id || '' : resolvedBarOwnerId;
    const actorName = actor === 'musico' ? currentMusician?.stageName || 'Músico' : proposal.venueName;

    const res = counterBarProposalTransition({
      opportunity: opp,
      proposal,
      actor,
      actorId,
      actorName,
      proposedDate: params.proposedDate,
      proposedStartTime: params.proposedStartTime,
      proposedEndTime: params.proposedEndTime,
      publicEntryMode: params.publicEntryMode,
      ticketPriceARS: params.ticketPriceARS,
      economicTerms: params.economicTerms,
      additionalConditions: params.additionalConditions,
      expiresAt: params.expiresAt,
      note: params.note,
      eventProposals: eventProposalsRef.current,
    });

    if (!res.ok || !res.updatedProposal || !res.updatedOpportunity) {
      return { ok: false, message: res.reason };
    }

    const updatedProp = res.updatedProposal;
    const updatedOpp = res.updatedOpportunity;

    const nextProps = barOpportunityProposalsRef.current.map((p) =>
      p.id === proposal.id ? updatedProp : p
    );
    barOpportunityProposalsRef.current = nextProps;
    setBarOpportunityProposals(nextProps);

    const nextOpps = musicianOpportunitiesRef.current.map((o) =>
      o.id === opp.id ? updatedOpp : o
    );
    musicianOpportunitiesRef.current = nextOpps;
    setMusicianOpportunities(nextOpps);

    fireServerOpportunityVerification('/api/opportunities/validate-counter', {
      opportunity: opp,
      proposal,
      actor,
      actorId,
      actorName,
      proposedDate: params.proposedDate,
      proposedStartTime: params.proposedStartTime,
      proposedEndTime: params.proposedEndTime,
      publicEntryMode: params.publicEntryMode,
      ticketPriceARS: params.ticketPriceARS,
      economicTerms: params.economicTerms,
      additionalConditions: params.additionalConditions,
      expiresAt: params.expiresAt,
      note: params.note,
      eventProposals: eventProposalsRef.current,
    });

    if (firebaseUser) {
      syncBarOpportunityProposalUpdate(updatedProp, firebaseUser.uid)
        .then(() => syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, actor === 'bar'))
        .catch(() => setCloudSyncStatus('error'));
    }

    const econSummary = formatEconomicTermsSummary(updatedProp.economicTerms);

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-counter-target'),
        title: `💬 Contraoferta v${updatedProp.currentVersion}`,
        message: `${actorName} envió contraoferta v${updatedProp.currentVersion} (${updatedProp.proposedDate} · ${econSummary}) en "${opp.title}".`,
        timestamp: 'Recién',
        read: false,
        type: 'offer',
        targetRole: actor === 'musico' ? 'bar' : 'musico',
        targetEntityId: actor === 'musico' ? updatedProp.venueId : opp.musicianId,
      },
      ...prev,
    ]);

    sendPushNotification({
      title: `💬 Contraoferta v${updatedProp.currentVersion}`,
      body: `${actorName} actualizó condiciones en "${opp.title}" (${econSummary}).`,
      targetRole: actor === 'musico' ? 'bar' : 'musico',
      url: '/#acuerdos',
    });

    return { ok: true, proposal: updatedProp };
  };

  const rejectBarOpportunityProposal = (
    proposalId: string,
    reason?: string
  ): { ok: boolean; message?: string } => {
    const proposal = barOpportunityProposalsRef.current.find((p) => p.id === proposalId);
    if (!proposal) return { ok: false, message: 'Propuesta no encontrada.' };
    const opp = musicianOpportunitiesRef.current.find((o) => o.id === proposal.opportunityId);
    if (!opp) return { ok: false, message: 'Oportunidad asociada no encontrada.' };
    if (role !== 'bar' && role !== 'musico') {
      return { ok: false, message: 'Sin permiso para rechazar.' };
    }
    const actor: 'bar' | 'musico' = role;
    const actorId = actor === 'musico' ? currentMusician?.id || '' : resolvedBarOwnerId;
    const actorName = actor === 'musico' ? currentMusician?.stageName || 'Músico' : proposal.venueName;

    const res = rejectBarProposalTransition({
      opportunity: opp,
      proposal,
      actor,
      actorId,
      actorName,
      reason,
    });
    if (!res.ok || !res.updatedProposal || !res.updatedOpportunity) {
      return { ok: false, message: res.reason };
    }

    const updatedProp = res.updatedProposal;
    const updatedOpp = res.updatedOpportunity;
    barOpportunityProposalsRef.current = barOpportunityProposalsRef.current.map((p) =>
      p.id === proposalId ? updatedProp : p
    );
    setBarOpportunityProposals(barOpportunityProposalsRef.current);

    musicianOpportunitiesRef.current = musicianOpportunitiesRef.current.map((o) =>
      o.id === opp.id ? updatedOpp : o
    );
    setMusicianOpportunities(musicianOpportunitiesRef.current);

    if (firebaseUser) {
      syncBarOpportunityProposalUpdate(updatedProp, firebaseUser.uid)
        .then(() => syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, actor === 'bar'))
        .catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-rej-prop'),
        title: '❌ Propuesta rechazada',
        message: `${actorName} rechazó la propuesta v${updatedProp.currentVersion} para "${opp.title}".`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: actor === 'musico' ? 'bar' : 'musico',
        targetEntityId: actor === 'musico' ? updatedProp.venueId : opp.musicianId,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const withdrawBarOpportunityProposal = (
    proposalId: string,
    reason?: string
  ): { ok: boolean; message?: string } => {
    if (role !== 'bar') {
      return { ok: false, message: 'Solo el anfitrión emisor puede retirar su propuesta.' };
    }
    const proposal = barOpportunityProposalsRef.current.find((p) => p.id === proposalId);
    if (!proposal) return { ok: false, message: 'Propuesta no encontrada.' };
    const opp = musicianOpportunitiesRef.current.find((o) => o.id === proposal.opportunityId);
    if (!opp) return { ok: false, message: 'Oportunidad asociada no encontrada.' };

    const res = withdrawBarProposalTransition({
      opportunity: opp,
      proposal,
      barOwnerId: resolvedBarOwnerId,
      actorName: proposal.venueName,
      reason,
    });
    if (!res.ok || !res.updatedProposal || !res.updatedOpportunity) {
      return { ok: false, message: res.reason };
    }

    const updatedProp = res.updatedProposal;
    const updatedOpp = res.updatedOpportunity;
    barOpportunityProposalsRef.current = barOpportunityProposalsRef.current.map((p) =>
      p.id === proposalId ? updatedProp : p
    );
    setBarOpportunityProposals(barOpportunityProposalsRef.current);

    musicianOpportunitiesRef.current = musicianOpportunitiesRef.current.map((o) =>
      o.id === opp.id ? updatedOpp : o
    );
    setMusicianOpportunities(musicianOpportunitiesRef.current);

    if (firebaseUser) {
      syncBarOpportunityProposalUpdate(updatedProp, firebaseUser.uid)
        .then(() => syncMusicianOpportunityUpdate(updatedOpp, firebaseUser.uid, true))
        .catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-wd-prop'),
        title: '↩️ Propuesta retirada por el anfitrión',
        message: `${proposal.venueName} retiró su propuesta para "${opp.title}".`,
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'musico',
        targetEntityId: opp.musicianId,
      },
      ...prev,
    ]);

    return { ok: true };
  };

  const acceptBarOpportunityProposalVersion = (
    proposalId: string,
    targetVersion: number
  ): { ok: boolean; bilaterallyConfirmed?: boolean; createdEvent?: EventProposal; message?: string } => {
    const proposal = barOpportunityProposalsRef.current.find((p) => p.id === proposalId);
    if (!proposal) return { ok: false, message: 'Propuesta no encontrada.' };
    const opp = musicianOpportunitiesRef.current.find((o) => o.id === proposal.opportunityId);
    if (!opp) return { ok: false, message: 'Oportunidad asociada no encontrada.' };
    if (role !== 'bar' && role !== 'musico') {
      return { ok: false, message: 'Solo el músico o el anfitrión pueden aceptar condiciones.' };
    }

    const actor: 'bar' | 'musico' = role;
    const actorId = actor === 'musico' ? currentMusician?.id || '' : resolvedBarOwnerId;
    const actorName = actor === 'musico' ? currentMusician?.stageName || 'Músico' : proposal.venueName;
    const targetVenue =
      venuesRef.current.find((v) => v.id === proposal.venueId) ||
      buildFallbackVenueProfile(proposal.venueId, proposal.barOwnerId, proposal.venueName);
    const allForOpp = barOpportunityProposalsRef.current.filter((p) => p.opportunityId === opp.id);

    const res = acceptProposalVersionTransition({
      opportunity: opp,
      proposal,
      allProposalsForOpportunity: allForOpp,
      actor,
      actorId,
      actorName,
      targetVersion,
      venue: targetVenue,
      eventProposals: eventProposalsRef.current,
    });

    if (!res.ok) {
      if (res.updatedProposal) {
        barOpportunityProposalsRef.current = barOpportunityProposalsRef.current.map((p) =>
          p.id === proposalId ? res.updatedProposal! : p
        );
        setBarOpportunityProposals(barOpportunityProposalsRef.current);
        if (firebaseUser) {
          syncBarOpportunityProposalUpdate(res.updatedProposal, firebaseUser.uid).catch(() => {});
        }
      }
      return { ok: false, message: res.reason };
    }

    fireServerOpportunityVerification('/api/opportunities/confirm-bilateral', {
      opportunity: opp,
      proposal,
      allProposalsForOpportunity: allForOpp,
      actor,
      actorId,
      actorName,
      targetVersion,
      venue: targetVenue,
      eventProposals: eventProposalsRef.current,
    });

    if (!res.bilaterallyConfirmed && res.updatedOpportunity && res.updatedProposal) {
      const partialProp = res.updatedProposal;
      const selectedOpp = res.updatedOpportunity;
      barOpportunityProposalsRef.current = barOpportunityProposalsRef.current.map((p) =>
        p.id === proposalId ? partialProp : p
      );
      setBarOpportunityProposals(barOpportunityProposalsRef.current);

      musicianOpportunitiesRef.current = musicianOpportunitiesRef.current.map((o) =>
        o.id === opp.id ? selectedOpp : o
      );
      setMusicianOpportunities(musicianOpportunitiesRef.current);

      if (firebaseUser) {
        syncBarOpportunityProposalUpdate(partialProp, firebaseUser.uid)
          .then(() => syncMusicianOpportunityUpdate(selectedOpp, firebaseUser.uid, actor === 'bar'))
          .catch(() => setCloudSyncStatus('error'));
      }

      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-partial-acc'),
          title: '🤝 Aceptación parcial registrada',
          message: `${actorName} aceptó la versión v${targetVersion} en "${opp.title}". Falta la confirmación final de la contraparte.`,
          timestamp: 'Recién',
          read: false,
          type: 'offer',
          targetRole: actor === 'musico' ? 'bar' : 'musico',
          targetEntityId: actor === 'musico' ? partialProp.venueId : opp.musicianId,
        },
        ...prev,
      ]);

      return { ok: true, bilaterallyConfirmed: false };
    }

    if (
      res.bilaterallyConfirmed &&
      res.updatedOpportunity &&
      res.updatedProposal &&
      res.createdEvent
    ) {
      const confirmedOpp = res.updatedOpportunity;
      const confirmedProp = res.updatedProposal;
      const competingMap = new Map(
        (res.updatedCompetingProposals || [confirmedProp]).map((p) => [p.id, p])
      );
      const createdEv = res.createdEvent;

      barOpportunityProposalsRef.current = barOpportunityProposalsRef.current.map((p) =>
        competingMap.get(p.id) || p
      );
      setBarOpportunityProposals(barOpportunityProposalsRef.current);

      musicianOpportunitiesRef.current = musicianOpportunitiesRef.current.map((o) =>
        o.id === opp.id ? confirmedOpp : o
      );
      setMusicianOpportunities(musicianOpportunitiesRef.current);

      eventProposalsRef.current = [createdEv, ...eventProposalsRef.current];
      setEventProposals(eventProposalsRef.current);

      if (firebaseUser) {
        syncEventProposalCreate(createdEv, firebaseUser.uid)
          .then(() =>
            Promise.all(
              Array.from(competingMap.values()).map((p) =>
                syncBarOpportunityProposalUpdate(p, firebaseUser.uid)
              )
            )
          )
          .then(() => syncMusicianOpportunityUpdate(confirmedOpp, firebaseUser.uid, actor === 'bar'))
          .catch(() => setCloudSyncStatus('error'));
      }

      const econSummary = formatEconomicTermsSummary(confirmedProp.economicTerms);

      setNotifications((prev) => [
        {
          id: makeUniqueId('notif-bilateral-bar'),
          title: '🎉 ¡Evento Confirmado — Listo para Publicar!',
          message: `Acuerdo bilateral v${targetVersion} con ${opp.musicianName} para "${createdEv.title}" (${createdEv.date}, ${econSummary}). Ya está listo para publicar en Cartelera.`,
          timestamp: 'Recién',
          read: false,
          type: 'confirmed',
          targetRole: 'bar',
          targetEntityId: targetVenue.id,
        },
        {
          id: makeUniqueId('notif-bilateral-mus'),
          title: '🎉 ¡Evento Confirmado — Ya podés publicarlo!',
          message: `Confirmaste "${createdEv.title}" con ${targetVenue.name} para el ${createdEv.date} (${econSummary}). Podés publicarlo en Cartelera desde Mis Oportunidades.`,
          timestamp: 'Recién',
          read: false,
          type: 'confirmed',
          targetRole: 'musico',
          targetEntityId: opp.musicianId,
        },
        ...prev,
      ]);

      sendPushNotification({
        title: '🎉 ¡Acuerdo Bilateral Confirmado!',
        body: `"${createdEv.title}" en ${targetVenue.name} quedó confirmado (${econSummary}).`,
        targetRole: actor === 'musico' ? 'bar' : 'musico',
        url: '/#convocatorias',
      });

      return { ok: true, bilaterallyConfirmed: true, createdEvent: createdEv };
    }

    return { ok: false, message: 'No se pudo completar la confirmación.' };
  };

  const resetAllData = () => {
    localStorage.clear();
    try {
      localStorage.setItem(BLANK_SLATE_VERSION_KEY, '1');
      localStorage.setItem(CLOUD_PURGED_VERSION_KEY, '1');
      localStorage.setItem(EVENTS_PROPOSALS_RESET_VERSION_KEY, '1');
      localStorage.setItem(ACCOUNTS_LIGHTWEIGHT_RESET_VERSION_KEY, '1');
    } catch {
      // ignore
    }
    setRole('espectador');
    setActiveMusicianId('mus-1');
    setActiveVenueId('venue-1');
    setActiveBarAccountId('venue-1');
    setActivePublicUserId('user-pub-1');
    venuesRef.current = INITIAL_VENUES;
    setVenues(INITIAL_VENUES);
    setMusicians(INITIAL_MUSICIANS);
    setPublicUsers(INITIAL_PUBLIC_USERS);
    setVenueFiscalProfiles(DEFAULT_SEED_VENUE_FISCAL_PROFILES);
    setMusicianTrustProfiles(DEFAULT_SEED_MUSICIAN_TRUST_PROFILES);
    setOpenCalls(INITIAL_OPEN_CALLS);
    setMusicianAvailabilities(INITIAL_MUSICIAN_AVAILABILITIES);
    setLiveShows(INITIAL_LIVE_SHOWS);
    setReservations(INITIAL_SPECTATOR_RESERVATIONS);
    eventProposalsRef.current = [];
    setEventProposals([]);
    slotBidsRef.current = [];
    setSlotBids([]);
    publicEventReservationsRef.current = [];
    setPublicEventReservations([]);
    reviews360Ref.current = [];
    setReviews360([]);
    musicianOpportunitiesRef.current = [];
    setMusicianOpportunities([]);
    barOpportunityProposalsRef.current = [];
    setBarOpportunityProposals([]);
    setSpectatorBenefits([]);
    setStoredUserName('');
    setNotifications([]);
    if (firebaseUser) {
      clearCloudWorkspace(firebaseUser.uid).catch(() => {});
    }
  };

  const clearAllEvents = async (): Promise<{ ok: boolean; count: number }> => {
    const previousCount = eventProposalsRef.current.length;
    eventProposalsRef.current = [];
    setEventProposals([]);
    slotBidsRef.current = [];
    setSlotBids([]);
    publicEventReservationsRef.current = [];
    setPublicEventReservations([]);
    try {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}eventProposals`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}slotBids`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}publicEventReservations`);
      localStorage.removeItem('degira:cancel_alerts_sent:v1');
    } catch {
      // ignore
    }
    if (firebaseUser) {
      try {
        await clearHostEventsFromCloud(firebaseUser.uid);
      } catch {
        setCloudSyncStatus('error');
        return { ok: false, count: previousCount };
      }
    }
    setNotifications((prev) => [
      {
        id: makeUniqueId('notif-clear-events'),
        title: 'Eventos eliminados',
        message: 'Se borraron los eventos de prueba. Todos tus locales y datos de Mi Alta & Cobro siguen intactos.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'bar',
        targetEntityId: activeVenueId,
      },
      ...prev,
    ]);
    return { ok: true, count: previousCount };
  };

  const loginAsAccount = (account: TestAccount, options?: { remember24h?: boolean }) => {
    setRole(account.role);
    setUserDisplayName(account.displayName);
    if (account.role === 'bar') {
      const seedForVenue =
        DEFAULT_SEED_VENUE_FISCAL_PROFILES[account.entityId] ||
        DEFAULT_SEED_VENUE_FISCAL_PROFILES['venue-1'];
      const venuePhoto = resolveEventPhotoUrl(
        venueFiscalProfiles[account.entityId]?.photoUrl || seedForVenue?.photoUrl || account.avatarUrl,
        DEFAULT_BAR_PHOTO
      );
      const resolvedAlias =
        venueFiscalProfiles[account.entityId]?.payoutCbuOrAlias ||
        seedForVenue?.payoutCbuOrAlias;
      const testDetails = TEST_VENUE_DEFAULT_DETAILS[account.entityId];
      setVenues((prev) => {
        const exists = prev.some((v) => v.id === account.entityId);
        if (exists) {
          return prev.map((v) => {
            if (v.id !== account.entityId) return v;
            const patched = hydrateTestVenueDefaults(v);
            if (!patched.venueCbuAlias && resolvedAlias) {
              return { ...patched, venueCbuAlias: resolvedAlias };
            }
            return patched;
          });
        }
        const fallback = buildFallbackVenueProfile(
          account.entityId,
          account.entityId,
          account.displayName,
          venuePhoto
        );
        return [
          ...prev,
          {
            ...fallback,
            ...(seedForVenue?.address ? { address: seedForVenue.address } : {}),
            ...(seedForVenue?.neighborhood
              ? { neighborhood: seedForVenue.neighborhood as NeighborhoodBA }
              : {}),
            ...(seedForVenue?.capacity ? { capacity: seedForVenue.capacity } : {}),
            ...(resolvedAlias ? { venueCbuAlias: resolvedAlias } : {}),
            ...(testDetails
              ? {
                  backline: [...testDetails.backline],
                  acousticCharacteristics: testDetails.acousticCharacteristics,
                  hospitality: testDetails.hospitality,
                }
              : {}),
          },
        ];
      });
      setVenueFiscalProfiles((prev) => {
        if (prev[account.entityId]) {
          const seed = DEFAULT_SEED_VENUE_FISCAL_PROFILES[account.entityId];
          if (!seed) return prev;
          return {
            ...prev,
            [account.entityId]: mergeMissingSeedFields(seed, prev[account.entityId]),
          };
        }
        return {
          ...prev,
          [account.entityId]: createLightweightVenueRegistration({
            ...seedForVenue,
            venueId: account.entityId,
            ownerUserId: account.entityId,
            fallbackName: account.displayName,
            photoUrl: venuePhoto,
            payoutHolderName: seedForVenue?.payoutHolderName || account.displayName,
          }),
        };
      });
      setActiveBarAccountId(account.entityId);
      setActiveVenueId(account.entityId);
    } else if (account.role === 'musico') {
      const seedForMus =
        DEFAULT_SEED_MUSICIAN_TRUST_PROFILES[account.entityId] ||
        DEFAULT_SEED_MUSICIAN_TRUST_PROFILES['mus-1'];
      const musPhoto = resolveEventPhotoUrl(
        musicianTrustProfiles[account.entityId]?.photoUrl || seedForMus?.photoUrl || account.avatarUrl,
        DEFAULT_MUSICIAN_PHOTO
      );
      setMusicians((prev) => {
        const exists = prev.some((m) => m.id === account.entityId);
        if (exists) return prev;
        return [
          ...prev,
          buildFallbackMusicianProfile(account.entityId, account.displayName, musPhoto),
        ];
      });
      setMusicianTrustProfiles((prev) => {
        if (prev[account.entityId]) {
          const seed = DEFAULT_SEED_MUSICIAN_TRUST_PROFILES[account.entityId];
          if (!seed) return prev;
          return {
            ...prev,
            [account.entityId]: mergeMissingSeedFields(seed, prev[account.entityId]),
          };
        }
        return {
          ...prev,
          [account.entityId]: createLightweightMusicianRegistration({
            ...seedForMus,
            musicianId: account.entityId,
            ownerUserId: account.entityId,
            fallbackName: account.displayName,
            photoUrl: musPhoto,
            responsibleFullName: seedForMus?.responsibleFullName || account.displayName,
            payoutHolderName: seedForMus?.payoutHolderName || account.displayName,
          }),
        };
      });
      setActiveMusicianId(account.entityId);
    } else {
      setPublicUsers((prev) => {
        const exists = prev.some((u) => u.id === account.entityId);
        if (exists) return prev;
        return [...prev, buildFallbackPublicUserProfile(account.entityId, account.displayName, account.email)];
      });
      setActivePublicUserId(account.entityId);
    }
    saveActiveSession({
      role: account.role,
      userName: account.displayName,
      userEmail: account.email,
      remember24h: options?.remember24h !== false,
    });
    setLoginTriggerCount((c) => c + 1);
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: `¡Bienvenido, ${account.displayName}!`,
        message: `Sesión iniciada con la cuenta de prueba (${account.email}).`,
        timestamp: 'Recién',
        read: false,
        type: 'confirmed',
        targetRole: account.role,
        targetEntityId: account.entityId,
        targetEmail: account.email,
      },
      ...prev,
    ]);
  };

  const loginWithCustomAccount = (params: {
    role: UserRole;
    email: string;
    displayName: string;
    remember24h?: boolean;
    venueFiscalProfile?: Partial<VenueFiscalProfile>;
    musicianTrustProfile?: Partial<MusicianTrustProfile>;
  }) => {
    const cleanEmail = params.email.trim();
    const explicitName = params.displayName.trim();
    const fallbackName =
      explicitName ||
      cleanEmail.split('@')[0] ||
      (params.role === 'bar' ? 'Anfitrión DeGira' : params.role === 'musico' ? 'Músico DeGira' : 'Usuario Público');
    const entityId = resolveCustomAccountEntityId(params.role, cleanEmail, fallbackName);

    let resolvedDisplayName = fallbackName;

    if (params.role === 'musico') {
      const existing = musicians.find((m) => m.id === entityId);
      resolvedDisplayName = explicitName || existing?.stageName || fallbackName;
      const incomingMusPhoto = params.musicianTrustProfile
        ? resolveEventPhotoUrl(params.musicianTrustProfile.photoUrl, DEFAULT_MUSICIAN_PHOTO)
        : undefined;
      setMusicians((prev) => {
        const found = prev.find((m) => m.id === entityId);
        if (found) {
          const nextName = explicitName && found.stageName !== explicitName ? explicitName : found.stageName;
          const nextPhoto = incomingMusPhoto || found.avatarUrl;
          if (nextName !== found.stageName || (incomingMusPhoto && incomingMusPhoto !== found.avatarUrl)) {
            return prev.map((m) =>
              m.id === entityId
                ? {
                    ...m,
                    stageName: nextName,
                    avatarUrl: nextPhoto,
                    photos: incomingMusPhoto
                      ? [incomingMusPhoto, ...(m.photos || []).filter((p) => p && p !== incomingMusPhoto && p !== m.avatarUrl)]
                      : m.photos,
                  }
                : m
            );
          }
          return prev;
        }
        return [
          ...prev,
          buildFallbackMusicianProfile(entityId, resolvedDisplayName, incomingMusPhoto),
        ];
      });
      if (params.musicianTrustProfile) {
        const trustProfile: MusicianTrustProfile = createLightweightMusicianRegistration({
          ...params.musicianTrustProfile,
          musicianId: entityId,
          ownerUserId: entityId,
          fallbackName: resolvedDisplayName,
          photoUrl: incomingMusPhoto || DEFAULT_MUSICIAN_PHOTO,
          existing: musicianTrustProfiles[entityId],
        });
        setMusicianTrustProfiles((prev) => ({ ...prev, [entityId]: trustProfile }));
        if (firebaseUser) {
          syncMusicianTrustProfile(trustProfile, firebaseUser.uid).catch(() => {});
        }
      }
      setActiveMusicianId(entityId);
    } else if (params.role === 'bar') {
      const existing = venues.find((v) => v.id === entityId);
      resolvedDisplayName = explicitName || existing?.name || fallbackName;
      const incomingVenuePhoto = params.venueFiscalProfile
        ? resolveEventPhotoUrl(params.venueFiscalProfile.photoUrl, DEFAULT_BAR_PHOTO)
        : undefined;
      let createdVenue: VenueProfile | null = null;
      if (existing) {
        if (
          (explicitName && existing.name !== explicitName) ||
          (incomingVenuePhoto && incomingVenuePhoto !== existing.coverPhoto)
        ) {
          setVenues((prev) =>
            prev.map((v) =>
              v.id === entityId
                ? {
                    ...v,
                    name: explicitName || v.name,
                    ...(incomingVenuePhoto
                      ? {
                          coverPhoto: incomingVenuePhoto,
                          photos: [
                            incomingVenuePhoto,
                            ...(v.photos || []).filter(
                              (p) => p && p !== incomingVenuePhoto && p !== v.coverPhoto
                            ),
                          ],
                        }
                      : {}),
                  }
                : v
            )
          );
        }
      } else if (explicitName || params.venueFiscalProfile) {
        createdVenue = buildFallbackVenueProfile(
          entityId,
          entityId,
          resolvedDisplayName,
          incomingVenuePhoto
        );
        setVenues((prev) => [...prev, createdVenue!]);
      }
      if (params.venueFiscalProfile) {
        const fiscalProfile: VenueFiscalProfile = createLightweightVenueRegistration({
          ...params.venueFiscalProfile,
          venueId: entityId,
          ownerUserId: entityId,
          fallbackName: resolvedDisplayName,
          photoUrl: incomingVenuePhoto || DEFAULT_BAR_PHOTO,
          existing: venueFiscalProfiles[entityId],
        });
        setVenueFiscalProfiles((prev) => ({ ...prev, [entityId]: fiscalProfile }));
        setVenues((prev) =>
          prev.map((v) =>
            v.id === entityId
              ? {
                  ...v,
                  cancellationPolicy: fiscalProfile.defaultCancellationPolicy,
                  cuentaYOrdenEnabled: fiscalProfile.mandateAccepted,
                  venueCbuAlias: fiscalProfile.payoutCbuOrAlias,
                  ...(incomingVenuePhoto
                    ? {
                        coverPhoto: incomingVenuePhoto,
                        photos: [
                          incomingVenuePhoto,
                          ...(v.photos || []).filter(
                            (p) => p && p !== incomingVenuePhoto && p !== v.coverPhoto
                          ),
                        ],
                      }
                    : {}),
                }
              : v
          )
        );
        if (firebaseUser) {
          if (createdVenue) {
            syncVenueCreate(
              {
                ...createdVenue,
                cancellationPolicy: fiscalProfile.defaultCancellationPolicy,
                cuentaYOrdenEnabled: fiscalProfile.mandateAccepted,
                venueCbuAlias: fiscalProfile.payoutCbuOrAlias,
              },
              firebaseUser.uid
            ).catch(() => {});
          }
          syncVenueFiscalProfile(fiscalProfile, firebaseUser.uid).catch(() => {});
        }
      }
      setActiveBarAccountId(entityId);
      setActiveVenueId(entityId);
    } else {
      const existing = publicUsers.find((u) => u.id === entityId);
      resolvedDisplayName = explicitName || existing?.name || fallbackName;
      setPublicUsers((prev) => {
        const found = prev.find((u) => u.id === entityId);
        if (found) {
          if (explicitName && (found.name !== explicitName || (cleanEmail && found.email !== cleanEmail))) {
            return prev.map((u) =>
              u.id === entityId ? { ...u, name: explicitName, email: cleanEmail || u.email } : u
            );
          }
          return prev;
        }
        return [...prev, buildFallbackPublicUserProfile(entityId, resolvedDisplayName, cleanEmail)];
      });
      setActivePublicUserId(entityId);
    }

    setRole(params.role);
    setUserDisplayName(resolvedDisplayName);
    saveActiveSession({
      role: params.role,
      userName: resolvedDisplayName,
      userEmail: cleanEmail || `${entityId}@degira.com.ar`,
      remember24h: params.remember24h !== false,
    });
    setLoginTriggerCount((c) => c + 1);
  };

  const cancelPublicEventReservation = (reservationId: string) => {
    const target = publicEventReservationsRef.current.find((r) => r.id === reservationId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const previousStatus = target.status;
    const parentEvent = eventProposalsRef.current.find((e) => e.id === target.eventId);
    const eventStartMs = getEventStartDateTimeMs(target.eventDate, target.eventStartTime);
    const eventStartIso = Number.isFinite(eventStartMs)
      ? new Date(eventStartMs).toISOString()
      : nowIso;
    const appliedPolicy =
      parentEvent?.cancellationPolicy ||
      venueFiscalProfiles[target.venueId]?.defaultCancellationPolicy ||
      DEFAULT_CANCELLATION_POLICY;

    const isConfirmedPaid = previousStatus === 'confirmada' && target.totalARS > 0;
    const refundCalc = isConfirmedPaid
      ? calculateAirbnbTicketRefund({
          policy: appliedPolicy,
          ticketTotalARS: target.totalARS,
          eventStartIso,
          cancelledAtIso: nowIso,
          purchasedAtIso: target.mpPaidAt || target.createdAt,
          cancelledBy: 'buyer',
        })
      : null;

    const refundAmountARS = refundCalc?.refundAmountARS || 0;
    const refundStatus: PublicEventReservation['refundStatus'] =
      refundAmountARS <= 0
        ? 'none'
        : refundAmountARS >= target.totalARS
        ? 'full'
        : 'partial';

    const updatedRes: PublicEventReservation = {
      ...target,
      status: 'cancelada' as const,
      cancelledAt: nowIso,
      cancelledBy: 'buyer',
      ...(isConfirmedPaid ? { refundStatus, refundAmountARS } : {}),
    };

    const nextReservations = publicEventReservationsRef.current.map((res) =>
      res.id === reservationId ? updatedRes : res
    );
    publicEventReservationsRef.current = nextReservations;
    setPublicEventReservations(nextReservations);

    if (isConfirmedPaid && target.paymentMethod === 'mercadopago' && target.mpPaymentId && refundAmountARS > 0) {
      requestMercadoPagoRefund({
        paymentId: target.mpPaymentId,
        reservationId: target.id,
        amountARS: refundAmountARS,
        reason: refundCalc?.ruleApplied || 'Cancelación por el espectador',
      })
        .then((refundRes) => {
          if (refundRes.ok && refundRes.refundId) {
            const withRefundId = publicEventReservationsRef.current.map((r) =>
              r.id === reservationId ? { ...r, refundId: refundRes.refundId } : r
            );
            publicEventReservationsRef.current = withRefundId;
            setPublicEventReservations(withRefundId);
          }
        })
        .catch(() => {});
    }

    let updatedEventForCloud: EventProposal | undefined;
    if (previousStatus === 'confirmada') {
      const nextEvents = eventProposalsRef.current.map((ev) => {
        if (ev.id === target.eventId) {
          const restored = restoreCapacityOnReservationRelease(ev, target.partySize, previousStatus);
          const updatedEv =
            refundAmountARS > 0
              ? { ...restored, refundsARS: (restored.refundsARS || 0) + refundAmountARS }
              : restored;
          updatedEventForCloud = updatedEv;
          return updatedEv;
        }
        return ev;
      });
      if (updatedEventForCloud) {
        recordPendingCapacityOverride(updatedEventForCloud);
      }
      eventProposalsRef.current = nextEvents;
      setEventProposals(nextEvents);
    }

    if (firebaseUser) {
      syncReservationSpectatorUpdate(updatedRes, updatedEventForCloud || parentEvent, firebaseUser.uid)
        .then(() => {
          if (updatedEventForCloud) {
            return syncEventCapacityOrWaitlist(updatedEventForCloud, firebaseUser.uid, {
              seatDelta: target.partySize,
            }).then((capRes) => applyCloudCapacityResult(target.eventId, capRes));
          }
        })
        .catch(() => setCloudSyncStatus('error'));
    }

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title:
          refundAmountARS > 0
            ? `❌ Reserva Cancelada · Reembolso ${formatARS(refundAmountARS)}`
            : '❌ Reserva Cancelada',
        message: refundCalc
          ? `${refundCalc.ruleApplied}. Reembolso estimado a tu medio de pago: ${formatARS(refundAmountARS)}.`
          : 'Has cancelado tu reserva de mesa.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'espectador',
        targetEntityId: target.userId,
        targetEmail: target.userEmail,
      },
      ...prev,
    ]);
  };

  const updatePublicUserProfile = (updates: Partial<PublicUserProfile>) => {
    setPublicUsers((prev) =>
      prev.map((u) => {
        if (u.id === activePublicUserId) {
          const updated = { ...u, ...updates };
          if (updates.name) setUserDisplayName(updates.name);
          return updated;
        }
        return u;
      })
    );

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: '👤 Datos de Perfil Guardados',
        message: 'Tus datos de contacto y preferencias fueron actualizados correctamente.',
        timestamp: 'Recién',
        read: false,
        type: 'system',
        targetRole: 'espectador',
        targetEntityId: activePublicUserId,
      },
      ...prev,
    ]);
  };

  const triggerOneHourPostEventFeedback = (eventId: string) => {
    const ev = eventProposals.find((e) => e.id === eventId);
    if (!ev) return;

    setEventProposals((prev) =>
      prev.map((item) => (item.id === eventId ? { ...item, feedbackSentAt: new Date().toISOString() } : item))
    );

    const reviewRef = `#review360-${eventId}`;

    // Disparar email a asistentes confirmados
    const confirmedAttendees = publicEventReservations.filter((r) => r.eventId === eventId && r.status === 'confirmada');
    confirmedAttendees.forEach((att) => {
      sendReviewReminderEmail({
        toEmail: att.userEmail,
        userName: att.userName,
        eventTitle: ev.title,
        role: 'espectador',
        targetEntityId: att.userId,
      });
    });

    // Disparar email al Bar anfitrión
    const venueEmail = resolveVenueEmail(ev.venueId, venuesRef.current);
    sendReviewReminderEmail({
      toEmail: venueEmail,
      userName: ev.venueName,
      eventTitle: ev.title,
      role: 'bar',
      targetEntityId: ev.venueId,
    });

    // Disparar email a los Músicos que tocaron en el evento
    const confirmedSlots = ev.slots.filter((s) => s.assignedMusicianId && s.assignedMusicianName);
    confirmedSlots.forEach((s) => {
      if (s.assignedMusicianId && s.assignedMusicianName) {
        const musicianEmail = resolveMusicianEmail(s.assignedMusicianId);
        sendReviewReminderEmail({
          toEmail: musicianEmail,
          userName: s.assignedMusicianName,
          eventTitle: ev.title,
          role: 'musico',
          targetEntityId: s.assignedMusicianId,
        });
      }
    });

    // Notificaciones estrictamente dirigidas a cada participante del evento
    const attendeeNotifications: NotificationItem[] = confirmedAttendees.map((att) => ({
      id: makeUniqueId('notif-fb-pub'),
      title: `⭐ ¿Cómo estuvo la noche en ${ev.venueName}?`,
      message: `Ya pasaron 2 horas desde que finalizó "${ev.title}". Calificá al anfitrión y a los músicos (${reviewRef}).`,
      timestamp: 'Recién',
      read: false,
      type: 'review',
      targetRole: 'espectador',
      targetEntityId: att.userId,
      targetEmail: att.userEmail,
    }));

    const musicianNotifications: NotificationItem[] = confirmedSlots.map((s) => ({
      id: makeUniqueId('notif-fb-mus'),
      title: `⭐ Calificá la sala y hospitalidad en ${ev.venueName}`,
      message: `¿Cómo te trató el anfitrión en "${ev.title}"? Ya podés dejar tu reseña bilateral tras cumplirse las 2 horas post-show.`,
      timestamp: 'Recién',
      read: false,
      type: 'review',
      targetRole: 'musico',
      targetEntityId: s.assignedMusicianId,
    }));

    setNotifications((prev) => [
      ...attendeeNotifications,
      {
        id: makeUniqueId('notif-fb-bar'),
        title: '⭐ Calificá la actuación de los músicos',
        message: `El show "${ev.title}" terminó hace más de 2 horas. Evaluá el cumplimiento técnico y feedback del recital.`,
        timestamp: 'Recién',
        read: false,
        type: 'review',
        targetRole: 'bar',
        targetEntityId: ev.venueId,
      },
      ...musicianNotifications,
      ...prev,
    ]);

    sendPushNotification({
      title: `⭐ Calificá tu experiencia en ${ev.venueName}`,
      body: `El show finalizó hace 2 horas. Entrá para calificar al local y a los músicos con tu reseña 360°.`,
      url: reviewRef,
    });
  };

  // Auto-archivado de eventos pasados, alertas de plazo de cancelación & chequeo periódico de feedback 2hs post-evento
  useEffect(() => {
    const runLifecycleMaintenance = () => {
      const now = Date.now();
      const { events: nextEvents, archivedEvents } = archivePastEvents(eventProposalsRef.current, now);
      if (archivedEvents.length > 0) {
        eventProposalsRef.current = nextEvents;
        setEventProposals(nextEvents);
        if (firebaseUser) {
          archivedEvents.forEach((archivedEv) => {
            syncEventProposalBarUpdate(
              archivedEv.id,
              {
                status: 'archivado',
                lastActionAt: archivedEv.lastActionAt,
                lastActionActor: archivedEv.lastActionActor,
                lastActionSummary: archivedEv.lastActionSummary,
              },
              archivedEv,
              firebaseUser.uid
            ).catch(() => {});
          });
        }
      }

      const newPolicyAlerts: NotificationItem[] = [];
      let alertsCacheDirty = false;
      const pushDeduplicatedAlert = (key: string, notif: Omit<NotificationItem, 'id'>) => {
        if (sentCancelAlertsRef.current.has(key)) return;
        sentCancelAlertsRef.current.add(key);
        alertsCacheDirty = true;
        newPolicyAlerts.push({
          ...notif,
          id: makeUniqueId('notif-policy'),
        });
      };

      nextEvents.forEach((ev) => {
        if (ev.cancelDaysBefore !== undefined && ev.status !== 'cancelada' && !isEventArchived(ev, now)) {
          const barPolicy = getBarCancellationPolicyState({
            event: ev,
            reservations: publicEventReservationsRef.current,
            nowMs: now,
          });
          if (barPolicy.canCancel) {
            pushDeduplicatedAlert(`bar:${ev.id}:d${barPolicy.daysRemainingCeil}`, {
              title: '⏳ Plazo de cancelación del Anfitrión',
              message: `Quedan ${barPolicy.remainingLabel} para poder cancelar "${ev.title}" (límite ${barPolicy.deadlineFormatted}).`,
              timestamp: 'Recién',
              read: false,
              type: 'system',
              targetRole: 'bar',
              targetEntityId: ev.venueId,
            });
          } else if (barPolicy.code === 'deadline_expired') {
            pushDeduplicatedAlert(`bar:${ev.id}:expired`, {
              title: '🔒 Venció el plazo para cancelar',
              message: `Se cumplió la fecha límite de cancelación para "${ev.title}". Ante urgencias escribí a ${ADMIN_URGENCY_EMAIL}.`,
              timestamp: 'Recién',
              read: false,
              type: 'system',
              targetRole: 'bar',
              targetEntityId: ev.venueId,
            });
          }
        }

        const hasConfirmedMusician = ev.slots.some((s) => Boolean(s.assignedMusicianId));
        if (
          (ev.status === 'publicada' || ev.status === 'agotada' || ev.status === 'archivado') &&
          hasConfirmedMusician &&
          !ev.feedbackSentAt
        ) {
          const endDateTime = getEventEndTimestampMs(ev.date, ev.startTime, ev.endTime);
          if (Number.isFinite(endDateTime) && now >= endDateTime + REVIEW_UNLOCK_DELAY_MS) {
            triggerOneHourPostEventFeedback(ev.id);
          }
        }
      });

      slotBidsRef.current.forEach((bid) => {
        if (!isActiveSlotBid(bid) || bid.cancelDaysBefore === undefined) return;
        const ev = nextEvents.find((e) => e.id === bid.eventId);
        if (!ev || ev.status === 'cancelada' || isEventArchived(ev, now)) return;
        const musPolicy = getMusicianCancellationPolicyState({
          bid,
          event: ev,
          nowMs: now,
        });
        if (musPolicy.canCancel) {
          pushDeduplicatedAlert(`mus:${bid.id}:d${musPolicy.daysRemainingCeil}`, {
            title: '⏳ Plazo para retractarte',
            message: `Te quedan ${musPolicy.remainingLabel} para poder cancelar tu participación en "${ev.title}" (${ev.venueName}).`,
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'musico',
            targetEntityId: bid.musicianId,
          });
        } else if (musPolicy.code === 'deadline_expired') {
          pushDeduplicatedAlert(`mus:${bid.id}:expired`, {
            title: '🔒 Venció tu plazo de retracción',
            message: `Venció el plazo configurado para cancelar en "${ev.title}". Ante urgencias enviá solicitud a ${ADMIN_URGENCY_EMAIL}.`,
            timestamp: 'Recién',
            read: false,
            type: 'system',
            targetRole: 'musico',
            targetEntityId: bid.musicianId,
          });
        }
      });

      // Vencimiento automático de oportunidades de músicos y propuestas de bares + alertas de vencimiento próximo (<24h)
      const oppMaint = expireStaleOpportunitiesAndProposals({
        opportunities: musicianOpportunitiesRef.current,
        proposals: barOpportunityProposalsRef.current,
        nowMs: now,
      });
      if (oppMaint.changed) {
        const prevOppsMap = new Map(musicianOpportunitiesRef.current.map((o) => [o.id, o]));
        const prevPropsMap = new Map(barOpportunityProposalsRef.current.map((p) => [p.id, p]));
        musicianOpportunitiesRef.current = oppMaint.opportunities;
        setMusicianOpportunities(oppMaint.opportunities);
        barOpportunityProposalsRef.current = oppMaint.proposals;
        setBarOpportunityProposals(oppMaint.proposals);

        oppMaint.opportunities.forEach((o) => {
          const prevO = prevOppsMap.get(o.id);
          if (prevO && prevO.status !== 'vencida' && o.status === 'vencida') {
            pushDeduplicatedAlert(`opp:exp:${o.id}`, {
              title: '⌛ Oportunidad vencida',
              message: `Venció el plazo de recepción de propuestas para "${o.title}".`,
              timestamp: 'Recién',
              read: false,
              type: 'system',
              targetRole: 'musico',
              targetEntityId: o.musicianId,
            });
            if (firebaseUser) {
              syncMusicianOpportunityUpdate(o, firebaseUser.uid, false).catch(() => {});
            }
          }
        });
        oppMaint.proposals.forEach((p) => {
          const prevP = prevPropsMap.get(p.id);
          if (prevP && prevP.status !== 'vencida' && p.status === 'vencida') {
            if (firebaseUser) {
              syncBarOpportunityProposalUpdate(p, firebaseUser.uid).catch(() => {});
            }
          }
        });
      }

      oppMaint.opportunities.forEach((o) => {
        if (
          o.status === 'publicada' ||
          o.status === 'con_propuestas' ||
          o.status === 'en_negociacion'
        ) {
          const dlMs = parseIsoWithDefaultOffsetMs(o.proposalsDeadlineAt);
          const diffMs = dlMs - now;
          if (Number.isFinite(diffMs) && diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000) {
            pushDeduplicatedAlert(`opp:soon:${o.id}`, {
              title: '⏳ Oportunidad próxima a vencer',
              message: `Quedan menos de 24 horas para recibir propuestas en "${o.title}".`,
              timestamp: 'Recién',
              read: false,
              type: 'system',
              targetRole: 'musico',
              targetEntityId: o.musicianId,
            });
          }
        }
      });

      if (alertsCacheDirty) {
        try {
          localStorage.setItem(
            'degira:cancel_alerts_sent:v1',
            JSON.stringify(Array.from(sentCancelAlertsRef.current).slice(-200))
          );
        } catch {
          // ignore
        }
      }
      if (newPolicyAlerts.length > 0) {
        setNotifications((prev) => [...newPolicyAlerts, ...prev]);
      }
    };

    runLifecycleMaintenance();
    const interval = setInterval(runLifecycleMaintenance, 30000);
    return () => clearInterval(interval);
  }, [eventProposals, slotBids, musicianOpportunities, barOpportunityProposals, firebaseUser]);

  const logout = () => {
    clearActiveSession();
    setStoredUserName('');
  };

  return (
    <AppContext.Provider
      value={{
        role,
        setRole: selectRole,
        activeMusicianId,
        setActiveMusicianId: selectActiveMusicianId,
        activeVenueId,
        setActiveVenueId: selectActiveVenueId,
        activeBarAccountId: resolvedBarOwnerId,
        activePublicUserId,
        setActivePublicUserId: selectActivePublicUserId,
        venues,
        ownedVenues,
        musicians,
        publicUsers,
        openCalls,
        musicianAvailabilities,
        liveShows,
        notifications: scopedNotifications,
        reservations,
        eventProposals,
        slotBids,
        publicEventReservations,
        reviews360,
        musicianOpportunities,
        barOpportunityProposals,
        venueFiscalProfiles,
        musicianTrustProfiles,
        spectatorBenefits,
        addSpectatorBenefit,
        currentMusician,
        currentVenue,
        currentPublicUser,
        userDisplayName,
        setUserDisplayName,
        publishOpenCall,
        applyToOpenCall,
        acceptApplication,
        rejectApplication,
        publishAvailability,
        sendDirectOffer,
        acceptDirectOffer,
        rejectDirectOffer,
        submitReview,
        markNotificationsAsRead,
        markSingleNotificationAsRead,
        resetAllData,
        clearAllEvents,
        createReservation,
        payReservation,
        cancelReservation,
        createEventProposal,
        updateEventProposal,
        updateEventDemoLinks,
        updateEventPhoto,
        publishEventProposal,
        approveAndPublishEvent,
        cancelEventProposal,
        reopenEventProposal,
        editEventProposalDetails,
        convertBarDirectEventToCall,
        sendAdminUrgency,
        addNewVenue,
        saveVenueRiderTemplate,
        updateVenueDetails,
        saveVenueFiscalProfile,
        saveMusicianTrustProfile,
        submitPostShowConfirmation,
        registerBarManualInvoice,
        liquidateMusicianCachet,
        submitSlotBid,
        updateMusicianMusicLinks,
        sendMusicianProposalReminder,
        retractMusicianSlotBid,
        respondToSlotBid,
        createPublicEventReservation,
        cancelPublicEventReservation,
        updatePublicUserProfile,
        uploadPaymentReceipt,
        confirmReservationPayment,
        confirmMercadoPagoReservationPayment,
        getAuthIdToken,
        rejectReservationPayment,
        expireReservation,
        checkInReservation,
        joinEventWaitlist,
        triggerOneHourPostEventFeedback,
        submitReview360,
        createMusicianOpportunity,
        publishMusicianOpportunity,
        withdrawMusicianOpportunity,
        closeOpportunityWithoutAgreement,
        submitBarOpportunityProposal,
        counterBarOpportunityProposal,
        rejectBarOpportunityProposal,
        withdrawBarOpportunityProposal,
        acceptBarOpportunityProposalVersion,
        loginTriggerCount,
        markUserLoggedIn,
        loginAsAccount,
        loginWithCustomAccount,
        logout,
        firebaseUser,
        isAdminUser,
        createAdminPromoEvent,
        updateAdminPromoEvent,
        setAdminPromoEventStatus,
        deleteAdminPromoEvent,
        markPromoInstagramPublished,
        cloudSyncStatus,
        cloudSyncError,
        connectCloudWithGoogle,
        retryCloudSync,
        disconnectCloud,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
