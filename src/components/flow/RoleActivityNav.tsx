import React from 'react';
import {
  Mic2,
  Handshake,
  Disc3,
  User,
  Wine,
  Music2,
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  Compass,
  LucideIcon,
  Share2,
  Wrench,
  LogOut,
  GitBranch,
} from 'lucide-react';
import { UserRole } from '../../types/index.ts';

export interface RoleActivity {
  id: string; // matches activeTab: 'cartelera' | 'convocatorias' | 'disponibilidad' | 'acuerdos' | 'reservas' | 'perfil'
  title: string;
  shortLabel: string;
  description: string;
  emoji: string;
  icon: LucideIcon;
  badge?: string;
  gradient: string;
}

export const ROLE_ACTIVITIES: Record<UserRole, RoleActivity[]> = {
  bar: [
    {
      id: 'convocatorias',
      title: 'Mis Eventos & Estados',
      shortLabel: 'Mis Eventos',
      description: 'Gestión de fechas, postulaciones, control de puerta QR, borderaux y publicación dentro de cada evento.',
      emoji: '📢',
      icon: Mic2,
      badge: 'Eventos del Anfitrión',
      gradient: 'from-amber-500 to-orange-600',
    },
    {
      id: 'perfil',
      title: 'Mi Cuenta',
      shortLabel: 'Mi Cuenta',
      description: 'Reseñas bilaterales, backline y sala, y datos de alta y cobro de tu local.',
      emoji: '🍸',
      icon: Wine,
      badge: 'Perfil del Anfitrión',
      gradient: 'from-rose-500 to-pink-600',
    },
  ],
  musico: [
    {
      id: 'convocatorias',
      title: 'Convocatorias de Anfitriones',
      shortLabel: 'Convocatorias',
      description: 'Explorá propuestas y llamados de anfitriones porteños, postulá y recibí avisos automáticos de clash.',
      emoji: '🔎',
      icon: Mic2,
      badge: 'Convocatorias',
      gradient: 'from-amber-500 to-orange-600',
    },
    {
      id: 'acuerdos',
      title: 'Mis Propuestas & Recordatorios',
      shortLabel: 'Mis Propuestas',
      description: 'Seguimiento de propuestas enviadas a anfitriones, envío de recordatorios y retractación hasta 24hs antes.',
      emoji: '🤝',
      icon: Handshake,
      badge: 'Negociaciones',
      gradient: 'from-emerald-500 to-teal-600',
    },
    {
      id: 'perfil',
      title: 'Mi Cuenta',
      shortLabel: 'Mi Cuenta',
      description: 'Ficha de artista, rider técnico, enlaces de música, input list y datos de cobro.',
      emoji: '⭐',
      icon: Music2,
      badge: 'Perfil Artístico',
      gradient: 'from-yellow-500 to-amber-600',
    },
  ],
  espectador: [
    {
      id: 'cartelera',
      title: 'Cartelera de Shows en Vivo',
      shortLabel: 'Cartelera',
      description: 'Navegá recitales confirmados en CABA, consultá reseñas del anfitrión, últimos 10 eventos y músicos, y reservá tu lugar.',
      emoji: '🎟️',
      icon: Disc3,
      badge: 'Cartelera Oficial',
      gradient: 'from-purple-500 to-indigo-600',
    },
    {
      id: 'perfil',
      title: 'Mi Perfil & Reservas',
      shortLabel: 'Mi Perfil & Reservas',
      description: 'Gestioná tus reservas, subí comprobantes de pago dentro de 8 min, recibí QR y calificá shows finalizados.',
      emoji: '👤',
      icon: User,
      badge: 'Mis Reservas & Datos',
      gradient: 'from-cyan-500 to-blue-600',
    },
  ],
};

interface RoleActivityNavProps {
  role: UserRole;
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onOpenIconMenu: () => void;
}

/**
 * Top Activity Navigation Bar that enables forward and backward navigation
 * sequentially between the activities of the current role.
 */
