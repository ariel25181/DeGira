import {
  DEFAULT_CANCELLATION_POLICY,
  PLATFORM_COMMISSION_PERCENT,
  POST_SHOW_CONFIRMATION_DELAY_MS,
  type AirbnbCancellationTier,
} from '../config/platformConfig';
import {
  DEFAULT_BAR_PHOTO,
  DEFAULT_MUSICIAN_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';

export type { AirbnbCancellationTier };

export type IvaCondition =
  | 'responsable_inscripto'
  | 'monotributo'
  | 'exento'
  | 'consumidor_final';

export type BarInvoiceType = 'A' | 'B' | 'C';
export type PostShowOutcome = 'completed_ok' | 'had_issues';

export type PayoutAccountType = 'mercadopago' | 'banco';
export type PayoutBankAccountType = 'caja_ahorro' | 'cuenta_corriente';
export type JurisdictionBA = 'caba' | 'pba';
export type VenueSpaceType =
  | 'local_comercial'
  | 'sala_cultural'
  | 'edificio_consorcio'
  | 'espacio_privado';
export type VenueTenureType = 'titular' | 'inquilino' | 'representante';
export type ComplianceVerificationStatus = 'pendiente' | 'verificado';
export type MusicianFiscalCondition =
  | 'monotributo'
  | 'responsable_inscripto'
  | 'exento'
  | 'particular';

export interface VenueFiscalProfile {
  venueId: string;
  ownerUserId: string;
  ownerFullName: string;
  ownerDni: string;
  ownerPhone: string;
  photoUrl?: string;
  cuit?: string;
  razonSocial?: string;
  ivaCondition?: IvaCondition;
  puntoVenta?: string;
  payoutAccountType?: PayoutAccountType;
  payoutBankName?: string;
  payoutBankAccountType?: PayoutBankAccountType;
  payoutCbuOrAlias: string;
  payoutHolderName: string;
  defaultCancellationPolicy: AirbnbCancellationTier;
  mandateAccepted: boolean;
  mandateAcceptedAt?: string;
  address?: string;
  neighborhood?: string;
  capacity?: number;
  photoCount?: number;
  houseRules?: string;
  backlineSummary?: string;
  jurisdiction?: JurisdictionBA;
  municipality?: string;
  spaceType?: VenueSpaceType;
  tenureType?: VenueTenureType;
  licenseNumber?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuranceExpiresAt?: string;
  consortiumApprovalDeclared?: boolean;
  ownerAuthorizationDeclared?: boolean;
  complianceDeclarationAccepted?: boolean;
  complianceDeclarationAcceptedAt?: string;
  complianceVerificationStatus?: ComplianceVerificationStatus;
  updatedAt: string;
}

export interface MusicianTrustProfile {
  musicianId: string;
  ownerUserId: string;
  responsibleFullName: string;
  dni: string;
  phone: string;
  photoUrl?: string;
  streamingOrSocialUrl: string;
  technicalRiderSummary: string;
  payoutAccountType: PayoutAccountType;
  payoutBankName?: string;
  payoutBankAccountType?: PayoutBankAccountType;
  payoutCbuOrAlias: string;
  payoutHolderName: string;
  payoutCuil?: string;
  fiscalCondition?: MusicianFiscalCondition;
  baseZone?: JurisdictionBA;
  adultAndMediaConsentAccepted?: boolean;
  trustAccepted: boolean;
  updatedAt: string;
}

export interface PostShowConfirmation {
  confirmed: boolean;
  outcome: PostShowOutcome;
  description: string;
  confirmedAt: string;
  confirmedByUserId: string;
  notifiedMusiciansAt?: string;
  notifiedAdminsAt?: string;
}

export interface BarManualInvoice {
  id: string;
  invoiceType: BarInvoiceType;
  puntoVenta: string;
  invoiceNumber: string;
  issuedDate: string;
  amountARS: number;
  notes?: string;
  createdAt: string;
  createdByUserId: string;
}

export const AIRBNB_POLICY_DETAILS: Record<
  AirbnbCancellationTier,
  { label: string; shortLabel: string; summary: string; rules: string[] }
> = {
  flexible: {
    label: 'Política Flexible (estilo Airbnb)',
    shortLabel: 'Flexible · 100% hasta 24 h',
    summary: 'Reembolso del 100% hasta 24 h antes del show.',
    rules: [
      '100% de reembolso si cancelás al menos 24 horas antes del inicio del show.',
      '0% de reembolso dentro de las últimas 24 horas previas al show.',
      '100% de reembolso automático si el anfitrión cancela o reprograma el evento.',
    ],
  },
  moderada: {
    label: 'Política Moderada (estilo Airbnb)',
    shortLabel: 'Moderada · 100% ≥5d / 50% ≥24h',
    summary: '100% hasta 5 días antes; 50% entre 5 días y 24 h; 0% <24 h.',
    rules: [
      '100% de reembolso hasta 5 días antes del show (o dentro de las 24 h de la compra si faltan +72 h).',
      '50% de reembolso si cancelás entre 5 días y 24 horas antes del show.',
      '0% de reembolso dentro de las últimas 24 horas previas al show.',
      '100% de reembolso automático si el anfitrión cancela o reprograma el evento.',
    ],
  },
  estricta: {
    label: 'Política Estricta (estilo Airbnb)',
    shortLabel: 'Estricta · 100% ≥7d / 50% ≥48h',
    summary: '100% hasta 7 días antes; 50% entre 7 días y 48 h; 0% <48 h.',
    rules: [
      '100% de reembolso hasta 7 días antes del show (o dentro de las 24 h de la compra si faltan +72 h).',
      '50% de reembolso si cancelás entre 7 días y 48 horas antes del show.',
      '0% de reembolso dentro de las últimas 48 horas previas al show.',
      '100% de reembolso automático si el anfitrión cancela o reprograma el evento.',
    ],
  },
};

export interface RefundCalculationInput {
  policy?: AirbnbCancellationTier;
  ticketTotalARS: number;
  eventStartIso: string;
  cancelledAtIso?: string;
  purchasedAtIso?: string;
  cancelledBy: 'buyer' | 'bar';
}

export interface RefundCalculationResult {
  policy: AirbnbCancellationTier;
  refundPercent: number;
  refundAmountARS: number;
  penaltyAmountARS: number;
  ruleApplied: string;
}

export function calculateAirbnbTicketRefund(input: RefundCalculationInput): RefundCalculationResult {
  const policy = input.policy || DEFAULT_CANCELLATION_POLICY;
  const total = Math.max(0, Math.round(Number(input.ticketTotalARS) || 0));
  if (total === 0) {
    return {
      policy,
      refundPercent: 0,
      refundAmountARS: 0,
      penaltyAmountARS: 0,
      ruleApplied: 'Entrada sin cargo ($ 0)',
    };
  }

  if (input.cancelledBy === 'bar') {
    return {
      policy,
      refundPercent: 100,
      refundAmountARS: total,
      penaltyAmountARS: 0,
      ruleApplied: 'Cancelación por el anfitrión: reembolso total 100%',
    };
  }

  const eventStartMs = Date.parse(input.eventStartIso);
  const cancelledAtMs = input.cancelledAtIso ? Date.parse(input.cancelledAtIso) : Date.now();
  const hoursUntilEvent = Number.isFinite(eventStartMs)
    ? (eventStartMs - cancelledAtMs) / (60 * 60 * 1000)
    : 0;

  if (input.purchasedAtIso) {
    const purchasedMs = Date.parse(input.purchasedAtIso);
    if (Number.isFinite(purchasedMs)) {
      const hoursSincePurchase = (cancelledAtMs - purchasedMs) / (60 * 60 * 1000);
      if (hoursSincePurchase >= 0 && hoursSincePurchase <= 24 && hoursUntilEvent >= 72) {
        return {
          policy,
          refundPercent: 100,
          refundAmountARS: total,
          penaltyAmountARS: 0,
          ruleApplied: 'Período de gracia Airbnb (dentro de 24 h de compra y +72 h al show): 100%',
        };
      }
    }
  }

  let refundPercent = 0;
  let ruleApplied = '';

  if (policy === 'flexible') {
    if (hoursUntilEvent >= 24) {
      refundPercent = 100;
      ruleApplied = 'Política Flexible (≥24 h antes del show): 100%';
    } else {
      refundPercent = 0;
      ruleApplied = 'Política Flexible (<24 h antes del show): sin reembolso';
    }
  } else if (policy === 'moderada') {
    if (hoursUntilEvent >= 120) {
      refundPercent = 100;
      ruleApplied = 'Política Moderada (≥5 días antes del show): 100%';
    } else if (hoursUntilEvent >= 24) {
      refundPercent = 50;
      ruleApplied = 'Política Moderada (entre 5 días y 24 h antes): 50%';
    } else {
      refundPercent = 0;
      ruleApplied = 'Política Moderada (<24 h antes del show): sin reembolso';
    }
  } else {
    if (hoursUntilEvent >= 168) {
      refundPercent = 100;
      ruleApplied = 'Política Estricta (≥7 días antes del show): 100%';
    } else if (hoursUntilEvent >= 48) {
      refundPercent = 50;
      ruleApplied = 'Política Estricta (entre 7 días y 48 h antes): 50%';
    } else {
      refundPercent = 0;
      ruleApplied = 'Política Estricta (<48 h antes del show): sin reembolso';
    }
  }

  const refundAmountARS = Math.round((total * refundPercent) / 100);
  const penaltyAmountARS = Math.max(0, total - refundAmountARS);

  return {
    policy,
    refundPercent,
    refundAmountARS,
    penaltyAmountARS,
    ruleApplied,
  };
}

export function canMusicianUseEntryMode(
  entryMode?: string,
  ticketPriceARS?: number
): { ok: boolean; reason?: string } {
  const normalizedPrice = Number(ticketPriceARS ?? 0);
  if (entryMode === 'paga' || normalizedPrice > 0) {
    return {
      ok: false,
      reason:
        'Solo los anfitriones pueden crear y publicar eventos con entrada paga. Los músicos solo pueden publicar eventos gratuitos o a la gorra ($ 0).',
    };
  }
  if (entryMode && entryMode !== 'a_la_gorra' && entryMode !== 'gratuita') {
    return {
      ok: false,
      reason: 'Modalidad inválida para músico. Elegí entrada gratuita o a la gorra ($ 0).',
    };
  }
  return { ok: true };
}

export function canBarPublishEventToCartelera(params: {
  creatorRole?: 'bar' | 'musico';
  publicEntryMode?: string;
  ticketPriceARS?: number;
  onlinePaymentEnabled?: boolean;
  venueFiscalProfile?: Partial<VenueFiscalProfile> | null;
  requireVenueDetails?: boolean;
}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (params.creatorRole === 'musico') {
    errors.push('Solo los anfitriones pueden publicar eventos pagos en cartelera bajo mandato por cuenta y orden.');
  }

  if (params.publicEntryMode !== 'paga') {
    errors.push('El anfitrión solo puede publicar en cartelera propuestas con entrada paga (mayor a $ 0).');
  }

  if (!Number.isFinite(Number(params.ticketPriceARS)) || Number(params.ticketPriceARS) <= 0) {
    errors.push('El precio de la entrada debe ser mayor a $ 0.');
  }

  if (!params.onlinePaymentEnabled) {
    errors.push('Debe estar habilitado el cobro online con Mercado Pago bajo custodia de DeGira.');
  }

  const onboardingValidation = validateVenueAirbnbOnboarding(params.venueFiscalProfile || {}, {
    requireVenueDetails: params.requireVenueDetails ?? false,
  });
  if (!onboardingValidation.ok) {
    errors.push(...onboardingValidation.errors);
  }

  return { ok: errors.length === 0, errors };
}

export function normalizeDigits(value?: string): string {
  return String(value || '').replace(/\D/g, '');
}

export function isValidCuitOrCuil(value?: string): boolean {
  const digits = normalizeDigits(value);
  return digits.length === 11;
}

export function isValidCbuOrAlias(value?: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  const digits = normalizeDigits(trimmed);
  if (digits.length === 22 && digits === trimmed) return true;
  if (digits.length === 22) return true;
  return /^[a-zA-Z0-9._-]{6,40}$/.test(trimmed);
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_JURISDICTIONS: JurisdictionBA[] = ['caba', 'pba'];
const VALID_SPACE_TYPES: VenueSpaceType[] = [
  'local_comercial',
  'sala_cultural',
  'edificio_consorcio',
  'espacio_privado',
];
const VALID_TENURE_TYPES: VenueTenureType[] = ['titular', 'inquilino', 'representante'];
const VALID_MUSICIAN_FISCAL: MusicianFiscalCondition[] = [
  'monotributo',
  'responsable_inscripto',
  'exento',
  'particular',
];

const VALID_BANK_ACCOUNT_TYPES: PayoutBankAccountType[] = ['caja_ahorro', 'cuenta_corriente'];

function pickBankPayoutDetails(
  accountType: PayoutAccountType,
  draft: { payoutBankName?: string; payoutBankAccountType?: PayoutBankAccountType }
): { payoutBankName?: string; payoutBankAccountType?: PayoutBankAccountType } {
  if (accountType !== 'banco') {
    return { payoutBankName: undefined, payoutBankAccountType: undefined };
  }
  const payoutBankName = String(draft.payoutBankName || '').trim().slice(0, 100) || undefined;
  const payoutBankAccountType =
    draft.payoutBankAccountType && VALID_BANK_ACCOUNT_TYPES.includes(draft.payoutBankAccountType)
      ? draft.payoutBankAccountType
      : undefined;
  return { payoutBankName, payoutBankAccountType };
}

export interface VenueComplianceSummary {
  status: 'verificado' | 'en_revision' | 'pendiente';
  completedCount: number;
  totalCount: number;
  missing: string[];
}

export function getVenueComplianceSummary(
  input?: Partial<VenueFiscalProfile>
): VenueComplianceSummary {
  const data = input || {};
  const checks: Array<{ ok: boolean; label: string }> = [
    {
      ok: Boolean(data.jurisdiction && VALID_JURISDICTIONS.includes(data.jurisdiction)),
      label: 'jurisdicción (CABA o PBA)',
    },
  ];

  if (data.jurisdiction === 'pba') {
    checks.push({
      ok: Boolean(String(data.municipality || '').trim()),
      label: 'municipio de PBA',
    });
  }

  checks.push(
    {
      ok: Boolean(data.spaceType && VALID_SPACE_TYPES.includes(data.spaceType)),
      label: 'tipo de espacio',
    },
    {
      ok: Boolean(data.tenureType && VALID_TENURE_TYPES.includes(data.tenureType)),
      label: 'tenencia',
    }
  );

  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  const completedCount = checks.length - missing.length;
  const status =
    data.complianceVerificationStatus === 'verificado'
      ? 'verificado'
      : missing.length === 0
      ? 'en_revision'
      : 'pendiente';

  return { status, completedCount, totalCount: checks.length, missing };
}

export function pickVenueComplianceAndPayoutFields(
  draft: Partial<VenueFiscalProfile>,
  existing?: Partial<VenueFiscalProfile>
): Pick<
  VenueFiscalProfile,
  | 'payoutAccountType'
  | 'payoutBankName'
  | 'payoutBankAccountType'
  | 'jurisdiction'
  | 'municipality'
  | 'spaceType'
  | 'tenureType'
  | 'licenseNumber'
  | 'insuranceProvider'
  | 'insurancePolicyNumber'
  | 'insuranceExpiresAt'
  | 'consortiumApprovalDeclared'
  | 'ownerAuthorizationDeclared'
  | 'complianceDeclarationAccepted'
  | 'complianceDeclarationAcceptedAt'
  | 'complianceVerificationStatus'
> {
  const jurisdiction =
    draft.jurisdiction && VALID_JURISDICTIONS.includes(draft.jurisdiction)
      ? draft.jurisdiction
      : undefined;
  const municipality =
    jurisdiction === 'pba' ? String(draft.municipality || '').trim().slice(0, 80) || undefined : undefined;
  const spaceType =
    draft.spaceType && VALID_SPACE_TYPES.includes(draft.spaceType) ? draft.spaceType : undefined;
  const tenureType =
    draft.tenureType && VALID_TENURE_TYPES.includes(draft.tenureType) ? draft.tenureType : undefined;
  const licenseNumber = String(draft.licenseNumber || '').trim().slice(0, 80) || undefined;
  const insuranceProvider = String(draft.insuranceProvider || '').trim().slice(0, 120) || undefined;
  const insurancePolicyNumber =
    String(draft.insurancePolicyNumber || '').trim().slice(0, 80) || undefined;
  const rawExpiry = String(draft.insuranceExpiresAt || '').trim();
  const insuranceExpiresAt = ISO_DATE_REGEX.test(rawExpiry) ? rawExpiry : undefined;
  const consortiumApprovalDeclared =
    spaceType === 'edificio_consorcio' ? Boolean(draft.consortiumApprovalDeclared) : undefined;
  const ownerAuthorizationDeclared =
    tenureType === 'inquilino' ? Boolean(draft.ownerAuthorizationDeclared) : undefined;
  const complianceDeclarationAccepted =
    draft.complianceDeclarationAccepted !== undefined
      ? Boolean(draft.complianceDeclarationAccepted)
      : undefined;
  const complianceDeclarationAcceptedAt = complianceDeclarationAccepted
    ? String(
        draft.complianceDeclarationAcceptedAt ||
          existing?.complianceDeclarationAcceptedAt ||
          new Date().toISOString()
      ).slice(0, 60)
    : undefined;

  const payoutAccountType: PayoutAccountType =
    draft.payoutAccountType === 'banco' ? 'banco' : 'mercadopago';
  const bankDetails = pickBankPayoutDetails(payoutAccountType, draft);

  return {
    payoutAccountType,
    ...(bankDetails.payoutBankName ? { payoutBankName: bankDetails.payoutBankName } : { payoutBankName: undefined }),
    ...(bankDetails.payoutBankAccountType
      ? { payoutBankAccountType: bankDetails.payoutBankAccountType }
      : { payoutBankAccountType: undefined }),
    jurisdiction,
    municipality,
    spaceType,
    tenureType,
    licenseNumber,
    insuranceProvider,
    insurancePolicyNumber,
    insuranceExpiresAt,
    consortiumApprovalDeclared,
    ownerAuthorizationDeclared,
    complianceDeclarationAccepted,
    complianceDeclarationAcceptedAt,
    complianceVerificationStatus:
      existing?.complianceVerificationStatus === 'verificado' ? 'verificado' : 'pendiente',
  };
}

export function pickMusicianOptionalFields(
  draft: Partial<MusicianTrustProfile>
): Pick<MusicianTrustProfile, 'fiscalCondition' | 'baseZone' | 'adultAndMediaConsentAccepted'> {
  return {
    fiscalCondition:
      draft.fiscalCondition && VALID_MUSICIAN_FISCAL.includes(draft.fiscalCondition)
        ? draft.fiscalCondition
        : undefined,
    baseZone:
      draft.baseZone && VALID_JURISDICTIONS.includes(draft.baseZone) ? draft.baseZone : undefined,
    adultAndMediaConsentAccepted: Boolean(
      draft.adultAndMediaConsentAccepted ?? draft.trustAccepted
    ),
  };
}

export interface VenueProfileLockState {
  mandateLocked: boolean;
  complianceLocked: boolean;
}

export interface MusicianProfileLockState {
  trustLocked: boolean;
}

export function getVenueProfileLockState(
  saved?: Partial<VenueFiscalProfile> | null
): VenueProfileLockState {
  return {
    mandateLocked: saved?.mandateAccepted === true,
    complianceLocked: saved?.complianceDeclarationAccepted === true,
  };
}

export function getMusicianProfileLockState(
  saved?: Partial<MusicianTrustProfile> | null
): MusicianProfileLockState {
  return {
    trustLocked: saved?.trustAccepted === true,
  };
}

export function applyVenueProfileImmutableLocks(
  incoming: VenueFiscalProfile,
  existing?: Partial<VenueFiscalProfile> | null
): VenueFiscalProfile {
  const { mandateLocked, complianceLocked } = getVenueProfileLockState(existing);
  const picked = pickVenueComplianceAndPayoutFields(incoming, existing || undefined);
  const result: VenueFiscalProfile = {
    ...incoming,
    ...picked,
  };

  if (mandateLocked && existing) {
    result.mandateAccepted = true;
    result.mandateAcceptedAt = existing.mandateAcceptedAt || incoming.mandateAcceptedAt;
    if (String(existing.ownerFullName || '').trim()) {
      result.ownerFullName = existing.ownerFullName!;
    }
    if (String(existing.ownerDni || '').trim()) {
      result.ownerDni = existing.ownerDni!;
    }
    if (String(existing.cuit || '').trim()) {
      result.cuit = existing.cuit!;
    }
    if (String(existing.razonSocial || '').trim()) {
      result.razonSocial = existing.razonSocial!;
    }
  }

  if (complianceLocked && existing) {
    result.complianceDeclarationAccepted = true;
    result.complianceDeclarationAcceptedAt =
      existing.complianceDeclarationAcceptedAt || incoming.complianceDeclarationAcceptedAt;
    result.jurisdiction = existing.jurisdiction;
    result.municipality = existing.jurisdiction === 'pba' ? existing.municipality : undefined;
    result.spaceType = existing.spaceType;
    result.tenureType = existing.tenureType;
    result.licenseNumber = existing.licenseNumber;
    result.insuranceProvider = existing.insuranceProvider;
    result.insurancePolicyNumber = existing.insurancePolicyNumber;
    result.insuranceExpiresAt = existing.insuranceExpiresAt;
    result.consortiumApprovalDeclared =
      existing.spaceType === 'edificio_consorcio' ? existing.consortiumApprovalDeclared : undefined;
    result.ownerAuthorizationDeclared =
      existing.tenureType === 'inquilino' ? existing.ownerAuthorizationDeclared : undefined;
    result.complianceVerificationStatus =
      existing.complianceVerificationStatus === 'verificado' ? 'verificado' : 'pendiente';
  }

  return result;
}

export function applyMusicianProfileImmutableLocks(
  incoming: MusicianTrustProfile,
  existing?: Partial<MusicianTrustProfile> | null
): MusicianTrustProfile {
  const { trustLocked } = getMusicianProfileLockState(existing);
  const picked = pickMusicianOptionalFields(incoming);
  const payoutAccountType: PayoutAccountType =
    incoming.payoutAccountType === 'banco' ? 'banco' : 'mercadopago';
  const bankDetails = pickBankPayoutDetails(payoutAccountType, incoming);
  const result: MusicianTrustProfile = {
    ...incoming,
    ...picked,
    payoutAccountType,
    payoutBankName: bankDetails.payoutBankName,
    payoutBankAccountType: bankDetails.payoutBankAccountType,
  };

  if (trustLocked && existing) {
    result.trustAccepted = true;
    result.adultAndMediaConsentAccepted =
      existing.adultAndMediaConsentAccepted === true
        ? true
        : Boolean(incoming.adultAndMediaConsentAccepted ?? true);
    if (String(existing.responsibleFullName || '').trim()) {
      result.responsibleFullName = existing.responsibleFullName!;
    }
    if (String(existing.dni || '').trim()) {
      result.dni = existing.dni!;
    }
    if (String(existing.payoutCuil || '').trim()) {
      result.payoutCuil = existing.payoutCuil!;
    }
  }

  return result;
}

export function validateVenueAirbnbOnboarding(
  input: Partial<VenueFiscalProfile>,
  options?: { requireVenueDetails?: boolean; requireCompliance?: boolean }
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!String(input.ownerFullName || '').trim() || String(input.ownerFullName || '').trim().length < 3) {
    errors.push('Falta nombre y apellido del titular responsable del anfitrión.');
  }
  if (normalizeDigits(input.ownerDni).length < 7) {
    errors.push('Falta DNI válido del titular responsable del anfitrión (mín. 7 dígitos).');
  }
  if (normalizeDigits(input.ownerPhone).length < 8) {
    errors.push('Falta teléfono / WhatsApp de contacto del titular del anfitrión.');
  }
  const rawCuit = String(input.cuit || '').trim();
  if (rawCuit && !isValidCuitOrCuil(rawCuit)) {
    errors.push('CUIT inválido (debe tener 11 dígitos).');
  }
  const rawPuntoVenta = String(input.puntoVenta || '').trim();
  if (rawPuntoVenta && !/^\d{1,5}$/.test(rawPuntoVenta)) {
    errors.push('Punto de venta inválido (1 a 5 dígitos, ej: 0001).');
  }
  if (input.payoutAccountType === 'banco' && !String(input.payoutBankName || '').trim()) {
    errors.push('Ingresá el nombre del banco o entidad bancaria del anfitrión.');
  }
  if (!isValidCbuOrAlias(input.payoutCbuOrAlias)) {
    errors.push(
      input.payoutAccountType === 'banco'
        ? 'Falta CBU (22 dígitos) o Alias bancario válido del anfitrión para liquidaciones.'
        : 'Falta CVU (22 dígitos) o Alias de Mercado Pago válido del anfitrión para liquidaciones.'
    );
  }
  if (!String(input.payoutHolderName || '').trim()) {
    errors.push('Falta titular de la cuenta del anfitrión.');
  }
  if (!input.defaultCancellationPolicy) {
    errors.push('Seleccioná una política de cancelación para las entradas.');
  }
  if (input.mandateAccepted !== true) {
    errors.push('Confirmá la declaración de anfitrión para continuar.');
  }

  const rawExpiry = String(input.insuranceExpiresAt || '').trim();
  if (rawExpiry && !ISO_DATE_REGEX.test(rawExpiry)) {
    errors.push('Ingresá una fecha de vencimiento de seguro válida (AAAA-MM-DD).');
  }
  if (
    input.complianceDeclarationAccepted === true &&
    input.jurisdiction === 'pba' &&
    !String(input.municipality || '').trim()
  ) {
    errors.push('Indicá el municipio de Provincia de Buenos Aires antes de confirmar la declaración jurada.');
  }

  if (options?.requireCompliance) {
    const summary = getVenueComplianceSummary(input);
    if (summary.missing.length > 0) {
      errors.push(`Completá normativa y seguridad: falta ${summary.missing[0]}.`);
    }
  }

  if (options?.requireVenueDetails) {
    if (!String(input.address || '').trim()) {
      errors.push('Falta dirección verificable del local (requisito Airbnb).');
    }
    if (!String(input.neighborhood || '').trim()) {
      errors.push('Falta barrio / zona del local.');
    }
    if (!Number.isFinite(Number(input.capacity)) || Number(input.capacity) <= 0) {
      errors.push('Indicá una capacidad válida de espectadores.');
    }
    if (!String(input.houseRules || '').trim()) {
      errors.push('Completá las reglas de la casa / horario de carga y sonido.');
    }
  }

  return { ok: errors.length === 0, errors };
}

export function validateMusicianTrustProfile(
  input: Partial<MusicianTrustProfile>
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (
    !String(input.responsibleFullName || '').trim() ||
    String(input.responsibleFullName || '').trim().length < 3
  ) {
    errors.push('Ingresá nombre y apellido del músico/representante responsable.');
  }
  if (normalizeDigits(input.dni).length < 7) {
    errors.push('Ingresá un DNI válido del responsable (mín. 7 dígitos).');
  }
  if (normalizeDigits(input.phone).length < 8) {
    errors.push('Ingresá un teléfono / WhatsApp de contacto válido.');
  }
  if (!String(input.streamingOrSocialUrl || '').trim() || String(input.streamingOrSocialUrl || '').trim().length < 4) {
    errors.push('Ingresá un enlace verificable de Spotify, YouTube, Instagram o portfolio musical.');
  }
  if (!String(input.technicalRiderSummary || '').trim() || String(input.technicalRiderSummary || '').trim().length < 5) {
    errors.push('Completá un resumen de formación / rider técnico para confianza del anfitrión.');
  }
  if (!input.payoutAccountType) {
    errors.push('Elegí el tipo de cuenta de cobro (Mercado Pago o Banco).');
  }
  if (input.payoutAccountType === 'banco' && !String(input.payoutBankName || '').trim()) {
    errors.push('Ingresá el nombre del banco o entidad bancaria receptora.');
  }
  if (!isValidCbuOrAlias(input.payoutCbuOrAlias)) {
    errors.push(
      input.payoutAccountType === 'banco'
        ? 'Ingresá un CBU (22 dígitos) o Alias bancario válido para recibir tu liquidación.'
        : 'Ingresá un CVU (22 dígitos) o Alias de Mercado Pago válido para recibir tu liquidación.'
    );
  }
  if (!String(input.payoutHolderName || '').trim()) {
    errors.push('Ingresá el titular de la cuenta receptora del músico.');
  }
  const rawCuil = String(input.payoutCuil || '').trim();
  if (rawCuil && !isValidCuitOrCuil(rawCuil)) {
    errors.push('CUIL / CUIT inválido (debe tener 11 dígitos).');
  }
  if (input.trustAccepted !== true) {
    errors.push('Confirmá la declaración de veracidad e identidad artística.');
  }

  return { ok: errors.length === 0, errors };
}

export function createLightweightVenueRegistration(
  params: Partial<VenueFiscalProfile> & {
    venueId: string;
    ownerUserId?: string;
    fallbackName?: string;
    nowIso?: string;
    existing?: Partial<VenueFiscalProfile> | null;
  }
): VenueFiscalProfile {
  const nowIso = params.nowIso || new Date().toISOString();
  const fallbackName = String(params.fallbackName || '').trim();
  const mandateAccepted = Boolean(params.mandateAccepted);
  const rawCuit = String(params.cuit ?? params.existing?.cuit ?? '').trim();
  const rawRazon = String(params.razonSocial ?? params.existing?.razonSocial ?? '').trim();
  const rawIva = params.ivaCondition ?? params.existing?.ivaCondition;
  const rawPv = String(params.puntoVenta ?? params.existing?.puntoVenta ?? '').trim();

  const candidate: VenueFiscalProfile = {
    venueId: params.venueId,
    ownerUserId: params.ownerUserId || params.venueId,
    ownerFullName: String(params.ownerFullName || fallbackName).trim(),
    ownerDni: String(params.ownerDni || '').trim(),
    ownerPhone: String(params.ownerPhone || '').trim(),
    photoUrl: resolveEventPhotoUrl(params.photoUrl ?? params.existing?.photoUrl, DEFAULT_BAR_PHOTO),
    ...(rawCuit ? { cuit: rawCuit } : {}),
    ...(rawRazon ? { razonSocial: rawRazon } : {}),
    ...(rawIva ? { ivaCondition: rawIva } : {}),
    ...(rawPv ? { puntoVenta: rawPv } : {}),
    payoutCbuOrAlias: String(params.payoutCbuOrAlias || '').trim(),
    payoutHolderName: String(params.payoutHolderName || fallbackName).trim(),
    defaultCancellationPolicy: params.defaultCancellationPolicy || DEFAULT_CANCELLATION_POLICY,
    mandateAccepted,
    mandateAcceptedAt: mandateAccepted ? params.mandateAcceptedAt || nowIso : undefined,
    ...(params.address !== undefined ? { address: String(params.address).trim() } : {}),
    ...(params.neighborhood !== undefined ? { neighborhood: String(params.neighborhood).trim() } : {}),
    ...(params.capacity !== undefined ? { capacity: Number(params.capacity) } : {}),
    ...(params.photoCount !== undefined ? { photoCount: Number(params.photoCount) } : { photoCount: 1 }),
    ...(params.houseRules !== undefined ? { houseRules: String(params.houseRules).trim() } : {}),
    ...(params.backlineSummary !== undefined
      ? { backlineSummary: String(params.backlineSummary).trim() }
      : {}),
    ...pickVenueComplianceAndPayoutFields(params, params.existing || undefined),
    updatedAt: nowIso,
  };

  return applyVenueProfileImmutableLocks(candidate, params.existing || undefined);
}

export function createLightweightMusicianRegistration(
  params: Partial<MusicianTrustProfile> & {
    musicianId: string;
    ownerUserId?: string;
    fallbackName?: string;
    nowIso?: string;
    existing?: Partial<MusicianTrustProfile> | null;
  }
): MusicianTrustProfile {
  const nowIso = params.nowIso || new Date().toISOString();
  const fallbackName = String(params.fallbackName || '').trim();
  const trustAccepted = Boolean(params.trustAccepted);
  const rawCuil = String(params.payoutCuil ?? params.existing?.payoutCuil ?? '').trim();

  const candidate: MusicianTrustProfile = {
    musicianId: params.musicianId,
    ownerUserId: params.ownerUserId || params.musicianId,
    responsibleFullName: String(params.responsibleFullName || fallbackName).trim(),
    dni: String(params.dni || '').trim(),
    phone: String(params.phone || '').trim(),
    photoUrl: resolveEventPhotoUrl(params.photoUrl ?? params.existing?.photoUrl, DEFAULT_MUSICIAN_PHOTO),
    streamingOrSocialUrl: String(params.streamingOrSocialUrl || '').trim(),
    technicalRiderSummary: String(params.technicalRiderSummary || '').trim(),
    payoutAccountType: params.payoutAccountType === 'banco' ? 'banco' : 'mercadopago',
    ...pickBankPayoutDetails(
      params.payoutAccountType === 'banco' ? 'banco' : 'mercadopago',
      params
    ),
    payoutCbuOrAlias: String(params.payoutCbuOrAlias || '').trim(),
    payoutHolderName: String(params.payoutHolderName || fallbackName).trim(),
    ...(rawCuil ? { payoutCuil: rawCuil } : {}),
    trustAccepted,
    ...pickMusicianOptionalFields({
      ...params,
      adultAndMediaConsentAccepted:
        params.adultAndMediaConsentAccepted ?? (trustAccepted ? true : undefined),
    }),
    updatedAt: nowIso,
  };

  return applyMusicianProfileImmutableLocks(candidate, params.existing || undefined);
}

export function validateBarManualInvoice(
  input: Partial<BarManualInvoice>
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.invoiceType || !['A', 'B', 'C'].includes(input.invoiceType)) {
    errors.push('Seleccioná tipo de comprobante (Factura A, B o C).');
  }
  if (!/^\d{1,5}$/.test(String(input.puntoVenta || '').trim())) {
    errors.push('Punto de venta inválido (1 a 5 dígitos, ej: 0001).');
  }
  if (!/^\d{1,8}$/.test(String(input.invoiceNumber || '').trim())) {
    errors.push('Número de comprobante inválido (1 a 8 dígitos).');
  }
  if (!String(input.issuedDate || '').trim()) {
    errors.push('Ingresá la fecha de emisión de la factura.');
  }
  if (!Number.isFinite(Number(input.amountARS)) || Number(input.amountARS) <= 0) {
    errors.push('El importe facturado debe ser mayor a $ 0.');
  }
  return { ok: errors.length === 0, errors };
}

