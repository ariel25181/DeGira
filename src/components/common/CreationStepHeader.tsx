import React from 'react';
import { Check, Pencil, ChevronDown, ChevronUp } from 'lucide-react';
import { InfoTooltip } from './InfoTooltip.tsx';

interface CreationStepHeaderProps {
  step: number;
  title: string;
  tooltip: string;
  illustration?: React.ReactNode;
  hint?: string;
  completed?: boolean;
  isNext?: boolean;
  isEditing?: boolean;
  onConfirm?: () => void;
  onEdit?: () => void;
  canConfirm?: boolean;
  confirmLabel?: string;
  editLabel?: string;
  action?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  collapsible?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

export const CreationStepHeader: React.FC<CreationStepHeaderProps> = ({
  step,
  title,
  tooltip,
  illustration,
  hint,
  completed = false,
  isNext = false,
  isEditing = false,
  onConfirm,
  onEdit,
  canConfirm = false,
  confirmLabel = 'Confirmar',
  editLabel = 'Editar',
  action,
  align = 'left',
  collapsible = false,
  expanded = true,
  onToggleExpand,
}) => {
  const showYellow = !completed && (isNext || isEditing);
  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!collapsible || !onToggleExpand) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onToggleExpand();
  };
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!collapsible || !onToggleExpand) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      onToggleExpand();
    }
  };
  return (
    <div
      role={collapsible ? 'button' : undefined}
      tabIndex={collapsible ? 0 : undefined}
      aria-expanded={collapsible ? expanded : undefined}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      className={`flex items-center justify-between gap-2 ${
        collapsible ? 'cursor-pointer select-none' : ''
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {illustration && (
          <div
            className={`w-10 h-10 rounded-xl bg-slate-950/90 border flex items-center justify-center shrink-0 shadow-sm transition-colors ${
              completed
                ? 'border-emerald-500/45'
                : showYellow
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
                  : showYellow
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
          {(hint || showYellow || completed) && (
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] leading-tight">
              {completed ? (
                <span className="font-bold text-emerald-400">Listo</span>
              ) : isEditing ? (
                <span className="font-bold text-amber-300">Editando</span>
              ) : isNext ? (
                <span className="font-bold text-amber-300">
                  {step === 1 ? 'Empezá acá' : 'Siguiente paso'}
                </span>
              ) : null}
              {hint && (
                <span className="text-slate-400 truncate">
                  {completed || showYellow ? `· ${hint}` : hint}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      {(action || (completed && onEdit) || (!completed && onConfirm) || collapsible) && (
        <div className="shrink-0 flex items-center gap-1.5">
          {action}
          {completed && onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`${editLabel} paso ${step}: ${title}`}
              className="min-h-[28px] px-2.5 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 transition-all active:scale-[0.96] bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/40"
            >
              <Pencil className="w-3 h-3" />
              <span>{editLabel}</span>
            </button>
          ) : !completed && onConfirm ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={!canConfirm}
              aria-label={`${confirmLabel} paso ${step}: ${title}`}
              className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 transition-all ${
                !canConfirm
                  ? 'bg-slate-900 text-slate-500 border-slate-700/70 opacity-60 cursor-not-allowed'
                  : showYellow
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 shadow-sm active:scale-[0.96]'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/45 active:scale-[0.96]'
              }`}
            >
              <Check className="w-3 h-3 stroke-[2.8]" />
              <span>{confirmLabel}</span>
            </button>
          ) : null}
          {collapsible && onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={expanded ? `Colapsar paso ${step}: ${title}` : `Expandir paso ${step}: ${title}`}
              className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
            >
              {expanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

