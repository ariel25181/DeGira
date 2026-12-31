const metaEnv = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
const nodeEnv = (typeof process !== 'undefined' && process.env) || {};

export type AirbnbCancellationTier = 'flexible' | 'moderada' | 'estricta';

export const PLATFORM_CONFIG = {
  /**
   * Versión visible de la aplicación en la pantalla inicial (SemVer: MAJOR.MINOR.PATCH).
   * - MAJOR (X.0.0): cambios grandes, rediseños completos o cambios incompatibles.
   * - MINOR (1.X.0): nuevas funciones o mejoras visibles compatibles.
   * - PATCH (1.1.X): corrección de errores, limpiezas o ajustes pequeños.
   */
  APP_VERSION: '2.10.17',

  /**
   * Porcentaje de comisión DeGira por intermediación por cuenta y orden de terceros.
   * Modificar este valor actualiza todos los cálculos de liquidación y Borderaux.
   */
  PLATFORM_COMMISSION_PERCENT: 10,

  /**
   * Demora tras la hora de finalización del show antes de mostrar al bar
   * el popup obligatorio de confirmación post-evento (1 hora = 3.600.000 ms).
   */
  POST_SHOW_CONFIRMATION_DELAY_MS: 60 * 60 * 1000,

  /** Política de cancelación estilo Airbnb aplicada por defecto en eventos pagos de bares. */
  DEFAULT_CANCELLATION_POLICY: 'moderada' as AirbnbCancellationTier,

  /** Correos de administración notificados automáticamente al confirmar la realización del show. */
  ADMIN_SETTLEMENT_RECIPIENTS: {
    ariel: 'ariel.najlis@gmail.com',
    matias: String(
      metaEnv.VITE_MATIAS_NOTIFICATION_EMAIL ||
        nodeEnv.VITE_MATIAS_NOTIFICATION_EMAIL ||
        'matiasnamad@gmail.com'
    ),
  },
} as const;

export const APP_VERSION = PLATFORM_CONFIG.APP_VERSION;
export const PLATFORM_COMMISSION_PERCENT = PLATFORM_CONFIG.PLATFORM_COMMISSION_PERCENT;
export const POST_SHOW_CONFIRMATION_DELAY_MS = PLATFORM_CONFIG.POST_SHOW_CONFIRMATION_DELAY_MS;
export const DEFAULT_CANCELLATION_POLICY = PLATFORM_CONFIG.DEFAULT_CANCELLATION_POLICY;
export const ADMIN_SETTLEMENT_RECIPIENTS = PLATFORM_CONFIG.ADMIN_SETTLEMENT_RECIPIENTS;

/** Correos Google verificados con acceso exclusivo al Panel Admin de eventos solo difusión. */
export const ADMIN_EMAILS: readonly string[] = [
  ADMIN_SETTLEMENT_RECIPIENTS.ariel.trim().toLowerCase(),
  ADMIN_SETTLEMENT_RECIPIENTS.matias.trim().toLowerCase(),
].filter(Boolean);

export function isAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
