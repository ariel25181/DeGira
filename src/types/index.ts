import type {
  AirbnbCancellationTier,
  IvaCondition,
  BarInvoiceType,
  PostShowOutcome,
  VenueFiscalProfile,
  MusicianTrustProfile,
  PostShowConfirmation,
  BarManualInvoice,
} from '../domain/cuentaYOrdenRules';

export type {
  AirbnbCancellationTier,
  IvaCondition,
  BarInvoiceType,
  PostShowOutcome,
  VenueFiscalProfile,
  MusicianTrustProfile,
  PostShowConfirmation,
  BarManualInvoice,
};

export type UserRole = 'musico' | 'bar' | 'espectador';

export type NeighborhoodBA =
  | 'Palermo Soho'
  | 'Palermo Hollywood'
  | 'San Telmo'
  | 'Colegiales'
  | 'Villa Crespo'
  | 'Almagro'
  | 'San Nicolás (Centro)'
  | 'Recoleta'
  | 'Chacarita'
  | 'Belgrano'
  | 'Barracas'
  | 'Flores'
  | 'Abasto'
  | 'Núñez'
  | 'Gran Buenos Aires'
  | 'Córdoba'
  | 'Rosario'
  | 'La Plata'
  | 'Mendoza'
  | 'Mar del Plata'
  | 'Bariloche'
  | 'Baradero'
  | 'Caballito'
  | 'Parque Patricios'
  | 'Liniers'
  | 'Paternal';

export type MusicGenre =
  | 'Jazz'
  | 'Rock'
  | 'Acústico'
  | 'Tango & Fusión'
  | 'Indie'
  | 'Bossa & MPB'
  | 'Blues & Soul'
  | 'Folklore'
  | 'Funk & Groove'
  | 'Pop';

export interface Review {
  id: string;
  targetType: 'musician' | 'venue';
  targetId: string;
  authorType: 'venue' | 'musician';
  authorId: string;
  authorName: string;
  authorAvatar: string;
  showDate: string;
  showVenueName: string;
  rating: number; // 1 to 5
  criteriaBreakdown: Record<string, number>;
  comment: string;
  tags: string[];
  createdAt: string;
}

export interface VenueProfile {
  id: string;
  name: string;
  type: 'Bar de Copas' | 'Restaurante Bistro' | 'Club de Jazz' | 'Cervecería' | 'Espacio Cultural';
  address: string;
  neighborhood: NeighborhoodBA;
  coverPhoto: string;
  photos: string[];
  bio: string;
  description?: string;
  capacity: number;
  backline: string[];
  acousticCharacteristics: string;
  hospitality: string;
  rating: number;
  reviewCount: number;
  ratingBreakdown: {
    soundQuality: number;
    paymentReliability: number;
    hospitality: number;
    respect: number;
  };
  venueCbuAlias?: string;
  ownerBarId?: string;
  cancellationPolicy?: AirbnbCancellationTier;
  cuentaYOrdenEnabled?: boolean;
  defaultRiderTemplate?: EventRider;
  reviews: Review[];
}

export interface MusicianProfile {
  id: string;
  stageName: string;
  format: 'Solista' | 'Dúo' | 'Trío' | 'Cuarteto' | 'Banda Completa (5+)';
  genres: MusicGenre[];
  bio: string;
  avatarUrl: string;
  photos: string[];
  membersCount: number;
  instagramHandle: string;
  spotifyDemoTitle?: string;
  youtubeSampleUrl?: string;
  musicLinks?: MusicianMusicLinks;
  defaultInputList?: MusicianInputChannel[];
  minCachetDefault: number;
  technicalRider: string;
  rating: number;
  reviewCount: number;
  ratingBreakdown: {
    punctuality: number;
    liveSound: number;
    crowdDrawing: number;
    professionalism: number;
  };
  reviews: Review[];
}

export interface Application {
  id: string;
  callId: string;
  musicianId: string;
  musicianName: string;
  musicianAvatar: string;
  genres: MusicGenre[];
  format: string;
  proposedCachetARS: number;
  note: string;
  demoTrackTitle: string;
  status: 'pendiente' | 'aceptada' | 'rechazada';
  createdAt: string;
}

