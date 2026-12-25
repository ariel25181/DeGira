import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Star,
  ExternalLink,
  Calendar,
  Clock,
  Send,
  Save,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  EconomicTerms,
  ProposedDateOption,
  PublicEntryMode,
} from '../../types/index.ts';
import { offsetIsoDate, sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';
import { canMusicianUseEntryMode } from '../../domain/cuentaYOrdenRules.ts';
import type { OpportunityPrefillDraft } from '../../utils/directEvents.ts';
import { buildDefaultEventDemoLinks } from '../../utils/eventDemoLinks.ts';
import { CreationStepHeader } from '../common/CreationStepHeader.tsx';
import { CreationStepGuide } from '../common/CreationStepGuide.tsx';
import {
  MusicianProposalsIllustration,
  TitleNoteIllustration,
  GuitarAmpIllustration,
  MusicLinksIllustration,
  MusicianProfileIllustration,
  CalendarClockIllustration,
  PaymentCoinIllustration,
} from '../common/ActionIllustrations.tsx';

interface CreateMusicianOpportunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (opportunityId: string, published: boolean) => void;
  onViewMusician?: (musicianId: string) => void;
  initialDraft?: OpportunityPrefillDraft | null;
}

function makeDefaultProposedDates(): ProposedDateOption[] {
  return [
    {
      id: 'date-1',
      date: offsetIsoDate(10),
      slots: [{ id: 'slot-1-1', startTime: '21:00', endTime: '23:00' }],
    },
  ];
}

