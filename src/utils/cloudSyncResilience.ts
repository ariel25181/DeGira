export function isBrowserOnline(
  nav: { onLine?: boolean } | undefined = typeof navigator !== 'undefined' ? navigator : undefined
): boolean {
  if (!nav || typeof nav.onLine !== 'boolean') return true;
  return nav.onLine;
}

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

export function getFirebaseErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || '';
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return '';
}

const TRANSIENT_CODES = new Set([
  'auth/network-request-failed',
  'auth/timeout',
  'unavailable',
  'deadline-exceeded',
  'aborted',
  'cancelled',
]);

const PERMANENT_AUTH_CODES = new Set([
  'auth/user-token-expired',
  'auth/user-disabled',
  'auth/invalid-user-token',
  'auth/token-revoked',
  'auth/user-not-found',
]);

const TRANSIENT_MESSAGE_PATTERNS = [
  'auth/network-request-failed',
  'fetching auth token failed',
  'network-request-failed',
  'the client is offline',
  'client is offline',
  'could not reach cloud firestore backend',
  'failed to fetch',
  'networkerror',
  'load failed',
  'err_internet_disconnected',
];

export function isPermissionDeniedError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error).toLowerCase();
  if (code === 'permission-denied' || code.endsWith('/permission-denied')) return true;
  const msg = getFirebaseErrorMessage(error).toLowerCase();
  return msg.includes('missing or insufficient permissions') || msg.includes('permission-denied');
}

export function isPermanentAuthSessionError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error);
  if (PERMANENT_AUTH_CODES.has(code)) return true;
  const msg = getFirebaseErrorMessage(error);
  for (const permanent of PERMANENT_AUTH_CODES) {
    if (msg.includes(permanent)) return true;
  }
  return false;
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!error || isPermissionDeniedError(error) || isPermanentAuthSessionError(error)) {
    return false;
  }
  const code = getFirebaseErrorCode(error).toLowerCase();
  if (TRANSIENT_CODES.has(code)) return true;
  const msg = getFirebaseErrorMessage(error).toLowerCase();
  return TRANSIENT_MESSAGE_PATTERNS.some((pattern) => msg.includes(pattern));
}

export function getFriendlyCloudSyncError(
  error: unknown,
  options?: { hostname?: string; isSignInAttempt?: boolean }
): string {
  const code = getFirebaseErrorCode(error);
  if (code === 'auth/unauthorized-domain') {
    const host =
      options?.hostname ||
      (typeof window !== 'undefined' ? window.location.hostname : 'degira.onrender.com');
    return `Falta autorizar "${host}" en Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana emergente de Google. Permití popups e intentá de nuevo.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Cerraste el inicio de sesión con Google antes de completarlo.';
  }
  if (isPermanentAuthSessionError(error)) {
    return 'Tu sesión de Google venció. Volvé a conectarla para sincronizar.';
  }
  if (isTransientNetworkError(error)) {
    return options?.isSignInAttempt
      ? 'Sin conexión a internet para conectar con la nube.'
      : 'Sin conexión con la nube. Seguís en modo local y se reconectará al volver la red.';
  }
  const msg = getFirebaseErrorMessage(error);
  if (msg) return msg;
  return options?.isSignInAttempt
    ? 'No se pudo completar el acceso con Google.'
    : 'Error temporal de sincronización con la nube.';
}

export type EnsureTokenResult =
  | { ok: true; token: string }
  | { ok: false; kind: 'offline' | 'network' | 'expired' | 'unknown'; error?: unknown };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function ensureFreshAuthToken(params: {
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
  isOnline?: () => boolean;
  maxRetries?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<EnsureTokenResult> {
  const isOnline = params.isOnline ?? (() => isBrowserOnline());
  const maxRetries = Math.max(0, params.maxRetries ?? 1);
  const retryDelayMs = Math.max(0, params.retryDelayMs ?? 1200);
  const sleep = params.sleep ?? defaultSleep;

  if (!isOnline()) {
    return { ok: false, kind: 'offline' };
  }

  let attempt = 0;
  while (true) {
    try {
      const token = await params.getIdToken(false);
      return { ok: true, token };
    } catch (error) {
      if (isPermanentAuthSessionError(error)) {
        return { ok: false, kind: 'expired', error };
      }
      if (isTransientNetworkError(error)) {
        if (!isOnline()) {
          return { ok: false, kind: 'offline', error };
        }
        if (attempt < maxRetries) {
          attempt += 1;
          if (retryDelayMs > 0) {
            await sleep(retryDelayMs);
          }
          if (!isOnline()) {
            return { ok: false, kind: 'offline', error };
          }
          continue;
        }
        return { ok: false, kind: 'network', error };
      }
      return { ok: false, kind: 'unknown', error };
    }
  }
}