export interface DirectOffer {
  id: string;
  availabilityId: string;
  venueId: string;
  venueName: string;
  venueNeighborhood: NeighborhoodBA;
  venueAvatar: string;
  date: string;
  offeredCachetARS: number;
  note: string;
  status: 'pendiente' | 'aceptada' | 'rechazada';
  createdAt: string;
}

export interface VenueOpenCall {
  id: string;
  venueId: string;
  venueName: string;
  venueNeighborhood: NeighborhoodBA;
  venueAvatar: string;
  date: string; // YYYY-MM-DD
  soundcheckTime: string;
  showTime: string;
  targetGenres: MusicGenre[];
  targetFormats: string[];
  cachetType: 'fijo' | 'fijo_mas_consumo' | 'taquilla' | 'a_convenir';
  cachetAmountARS: number;
  cachetDetails: string;
  providedBackline: string[];
  specialNotes: string;
  status: 'abierta' | 'cerrada_confirmada';
  confirmedMusicianId?: string;
  confirmedMusicianName?: string;
  applications: Application[];
  createdAt: string;
}

export interface MusicianAvailability {
  id: string;
  musicianId: string;
  musicianName: string;
  musicianAvatar: string;
  musicianFormat: string;
  musicianGenres: MusicGenre[];
  date: string; // YYYY-MM-DD
  timeSlot: 'tarde' | 'noche' | 'trasnoche' | 'todo_el_dia';
  preferredNeighborhoods: NeighborhoodBA[];
  expectedCachetARS: number;
  message: string;
  status: 'disponible' | 'reservado';
  directOffers: DirectOffer[];
  createdAt: string;
}

export interface LiveShowConfirmed {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  venueId: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: NeighborhoodBA;
  venuePhoto: string;
  musicianId: string;
  musicianName: string;
  musicianGenres: MusicGenre[];
  musicianFormat: string;
  musicianAvatar: string;
  ticketType: 'entrada_libre' | 'consumicion_minima' | 'ticket_fijo';
  ticketPriceARS: number;
  description: string;
  isCompleted: boolean;
  venueReviewed: boolean;
  musicianReviewed: boolean;
}

export interface SpectatorReservation {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  showId: string;
  showTitle: string;
  musicianName: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: NeighborhoodBA;
  showDate: string;
  showTime: string;
  partySize: number;
  totalARS: number;
  ticketType: 'entrada_libre' | 'consumicion_minima' | 'ticket_fijo';
  paymentStatus: 'pagado_mp' | 'pendiente_mp';
  mpPaymentId?: string;
  reservationCode: string;
  createdAt: string;
}

export interface PublicUserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatarUrl: string;
  favoriteGenres: MusicGenre[];
  preferredNeighborhoods: NeighborhoodBA[];
  createdAt: string;
}

// ==========================================
// NUEVOS TIPOS ARQUITECTURA INTEGRAL DEGIRA
// ==========================================

export type CachetMode = 'fijo' | 'a_la_gorra';

export type PublicEntryMode = 'paga' | 'gratuita' | 'a_la_gorra';

export type RemunerationMode =
  | 'fijo'
  | 'a_la_gorra'
  | 'porcentaje_entradas'
  | 'mixto'
  | 'a_definir';

export type PercentageCalculationBase =
  | 'ingresos_brutos'
  | 'ingresos_netos_descuentos'
  | 'ingresos_netos_cargos'
  | 'ingresos_cobrados'
  | 'otra_base_acordada';

export interface TicketPercentageShare {
  beneficiaryParty: string;
  beneficiaryLabel?: string;
  percentage: number;
}

export interface TicketPercentageConfig {
  percentage: number | null;
  isPendingNegotiation?: boolean;
  beneficiaryParty: string;
  additionalShares?: TicketPercentageShare[];
  calculationBase?: PercentageCalculationBase;
  customCalculationBaseNote?: string;
  includeServiceFees: boolean;
  promoTicketsPolicy: 'excluidas' | 'incluidas_valor_nominal' | 'incluidas_con_descuento';
  refundsPolicy: 'descontar_devoluciones' | 'no_descontar_post_cierre';
  settlementTiming: 'al_cierre_puerta' | 'post_evento_24h' | 'post_evento_7d';
  currency: 'ARS' | 'USD';
  minGuaranteedARS?: number;
  maxCapARS?: number;
  notes?: string;
}

