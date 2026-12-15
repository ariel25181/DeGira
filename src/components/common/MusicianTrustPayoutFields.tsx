import React from 'react';
import { Music2, ShieldCheck, Landmark } from 'lucide-react';
import type { MusicianTrustProfile } from '../../domain/cuentaYOrdenRules';

interface MusicianTrustPayoutFieldsProps {
  value: Partial<MusicianTrustProfile>;
  onChange: (next: Partial<MusicianTrustProfile>) => void;
  compact?: boolean;
  testIdPrefix?: string;
}

export const MusicianTrustPayoutFields: React.FC<MusicianTrustPayoutFieldsProps> = ({
  value,
  onChange,
  compact = false,
  testIdPrefix = 'musician-trust',
}) => {
  const patch = (partial: Partial<MusicianTrustProfile>) => {
    onChange({
      ...value,
      payoutAccountType: value.payoutAccountType || 'mercadopago',
      ...partial,
    });
  };

  return (
    <div
      data-testid={`${testIdPrefix}-section`}
      className={`${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-4'
      } rounded-2xl bg-slate-900/80 border border-slate-800`}
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
          <Music2 className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-white leading-snug">
            Verificación de Confianza + Cuenta de Cobro del Músico
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
            Esta información valida tu proyecto ante los bares y define dónde DeGira transfiere tu cachet tras confirmar la realización del show. Los músicos solo publican fechas gratuitas o a la gorra ($ 0).
          </p>
        </div>
      </div>

      {/* Identidad y confianza */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Responsable / Líder *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-name`}
            placeholder="Nombre y Apellido"
            value={value.responsibleFullName || ''}
            onChange={(e) => patch({ responsibleFullName: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            DNI *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-dni`}
            placeholder="Ej: 33456789"
            value={value.dni || ''}
            onChange={(e) => patch({ dni: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Teléfono / WhatsApp *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-phone`}
            placeholder="+54 9 11 ..."
            value={value.phone || ''}
            onChange={(e) => patch({ phone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Link verificable (Spotify / YouTube / Instagram) *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-social-url`}
            placeholder="https://open.spotify.com/... o @banda"
            value={value.streamingOrSocialUrl || ''}
            onChange={(e) => patch({ streamingOrSocialUrl: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Formación y Rider Técnico resumido *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-rider`}
            placeholder="Ej: Trío electroacústico, 3 mics y 2 líneas DI"
            value={value.technicalRiderSummary || ''}
            onChange={(e) => patch({ technicalRiderSummary: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
      </div>

      {/* Cuenta receptora Mercado Pago o Banco */}
      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
            <Landmark className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cuenta para Liquidación de Cachet</span>
          </div>
          <div className="flex gap-1.5">
            {(['mercadopago', 'banco'] as const).map((type) => (
              <button
                key={type}
                type="button"
                data-testid={`${testIdPrefix}-account-${type}`}
                onClick={() => patch({ payoutAccountType: type })}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all ${
                  (value.payoutAccountType || 'mercadopago') === type
                    ? 'bg-amber-500 border-amber-500 text-slate-950'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                {type === 'mercadopago' ? 'Mercado Pago' : 'Cuenta Bancaria'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CBU / CVU / Alias *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cbu`}
              placeholder="banda.mp o 22 dígitos"
              value={value.payoutCbuOrAlias || ''}
              onChange={(e) => patch({ payoutCbuOrAlias: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Titular de la cuenta *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-holder-name`}
              placeholder="Nombre completo del titular"
              value={value.payoutHolderName || ''}
              onChange={(e) => patch({ payoutHolderName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CUIL / CUIT (11 dígitos) *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cuil`}
              placeholder="20-33456789-3"
              value={value.payoutCuil || ''}
              onChange={(e) => patch({ payoutCuil: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none font-mono"
            />
          </div>
        </div>
      </div>

      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/30 cursor-pointer select-none">
        <input
          type="checkbox"
          data-testid={`${testIdPrefix}-checkbox`}
          checked={Boolean(value.trustAccepted)}
          onChange={(e) => patch({ trustAccepted: e.target.checked })}
          className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-emerald-500 accent-emerald-500 shrink-0"
        />
        <span className="text-[11px] text-slate-300 leading-relaxed">
          <strong className="text-emerald-300 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 inline" /> Declaración de confianza artística:
          </strong>{' '}
          Confirmo que los datos de identidad, enlaces artísticos y cuenta receptora son reales y entiendo que mis eventos propios solo pueden publicarse gratuitos o a la gorra ($ 0).
        </span>
      </label>
    </div>
  );
};
