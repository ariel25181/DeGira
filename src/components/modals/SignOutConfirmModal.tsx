import React from 'react';
import { LogOut, X } from 'lucide-react';

interface SignOutConfirmModalProps {
  isOpen: boolean;
  userDisplayName?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const SignOutConfirmModal: React.FC<SignOutConfirmModalProps> = ({
  isOpen,
  userDisplayName,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signout-confirm-title"
        data-testid="signout-confirm-modal"
        className="w-full max-w-sm bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <h2 id="signout-confirm-title" className="text-base font-bold text-white">
              ¿Cerrar sesión?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar cierre de sesión"
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            ¿Estás seguro de que querés cerrar sesión
            {userDisplayName ? (
              <>
                {' '}
                de <strong className="text-white">{userDisplayName}</strong>
              </>
            ) : null}
            ?
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="signout-cancel-btn"
              onClick={onCancel}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="signout-confirm-btn"
              onClick={onConfirm}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
