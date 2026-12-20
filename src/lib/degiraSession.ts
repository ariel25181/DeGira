import { UserRole } from '../types/index.ts';

/**
 * Manejador de Sesión y Expiración a 24 horas para DeGira.
 * Requisito: Siempre pedir perfil primero y luego login, con opción
 * de permanecer conectado con expiración estricta de 24 horas.
 */

export interface StoredSession {
  role: UserRole;
  userName: string;
  userEmail: string;
  remember24h: boolean;
  expiresAt: number | null; // Timestamp ms (24hs exactas)
  loginTimestamp: number;
}

const SESSION_KEY = 'degira:active_session:v2';
const SESSION_CONFIRMED_TAB_KEY = 'degira:session_confirmed_tab:v1';
const HIDE_TOUR_KEY = 'degira:hide_tour:v1';
export const SESSION_DURATION_24H_MS = 24 * 60 * 60 * 1000;

function getSafeSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function getHideTourPreference(): boolean {
  try {
    return localStorage.getItem(HIDE_TOUR_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setHideTourPreference(hide: boolean): void {
  try {
    if (hide) {
      localStorage.setItem(HIDE_TOUR_KEY, 'true');
    } else {
      localStorage.removeItem(HIDE_TOUR_KEY);
    }
  } catch {
    // Storage deshabilitado o restringido
  }
}

export function shouldShowTourOnOnboarding(startAtTour: boolean): boolean {
  if (startAtTour) return true;
  return !getHideTourPreference();
}

export function getSessionConfirmationToken(session: StoredSession): string {
  return `${session.userEmail}:${session.role}:${session.loginTimestamp}`;
}

export function isSessionConfirmedInCurrentTab(session: StoredSession): boolean {
  const store = getSafeSessionStorage();
  if (!store) return false;
  try {
    return store.getItem(SESSION_CONFIRMED_TAB_KEY) === getSessionConfirmationToken(session);
  } catch {
    return false;
  }
}

export function markSessionConfirmedInCurrentTab(session: StoredSession): void {
  const store = getSafeSessionStorage();
  if (!store) return;
  try {
    store.setItem(SESSION_CONFIRMED_TAB_KEY, getSessionConfirmationToken(session));
  } catch {
    // Storage deshabilitado o restringido
  }
}

export function clearSessionConfirmedInCurrentTab(): void {
  const store = getSafeSessionStorage();
  if (!store) return;
  try {
    store.removeItem(SESSION_CONFIRMED_TAB_KEY);
  } catch {
    // Storage deshabilitado o restringido
  }
}

export function getSessionRemainingInfo(
  session: StoredSession,
  nowMs: number = Date.now()
): {
  expired: boolean;
  remainingMs: number;
  label: string;
} {
  if (!session.remember24h || !session.expiresAt) {
    return {
      expired: true,
      remainingMs: 0,
      label: 'Sesión vencida',
    };
  }
  const remainingMs = Math.max(0, session.expiresAt - nowMs);
  if (remainingMs <= 0) {
    return {
      expired: true,
      remainingMs: 0,
      label: 'Sesión vencida',
    };
  }

  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return {
      expired: false,
      remainingMs,
      label: `${hours} h ${minutes} min restantes`,
    };
  }
  if (hours > 0) {
    return {
      expired: false,
      remainingMs,
      label: `${hours} h restantes`,
    };
  }
  return {
    expired: false,
    remainingMs,
    label: `${minutes} min restantes`,
  };
}

export function shouldPromptSessionResume(params: {
  session: StoredSession | null;
  skipAutoPrompt?: boolean;
  isConfirmedInTab?: boolean;
}): boolean {
  if (params.skipAutoPrompt) return false;
  if (!params.session) return false;
  if (!params.session.remember24h || !params.session.expiresAt) return false;
  if (params.isConfirmedInTab) return false;
  return true;
}

export function getActiveSession(nowMs: number = Date.now()): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session: StoredSession = JSON.parse(raw);

    // Si no eligió recordar 24hs, la sesión no persiste entre aperturas
    if (!session.remember24h || !session.expiresAt) {
      clearActiveSession();
      return null;
    }

    // Si ya pasaron las 24 horas, expirar sesión
    if (nowMs > session.expiresAt) {
      clearActiveSession();
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

export function saveActiveSession(params: {
  role: UserRole;
  userName: string;
  userEmail: string;
  remember24h: boolean;
}): StoredSession {
  const now = Date.now();
  const session: StoredSession = {
    role: params.role,
    userName: params.userName,
    userEmail: params.userEmail,
    remember24h: params.remember24h,
    expiresAt: params.remember24h ? now + SESSION_DURATION_24H_MS : null,
    loginTimestamp: now,
  };

  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem('degira:logged_user_name', session.userName);
    localStorage.setItem('degira:user_role', session.role);
    localStorage.setItem('degira:onboarding_completed:v1', 'true');
  } catch {
    // Storage deshabilitado o restringido
  }

  markSessionConfirmedInCurrentTab(session);

  return session;
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('degira:logged_user_name');
    localStorage.removeItem('degira:user_role');
    localStorage.removeItem('degira:onboarding_completed:v1');
    // Limpieza de compatibilidad previa
    localStorage.removeItem('suenaba:logged_user_name');
    localStorage.removeItem('suenaba:user_role');
    localStorage.removeItem('suenaba:onboarding_completed:v1');
  } catch {}
  clearSessionConfirmedInCurrentTab();
}