export interface EconomicTerms {
  remunerationMode: RemunerationMode;
  fixedCachetARS?: number;
  hatEnabled?: boolean;
  percentageConfig?: TicketPercentageConfig;
  currency?: 'ARS' | 'USD';
  notes?: string;
}

export type MusicianOpportunityStatus =
  | 'borrador'
  | 'publicada'
  | 'con_propuestas'
  | 'en_negociacion'
  | 'propuesta_seleccionada'
  | 'confirmada'
  | 'retirada'
  | 'cerrada_sin_acuerdo'
  | 'vencida'
  | 'cancelada'
  | 'archivada';

export type OpportunityVisibility = 'todos_bares' | 'barrios_preferidos';

export interface OpportunityAuditEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole | 'sistema';
  actorId: string;
  actorName: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  previousCachetARS?: number;
  newCachetARS?: number;
  previousPercentage?: number | null;
  newPercentage?: number | null;
  previousCalculationBase?: string;
  newCalculationBase?: string;
  proposalId?: string;
  proposalVersion?: number;
  venueId?: string;
  reason?: string;
}

export interface ProposedDateSlotOption {
  id: string;
  startTime: string;
  endTime: string;
}

export interface ProposedDateOption {
  id: string;
  date: string; // YYYY-MM-DD
  slots: ProposedDateSlotOption[];
}

export interface MusicianRatingSnapshot {
  rating: number;
  reviewCount: number;
}

