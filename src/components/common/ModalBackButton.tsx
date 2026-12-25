import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface ModalBackButtonProps {
  onClick: () => void;
  label?: string;
  ariaLabel?: string;
  className?: string;
  testId?: string;
}

/**
 * Botón estándar de navegación hacia atrás ("Volver") para encabezados de
 * pantallas, modales y paneles en lugar del ícono de cruz ("×").
 */
export const ModalBackButton: React.FC<ModalBackButtonProps> = ({
  onClick,
  label = 'Volver',
  ariaLabel,
  className = '',
  testId,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel || label}
    data-testid={testId}
    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 flex items-center justify-center gap-1.5 text-slate-200 hover:text-white text-xs font-semibold shrink-0 transition-all active:scale-[0.97] ${className}`}
  >
    <ArrowLeft className="w-4 h-4 shrink-0" />
    <span>{label}</span>
  </button>
);
