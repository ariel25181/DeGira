import React from 'react';
import { ArrowRight, Clock, LogOut, Music, Ticket, Wine } from 'lucide-react';
import { getSessionRemainingInfo, type StoredSession } from '../../lib/degiraSession.ts';

interface SessionResumeModalProps {
  session: StoredSession | null;
  onContinue: () => void;
  onSwitchAccount: () => void;
}

export const SessionResumeModal: React.FC<SessionResumeModalProps> = ({
  session,
  onContinue,
  onSwitchAccount,
}) => {
  if (!session) return null;

  const remaining = getSessionRemainingInfo(session);
  const roleLabel =
    session.role === 'bar'
      ? 'Anfitrión'
      : session.role === 'musico'
      ? 'Músico'
      : 'Público General';

  const RoleIcon =
    session.role === 'bar' ? Wine : session.role === 'musico' ? Music : Ticket;

  const roleBadgeClass =
    session.role === 'bar'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : session.role === 'musico'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-resume-title"
        data-testid="session-resume-modal"
        className="w-full max-w-sm bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-5 sm:p-6 space-y-5">
          <div className="text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-2xl overflow-hidden border border-amber-500/40 shadow-md shadow-amber-500/10">
              <img
                src="./icons/degira-van.jpg"
                alt="DeGira"
                className="w-full h-full object-cover"
              />
            </div>
            <h2
              id="session-resume-title"
              className="text-lg sm:text-xl font-extrabold text-white tracking-tight"
            >
              ¿Querés seguir logueado?
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Tu sesión sigue activa. Elegí si querés continuar con esta cuenta o cambiar de usuario.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <RoleIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="text-sm font-bold text-white break-words leading-tight">
                  {session.userName}
                </strong>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${roleBadgeClass}`}
                >
                  {roleLabel}
                </span>
              </div>
              {session.userEmail && (
                <p className="text-xs text-slate-400 break-all">{session.userEmail}</p>
              )}
              <p className="text-[11px] text-emerald-400 font-medium flex flex-wrap items-center gap-1 pt-0.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="text-slate-300">Sesión de 24 h ·</span>
                <span>{remaining.label}</span>
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              data-testid="session-resume-continue-btn"
              onClick={onContinue}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Seguir como {session.userName}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              data-testid="session-resume-switch-btn"
              onClick={onSwitchAccount}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0 text-slate-300" />
              <span>Cambiar de cuenta</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