export function getEventStartDateTimeMs(dateStr: string, startTimeStr: string): number {
  const [year, month, day] = String(dateStr || '').split('-').map(Number);
  const [hour, minute] = String(startTimeStr || '21:00').split(':').map(Number);
  if (!year || !month || !day) return NaN;
  return new Date(year, month - 1, day, Number.isFinite(hour) ? hour : 21, Number.isFinite(minute) ? minute : 0, 0, 0).getTime();
}

export function getEventEndDateTimeMs(
  dateStr: string,
  startTimeStr: string,
  endTimeStr: string
): number {
  const startMs = getEventStartDateTimeMs(dateStr, startTimeStr);
  if (!Number.isFinite(startMs)) return NaN;
  const [year, month, day] = String(dateStr || '').split('-').map(Number);
  const [endHour, endMinute] = String(endTimeStr || '23:59').split(':').map(Number);
  let endMs = new Date(
    year,
    month - 1,
    day,
    Number.isFinite(endHour) ? endHour : 23,
    Number.isFinite(endMinute) ? endMinute : 59,
    0,
    0
  ).getTime();
  // Show nocturno que cruza la medianoche (ej: 23:00 a 02:00)
  if (endMs <= startMs) {
    endMs += 24 * 60 * 60 * 1000;
  }
  return endMs;
}

