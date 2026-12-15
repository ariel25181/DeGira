import React from 'react';
import {
  Search,
  Radio,
  Handshake,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { isLegacyCallArchived } from '../utils/eventHierarchy.ts';

interface BottomNavProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const { role, openCalls, currentVenue, eventProposals, slotBids } = useApp();

  const openCallsCount = openCalls.filter(
    (c) =>
      c.status === 'abierta' &&
      !isLegacyCallArchived({
        callDate: c.date,
        callShowTime: c.showTime,
        callStatus: c.status,
      })
  ).length;

  const barPendingBidsCount =
    role === 'bar'
      ? slotBids.filter((b) => {
          if (b.retracted || (b.status !== 'pendiente_bar' && b.status !== 'contraoferta_musico')) {
            return false;
          }
          const ev = eventProposals.find((e) => e.id === b.eventId);
          if (!ev) return false;
          if (currentVenue?.id && ev.venueId !== currentVenue.id) return false;
          if (
            ev.status === 'publicada' ||
            ev.status === 'agotada' ||
            ev.status === 'cancelada' ||
            ev.status === 'archivado'
          ) {
            return false;
          }
          const slot = ev.slots.find((s) => s.id === b.slotId);
          return slot?.status !== 'confirmado' && !slot?.assignedMusicianId;
        }).length
      : 0;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-lg border-t border-slate-800 px-3 py-1.5 safe-area-bottom">
      {/* 1. ROL: PÚBLICO GENERAL */}
      {role === 'espectador' && (
        <div className="max-w-sm mx-auto grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onSelectTab('cartelera')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'cartelera'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <Search
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'cartelera' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Cartelera de Shows</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'perfil'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <User
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'perfil' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Mi Perfil & Reservas</span>
          </button>
        </div>
      )}

      {/* 2. ROL: MÚSICO */}
      {role === 'musico' && (
        <div className="max-w-md mx-auto grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onSelectTab('convocatorias')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'convocatorias'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <Radio
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'convocatorias' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Convocatorias</span>
            {openCallsCount > 0 && (
              <span className="absolute top-1.5 right-6 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('acuerdos')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'acuerdos'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <Handshake
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'acuerdos' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Mis Propuestas</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'perfil'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <User
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'perfil' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Mi Banda & Rider</span>
          </button>
        </div>
      )}

      {/* 3. ROL: BAR */}
      {role === 'bar' && (
        <div className="max-w-sm mx-auto grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onSelectTab('convocatorias')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'convocatorias'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <Radio
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'convocatorias' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Mis Eventos</span>
            {barPendingBidsCount > 0 && (
              <span
                data-testid="bar-nav-pending-bids-badge"
                className="absolute top-1 right-6 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums"
              >
                {barPendingBidsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'perfil'
                ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 font-medium border border-transparent'
            }`}
          >
            <User
              className={`w-5 h-5 mb-0.5 ${
                activeTab === 'perfil' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[11px] tracking-tight">Mi Bar & Sala</span>
          </button>
        </div>
      )}
    </nav>
  );
};
