import React, { useEffect, useRef } from 'react';
import { Check, ArrowRight } from 'lucide-react';

export interface GuideStepItem {
  id: string;
  step: number;
  label: string;
  completed: boolean;
}

interface CreationStepGuideProps {
  steps: GuideStepItem[];
  onJumpToStep: (elementId: string) => void;
  completedText?: string;
  activeStepId?: string | null;
}

export const CreationStepGuide: React.FC<CreationStepGuideProps> = ({
  steps,
  onJumpToStep,
  completedText = '¡Todo listo para publicar!',
  activeStepId = null,
}) => {
  const nextStep =
    (activeStepId ? steps.find((s) => s.id === activeStepId && !s.completed) : undefined) ||
    steps.find((s) => !s.completed);
  const completedCount = steps.filter((s) => s.completed).length;
  const allDone = completedCount === steps.length && steps.length > 0;
  const progressPct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;
  const stripRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !nextStep) return;
    const pill = pillRefs.current[nextStep.id];
    if (!pill) return;
    const pillLeft = pill.offsetLeft;
    const pillRight = pillLeft + pill.offsetWidth;
    const viewLeft = strip.scrollLeft;
    const viewRight = viewLeft + strip.clientWidth;
    if (pillLeft < viewLeft + 12 || pillRight > viewRight - 12) {
      strip.scrollTo({
        left: Math.max(0, pillLeft - 16),
        behavior: 'smooth',
      });
    }
  }, [nextStep?.id]);

  return (
    <div
      data-testid="creation-step-guide"
      className="py-2.5 bg-slate-950/85 border-b border-slate-800 space-y-2 shrink-0"
    >
      <div className="px-4 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0 font-semibold">
          {allDone ? (
            <span className="text-emerald-300 truncate flex items-center gap-1">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{completedText}</span>
            </span>
          ) : nextStep ? (
            <button
              type="button"
              onClick={() => onJumpToStep(nextStep.id)}
              className="text-amber-300 hover:text-amber-200 truncate flex items-center gap-1 text-left"
            >
              <ArrowRight className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {completedCount === 0 ? 'Empezá por' : 'Seguí con'}{' '}
                <strong className="text-white">
                  {nextStep.step}. {nextStep.label}
                </strong>
              </span>
            </button>
          ) : null}
        </div>
        <span className="text-[10px] font-mono font-bold text-slate-400 tabular-nums shrink-0">
          {completedCount}/{steps.length}
        </span>
      </div>

      {/* Slim progress bar */}
      <div className="px-4">
        <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              allDone ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Tappable numbered roadmap */}
      <div
        ref={stripRef}
        className="flex items-center gap-1.5 overflow-x-auto px-4 scroll-px-4 pb-0.5 no-scrollbar"
      >
        {steps.map((s) => {
          const isNext = nextStep?.id === s.id;
          return (
            <button
              key={s.id}
              ref={(el) => {
                pillRefs.current[s.id] = el;
              }}
              type="button"
              onClick={() => onJumpToStep(s.id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap shrink-0 transition-all active:scale-[0.96] ${
                s.completed
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : isNext
                  ? 'bg-amber-500/20 border-amber-400/75 text-amber-200 shadow-sm shadow-amber-500/10'
                  : 'bg-slate-900 border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center shrink-0 ${
                  s.completed
                    ? 'bg-emerald-400 text-slate-950'
                    : isNext
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {s.completed ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : s.step}
              </span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