export function isEventEligibleForPostShowConfirmation(params: {
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  publicEntryMode?: string;
  ticketPriceARS?: number;
  postShowConfirmation?: PostShowConfirmation;
  isPromoOnly?: boolean;
  nowMs?: number;
  delayMs?: number;
}): boolean {
  if (params.isPromoOnly) return false;
  if (params.postShowConfirmation?.confirmed) return false;
  if (!['confirmada', 'publicada', 'finalizada', 'agotada', 'archivado'].includes(params.status)) {
    return false;
  }

  // Aplica sobre eventos con entradas pagas en cartelera (incluidos los auto-archivados al pasar su horario de fin)
  if (params.status === 'archivado') {
    if (params.publicEntryMode !== 'paga' || Number(params.ticketPriceARS || 0) <= 0) {
      return false;
    }
  } else {
    const isPaidBarEvent = params.publicEntryMode === 'paga' || Number(params.ticketPriceARS || 0) > 0;
    if (!isPaidBarEvent && params.status !== 'finalizada' && params.status !== 'publicada') {
      return false;
    }
  }

  const endMs = getEventEndDateTimeMs(params.date, params.startTime, params.endTime);
  if (!Number.isFinite(endMs)) return false;
  const nowMs = params.nowMs ?? Date.now();
  const delayMs = params.delayMs ?? POST_SHOW_CONFIRMATION_DELAY_MS;
  return nowMs >= endMs + delayMs;
}