export interface MusicianOpportunity {
  id: string;
  musicianId: string;
  musicianName: string;
  musicianAvatar?: string;
  musicianRatingSnapshot?: MusicianRatingSnapshot;
  ownerUid?: string;
  title: string;
  description: string;
  genreOrType: string;
  desiredDate: string;
  desiredEndDate?: string;
  desiredStartTime: string;
  desiredEndTime: string;
  proposedDates?: ProposedDateOption[];
  demoLinks?: string[];
  estimatedDurationMinutes: number;
  membersCount: number;
  technicalRequirements: string;
  estimatedCapacity: number;
  publicEntryMode: PublicEntryMode;
  expectedTicketPriceARS: number;
  expectedEconomicTerms: EconomicTerms;
  proposalsDeadlineAt: string;
  timezone: string;
  visibility: OpportunityVisibility;
  preferredNeighborhoods?: NeighborhoodBA[];
  status: MusicianOpportunityStatus;
  selectedProposalId?: string;
  confirmedEventId?: string;
  withdrawalReason?: string;
  cancellationReason?: string;
  publishedAt?: string;
  confirmedAt?: string;
  auditTrail: OpportunityAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type BarProposalStatus =
  | 'enviada'
  | 'contraoferta_musico'
  | 'contraoferta_bar'
  | 'aceptada_parcial'
  | 'confirmada'
  | 'rechazada'
  | 'retirada'
  | 'no_disponible'
  | 'vencida';

export interface BarProposalVersion {
  version: number;
  actor: 'bar' | 'musico';
  actorId: string;
  actorName: string;
  proposedDate: string;
  proposedStartTime: string;
  proposedEndTime: string;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
  economicTerms: EconomicTerms;
  additionalConditions: string;
  expiresAt: string;
  note: string;
  barDecision?: 'aceptar_todo' | 'contraofertar_pago';
  createdAt: string;
}

export interface BarOpportunityProposal {
  id: string;
  opportunityId: string;
  barOwnerId: string;
  barOwnerName?: string;
  ownerUid?: string;
  venueId: string;
  venueName: string;
  venueAddress?: string;
  venueNeighborhood: NeighborhoodBA;
  venueCapacity: number;
  proposedDate: string;
  proposedStartTime: string;
  proposedEndTime: string;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
  economicTerms: EconomicTerms;
  additionalConditions: string;
  expiresAt: string;
  timezone: string;
  currentVersion: number;
  status: BarProposalStatus;
  acceptedByMusicianVersion?: number;
  acceptedByBarVersion?: number;
  rejectedBy?: 'bar' | 'musico';
  rejectionReason?: string;
  withdrawalReason?: string;
  unavailableReason?: string;
  versions: BarProposalVersion[];
  createdAt: string;
  updatedAt: string;
}

export type EventStatus = 'propuesta' | 'cancelada' | 'para_publicar' | 'publicada' | 'agotada' | 'archivado';

export interface EventSlot {
  id: string;
  startTime: string; // ej: "21:00"
  endTime: string;   // ej: "22:15"
  requiredMusicians: number;
  genrePreference?: string;
  assignedMusicianId?: string;
  assignedMusicianName?: string;
  agreedCachetARS?: number;
  agreedCachetType?: CachetMode;
  agreedEconomicTerms?: EconomicTerms;
  status: 'libre' | 'negociando' | 'confirmado';
}

export interface EventRider {
  stageSize: string;      // ej: "6x4 metros"
  soundSystem: string;    // ej: "Consola digital 16ch, potencias 1000W"
  micCount: number;       // ej: 4 micrófonos
  backline: string[];     // ej: ["Batería Pearl", "Ampli Fender", "Ampli Ampeg"]
  lighting: string;       // ej: "Luces LED RGB y frontales cálidas"
}

export interface EventProposal {
  id: string;
  venueId: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: NeighborhoodBA;
  venuePhoto: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // "20:30"
  endTime: string;   // "01:00"
  totalCapacity: number; // Capacidad de sala (personas)
  remainingCapacity: number; // Disponibilidad remanente
  baseCachetARS: number;
  cachetType?: CachetMode; // 'fijo' (default) o 'a_la_gorra'
  publicEntryMode?: PublicEntryMode;
  agreedEconomicTerms?: EconomicTerms;
  originType?: 'bar' | 'musico';
  originOpportunityId?: string;
  acceptedProposalId?: string;
  acceptedEconomicVersion?: number;
  isDirectEvent?: boolean;
  isPromoOnly?: boolean;
  directCreatorRole?: 'bar' | 'musico' | 'espectador' | 'admin';
  directCreatorId?: string;
  directEventType?: string;
  directLineupDescription?: string;
  directPaymentSummary?: string;
  youtubeUrl?: string;
  spotifyUrl?: string;
  ticketUrl?: string;
  promoNote?: string;
  promoContributorName?: string;
  promoContributedAt?: string;
  instagramPublishedAt?: string;
  instagramMediaId?: string;
  instagramPermalink?: string;
  demoLinks?: string[];
  platformFeePercent?: number;
  discountsARS?: number;
  refundsARS?: number;
  ticketPriceARS?: number; // Precio de entrada/reserva (default 4500 o similar)
  targetGenres: MusicGenre[];
  slots: EventSlot[];
  rider: EventRider;
  status: EventStatus;
  eventCode: string; // ej: "DG-BAR1-7482"
  waitlist?: string[]; // emails de espectadores en lista de espera
  cachetPaid?: boolean; // liquidación de cachet a músicos
  cachetPaidAt?: string;
  feedbackSentAt?: string; // disparo automático post evento
  cancelDaysBefore?: number; // Días mínimos previos al evento para poder cancelar (opcional; vacío = solo urgencia a admin)
  cancelledAt?: string;
  cancellationPolicy?: AirbnbCancellationTier;
  postShowConfirmation?: PostShowConfirmation;
  barInvoices?: BarManualInvoice[];
  mpEscrowCustody?: boolean;
  lastActionAt?: string;
  lastActionSummary?: string;
  lastActionActor?: string;
  createdAt: string;
}

export interface SlotBidHistoryEntry {
  id: string;
  actor: 'bar' | 'musico';
  actorName: string;
  cachetARS: number;
  cachetType?: CachetMode;
  note: string;
  createdAt: string;
}

export interface MusicianSlotBid {
  id: string;
  eventId: string;
  slotId: string;
  musicianId: string;
  musicianName: string;
  musicianAvatar: string;
  proposedCachetARS: number;
  cachetType?: CachetMode;
  musiciansCount: number;
  equipmentProvided: string; // lo que el músico lleva
  equipmentNeeded: string;   // lo que le pide al bar
  musicLinks?: MusicianMusicLinks;
  inputList?: MusicianInputChannel[];
  reminderSentAt?: string;   // Último recordatorio enviado al bar
  reminderCount?: number;    // Cantidad de recordatorios
  cancelDaysBefore?: number; // Días mínimos previos al horario para poder cancelar/retractarse (opcional; vacío = solo urgencia a admin)
  retracted?: boolean;       // Músico se retractó dentro del plazo configurado
  retractedAt?: string;
  status: 'pendiente_bar' | 'contraoferta_bar' | 'contraoferta_musico' | 'aceptada' | 'rechazada';
  history: SlotBidHistoryEntry[];
  createdAt: string;
}

export type ReservationStatus =
  | 'pendiente_pago'      // reloj de 8 minutos corriendo
  | 'comprobante_subido'  // comprobante cargado, esperando confirmación del bar
  | 'confirmada'          // bar confirmó el pago, cupo descontado, QR emitido y enviado por email
  | 'expirada'            // vencieron los 8 min sin comprobante, cupo liberado
  | 'cancelada';

export type ReservationPaymentMethod = 'transferencia' | 'mercadopago';

export interface PublicEventReservation {
  id: string;
  eventId: string;
  eventTitle: string;
  eventCode: string;
  venueId: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: NeighborhoodBA;
  eventDate: string;
  eventStartTime: string;
  eventEndTime: string;
  userId: string;
  userName: string;
  userEmail: string;
  partySize: number;
  totalARS: number;
  expiresAt: number; // timestamp ms (Date.now() + 8*60*1000)
  status: ReservationStatus;
  paymentMethod?: ReservationPaymentMethod;
  mpPaymentId?: string;
  mpStatus?: string;
  mpStatusDetail?: string;
  mpPaidAt?: string;
  receiptImage?: string; // data URL o URL de comprobante
  receiptUploadTime?: string;
  receiptOcrNotes?: string;
  qrTicketCode?: string; // Código para renderizar el QR de acceso
  qrEmailSent?: boolean;
  checkInStatus?: 'pending' | 'checked_in';
  checkedInAt?: string;
  rejectionReason?: string;
  refundStatus?: 'none' | 'partial' | 'full';
  refundAmountARS?: number;
  refundId?: string;
  cancelledAt?: string;
  cancelledBy?: 'buyer' | 'bar';
  createdAt: string;
}

export interface EventReview360 {
  id: string;
  eventId: string;
  eventTitle: string;
  fromRole: UserRole;
  fromUserId: string;
  fromUserName: string;
  toType: 'event' | 'venue' | 'musician';
  toId: string;
  toName: string;
  rating: number; // 1-5
  categoryRatings: Record<string, number>;
  comment: string;
  createdAt: string;
}

export interface MusicianInputChannel {
  channel: number;
  instrument: string; // ej: "Voz principal", "Guitarra acústica", "Bajo eléctrico", "Teclado L/R"
  micOrDI: 'Micrófono' | 'Caja Directa (DI)' | 'Línea Estéreo' | 'Propio';
  notes?: string;
}

export interface MusicianMusicLinks {
  spotifyUrl?: string;
  youtubeUrl?: string;
  bandcampUrl?: string;
  soundcloudUrl?: string;
  appleMusicUrl?: string;
}

export interface SpectatorBenefit {
  badge: string; // ej: "Espectador Frecuente"
  promoCode: string; // ej: "DEGIRA-NOCHE-15"
  discountPercent: number; // 15
  earnedAt: string;
}

export interface DeGiraSession {
  user: {
    id: string;
    name: string;
    email: string;
  };
  role: UserRole;
  remember24h: boolean;
  expiresAt: number | null; // timestamp ms a 24 horas, o null si es de sesión
}

