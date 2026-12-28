import React from 'react';
import {
  Music,
  Wine,
  Ticket,
  Bell,
  Smartphone,
  Maximize2,
  HelpCircle,
  Wrench,
  LogOut,
  LogIn,
  GitBranch,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { APP_VERSION } from '../config/platformConfig.ts';

interface HeaderProps {
  isMobileFrame: boolean;
  setIsMobileFrame: (val: boolean) => void;
  onOpenNotifications: () => void;
  onSelectTab: (tab: string) => void;
  onOpenIconMenu?: () => void;
  onRestartTour?: () => void;
  onOpenShare?: () => void;
  onOpenFeedback?: () => void;
  onOpenInstall?: () => void;
  onSignOut?: () => void;
  onOpenGithubPush?: () => void;
  isAdminUser?: boolean;
  isAdminPanelOpen?: boolean;
  onOpenAdminPanel?: () => void;
  isGuest?: boolean;
  onOpenAuth?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isMobileFrame,
  setIsMobileFrame,
  onOpenNotifications,
  onSelectTab,
  onRestartTour,
  onOpenFeedback,
  onSignOut,
  onOpenGithubPush,
  isAdminUser = false,
  isAdminPanelOpen = false,
  onOpenAdminPanel,
  isGuest = false,
  onOpenAuth,
}) => {
  const { role, notifications, userDisplayName } = useApp();

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/90 px-2 sm:px-6 py-2.5">
      <div className="flex items-center justify-between gap-1 sm:gap-2">
        {/* Logo */}
        <button
          type="button"
          onClick={() => onSelectTab(isGuest || role === 'espectador' ? 'cartelera' : 'convocatorias')}
          className="flex items-center gap-1 sm:gap-2 cursor-pointer group shrink-0 text-left"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-amber-500/40 shadow-xs group-hover:scale-105 transition-transform shrink-0">
            <img
              src="./icons/degira-van.jpg"
              alt="DeGira"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-white font-display whitespace-nowrap">
                De<span className="text-amber-400">Gira</span>
              </span>
              <span
                data-testid="header-app-version-badge"
                className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[10px] font-mono font-bold text-amber-300 leading-none whitespace-nowrap shrink-0"
                title={`Versión de la app: v${APP_VERSION}`}
              >
                v{APP_VERSION}
              </span>
              <span className="hidden sm:inline-flex text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 whitespace-nowrap shrink-0">
                VIVO
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-slate-400 font-medium leading-tight truncate max-w-[200px]">
              {isGuest ? (
                <span>Cartelera de difusión</span>
              ) : (
                <>
                  Bienvenido, <span className="text-amber-300 font-semibold">{userDisplayName || 'Usuario'}</span>
                </>
              )}
            </p>
          </div>
        </button>

        {/* Role Pill (hidden while browsing as guest) */}
        {!isGuest && (
          <div className="flex items-center gap-1 shrink-0">
            <div
              data-testid="header-role-badge"
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-slate-900 border border-slate-800 text-[11px] sm:text-xs shrink-0"
            >
              {role === 'musico' ? (
                <>
                  <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-semibold text-slate-100 whitespace-nowrap">Músico</span>
                </>
              ) : role === 'bar' ? (
                <>
                  <Wine className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-semibold text-slate-100 whitespace-nowrap">Anfitrión</span>
                </>
              ) : (
                <>
                  <Ticket className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-semibold text-slate-100 whitespace-nowrap">Público</span>
                </>
              )}
            </div>
            {isAdminUser && (
              <button
                type="button"
                data-testid="header-admin-badge"
                onClick={onOpenAdminPanel}
                title="Perfil Administrador verificado · Abrir panel"
                className="flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[10px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
                <span>Admin</span>
              </button>
            )}
          </div>
        )}

        {/* Right tools */}
        <div
          data-testid="header-tools"
          className="flex items-center gap-1 sm:gap-1.5 shrink-0"
        >
          {onOpenAdminPanel && !isAdminPanelOpen && (
            <button
              type="button"
              data-testid="header-admin-panel-btn"
              onClick={onOpenAdminPanel}
              aria-label="Comunidad"
              title="Comunidad · Aportar eventos de solo difusión"
              className="flex items-center justify-center sm:gap-1 w-8 sm:w-auto sm:px-2.5 h-8 sm:h-9 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300 shrink-0" />
              <span className="hidden sm:inline">Comunidad</span>
            </button>
          )}

          {onOpenGithubPush && (
            <button
              type="button"
              data-testid="header-github-push-btn"
              onClick={onOpenGithubPush}
              aria-label="Push a GitHub"
              title="Subir cambios a GitHub (pedirá tu token)"
              className="flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <GitBranch className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2] shrink-0" />
              <span className="hidden sm:inline text-slate-100">Push</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMobileFrame(!isMobileFrame)}
            aria-label={isMobileFrame ? 'Ver en ancho completo' : 'Simular celular'}
            title={isMobileFrame ? 'Ver en ancho completo' : 'Simular celular (Android/iPhone)'}
            className="hidden md:flex items-center justify-center w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-amber-400 transition-colors shrink-0"
          >
            {isMobileFrame ? (
              <Maximize2 className="w-4 h-4" />
            ) : (
              <Smartphone className="w-4 h-4" />
            )}
          </button>

          {onRestartTour && (
            <button
              type="button"
              data-testid="header-tour-btn"
              onClick={onRestartTour}
              aria-label="Ver tour y video explicativo"
              title="Ver tour con video y voz en castellano"
              className="flex items-center justify-center sm:gap-1 w-8 sm:w-auto sm:px-3 h-8 sm:h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Tour</span>
            </button>
          )}

          {onOpenFeedback && (
            <button
              type="button"
              data-testid="header-feedback-btn"
              onClick={onOpenFeedback}
              aria-label="Reportar bug o enviar feedback"
              title="Reportar bug, sugerir mejora o dar feedback"
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-amber-400 transition-colors shrink-0"
            >
              <Wrench className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          )}

          {!isGuest && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Ver notificaciones"
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          )}

          {isGuest && onOpenAuth ? (
            <button
              type="button"
              data-testid="header-login-btn"
              onClick={onOpenAuth}
              className="flex items-center justify-center gap-1.5 px-3 sm:px-3.5 h-8 sm:h-9 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0 stroke-[2.3]" />
              <span className="sm:hidden">Ingresar</span>
              <span className="hidden sm:inline">Ingresar / Crear cuenta</span>
            </button>
          ) : onSignOut ? (
            <button
              type="button"
              data-testid="header-signout-btn"
              onClick={onSignOut}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/30 text-rose-400 hover:text-rose-300 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
};