export const ActivityToolbar: React.FC<RoleActivityNavProps> = ({
  role,
  activeTab,
  onSelectTab,
  onOpenIconMenu,
}) => {
  const activities = ROLE_ACTIVITIES[role] || ROLE_ACTIVITIES.musico;
  const currentIndex = activities.findIndex((a) => a.id === activeTab);
  const currentActivity = activities[currentIndex] || activities[0];

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < activities.length - 1;

  const prevActivity = hasPrev ? activities[currentIndex - 1] : null;
  const nextActivity = hasNext ? activities[currentIndex + 1] : null;

  const handleGoPrev = () => {
    if (hasPrev) {
      onSelectTab(activities[currentIndex - 1].id);
    }
  };

  const handleGoNext = () => {
    if (hasNext) {
      onSelectTab(activities[currentIndex + 1].id);
    }
  };

  return (
    <div className="bg-slate-900/95 border-b border-slate-800 px-3 py-2 text-xs select-none">
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={handleGoPrev}
          disabled={!hasPrev}
          title={prevActivity ? `Ir a: ${prevActivity.title}` : 'No hay actividad anterior'}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-full font-semibold transition-all ${
            hasPrev
              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
              : 'opacity-35 cursor-not-allowed text-slate-600'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Atrás</span>
          {prevActivity && (
            <span className="hidden md:inline font-normal text-slate-400 max-w-[90px] truncate">
              ({prevActivity.shortLabel})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenIconMenu}
          className="flex-1 max-w-[240px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 transition-all group"
        >
          <span className="text-sm shrink-0">{currentActivity.emoji}</span>
          <div className="min-w-0 text-left">
            <div className="flex items-center gap-1">
              <span className="font-bold text-[11px] text-amber-400 truncate">
                {currentActivity.shortLabel}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                ({currentIndex + 1}/{activities.length})
              </span>
            </div>
          </div>
          <LayoutGrid className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 shrink-0 ml-auto" />
        </button>

        <button
          type="button"
          onClick={handleGoNext}
          disabled={!hasNext}
          title={nextActivity ? `Ir a: ${nextActivity.title}` : 'No hay más actividades'}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-full font-semibold transition-all ${
            hasNext
              ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30'
              : 'opacity-35 cursor-not-allowed text-slate-600'
          }`}
        >
          {nextActivity && (
            <span className="hidden md:inline font-normal text-amber-300/70 max-w-[90px] truncate">
              ({nextActivity.shortLabel})
            </span>
          )}
          <span>Adelante</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-1 pt-1.5">
        {activities.map((act, idx) => (
          <button
            key={act.id}
            onClick={() => onSelectTab(act.id)}
            title={`Ir a ${act.title}`}
            className={`h-1 rounded-full transition-all duration-200 ${
              idx === currentIndex
                ? 'w-6 bg-amber-500'
                : 'w-2 bg-slate-700 hover:bg-slate-600'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

interface RoleIconMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: UserRole;
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onRestartTour: () => void;
  onOpenShare?: () => void;
  onOpenFeedback?: () => void;
  onOpenGithubPush?: () => void;
  onSignOut?: () => void;
}

export const RoleIconMenuModal: React.FC<RoleIconMenuModalProps> = ({
  isOpen,
  onClose,
  role,
  activeTab,
  onSelectTab,
  onRestartTour,
  onOpenShare,
  onOpenFeedback,
  onOpenGithubPush,
  onSignOut,
}) => {
  if (!isOpen) return null;

  const activities = ROLE_ACTIVITIES[role] || ROLE_ACTIVITIES.musico;

  const handleSelectActivity = (tabId: string) => {
    onSelectTab(tabId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg sm:max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto">
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/60 flex items-center gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-xl shrink-0">
              {role === 'bar' ? '🍸' : role === 'musico' ? '🎸' : '🎟️'}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                  ¿Qué querés hacer hoy?
                </h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap shrink-0">
                  {role === 'bar' ? 'Modo Anfitrión' : role === 'musico' ? 'Modo Músico' : 'Público'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Elegí una sección para ir directo
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-2.5 max-h-[60vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activities.map((activity, idx) => {
              const IconComp = activity.icon;
              const isCurrent = activity.id === activeTab;

              return (
                <button
                  key={activity.id}
                  onClick={() => handleSelectActivity(activity.id)}
                  className={`text-left p-4 rounded-2xl border transition-all duration-200 flex flex-col justify-between group active:scale-[0.98] ${
                    isCurrent
                      ? 'bg-gradient-to-br from-amber-500/20 to-amber-600/5 border-amber-400/55 shadow-md shadow-amber-500/10 ring-1 ring-inset ring-amber-400/15'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/25 ring-1 ring-inset ring-white/25'
                          : 'bg-slate-800 text-slate-200 group-hover:bg-slate-700 group-hover:text-amber-300'
                      }`}
                    >
                      <IconComp className="w-5 h-5 stroke-[2]" />
                    </div>

                    <span className="text-[11px] font-mono text-slate-500">
                      0{idx + 1}
                    </span>
                  </div>

                  <div>
                    <h3
                      className={`text-sm font-bold tracking-tight ${
                        isCurrent ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {activity.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {activity.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-2.5 sm:px-4 py-3 sm:py-3.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between sm:justify-center gap-1.5 sm:gap-2 flex-nowrap">
          <button
            type="button"
            onClick={() => {
              onClose();
              onRestartTour();
            }}
            className="flex-1 min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-2 rounded-xl sm:rounded-full bg-slate-800/90 border border-slate-700/90 hover:border-amber-500/40 hover:bg-slate-700 text-slate-200 text-[10px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Tour</span>
          </button>

          {onOpenGithubPush && (
            <button
              type="button"
              data-testid="role-menu-github-push-btn"
              onClick={() => {
                onClose();
                onOpenGithubPush();
              }}
              className="flex-1 min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-2 rounded-xl sm:rounded-full bg-slate-800/90 border border-slate-700/90 hover:border-amber-500/40 hover:bg-slate-700 text-slate-200 text-[10px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap"
              title="Subir cambios a GitHub"
            >
              <GitBranch className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Push</span>
            </button>
          )}

          {onOpenShare && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShare();
              }}
              className="flex-1 min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-2 rounded-xl sm:rounded-full bg-slate-800/90 border border-slate-700/90 hover:border-amber-500/40 hover:bg-slate-700 text-slate-200 text-[10px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap"
              title="Compartir DeGira"
            >
              <Share2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Compartir</span>
            </button>
          )}

          {onOpenFeedback && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFeedback();
              }}
              className="flex-1 min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-2 rounded-xl sm:rounded-full bg-slate-800/90 border border-slate-700/90 hover:border-amber-500/40 hover:bg-slate-700 text-slate-200 text-[10px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap"
              title="Reportar bug o sugerir mejoras"
            >
              <Wrench className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span>Feedback</span>
            </button>
          )}

          {onSignOut && (
            <button
              type="button"
              aria-label="Cerrar sesión"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="flex-1 min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-2 rounded-xl sm:rounded-full bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/35 hover:border-rose-400/50 text-rose-300 text-[10px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap"
              title="Cerrar sesión e ir a selección de cuenta"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Salir</span>
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