export interface SettlementTransferInstruction {
  recipientRole: 'musico' | 'bar';
  recipientName: string;
  cbuOrAlias: string;
  holderName: string;
  taxId?: string;
  amountARS: number;
}

export interface CuentaYOrdenSettlementResult {
  canSettle: boolean;
  lockReason?: string;
  grossCollectedARS: number;
  refundsARS: number;
  netCustodyARS: number;
  commissionPercent: number;
  commissionARS: number;
  netAfterCommissionARS: number;
  musicianPayoutARS: number;
  barPayoutARS: number;
  transferInstructions: SettlementTransferInstruction[];
}

export function computeCuentaYOrdenSettlement(params: {
  grossCollectedARS: number;
  refundsARS?: number;
  musicianSharePercent?: number;
  musicianFeeFixedARS?: number;
  commissionPercent?: number;
  postShowConfirmation?: PostShowConfirmation;
  musicianName?: string;
  musicianPayout?: {
    cbuOrAlias?: string;
    holderName?: string;
    cuil?: string;
  };
  barName?: string;
  barPayout?: {
    cbuOrAlias?: string;
    holderName?: string;
    cuit?: string;
  };
}): CuentaYOrdenSettlementResult {
  const gross = Math.max(0, Math.round(Number(params.grossCollectedARS) || 0));
  const refunds = Math.max(0, Math.round(Number(params.refundsARS) || 0));
  const netCustodyARS = Math.max(0, gross - refunds);
  const commissionPercent = params.commissionPercent ?? PLATFORM_COMMISSION_PERCENT;

  const isConfirmedWithDescription =
    params.postShowConfirmation?.confirmed === true &&
    String(params.postShowConfirmation.description || '').trim().length > 0;

  if (!isConfirmedWithDescription) {
    return {
      canSettle: false,
      lockReason:
        'Liquidación bloqueada: 1 h después del show el anfitrión debe confirmar en la app si finalizó correctamente y cargar una descripción.',
      grossCollectedARS: gross,
      refundsARS: refunds,
      netCustodyARS,
      commissionPercent,
      commissionARS: 0,
      netAfterCommissionARS: 0,
      musicianPayoutARS: 0,
      barPayoutARS: 0,
      transferInstructions: [],
    };
  }

  const commissionARS = Math.round((netCustodyARS * commissionPercent) / 100);
  const netAfterCommissionARS = Math.max(0, netCustodyARS - commissionARS);

  let musicianPayoutARS = 0;
  if (Number(params.musicianFeeFixedARS || 0) > 0) {
    musicianPayoutARS = Math.min(netAfterCommissionARS, Math.round(Number(params.musicianFeeFixedARS)));
  } else if (Number(params.musicianSharePercent || 0) > 0) {
    musicianPayoutARS = Math.min(
      netAfterCommissionARS,
      Math.round((netAfterCommissionARS * Number(params.musicianSharePercent)) / 100)
    );
  }

  const barPayoutARS = Math.max(0, netAfterCommissionARS - musicianPayoutARS);

  const transferInstructions: SettlementTransferInstruction[] = [];
  if (musicianPayoutARS > 0) {
    transferInstructions.push({
      recipientRole: 'musico',
      recipientName: params.musicianName || 'Músico / Banda participante',
      cbuOrAlias: params.musicianPayout?.cbuOrAlias || 'Pendiente de carga por el músico',
      holderName: params.musicianPayout?.holderName || params.musicianName || 'Titular pendiente',
      taxId: params.musicianPayout?.cuil,
      amountARS: musicianPayoutARS,
    });
  }
  transferInstructions.push({
    recipientRole: 'bar',
    recipientName: params.barName || 'Anfitrión',
    cbuOrAlias: params.barPayout?.cbuOrAlias || 'Pendiente de carga por el anfitrión',
    holderName: params.barPayout?.holderName || params.barName || 'Titular pendiente',
    taxId: params.barPayout?.cuit,
    amountARS: barPayoutARS,
  });

  return {
    canSettle: true,
    grossCollectedARS: gross,
    refundsARS: refunds,
    netCustodyARS,
    commissionPercent,
    commissionARS,
    netAfterCommissionARS,
    musicianPayoutARS,
    barPayoutARS,
    transferInstructions,
  };
}
