import React from 'react';
import {
  EconomicTerms,
  PercentageCalculationBase,
  PublicEntryMode,
  RemunerationMode,
  TicketPercentageConfig,
  TicketPercentageShare,
} from '../../types/index.ts';
import {
  CALCULATION_BASE_LABELS,
  PUBLIC_ENTRY_MODE_LABELS,
  REMUNERATION_MODE_LABELS,
  sanitizeEconomicTermsForMode,
} from '../../utils/musicianOpportunities.ts';
import { sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import { Plus, Trash2, Lock } from 'lucide-react';

interface EconomicTermsEditorProps {
  publicEntryMode: PublicEntryMode;
  onChangePublicEntryMode: (mode: PublicEntryMode) => void;
  ticketPriceARS: number;
  onChangeTicketPriceARS: (price: number) => void;
  economicTerms: EconomicTerms;
  onChangeEconomicTerms: (terms: EconomicTerms) => void;
  allowPendingMode?: boolean;
  allowPendingPercentageNegotiation?: boolean;
  simplified?: boolean;
  showEntryModeSection?: boolean;
  allowedEntryModes?: PublicEntryMode[];
  testIdPrefix?: string;
}

const DEFAULT_PCT_CONFIG: TicketPercentageConfig = {
  percentage: 70,
  isPendingNegotiation: false,
  beneficiaryParty: 'musico',
  calculationBase: 'ingresos_brutos',
  includeServiceFees: false,
  promoTicketsPolicy: 'excluidas',
  refundsPolicy: 'descontar_devoluciones',
  settlementTiming: 'post_evento_24h',
  currency: 'ARS',
};

const TICKET_PRICE_PRESETS = [5000, 8000, 10000, 12000, 15000] as const;

export const EconomicTermsEditor: React.FC<EconomicTermsEditorProps> = ({
  publicEntryMode,
  onChangePublicEntryMode,
  ticketPriceARS,
  onChangeTicketPriceARS,
  economicTerms,
  onChangeEconomicTerms,
  allowPendingMode = true,
  allowPendingPercentageNegotiation = true,
  simplified = false,
  showEntryModeSection,
  allowedEntryModes = ['paga', 'gratuita', 'a_la_gorra'],
  testIdPrefix = 'econ',
}) => {
  const mode = economicTerms.remunerationMode;
  const pct = economicTerms.percentageConfig;
  const allowPaidEntry = allowedEntryModes.includes('paga');
  const isTicketLocked = !allowPaidEntry || publicEntryMode === 'a_la_gorra' || publicEntryMode === 'gratuita';
  const renderEntrySection = showEntryModeSection ?? !simplified;

  const handleEntryModeChange = (nextEntry: PublicEntryMode) => {
    if (!allowedEntryModes.includes(nextEntry)) return;
    onChangePublicEntryMode(nextEntry);
    if (nextEntry === 'a_la_gorra' || nextEntry === 'gratuita') {
      onChangeTicketPriceARS(0);
    } else if (ticketPriceARS <= 0) {
      onChangeTicketPriceARS(8000);
    }

    if (nextEntry === 'paga' && economicTerms.remunerationMode === 'a_la_gorra') {
      const switched = sanitizeEconomicTermsForMode(
        {
          ...economicTerms,
          remunerationMode: 'porcentaje_entradas',
          hatEnabled: false,
          percentageConfig: {
            ...DEFAULT_PCT_CONFIG,
            isPendingNegotiation: allowPendingPercentageNegotiation,
            percentage: allowPendingPercentageNegotiation ? null : 70,
          },
        },
        nextEntry
      );
      onChangeEconomicTerms(switched);
    } else {
      onChangeEconomicTerms(sanitizeEconomicTermsForMode(economicTerms, nextEntry));
    }
  };

  const handleRemunerationModeChange = (nextMode: RemunerationMode) => {
    if (!allowPaidEntry && nextMode === 'porcentaje_entradas') return;
    let nextEntry = publicEntryMode;
    if (nextMode === 'a_la_gorra') {
      nextEntry = simplified && allowedEntryModes.includes('gratuita') && !allowedEntryModes.includes('a_la_gorra')
        ? 'gratuita'
        : allowedEntryModes.includes('a_la_gorra')
        ? 'a_la_gorra'
        : 'gratuita';
      onChangePublicEntryMode(nextEntry);
      onChangeTicketPriceARS(0);
    } else if (nextMode === 'porcentaje_entradas') {
      nextEntry = 'paga';
      onChangePublicEntryMode('paga');
      if (ticketPriceARS <= 0) {
        onChangeTicketPriceARS(8000);
      }
    } else if (nextMode === 'fijo') {
      if (!allowPaidEntry) {
        nextEntry = publicEntryMode === 'a_la_gorra' ? 'a_la_gorra' : 'gratuita';
        onChangePublicEntryMode(nextEntry);
        onChangeTicketPriceARS(0);
      } else {
        if (publicEntryMode === 'a_la_gorra') {
          nextEntry = 'paga';
          onChangePublicEntryMode('paga');
        }
        if (renderEntrySection && nextEntry === 'paga' && ticketPriceARS <= 0) {
          onChangeTicketPriceARS(8000);
        }
      }
    } else if (publicEntryMode === 'a_la_gorra' && nextMode === 'mixto') {
      if (!allowPaidEntry) {
        nextEntry = 'gratuita';
        onChangePublicEntryMode('gratuita');
        onChangeTicketPriceARS(0);
      } else {
        nextEntry = 'paga';
        onChangePublicEntryMode('paga');
        if (ticketPriceARS <= 0) {
          onChangeTicketPriceARS(simplified && !renderEntrySection ? 0 : 8000);
        }
      }
    }

    const draftTerms: EconomicTerms = {
      ...economicTerms,
      remunerationMode: nextMode,
    };

    if (nextMode === 'fijo') {
      draftTerms.fixedCachetARS =
        economicTerms.fixedCachetARS && economicTerms.fixedCachetARS > 0
          ? economicTerms.fixedCachetARS
          : 70000;
      draftTerms.hatEnabled = false;
      draftTerms.percentageConfig = undefined;
    } else if (nextMode === 'a_la_gorra') {
      draftTerms.fixedCachetARS = 0;
      draftTerms.hatEnabled = true;
      draftTerms.percentageConfig = undefined;
    } else if (nextMode === 'porcentaje_entradas') {
      draftTerms.fixedCachetARS = undefined;
      draftTerms.hatEnabled = false;
      draftTerms.percentageConfig = economicTerms.percentageConfig || {
        ...DEFAULT_PCT_CONFIG,
        isPendingNegotiation: false,
        percentage: 70,
      };
    } else if (nextMode === 'mixto') {
      draftTerms.fixedCachetARS =
        economicTerms.fixedCachetARS && economicTerms.fixedCachetARS > 0
          ? economicTerms.fixedCachetARS
          : 40000;
      draftTerms.percentageConfig = economicTerms.percentageConfig || {
        ...DEFAULT_PCT_CONFIG,
        percentage: 50,
        isPendingNegotiation: false,
      };
      draftTerms.hatEnabled = Boolean(economicTerms.hatEnabled);
    } else if (nextMode === 'a_definir') {
      draftTerms.fixedCachetARS = undefined;
      draftTerms.percentageConfig = undefined;
      draftTerms.hatEnabled = nextEntry === 'a_la_gorra';
    }

    onChangeEconomicTerms(sanitizeEconomicTermsForMode(draftTerms, nextEntry));
  };

  const updatePct = (patch: Partial<TicketPercentageConfig>) => {
    const base: TicketPercentageConfig = pct || { ...DEFAULT_PCT_CONFIG };
    onChangeEconomicTerms({
      ...economicTerms,
      percentageConfig: {
        ...base,
        ...patch,
      },
    });
  };

  const availableModes: RemunerationMode[] = !allowPaidEntry
    ? ['a_la_gorra', 'fijo']
    : simplified
    ? ['fijo', 'a_la_gorra', 'porcentaje_entradas']
    : allowPendingMode
    ? ['fijo', 'porcentaje_entradas', 'mixto', 'a_la_gorra', 'a_definir']
    : ['fijo', 'porcentaje_entradas', 'mixto', 'a_la_gorra'];

  const mixHasFixed = Boolean(economicTerms.fixedCachetARS && economicTerms.fixedCachetARS > 0);
  const mixHasPct = Boolean(economicTerms.percentageConfig);
  const mixHasHat = Boolean(economicTerms.hatEnabled);

  const toggleMixComponent = (component: 'fixed' | 'pct' | 'hat') => {
    const next: EconomicTerms = { ...economicTerms, remunerationMode: 'mixto' };
    if (component === 'fixed') {
      next.fixedCachetARS = mixHasFixed ? undefined : 40000;
    } else if (component === 'pct') {
      next.percentageConfig = mixHasPct
        ? undefined
        : { ...DEFAULT_PCT_CONFIG, percentage: 50, isPendingNegotiation: false };
    } else if (component === 'hat') {
      next.hatEnabled = !mixHasHat;
    }
    onChangeEconomicTerms(next);
  };

  const shares: TicketPercentageShare[] = pct?.additionalShares || [];
  const primaryNum = pct && !pct.isPendingNegotiation && typeof pct.percentage === 'number' ? pct.percentage : 0;
  const sharesSum = shares.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0);
  const totalAssignedPct = primaryNum + sharesSum;

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 divide-y divide-slate-800 text-xs">
      {/* Legacy Full Entry Section (only when NOT simplified) */}
      {!simplified && renderEntrySection && (
        <div className="p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white">Modalidad de entrada para el público</span>
            <span className="text-[11px] text-slate-400">
              {PUBLIC_ENTRY_MODE_LABELS[publicEntryMode]}
            </span>
          </div>

          <div className={`grid grid-cols-1 ${allowedEntryModes.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
            {allowedEntryModes.map((entryOption) => {
              const disabled = mode === 'a_la_gorra' && entryOption === 'paga';
              const active = publicEntryMode === entryOption;
              return (
                <button
                  key={entryOption}
                  type="button"
                  disabled={disabled}
                  data-testid={`${testIdPrefix}-entry-${entryOption}`}
                  onClick={() => handleEntryModeChange(entryOption)}
                  className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    disabled
                      ? 'bg-slate-900 border-slate-800 text-slate-500 opacity-60 cursor-not-allowed'
                      : active
                      ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                  }`}
                >
                  {PUBLIC_ENTRY_MODE_LABELS[entryOption]}
                </button>
              );
            })}
          </div>
          {!allowPaidEntry && (
            <p
              data-testid={`${testIdPrefix}-musician-free-only-notice`}
              className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-xl px-2.5 py-2"
            >
              Solo los anfitriones pueden crear y publicar eventos con entrada paga. Los músicos solo pueden publicar eventos a la gorra o con entrada gratuita ($ 0).
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label
                htmlFor={`${testIdPrefix}-ticket-price`}
                className="block text-[11px] text-slate-300 font-medium mb-1"
              >
                Precio de entrada ({economicTerms.currency || 'ARS'})
              </label>
              <input
                id={`${testIdPrefix}-ticket-price`}
                data-testid={`${testIdPrefix}-ticket-price`}
                type="number"
                inputMode="numeric"
                min={0}
                disabled={isTicketLocked}
                readOnly={isTicketLocked}
                value={isTicketLocked ? 0 : ticketPriceARS || ''}
                onChange={(e) => {
                  if (isTicketLocked) return;
                  const clean = sanitizeNumericInput(e.target.value);
                  onChangeTicketPriceARS(clean === '' ? 0 : Number(clean));
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold tabular-nums outline-none ${
                  isTicketLocked
                    ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-slate-950 border-slate-700 text-emerald-400 focus:border-amber-500'
                }`}
                placeholder="Ej: 8000"
              />
            </div>

            <div className="text-[11px] text-slate-400 pb-2">
              {isTicketLocked ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {publicEntryMode === 'a_la_gorra'
                      ? 'Bloqueado en $ 0 (A la gorra)'
                      : 'Bloqueado en $ 0 (Entrada gratuita)'}
                  </span>
                </span>
              ) : (
                <span>Valor estimado por entrada para el show.</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Remuneration Mode Selector */}
      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-white">Modalidad de pago</span>
          <span className="text-[11px] text-amber-400 font-semibold">
            {REMUNERATION_MODE_LABELS[mode]}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {availableModes.map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                data-testid={`${testIdPrefix}-mode-${m}`}
                onClick={() => handleRemunerationModeChange(m)}
                className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold transition-colors text-center ${
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold shadow-sm'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                }`}
              >
                {REMUNERATION_MODE_LABELS[m]}
              </button>
            );
          })}
        </div>

        {/* Simplified Entry Rules Driven by Payment Mode */}
        {simplified && mode === 'a_la_gorra' && (
          <div
            data-testid={`${testIdPrefix}-gorra-only-free`}
            className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Entrada gratis ($ 0) como única opción para modalidad <strong className="text-white">A la gorra</strong>.
            </span>
          </div>
        )}

        {/* Mixto components selector (non-simplified only) */}
        {!simplified && mode === 'mixto' && (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <span className="text-[11px] font-semibold text-slate-300 block">
              Componentes combinados (elegí al menos 2):
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid={`${testIdPrefix}-mix-fixed`}
                onClick={() => toggleMixComponent('fixed')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  mixHasFixed
                    ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {mixHasFixed ? '✓ Caché fijo' : '+ Caché fijo'}
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-mix-pct`}
                onClick={() => toggleMixComponent('pct')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  mixHasPct
                    ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {mixHasPct ? '✓ % de entradas' : '+ % de entradas'}
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-mix-hat`}
                onClick={() => toggleMixComponent('hat')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  mixHasHat
                    ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {mixHasHat ? '✓ A la gorra' : '+ A la gorra'}
              </button>
            </div>
          </div>
        )}

        {/* Fixed Cachet Field */}
        {(mode === 'fijo' || (!simplified && mode === 'mixto' && mixHasFixed)) && (
          <div className="space-y-3">
            <div className={`grid grid-cols-1 ${simplified ? '' : 'sm:grid-cols-2'} gap-3`}>
              <div>
                <label
                  htmlFor={`${testIdPrefix}-fixed-cachet`}
                  className="block text-[11px] text-slate-300 font-medium mb-1"
                >
                  Monto fijo ({economicTerms.currency || 'ARS'})
                </label>
                <input
                  id={`${testIdPrefix}-fixed-cachet`}
                  data-testid={`${testIdPrefix}-fixed-cachet`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={economicTerms.fixedCachetARS ?? ''}
                  onChange={(e) => {
                    const clean = sanitizeNumericInput(e.target.value);
                    onChangeEconomicTerms({
                      ...economicTerms,
                      fixedCachetARS: clean === '' ? 0 : Number(clean),
                    });
                  }}
                  placeholder="Ej: 80000"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 tabular-nums outline-none focus:border-amber-500"
                />
              </div>

              {!simplified && (
                <div>
                  <label
                    htmlFor={`${testIdPrefix}-currency`}
                    className="block text-[11px] text-slate-300 font-medium mb-1"
                  >
                    Moneda
                  </label>
                  <select
                    id={`${testIdPrefix}-currency`}
                    value={economicTerms.currency || 'ARS'}
                    onChange={(e) =>
                      onChangeEconomicTerms({
                        ...economicTerms,
                        currency: e.target.value === 'USD' ? 'USD' : 'ARS',
                      })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                  >
                    <option value="ARS">ARS (Pesos Argentinos)</option>
                    <option value="USD">USD (Dólares)</option>
                  </select>
                </div>
              )}
            </div>

            {simplified && renderEntrySection && (
              <div className="pt-2 border-t border-slate-800 space-y-2.5">
                <span className="block text-[11px] font-semibold text-white">
                  Entrada para el público
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(allowPaidEntry
                    ? (['paga', 'gratuita'] as PublicEntryMode[])
                    : (allowedEntryModes.filter((e) => e !== 'paga') as PublicEntryMode[])
                  ).map((entryOpt) => {
                    const active = publicEntryMode === entryOpt;
                    return (
                      <button
                        key={entryOpt}
                        type="button"
                        data-testid={`${testIdPrefix}-entry-${entryOpt}`}
                        onClick={() => handleEntryModeChange(entryOpt)}
                        className={`min-h-[40px] py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                        }`}
                      >
                        {PUBLIC_ENTRY_MODE_LABELS[entryOpt]}
                      </button>
                    );
                  })}
                </div>
                {!allowPaidEntry && (
                  <p
                    data-testid={`${testIdPrefix}-musician-free-only-notice`}
                    className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-xl px-2.5 py-2"
                  >
                    Entrada bloqueada en $ 0 (Gratuita o A la gorra). Solo los anfitriones pueden cobrar entradas online.
                  </p>
                )}
                {allowPaidEntry && publicEntryMode === 'paga' && (
                  <div>
                    <label
                      htmlFor={`${testIdPrefix}-ticket-price`}
                      className="block text-[11px] text-slate-300 font-medium mb-1"
                    >
                      Precio de entrada ({economicTerms.currency || 'ARS'})
                    </label>
                    <input
                      id={`${testIdPrefix}-ticket-price`}
                      data-testid={`${testIdPrefix}-ticket-price`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={ticketPriceARS || ''}
                      onChange={(e) => {
                        const clean = sanitizeNumericInput(e.target.value);
                        onChangeTicketPriceARS(clean === '' ? 0 : Number(clean));
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-emerald-400 tabular-nums outline-none focus:border-amber-500"
                      placeholder="Ej: 8000"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Percentage Config */}
        {(mode === 'porcentaje_entradas' || (!simplified && mode === 'mixto' && mixHasPct)) && pct && (
          <div className="pt-2 space-y-3 border-t border-slate-800">
            {allowPendingPercentageNegotiation && (
              <label className="flex items-center gap-2.5 min-h-[40px] cursor-pointer text-xs text-slate-200">
                <input
                  type="checkbox"
                  data-testid={`${testIdPrefix}-pct-negotiable`}
                  checked={Boolean(pct.isPendingNegotiation)}
                  onChange={(e) => {
                    const pending = e.target.checked;
                    updatePct({
                      isPendingNegotiation: pending,
                      percentage: pending ? null : pct.percentage ?? 70,
                      calculationBase: pct.calculationBase || 'ingresos_brutos',
                    });
                  }}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 accent-amber-500"
                />
                <span>Porcentaje a negociar entre músico y anfitrión</span>
              </label>
            )}

            {/* Beneficiary Selector: Músico vs Bar / Anfitrión */}
            {(() => {
              const beneficiaryNorm = (pct.beneficiaryParty || 'musico').trim().toLowerCase();
              const isBarBeneficiary =
                beneficiaryNorm === 'bar' ||
                beneficiaryNorm === 'anfitrion' ||
                beneficiaryNorm === 'anfitrión';

              return (
                <>
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-white">
                      ¿A quién corresponde este porcentaje de las entradas?
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid={`${testIdPrefix}-pct-beneficiary-musico`}
                        onClick={() => updatePct({ beneficiaryParty: 'musico' })}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                          !isBarBeneficiary
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                        }`}
                      >
                        Para el Músico
                      </button>
                      <button
                        type="button"
                        data-testid={`${testIdPrefix}-pct-beneficiary-bar`}
                        onClick={() => updatePct({ beneficiaryParty: 'bar' })}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                          isBarBeneficiary
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                        }`}
                      >
                        Para el Anfitrión
                      </button>
                    </div>
                  </div>

                  {!pct.isPendingNegotiation && (
                    <div className="space-y-3">
                      <div className={`grid grid-cols-1 ${!simplified ? 'sm:grid-cols-2' : ''} gap-3`}>
                        <div>
                          <label
                            htmlFor={`${testIdPrefix}-pct-value`}
                            className="block text-[11px] text-white font-semibold mb-1"
                          >
                            {isBarBeneficiary
                              ? 'Porcentaje de entradas para el Anfitrión (0% a 100%)'
                              : 'Porcentaje de entradas para el Músico (0% a 100%)'}
                          </label>
                          <input
                            id={`${testIdPrefix}-pct-value`}
                            data-testid={`${testIdPrefix}-pct-value`}
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={pct.percentage ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              updatePct({ percentage: raw === '' ? null : Number(raw) });
                            }}
                            placeholder={isBarBeneficiary ? 'Ej: 30' : 'Ej: 70'}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-amber-300 tabular-nums outline-none focus:border-amber-500"
                          />
                        </div>

                        {!simplified && (
                          <div>
                            <label
                              htmlFor={`${testIdPrefix}-pct-base`}
                              className="block text-[11px] text-slate-300 font-medium mb-1"
                            >
                              Base de cálculo del porcentaje
                            </label>
                            <select
                              id={`${testIdPrefix}-pct-base`}
                              data-testid={`${testIdPrefix}-pct-base`}
                              value={pct.calculationBase || ''}
                              onChange={(e) =>
                                updatePct({
                                  calculationBase: (e.target.value || undefined) as
                                    | PercentageCalculationBase
                                    | undefined,
                                })
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                            >
                              <option value="">Seleccionar base de cálculo...</option>
                              {(Object.keys(CALCULATION_BASE_LABELS) as PercentageCalculationBase[]).map(
                                (baseKey) => (
                                  <option key={baseKey} value={baseKey}>
                                    {CALCULATION_BASE_LABELS[baseKey]}
                                  </option>
                                )
                              )}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {pct.isPendingNegotiation && (
                    <div
                      data-testid={`${testIdPrefix}-pct-split-summary`}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
                    >
                      El porcentaje de reparto ({isBarBeneficiary ? 'base para el Anfitrión' : 'base para el Músico'}) se definirá entre músico y anfitrión al negociar.
                    </div>
                  )}
                </>
              );
            })()}

            {!pct.isPendingNegotiation && (
              <div className="space-y-3">
                {!simplified && (
                  <>
                    {pct.calculationBase === 'otra_base_acordada' && (
                      <div>
                        <label
                          htmlFor={`${testIdPrefix}-pct-custom-base`}
                          className="block text-[11px] text-slate-300 mb-1"
                        >
                          Detalle de la base acordada
                        </label>
                        <input
                          id={`${testIdPrefix}-pct-custom-base`}
                          type="text"
                          value={pct.customCalculationBaseNote || ''}
                          onChange={(e) => updatePct({ customCalculationBaseNote: e.target.value })}
                          placeholder="Ej: 70% después de cubrir gasto mínimo de sonido"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Cortesías / promos
                        </label>
                        <select
                          value={pct.promoTicketsPolicy || 'excluidas'}
                          onChange={(e) =>
                            updatePct({
                              promoTicketsPolicy: e.target.value as TicketPercentageConfig['promoTicketsPolicy'],
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                        >
                          <option value="excluidas">Excluidas del cálculo</option>
                          <option value="incluidas">Incluidas a valor nominal</option>
                          <option value="mitad">Cuentan al 50%</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Devoluciones
                        </label>
                        <select
                          value={pct.refundsPolicy || 'descontar_devoluciones'}
                          onChange={(e) =>
                            updatePct({
                              refundsPolicy: e.target.value as TicketPercentageConfig['refundsPolicy'],
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                        >
                          <option value="descontar_devoluciones">Descontar de base</option>
                          <option value="no_descontar">No descontar</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Momento de liquidación
                        </label>
                        <select
                          value={pct.settlementTiming || 'post_evento_24h'}
                          onChange={(e) =>
                            updatePct({
                              settlementTiming: e.target.value as TicketPercentageConfig['settlementTiming'],
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                        >
                          <option value="en_puerta">Cierre en puerta</option>
                          <option value="post_evento_24h">Post-evento (24 hs)</option>
                          <option value="post_evento_48h">Post-evento (48 hs)</option>
                          <option value="segun_acuerdo">Según acuerdo</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Mínimo garantizado opcional ({pct.currency || 'ARS'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={pct.minGuaranteedARS ?? ''}
                          onChange={(e) => {
                            const clean = sanitizeNumericInput(e.target.value);
                            updatePct({
                              minGuaranteedARS: clean === '' ? undefined : Number(clean),
                            });
                          }}
                          placeholder="Opcional (ej: 45000)"
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">
                          Tope máximo opcional ({pct.currency || 'ARS'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={pct.maxCapARS ?? ''}
                          onChange={(e) => {
                            const clean = sanitizeNumericInput(e.target.value);
                            updatePct({
                              maxCapARS: clean === '' ? undefined : Number(clean),
                            });
                          }}
                          placeholder="Sin tope"
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(pct.includeServiceFees)}
                        onChange={(e) => updatePct({ includeServiceFees: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 accent-amber-500"
                      />
                      <span>Incluir cargos de servicio en la base de cálculo</span>
                    </label>

                    {/* Multi-beneficiary distribution */}
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-300">
                          Distribución de porcentajes (Total asignado:{' '}
                          <strong className={`tabular-nums ${totalAssignedPct > 100 ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {totalAssignedPct}%
                          </strong>
                          {' / 100%)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextShares: TicketPercentageShare[] = [
                              ...shares,
                              {
                                beneficiaryParty: shares.some((s) => s.beneficiaryParty === 'bar')
                                  ? `invitado_${shares.length + 1}`
                                  : 'bar',
                                percentage: Math.max(0, 100 - totalAssignedPct),
                              },
                            ];
                            updatePct({ additionalShares: nextShares });
                          }}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar beneficiario</span>
                        </button>
                      </div>

                      {shares.map((share, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={share.beneficiaryParty}
                            onChange={(e) => {
                              const updated = shares.map((s, i) =>
                                i === idx ? { ...s, beneficiaryParty: e.target.value } : s
                              );
                              updatePct({ additionalShares: updated });
                            }}
                            placeholder="Ej: anfitrion / produccion"
                            className="col-span-6 min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={share.percentage}
                            onChange={(e) => {
                              const updated = shares.map((s, i) =>
                                i === idx ? { ...s, percentage: Number(e.target.value) || 0 } : s
                              );
                              updatePct({ additionalShares: updated });
                            }}
                            className="col-span-4 min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 font-semibold tabular-nums outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Eliminar beneficiario"
                            onClick={() => {
                              const updated = shares.filter((_, i) => i !== idx);
                              updatePct({ additionalShares: updated.length > 0 ? updated : undefined });
                            }}
                            className="col-span-2 min-h-[38px] flex items-center justify-center rounded-xl bg-slate-950 border border-slate-700 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {simplified && mode === 'porcentaje_entradas' && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`${testIdPrefix}-ticket-price`}
                    className="block text-[11px] font-semibold text-white"
                  >
                    Valor de la entrada ({economicTerms.currency || 'ARS'})
                  </label>
                  <span className="text-[11px] font-bold text-emerald-400 tabular-nums">
                    {ticketPriceARS > 0 ? `$ ${ticketPriceARS.toLocaleString('es-AR')}` : 'Sin definir'}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {TICKET_PRICE_PRESETS.map((preset) => {
                    const selected = ticketPriceARS === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`${testIdPrefix}-ticket-preset-${preset}`}
                        onClick={() => onChangeTicketPriceARS(preset)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                          selected
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                        }`}
                      >
                        $ {preset.toLocaleString('es-AR')}
                      </button>
                    );
                  })}
                </div>
                <input
                  id={`${testIdPrefix}-ticket-price`}
                  data-testid={`${testIdPrefix}-ticket-price`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={ticketPriceARS || ''}
                  onChange={(e) => {
                    const clean = sanitizeNumericInput(e.target.value);
                    onChangeTicketPriceARS(clean === '' ? 0 : Number(clean));
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-emerald-400 tabular-nums outline-none focus:border-amber-500"
                  placeholder="Otro valor (ej: 8000)"
                />
              </div>
            )}
          </div>
        )}

        {mode === 'a_definir' && (
          <p className="text-[11px] text-slate-400">
            Los anfitriones podrán enviarte una propuesta de caché fijo, porcentaje de entradas o modelo mixto.
          </p>
        )}
      </div>
    </div>
  );
};
