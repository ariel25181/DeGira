import React from 'react';
import { ChevronDown, Filter, RotateCcw } from 'lucide-react';
import type { DropdownOption } from '../../utils/eventHierarchy.ts';

export interface CascadingDropdownField {
  id: string;
  testId: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  disabled?: boolean;
}

interface CascadingDropdownBarProps {
  title?: string;
  fields: CascadingDropdownField[];
  onReset?: () => void;
  hasActiveFilters?: boolean;
  resetTestId?: string;
}

export const CascadingDropdownBar: React.FC<CascadingDropdownBarProps> = ({
  title,
  fields,
  onReset,
  hasActiveFilters = false,
  resetTestId,
}) => {
  const gridColsClass =
    fields.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : fields.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : fields.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1';

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 space-y-2.5">
      {(title || (hasActiveFilters && onReset)) && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Filter className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{title || 'Filtros'}</span>
          </div>
          {hasActiveFilters && onReset && (
            <button
              type="button"
              data-testid={resetTestId}
              aria-label="Limpiar filtros"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      )}

      <div className={`grid ${gridColsClass} gap-2.5`}>
        {fields.map((field) => (
          <div key={field.id} className="space-y-1 min-w-0">
            <label
              htmlFor={field.id}
              className="block text-[11px] font-semibold text-slate-400 truncate"
            >
              {field.label}
            </label>
            <div className="relative">
              <select
                id={field.id}
                data-testid={field.testId}
                value={field.value}
                disabled={field.disabled}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full min-h-[42px] appearance-none bg-slate-950 border border-slate-800 hover:border-amber-500/40 focus:border-amber-500 rounded-xl pl-3 pr-9 py-2 text-xs font-semibold text-slate-100 outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed truncate"
              >
                {field.options.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    data-testid={opt.testId}
                    className="bg-slate-900 text-slate-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