export const CreateMusicianOpportunityModal: React.FC<CreateMusicianOpportunityModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onViewMusician,
  initialDraft,
}) => {
  const { currentMusician, createMusicianOpportunity } = useApp();

  const [title, setTitle] = useState('');
  const [membersCountText, setMembersCountText] = useState('3');
  const [technicalRequirements, setTechnicalRequirements] = useState(
    currentMusician?.technicalRider || 'Equipos propios, amplificador de guitarra, micrófonos vocales'
  );
  const [demoLinks, setDemoLinks] = useState<string[]>(['']);
  const [proposedDates, setProposedDates] = useState<ProposedDateOption[]>(() =>
    makeDefaultProposedDates()
  );

  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('a_la_gorra');
  const [expectedTicketPriceARS, setExpectedTicketPriceARS] = useState<number>(0);
  const [economicTerms, setEconomicTerms] = useState<EconomicTerms>({
    remunerationMode: 'a_la_gorra',
    fixedCachetARS: 0,
    hatEnabled: true,
    currency: 'ARS',
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedSteps, setConfirmedSteps] = useState<Record<string, boolean>>({});
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [touchedSteps, setTouchedSteps] = useState<Record<string, boolean>>({});
  const [profileReviewed, setProfileReviewed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setConfirmedSteps({});
    setEditingStepId(null);
    setExpandedSteps({});
    setTouchedSteps({});
    setProfileReviewed(false);
    if (initialDraft) {
      setTitle(initialDraft.title);
      setMembersCountText(String(initialDraft.membersCount || 3));
      setTechnicalRequirements(initialDraft.technicalRequirements);
      setDemoLinks(initialDraft.demoLinks.length > 0 ? initialDraft.demoLinks : ['']);
      setProposedDates(
        initialDraft.proposedDates.length > 0
          ? initialDraft.proposedDates
          : makeDefaultProposedDates()
      );
      const safeEntry: PublicEntryMode =
        initialDraft.publicEntryMode === 'gratuita' ? 'gratuita' : 'a_la_gorra';
      setPublicEntryMode(safeEntry);
      setExpectedTicketPriceARS(0);
      setEconomicTerms(
        initialDraft.expectedEconomicTerms.remunerationMode === 'fijo'
          ? initialDraft.expectedEconomicTerms
          : { remunerationMode: 'a_la_gorra', fixedCachetARS: 0, hatEnabled: true, currency: 'ARS' }
      );
      return;
    }
    setTitle('');
    setMembersCountText(String(currentMusician?.membersCount || 3));
    setTechnicalRequirements(
      currentMusician?.technicalRider || 'Equipos propios, amplificador de guitarra, micrófonos vocales'
    );
    const defaultLinks = buildDefaultEventDemoLinks(currentMusician).slice(0, 3);
    setDemoLinks(defaultLinks.length > 0 ? defaultLinks : ['']);
    setProposedDates(makeDefaultProposedDates());
    setPublicEntryMode('a_la_gorra');
    setExpectedTicketPriceARS(0);
    setEconomicTerms({
      remunerationMode: 'a_la_gorra',
      fixedCachetARS: 0,
      hatEnabled: true,
      currency: 'ARS',
    });
  }, [isOpen, currentMusician, initialDraft]);

  if (!isOpen) return null;

  const handleAddDemo = () => {
    if (demoLinks.length >= 3) return;
    setDemoLinks((prev) => [...prev, '']);
  };

  const handleRemoveDemo = (idx: number) => {
    if (demoLinks.length <= 1) return;
    setDemoLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddDate = () => {
    if (proposedDates.length >= 3) return;
    const nextIdx = proposedDates.length + 1;
    setProposedDates((prev) => [
      ...prev,
      {
        id: `date-${Date.now()}-${nextIdx}`,
        date: offsetIsoDate(10 + nextIdx),
        slots: [{ id: `slot-${Date.now()}-1`, startTime: '21:00', endTime: '23:00' }],
      },
    ]);
  };

  const handleRemoveDate = (dIdx: number) => {
    if (proposedDates.length <= 1) return;
    setProposedDates((prev) => prev.filter((_, i) => i !== dIdx));
  };

  const handleAddSlot = (dIdx: number) => {
    setProposedDates((prev) =>
      prev.map((d, i) => {
        if (i !== dIdx || d.slots.length >= 3) return d;
        const sIdx = d.slots.length + 1;
        return {
          ...d,
          slots: [
            ...d.slots,
            {
              id: `slot-${Date.now()}-${sIdx}`,
              startTime: sIdx === 2 ? '22:00' : '23:00',
              endTime: sIdx === 2 ? '00:00' : '01:00',
            },
          ],
        };
      })
    );
  };

  const handleRemoveSlot = (dIdx: number, sIdx: number) => {
    setProposedDates((prev) =>
      prev.map((d, i) => {
        if (i !== dIdx || d.slots.length <= 1) return d;
        return { ...d, slots: d.slots.filter((_, j) => j !== sIdx) };
      })
    );
  };

  const handleAction = (publishImmediately: boolean) => {
    setFormError(null);

    const safeEntryMode: PublicEntryMode =
      publicEntryMode === 'gratuita' ? 'gratuita' : 'a_la_gorra';
    const check = canMusicianUseEntryMode(safeEntryMode, 0);
    if (!check.ok) {
      setFormError(check.reason || 'Solo los anfitriones pueden crear propuestas con entrada paga.');
      return;
    }

    const res = createMusicianOpportunity({
      title,
      membersCount: Number(membersCountText) || 0,
      technicalRequirements,
      demoLinks,
      proposedDates,
      publicEntryMode: safeEntryMode,
      expectedTicketPriceARS: 0,
      expectedEconomicTerms: economicTerms,
      publishImmediately,
    });

    if (!res.ok || !res.opportunity) {
      setFormError(res.message || 'No se pudo guardar la oportunidad.');
      return;
    }

    onCreated?.(res.opportunity.id, publishImmediately);
    onClose();
  };

  const ratingValue = currentMusician?.rating ?? 0;
  const reviewCount = currentMusician?.reviewCount ?? 0;

  const toggleStep = (id: string) => {
    setExpandedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const markConfirmed = (id: string) => {
    setConfirmedSteps((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    setEditingStepId((prev) => (prev === id ? null : prev));
    setExpandedSteps((prev) => ({ ...prev, [id]: false }));
  };
  const unconfirmStep = (id: string) => {
    setConfirmedSteps((prev) => ({ ...prev, [id]: false }));
    setEditingStepId(id);
    setExpandedSteps((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };
  const markTouched = (id: string) => {
    setTouchedSteps((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };
  const stepBodyTouchHandlers = (id: string) => ({
    onInputCapture: () => markTouched(id),
    onChangeCapture: () => markTouched(id),
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, input, select, textarea')) {
        markTouched(id);
      }
    },
  });

  const step1Valid = Boolean(title.trim() && Number(membersCountText) >= 1);
  const step2Valid = Boolean(technicalRequirements.trim());
  const step3Valid = demoLinks.some((l) => l.trim().length > 0);
  const stepDatesValid = proposedDates.some((d) => Boolean(d.date && d.slots.length > 0));
  const stepPayValid =
    economicTerms.remunerationMode !== 'fijo' || Number(economicTerms.fixedCachetARS || 0) > 0;
  const datesStepNum = currentMusician ? 5 : 4;
  const payStepNum = currentMusician ? 6 : 5;

  const step1Done = Boolean(confirmedSteps['opp-step-1'] && step1Valid);
  const step2Done = Boolean(confirmedSteps['opp-step-2'] && step2Valid);
  const step3Done = Boolean(confirmedSteps['opp-step-3'] && step3Valid);
  const step4Done = Boolean(confirmedSteps['opp-step-4'] && profileReviewed);
  const stepDatesDone = Boolean(confirmedSteps['opp-step-dates'] && stepDatesValid);
  const stepPayDone = Boolean(confirmedSteps['opp-step-pay'] && stepPayValid);

  const guideSteps = [
    { id: 'opp-step-1', step: 1, label: 'Propuesta', completed: step1Done },
    { id: 'opp-step-2', step: 2, label: 'Equipos', completed: step2Done },
    { id: 'opp-step-3', step: 3, label: 'Demos', completed: step3Done },
    ...(currentMusician
      ? [{ id: 'opp-step-4', step: 4, label: 'Perfil', completed: step4Done }]
      : []),
    { id: 'opp-step-dates', step: datesStepNum, label: 'Fechas', completed: stepDatesDone },
    { id: 'opp-step-pay', step: payStepNum, label: 'Pago', completed: stepPayDone },
  ];
  const nextStepId =
    (editingStepId && guideSteps.find((s) => s.id === editingStepId && !s.completed)?.id) ||
    guideSteps.find((s) => !s.completed)?.id;
  const jumpToStep = (id: string) => {
    setExpandedSteps((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };
  const cardCls = (done: boolean, isHighlighted: boolean) =>
    `scroll-mt-4 p-3.5 rounded-2xl border transition-colors ${
      isHighlighted
        ? 'bg-amber-500/[0.05] border-amber-400/75 ring-1 ring-inset ring-amber-400/25'
        : done
        ? 'bg-slate-950/70 border-emerald-500/35'
        : 'bg-slate-950/70 border-slate-800'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-opp-modal-title"
        className="w-full max-w-xl max-h-[90vh] flex flex-col bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center gap-3 bg-slate-900 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver"
            className="min-h-[38px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 flex items-center justify-center gap-1.5 text-slate-200 hover:text-white text-xs font-semibold shrink-0 transition-all active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
          <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-amber-400/35 flex items-center justify-center shadow-sm shrink-0">
            <MusicianProposalsIllustration className="w-7 h-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="create-opp-modal-title" className="text-sm sm:text-base font-extrabold text-white truncate">
              Publicar oportunidad
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {currentMusician?.stageName || 'Músico'} · Propuesta para anfitriones
            </p>
          </div>
        </div>

        <CreationStepGuide steps={guideSteps} onJumpToStep={jumpToStep} activeStepId={editingStepId} />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAction(true);
          }}
          className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs text-slate-300 bg-slate-900"
        >
          {initialDraft && (
            <div
              data-testid="opp-prefill-banner"
              className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] text-cyan-300"
            >
              Prellenado desde tu evento directo <strong className="text-white">"{initialDraft.title}"</strong> para recibir propuestas de anfitriones.
            </div>
          )}

          {/* Paso 1: Tu propuesta */}
          <div
            id="opp-step-1"
            className={`${cardCls(step1Done, nextStepId === 'opp-step-1')} space-y-3`}
          >
            <CreationStepHeader
              step={1}
              title="Tu propuesta"
              tooltip="Título del show y cuántos músicos son."
              illustration={<TitleNoteIllustration className="w-7 h-7" />}
              hint="Título y cantidad de músicos"
              completed={step1Done}
              isNext={nextStepId === 'opp-step-1'}
              isEditing={editingStepId === 'opp-step-1' && !step1Done}
              canConfirm={Boolean(touchedSteps['opp-step-1']) && step1Valid}
              onConfirm={() => markConfirmed('opp-step-1')}
              onEdit={() => unconfirmStep('opp-step-1')}
              collapsible
              expanded={Boolean(expandedSteps['opp-step-1'])}
              onToggleExpand={() => toggleStep('opp-step-1')}
            />
            {expandedSteps['opp-step-1'] && (
            <div {...stepBodyTouchHandlers('opp-step-1')} className={step1Done ? 'opacity-70 pointer-events-none select-none' : ''}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="opp-title-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Título del evento
                </label>
                <input
                  id="opp-title-input"
                  data-testid="opp-title-input"
                  type="text"
                  required
                  placeholder="Ej: Noche de Rock & Blues en vivo"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label htmlFor="opp-members-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Cuántos músicos
                </label>
                <input
                  id="opp-members-input"
                  data-testid="opp-members-input"
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={membersCountText}
                  onChange={(e) => setMembersCountText(sanitizeNumericInput(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums focus:border-amber-500 outline-none"
                />
              </div>
            </div>
            </div>
            )}
          </div>

          {/* Paso 2: Equipamiento */}
          <div
            id="opp-step-2"
            className={`${cardCls(step2Done, nextStepId === 'opp-step-2')} space-y-2.5`}
          >
            <CreationStepHeader
              step={2}
              title="Equipamiento"
              tooltip="Contá qué instrumentos o equipos llevás."
              illustration={<GuitarAmpIllustration className="w-7 h-7" />}
              hint="Tu rider o backline"
              completed={step2Done}
              isNext={nextStepId === 'opp-step-2'}
              isEditing={editingStepId === 'opp-step-2' && !step2Done}
              canConfirm={Boolean(touchedSteps['opp-step-2']) && step2Valid}
              onConfirm={() => markConfirmed('opp-step-2')}
              onEdit={() => unconfirmStep('opp-step-2')}
              collapsible
              expanded={Boolean(expandedSteps['opp-step-2'])}
              onToggleExpand={() => toggleStep('opp-step-2')}
            />
            {expandedSteps['opp-step-2'] && (
            <div {...stepBodyTouchHandlers('opp-step-2')} className={step2Done ? 'opacity-70 pointer-events-none select-none' : ''}>
            <textarea
              id="opp-tech-req"
              data-testid="opp-tech-req"
              required
              rows={2}
              placeholder="Ej: 2 guitarras eléctricas con amplificadores, bajo, batería básica y 2 micrófonos"
              value={technicalRequirements}
              onChange={(e) => setTechnicalRequirements(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
            />
            </div>
            )}
          </div>

          {/* Paso 3: Links a demos */}
          <div
            id="opp-step-3"
            className={`${cardCls(step3Done, nextStepId === 'opp-step-3')} space-y-2.5`}
          >
            <CreationStepHeader
              step={3}
              title="Links de demos"
              tooltip="Agregá de 1 a 3 links para escucharte."
              illustration={<MusicLinksIllustration className="w-7 h-7" />}
              hint={`${demoLinks.filter((l) => l.trim()).length}/3 cargados`}
              completed={step3Done}
              isNext={nextStepId === 'opp-step-3'}
              isEditing={editingStepId === 'opp-step-3' && !step3Done}
              canConfirm={Boolean(touchedSteps['opp-step-3']) && step3Valid}
              onConfirm={() => markConfirmed('opp-step-3')}
              onEdit={() => unconfirmStep('opp-step-3')}
              collapsible
              expanded={Boolean(expandedSteps['opp-step-3'])}
              onToggleExpand={() => toggleStep('opp-step-3')}
              action={
                expandedSteps['opp-step-3'] && !step3Done && demoLinks.length < 3 ? (
                  <button
                    type="button"
                    data-testid="opp-add-demo-btn"
                    onClick={handleAddDemo}
                    className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar</span>
                  </button>
                ) : null
              }
            />

            {expandedSteps['opp-step-3'] && (
            <div {...stepBodyTouchHandlers('opp-step-3')} className={`space-y-2 ${step3Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
              {demoLinks.map((linkVal, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    id={`opp-demo-link-${idx}`}
                    data-testid={`opp-demo-link-${idx}`}
                    type="url"
                    required={idx === 0}
                    placeholder="https://open.spotify.com/... o YouTube / SoundCloud"
                    value={linkVal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDemoLinks((prev) => prev.map((item, i) => (i === idx ? val : item)));
                    }}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
                  />
                  {demoLinks.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Quitar demo ${idx + 1}`}
                      onClick={() => handleRemoveDemo(idx)}
                      className="w-10 h-11 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-rose-400 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            )}
          </div>

          {/* Paso 4: Perfil y rating del músico */}
          {currentMusician && (
            <div
              id="opp-step-4"
              data-testid="opp-musician-profile-preview"
              className={`${cardCls(step4Done, nextStepId === 'opp-step-4')} space-y-2.5`}
            >
              <CreationStepHeader
                step={4}
                title="Tu perfil visible"
                tooltip="Así te verán los anfitriones."
                illustration={<MusicianProfileIllustration className="w-7 h-7" />}
                hint="Revisá cómo te ven los anfitriones"
                completed={step4Done}
                isNext={nextStepId === 'opp-step-4'}
                isEditing={editingStepId === 'opp-step-4' && !step4Done}
                canConfirm={Boolean(touchedSteps['opp-step-4']) && profileReviewed}
                onConfirm={() => markConfirmed('opp-step-4')}
                onEdit={() => unconfirmStep('opp-step-4')}
                collapsible
                expanded={Boolean(expandedSteps['opp-step-4'])}
                onToggleExpand={() => toggleStep('opp-step-4')}
              />
              {expandedSteps['opp-step-4'] && (
              <div {...stepBodyTouchHandlers('opp-step-4')} className={`space-y-2.5 ${step4Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                    <strong className="text-white">{currentMusician.stageName}</strong>
                    <span className="inline-flex items-center gap-1 text-amber-400 font-semibold tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>
                        {reviewCount > 0 ? `${ratingValue.toFixed(1)} (${reviewCount} ${reviewCount === 1 ? 'reseña' : 'reseñas'})` : 'Sin reseñas aún'}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="opp-musician-profile-link"
                    onClick={() => onViewMusician?.(currentMusician.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver perfil</span>
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer pt-1 border-t border-slate-800/70">
                  <input
                    type="checkbox"
                    checked={profileReviewed}
                    onChange={(e) => setProfileReviewed(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 accent-amber-500"
                  />
                  <span>Revisé cómo verán mi perfil los anfitriones</span>
                </label>
              </div>
              )}
            </div>
          )}

          {/* Paso 5: Fechas y horarios propuestos */}
          <div
            id="opp-step-dates"
            className={`${cardCls(stepDatesDone, nextStepId === 'opp-step-dates')} space-y-2.5`}
          >
            <CreationStepHeader
              step={datesStepNum}
              title="Fechas y horarios"
              tooltip="Proponé hasta 3 fechas posibles."
              illustration={<CalendarClockIllustration className="w-7 h-7" />}
              hint={`${proposedDates.length}/3 opción${proposedDates.length === 1 ? '' : 'es'}`}
              completed={stepDatesDone}
              isNext={nextStepId === 'opp-step-dates'}
              isEditing={editingStepId === 'opp-step-dates' && !stepDatesDone}
              canConfirm={Boolean(touchedSteps['opp-step-dates']) && stepDatesValid}
              onConfirm={() => markConfirmed('opp-step-dates')}
              onEdit={() => unconfirmStep('opp-step-dates')}
              collapsible
              expanded={Boolean(expandedSteps['opp-step-dates'])}
              onToggleExpand={() => toggleStep('opp-step-dates')}
              action={
                expandedSteps['opp-step-dates'] && !stepDatesDone && proposedDates.length < 3 ? (
                  <button
                    type="button"
                    data-testid="opp-add-date-btn"
                    onClick={handleAddDate}
                    className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar fecha</span>
                  </button>
                ) : null
              }
            />

            {expandedSteps['opp-step-dates'] && (
            <div {...stepBodyTouchHandlers('opp-step-dates')} className={`space-y-3 ${stepDatesDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
              {proposedDates.map((dateOpt, dIdx) => (
                <div
                  key={dateOpt.id}
                  data-testid={`opp-date-group-${dIdx}`}
                  className="p-3 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1">
                      <label
                        htmlFor={`opp-date-input-${dIdx}`}
                        className="flex items-center gap-1 text-[11px] font-semibold text-slate-300 mb-1"
                      >
                        <Calendar className="w-3 h-3 text-amber-400" />
                        <span>Fecha opción #{dIdx + 1}</span>
                      </label>
                      <input
                        id={`opp-date-input-${dIdx}`}
                        data-testid={`opp-date-input-${dIdx}`}
                        type="date"
                        required
                        value={dateOpt.date}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setProposedDates((prev) =>
                            prev.map((d, i) => (i === dIdx ? { ...d, date: nextDate } : d))
                          );
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                      />
                    </div>
                    {proposedDates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDate(dIdx)}
                        className="mt-5 px-2.5 min-h-[44px] rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-[11px] font-semibold shrink-0"
                      >
                        Quitar
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Horarios ({dateOpt.slots.length}/3)</span>
                      </span>
                      {dateOpt.slots.length < 3 && (
                        <button
                          type="button"
                          data-testid={`opp-add-slot-btn-${dIdx}`}
                          onClick={() => handleAddSlot(dIdx)}
                          className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Agregar horario</span>
                        </button>
                      )}
                    </div>

                    {dateOpt.slots.map((slot, sIdx) => (
                      <div key={slot.id} className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5">
                          <label className="sr-only" htmlFor={`opp-slot-start-${dIdx}-${sIdx}`}>
                            Hora inicio
                          </label>
                          <input
                            id={`opp-slot-start-${dIdx}-${sIdx}`}
                            data-testid={`opp-slot-start-${dIdx}-${sIdx}`}
                            type="time"
                            required
                            value={slot.startTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProposedDates((prev) =>
                                prev.map((d, i) =>
                                  i === dIdx
                                    ? {
                                        ...d,
                                        slots: d.slots.map((s, j) =>
                                          j === sIdx ? { ...s, startTime: val } : s
                                        ),
                                      }
                                    : d
                                )
                              );
                            }}
                            className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                          />
                        </div>
                        <div className="col-span-5">
                          <label className="sr-only" htmlFor={`opp-slot-end-${dIdx}-${sIdx}`}>
                            Hora cierre
                          </label>
                          <input
                            id={`opp-slot-end-${dIdx}-${sIdx}`}
                            data-testid={`opp-slot-end-${dIdx}-${sIdx}`}
                            type="time"
                            required
                            value={slot.endTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProposedDates((prev) =>
                                prev.map((d, i) =>
                                  i === dIdx
                                    ? {
                                        ...d,
                                        slots: d.slots.map((s, j) =>
                                          j === sIdx ? { ...s, endTime: val } : s
                                        ),
                                      }
                                    : d
                                )
                              );
                            }}
                            className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                          />
                        </div>
                        <div className="col-span-2 flex justify-end">
                          {dateOpt.slots.length > 1 && (
                            <button
                              type="button"
                              aria-label="Quitar horario"
                              onClick={() => handleRemoveSlot(dIdx, sIdx)}
                              className="w-9 h-10 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-rose-400 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>

          {/* Paso 6: Modalidad de pago */}
          <div
            id="opp-step-pay"
            className={`${cardCls(stepPayDone, nextStepId === 'opp-step-pay')} space-y-2.5`}
          >
            <CreationStepHeader
              step={payStepNum}
              title="Modalidad de pago"
              tooltip="Indicá qué entrada y pago proponés."
              illustration={<PaymentCoinIllustration className="w-7 h-7" />}
              hint="Entrada y acuerdo económico"
              completed={stepPayDone}
              isNext={nextStepId === 'opp-step-pay'}
              isEditing={editingStepId === 'opp-step-pay' && !stepPayDone}
              canConfirm={Boolean(touchedSteps['opp-step-pay']) && stepPayValid}
              onConfirm={() => markConfirmed('opp-step-pay')}
              onEdit={() => unconfirmStep('opp-step-pay')}
              collapsible
              expanded={Boolean(expandedSteps['opp-step-pay'])}
              onToggleExpand={() => toggleStep('opp-step-pay')}
            />
            {expandedSteps['opp-step-pay'] && (
            <div {...stepBodyTouchHandlers('opp-step-pay')} className={stepPayDone ? 'opacity-70 pointer-events-none select-none' : ''}>
            <EconomicTermsEditor
              publicEntryMode={publicEntryMode}
              onChangePublicEntryMode={setPublicEntryMode}
              ticketPriceARS={0}
              onChangeTicketPriceARS={setExpectedTicketPriceARS}
              economicTerms={economicTerms}
              onChangeEconomicTerms={setEconomicTerms}
              allowPendingMode={false}
              allowPendingPercentageNegotiation={false}
              simplified={true}
              showEntryModeSection={true}
              allowedEntryModes={['a_la_gorra', 'gratuita']}
              testIdPrefix="opp-econ"
            />
            </div>
            )}
          </div>

          {formError && (
            <div
              data-testid="opp-form-error"
              className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 font-semibold"
            >
              {formError}
            </div>
          )}

          {/* Action buttons ordered vertically with illustrated icon tiles */}
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="submit"
              data-testid="opp-publish-btn"
              className="w-full min-h-[54px] py-2.5 px-3.5 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border border-amber-300/80 text-slate-950 font-black text-xs sm:text-[13px] flex items-center justify-between gap-3 transition-all shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30 active:scale-[0.98]"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-amber-200/30 flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4 text-amber-400" />
                </div>
                <span>Publicar para anfitriones</span>
              </div>
            </button>
            <button
              type="button"
              data-testid="opp-save-draft-btn"
              onClick={() => handleAction(false)}
              className="w-full min-h-[50px] py-2.5 px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800/90 border border-slate-700/80 hover:border-slate-500 text-slate-200 font-bold text-xs flex items-center gap-3 transition-all active:scale-[0.98]"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
                <Save className="w-4 h-4 text-slate-300" />
              </div>
              <span>Guardar como borrador</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
