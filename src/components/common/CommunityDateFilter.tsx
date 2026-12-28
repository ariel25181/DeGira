import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, X } from 'lucide-react';

export interface CommunityDateFilterValue {
  mode: 'exact' | 'range' | 'month';
  date?: string;
  endDate?: string;
  month?: string;
}

interface CommunityDateFilterProps {
  value: CommunityDateFilterValue | null;
  onChange: (next: CommunityDateFilterValue | null) => void;
  eventDates: string[];
  matchCount: number;
  totalCount: number;
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MONTH_SHORT = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function formatShortIso(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const [, year, month, day] = match;
  const mIdx = Number(month) - 1;
  return `${Number(day)} ${MONTH_SHORT[mIdx] || month} ${year}`;
}

function formatMonthLabel(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const [, year, month] = match;
  const mIdx = Number(month) - 1;
  return `${MONTH_NAMES[mIdx] || month} ${year}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDateFilterSummary(value: CommunityDateFilterValue | null): string {
  if (!value) return 'Todas las fechas';
  if (value.mode === 'month' && value.month) {
    return formatMonthLabel(value.month);
  }
  if (value.mode === 'exact' && value.date) {
    return formatShortIso(value.date);
  }
  if (value.mode === 'range' && value.date) {
    if (value.endDate && value.endDate !== value.date) {
      return `${formatShortIso(value.date)} – ${formatShortIso(value.endDate)}`;
    }
    return `Desde ${formatShortIso(value.date)}`;
  }
  return 'Todas las fechas';
}

export function matchesCommunityDateFilter(
  eventDate: string | undefined,
  filter: CommunityDateFilterValue | null
): boolean {
  if (!filter) return true;
  const d = eventDate || '';
  if (filter.mode === 'month' && filter.month) {
    return d.startsWith(filter.month);
  }
  if (filter.mode === 'exact' && filter.date) {
    return d === filter.date;
  }
  if (filter.mode === 'range' && filter.date) {
    if (filter.endDate) {
      const start = filter.date <= filter.endDate ? filter.date : filter.endDate;
      const end = filter.date <= filter.endDate ? filter.endDate : filter.date;
      return d >= start && d <= end;
    }
    return d >= filter.date;
  }
  return true;
}

export const CommunityDateFilter: React.FC<CommunityDateFilterProps> = ({
  value,
  onChange,
  eventDates,
  matchCount,
  totalCount,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<'exact' | 'range' | 'month'>(
    value?.mode || 'exact'
  );
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const dayCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of eventDates) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        map.set(d, (map.get(d) || 0) + 1);
      }
    }
    return map;
  }, [eventDates]);

  const monthCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of eventDates) {
      const ym = d.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        map.set(ym, (map.get(ym) || 0) + 1);
      }
    }
    return map;
  }, [eventDates]);

  const defaultAnchor = useMemo(() => {
    if (value?.date && /^\d{4}-\d{2}-\d{2}$/.test(value.date)) {
      return { year: Number(value.date.slice(0, 4)), monthIdx: Number(value.date.slice(5, 7)) - 1 };
    }
    if (value?.month && /^\d{4}-\d{2}$/.test(value.month)) {
      return { year: Number(value.month.slice(0, 4)), monthIdx: Number(value.month.slice(5, 7)) - 1 };
    }
    const sorted = eventDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const today = getTodayIso();
    const target = sorted.find((d) => d >= today) || sorted[0] || today;
    return { year: Number(target.slice(0, 4)), monthIdx: Number(target.slice(5, 7)) - 1 };
  }, [value, eventDates]);

  const [viewYear, setViewYear] = useState(defaultAnchor.year);
  const [viewMonthIdx, setViewMonthIdx] = useState(defaultAnchor.monthIdx);

  const toggleOpen = () => {
    if (!isOpen) {
      setViewYear(defaultAnchor.year);
      setViewMonthIdx(defaultAnchor.monthIdx);
      if (value?.mode) setActiveMode(value.mode);
    }
    setIsOpen((prev) => !prev);
  };

  const switchMode = (nextMode: 'exact' | 'range' | 'month') => {
    setActiveMode(nextMode);
    setHoverDate(null);
  };

  const goPrevMonth = () => {
    if (viewMonthIdx === 0) {
      setViewMonthIdx(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonthIdx((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonthIdx === 11) {
      setViewMonthIdx(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonthIdx((m) => m + 1);
    }
  };

  const handleDayClick = (iso: string) => {
    if (activeMode === 'exact') {
      if (value?.mode === 'exact' && value.date === iso) {
        onChange(null);
      } else {
        onChange({ mode: 'exact', date: iso });
      }
      return;
    }
    // Range selection
    if (!value || value.mode !== 'range' || !value.date || value.endDate) {
      onChange({ mode: 'range', date: iso });
      return;
    }
    if (iso === value.date) {
      onChange({ mode: 'range', date: iso, endDate: iso });
      return;
    }
    const start = iso < value.date ? iso : value.date;
    const end = iso < value.date ? value.date : iso;
    onChange({ mode: 'range', date: start, endDate: end });
    setHoverDate(null);
  };

  const handleMonthClick = (monthIdx: number) => {
    const ym = `${viewYear}-${pad2(monthIdx + 1)}`;
    if (value?.mode === 'month' && value.month === ym) {
      onChange(null);
    } else {
      onChange({ mode: 'month', month: ym });
    }
  };

  const handleJumpToday = () => {
    const today = getTodayIso();
    const y = Number(today.slice(0, 4));
    const m = Number(today.slice(5, 7)) - 1;
    setViewYear(y);
    setViewMonthIdx(m);
    if (activeMode === 'month') {
      onChange({ mode: 'month', month: `${y}-${pad2(m + 1)}` });
    } else if (activeMode === 'exact') {
      onChange({ mode: 'exact', date: today });
    } else {
      onChange({ mode: 'range', date: today });
    }
  };

  // Build calendar cells (Monday-first)
  const firstDayOfMonth = new Date(viewYear, viewMonthIdx, 1);
  const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(viewYear, viewMonthIdx + 1, 0).getDate();
  const todayIso = getTodayIso();

  const rangeStart = value?.mode === 'range' && value.date ? value.date : null;
  const rangeEndRaw =
    value?.mode === 'range' && value.date
      ? value.endDate || (hoverDate && hoverDate !== value.date ? hoverDate : null)
      : null;
  const rangeMin = rangeStart && rangeEndRaw ? (rangeStart <= rangeEndRaw ? rangeStart : rangeEndRaw) : rangeStart;
  const rangeMax = rangeStart && rangeEndRaw ? (rangeStart <= rangeEndRaw ? rangeEndRaw : rangeStart) : rangeStart;

  const currentMonthEventCount = monthCounts.get(`${viewYear}-${pad2(viewMonthIdx + 1)}`) || 0;

  return (
    <div
      data-testid="admin-promo-date-filter-bar"
      className="rounded-2xl bg-slate-950/85 border border-slate-800 overflow-hidden"
    >
      {/* Compact trigger row */}
      <div className="px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="admin-promo-calendar-toggle-btn"
          onClick={toggleOpen}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left group"
        >
          <div
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              value
                ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 group-hover:border-amber-400/50 group-hover:text-amber-300'
            }`}
          >
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 leading-none mb-0.5">
              Filtrar por fecha
              {value
                ? ` · ${
                    value.mode === 'month'
                      ? 'Mes'
                      : value.mode === 'range'
                      ? 'Rango'
                      : 'Exacta'
                  }`
                : ''}
            </p>
            <p className={`text-xs font-bold truncate ${value ? 'text-amber-200' : 'text-white'}`}>
              {formatDateFilterSummary(value)}
              {value && (
                <span className="ml-1.5 text-[11px] font-semibold text-slate-400">
                  ({matchCount} de {totalCount})
                </span>
              )}
            </p>
          </div>
          <span className="text-slate-400 group-hover:text-white shrink-0">
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {value && (
          <button
            type="button"
            data-testid="admin-promo-clear-date-filter-btn"
            onClick={() => {
              onChange(null);
              setHoverDate(null);
            }}
            className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-amber-300 flex items-center justify-center shrink-0"
            aria-label="Limpiar filtro de fecha"
            title="Limpiar filtro"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Interactive calendar panel */}
      {isOpen && (
        <div
          data-testid="admin-promo-calendar-panel"
          className="px-3 pb-3 pt-2 border-t border-slate-800/90 space-y-3 bg-slate-950"
        >
          {/* Mode selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
            {[
              { id: 'exact', label: 'Fecha exacta' },
              { id: 'range', label: 'Rango' },
              { id: 'month', label: 'Solo mes' },
            ].map((tab) => {
              const active = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`calendar-mode-${tab.id}`}
                  onClick={() => switchMode(tab.id as 'exact' | 'range' | 'month')}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeMode === 'month' ? (
            <div className="space-y-2.5">
              {/* Year switcher */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y - 1)}
                  className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
                  aria-label="Año anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-extrabold text-white font-display">{viewYear}</span>
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y + 1)}
                  className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
                  aria-label="Año siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Months grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {MONTH_NAMES.map((name, idx) => {
                  const ym = `${viewYear}-${pad2(idx + 1)}`;
                  const count = monthCounts.get(ym) || 0;
                  const selected = value?.mode === 'month' && value.month === ym;
                  return (
                    <button
                      key={ym}
                      type="button"
                      data-testid={`calendar-month-${ym}`}
                      onClick={() => handleMonthClick(idx)}
                      className={`min-h-[46px] px-2 py-1.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center ${
                        selected
                          ? 'bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-sm'
                          : count > 0
                          ? 'bg-slate-900 text-white border-slate-700 hover:border-amber-400/60 hover:bg-slate-800'
                          : 'bg-slate-950 text-slate-500 border-slate-800/80 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{name}</span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 ${
                          selected
                            ? 'text-slate-900 font-bold'
                            : count > 0
                            ? 'text-amber-300/90 font-semibold'
                            : 'text-slate-600'
                        }`}
                      >
                        {count} {count === 1 ? 'show' : 'shows'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Month switcher */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
                  aria-label="Mes anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center">
                  <p className="text-sm font-extrabold text-white font-display leading-tight">
                    {MONTH_NAMES[viewMonthIdx]} {viewYear}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-tight">
                    {currentMonthEventCount}{' '}
                    {currentMonthEventCount === 1 ? 'evento este mes' : 'eventos este mes'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
                  aria-label="Mes siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {activeMode === 'range' && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px]">
                  <span className="text-slate-400">
                    Desde:{' '}
                    <strong className="text-amber-200">
                      {value?.mode === 'range' && value.date ? formatShortIso(value.date) : 'Elegí día'}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    Hasta:{' '}
                    <strong className="text-amber-200">
                      {value?.mode === 'range' && value.endDate
                        ? formatShortIso(value.endDate)
                        : 'Elegí día'}
                    </strong>
                  </span>
                </div>
              )}

              {/* Weekday header */}
              <div className="grid grid-cols-7 gap-1 text-center pt-0.5">
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="text-[10px] font-bold text-slate-500 py-0.5">
                    {wd}
                  </span>
                ))}
              </div>

              {/* Day cells */}
              <div
                className="grid grid-cols-7 gap-1"
                onMouseLeave={() => setHoverDate(null)}
              >
                {Array.from({ length: startWeekday }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-9" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = toIsoDate(viewYear, viewMonthIdx, day);
                  const count = dayCounts.get(iso) || 0;
                  const isToday = iso === todayIso;
                  const isExactSelected = value?.mode === 'exact' && value.date === iso;
                  const isRangeEndpoint =
                    activeMode === 'range' &&
                    value?.mode === 'range' &&
                    (value.date === iso || value.endDate === iso);
                  const isInRange =
                    activeMode === 'range' &&
                    rangeMin &&
                    rangeMax &&
                    iso > rangeMin &&
                    iso < rangeMax;
                  const isSelected = isExactSelected || isRangeEndpoint;

                  return (
                    <button
                      key={iso}
                      type="button"
                      data-testid={`calendar-day-${iso}`}
                      onClick={() => handleDayClick(iso)}
                      onMouseEnter={() => {
                        if (activeMode === 'range' && value?.mode === 'range' && value.date && !value.endDate) {
                          setHoverDate(iso);
                        }
                      }}
                      title={
                        count > 0
                          ? `${formatShortIso(iso)} · ${count} ${count === 1 ? 'evento' : 'eventos'}`
                          : formatShortIso(iso)
                      }
                      className={`relative h-9 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-colors border ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                          : isInRange
                          ? 'bg-amber-400/20 text-amber-100 border-amber-400/35'
                          : isToday
                          ? 'bg-slate-900 text-cyan-200 border-cyan-500/60 hover:bg-slate-800'
                          : count > 0
                          ? 'bg-slate-900 text-white border-slate-700/80 hover:border-amber-400/60 hover:bg-slate-800'
                          : 'bg-transparent text-slate-500 border-transparent hover:bg-slate-900 hover:text-slate-300'
                      }`}
                    >
                      <span className="leading-none">{day}</span>
                      {count > 0 && (
                        <span
                          className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-slate-950' : 'bg-amber-400'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleJumpToday}
                className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-cyan-300"
              >
                {activeMode === 'month' ? 'Mes actual' : 'Hoy'}
              </button>
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setHoverDate(null);
                  }}
                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  Ver todas
                </button>
              )}
            </div>
            <button
              type="button"
              data-testid="admin-promo-calendar-done-btn"
              onClick={() => setIsOpen(false)}
              className="min-h-[32px] px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
