import React from 'react';
import { Check } from 'lucide-react';
import { InfoTooltip } from './InfoTooltip.tsx';

interface CreationStepHeaderProps {
  step: number;
  title: string;
  tooltip: string;
  illustration?: React.ReactNode;
  hint?: string;
  completed?: boolean;
  isNext?: boolean;
  onConfirm?: () => void;
  canConfirm?: boolean;
  confirmLabel?: string;
  action?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
}

export const CreationStepHeader: React.FC<CreationStepHeaderProps> = ({
  step,
  title,
  tooltip,
  illustration,
  hint,
  completed = false,
  isNext = false,
  onConfirm,
  canConfirm = false,
  confirmLabel = 'Confirmar',
  action,
  align = 'left',
}) => (
  <div className="flex items-center justify-between gap-2">
    <div className="flex items-center gap-2.5 min-w-0">
      {illustration && (
        <div
          className={`w-10 h-10 rounded-xl bg-slate-950/90 border flex items-center justify-center shrink-0 shadow-sm transition-colors ${
            completed
              ? 'border-emerald-500/45'
              : isNext
              ? 'border-amber-400/70 shadow-amber-500/15'
              : 'border-slate-700/80'
          }`}
        >
          {illustration}
        </div>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 shadow-sm transition-colors ${
              completed
                ? 'bg-emerald-400 text-slate-950'
                : isNext
                ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-400/35'
                : 'bg-slate-800 text-amber-300 border border-slate-700'
            }`}
          >
            {completed ? <Check className="w-3 h-3 stroke-[3]" /> : step}
          </span>
          <span className="text-xs sm:text-[13px] font-extrabold text-white tracking-tight truncate">
            {title}
          </span>
          <InfoTooltip text={tooltip} label={`Ayuda: ${title}`} align={align} />
        </div>
        {(hint || isNext || completed) && (
          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] leading-tight">
            {completed ? (
              <span className="font-bold text-emerald-400">Listo</span>
            ) : isNext ? (
              <span className="font-bold text-amber-300">
                {step === 1 ? 'Empezá acá' : 'Siguiente paso'}
              </span>
            ) : null}
            {hint && (
              <span className="text-slate-400 truncate">
                {completed || isNext ? `· ${hint}` : hint}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
    {(action || (!completed && onConfirm && canConfirm)) && (
      <div className="shrink-0 flex items-center gap-1.5">
        {action}
        {!completed && onConfirm && canConfirm && (
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 transition-all active:scale-[0.96] ${
              isNext
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 shadow-sm'
                : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border-emerald-500/40'
            }`}
          >
            <Check className="w-3 h-3 stroke-[2.8]" />
            <span>{confirmLabel}</span>
          </button>
        )}
      </div>
    )}
  </div>
);
