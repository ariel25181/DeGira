import React from 'react';
import { InfoTooltip } from './InfoTooltip.tsx';

interface CreationStepHeaderProps {
  step: number;
  title: string;
  tooltip: string;
  action?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
}

export const CreationStepHeader: React.FC<CreationStepHeaderProps> = ({
  step,
  title,
  tooltip,
  action,
  align = 'left',
}) => (
  <div className="flex items-center justify-between gap-2">
    <div className="flex items-center gap-2 min-w-0">
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0 shadow-sm"
      >
        {step}
      </span>
      <span className="text-xs font-extrabold text-white tracking-tight truncate">
        {title}
      </span>
      <InfoTooltip text={tooltip} label={`Ayuda: ${title}`} align={align} />
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
