import React from 'react';
import { Link2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  classifyDemoLinkPlatform,
  MAX_EVENT_DEMO_LINKS,
} from '../../utils/eventDemoLinks.ts';

interface EventDemoLinksEditorProps {
  links: string[];
  onChange: (nextLinks: string[]) => void;
  defaultLinks?: string[];
  label?: string;
  helperText?: string;
  testIdPrefix?: string;
  accent?: 'amber' | 'cyan';
  errorMessage?: string | null;
}

const PLATFORM_STYLES: Record<string, string> = {
  spotify: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  youtube: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  soundcloud: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  bandcamp: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  other: 'bg-slate-800 text-slate-300 border-slate-700',
};

export const EventDemoLinksEditor: React.FC<EventDemoLinksEditorProps> = ({
  links,
  onChange,
  defaultLinks = [],
  label = 'Links a demos musicales (Spotify / YouTube)',
  helperText,
  testIdPrefix = 'event-demo-links',
  accent = 'amber',
  errorMessage,
}) => {
  const canAddMore = links.length < MAX_EVENT_DEMO_LINKS;
  const focusBorderClass =
    accent === 'cyan' ? 'focus:border-cyan-400' : 'focus:border-amber-500';
  const addBtnAccentClass =
    accent === 'cyan'
      ? 'text-cyan-300 hover:text-cyan-200 border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20'
      : 'text-amber-300 hover:text-amber-200 border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20';

  const normalizedCurrent = links.map((l) => l.trim().toLowerCase()).filter(Boolean);
  const normalizedDefaults = defaultLinks.map((l) => l.trim().toLowerCase()).filter(Boolean);
  const differsFromDefaults =
    normalizedDefaults.length > 0 &&
    (normalizedDefaults.length !== normalizedCurrent.length ||
      normalizedDefaults.some((d, idx) => normalizedCurrent[idx] !== d));

  const handleAddLink = () => {
    if (!canAddMore) return;
    onChange([...links, '']);
  };

  const handleChangeLink = (idx: number, value: string) => {
    onChange(links.map((item, i) => (i === idx ? value : item)));
  };

  const handleRemoveLink = (idx: number) => {
    onChange(links.filter((_, i) => i !== idx));
  };

  const handleRestoreDefaults = () => {
    onChange([...defaultLinks]);
  };

  return (
    <div
      data-testid={`${testIdPrefix}-editor`}
      className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
          <Link2
            className={`w-3.5 h-3.5 shrink-0 ${
              accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'
            }`}
          />
          <span>{label}</span>
          <span className="text-[11px] font-normal text-slate-400">(Opcional)</span>
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {differsFromDefaults && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-restore-defaults-btn`}
              onClick={handleRestoreDefaults}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restaurar defaults</span>
            </button>
          )}
          {canAddMore && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-add-btn`}
              onClick={handleAddLink}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${addBtnAccentClass}`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar link</span>
            </button>
          )}
        </div>
      </div>

      {helperText && (
        <p className="text-[11px] text-slate-400 leading-relaxed">{helperText}</p>
      )}

      {links.length === 0 ? (
        <div
          data-testid={`${testIdPrefix}-empty`}
          className="p-2.5 rounded-xl bg-slate-900/70 border border-dashed border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
        >
          <span className="text-[11px] text-slate-400">
            No hay links cargados para este evento. Podés sumar enlaces de Spotify o YouTube para que aparezcan en Cartelera.
          </span>
          <button
            type="button"
            data-testid={`${testIdPrefix}-add-first-btn`}
            onClick={handleAddLink}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0 self-start sm:self-center whitespace-nowrap ${addBtnAccentClass}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar link Spotify / YouTube</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {links.map((linkVal, idx) => {
            const classification = linkVal.trim()
              ? classifyDemoLinkPlatform(linkVal)
              : { platform: 'other', label: `Link #${idx + 1}` };
            const badgeStyle =
              PLATFORM_STYLES[classification.platform] || PLATFORM_STYLES.other;

            return (
              <div
                key={idx}
                data-testid={`${testIdPrefix}-row-${idx}`}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <span
                  data-testid={`${testIdPrefix}-platform-${idx}`}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold shrink-0 min-w-[74px] text-center ${badgeStyle}`}
                >
                  {classification.label}
                </span>
                <input
                  id={`${testIdPrefix}-input-${idx}`}
                  data-testid={`${testIdPrefix}-input-${idx}`}
                  type="url"
                  aria-label={`Link demo ${idx + 1} (Spotify o YouTube)`}
                  placeholder="https://open.spotify.com/... o https://youtube.com/..."
                  value={linkVal}
                  onChange={(e) => handleChangeLink(idx, e.target.value)}
                  className={`flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 outline-none ${focusBorderClass}`}
                />
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-remove-${idx}`}
                  aria-label={`Eliminar link ${idx + 1}`}
                  onClick={() => handleRemoveLink(idx)}
                  className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 flex items-center justify-center shrink-0 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {errorMessage && (
        <p
          data-testid={`${testIdPrefix}-error`}
          className="text-[11px] font-semibold text-rose-300"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
};
