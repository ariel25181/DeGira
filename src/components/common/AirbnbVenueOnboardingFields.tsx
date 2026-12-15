import React from 'react';
import { Building2, FileText, ShieldCheck, Landmark, CheckCircle2 } from 'lucide-react';
import {
  AIRBNB_POLICY_DETAILS,
  type AirbnbCancellationTier,
  type IvaCondition,
  type VenueFiscalProfile,
} from '../../domain/cuentaYOrdenRules';
import { DEFAULT_CANCELLATION_POLICY, PLATFORM_COMMISSION_PERCENT } from '../../config/platformConfig';

interface AirbnbVenueOnboardingFieldsProps {
  value: Partial<VenueFiscalProfile>;
  onChange: (next: Partial<VenueFiscalProfile>) => void;
  includeVenueDetails?: boolean;
  compact?: boolean;
  testIdPrefix?: string;
}

const IVA_OPTIONS: { value: IvaCondition; label: string }[] = [
  { value: 'responsable_inscripto', label: 'IVA Responsable Inscripto' },
  { value: 'monotributo', label: 'Monotributo' },
  { value: 'exento', label: 'Exento' },
  { value: 'consumidor_final', label: 'Otro / Sujeto no categorizado' },
];

export const AirbnbVenueOnboardingFields: React.FC<AirbnbVenueOnboardingFieldsProps> = ({
  value,
  onChange,
  includeVenueDetails = false,
  compact = false,
  testIdPrefix = 'bar-airbnb',
}) => {
  const patch = (partial: Partial<VenueFiscalProfile>) => {
    onChange({
      ...value,
      defaultCancellationPolicy: value.defaultCancellationPolicy || DEFAULT_CANCELLATION_POLICY,
      ivaCondition: value.ivaCondition || 'responsable_inscripto',
      ...partial,
    });
  };

  const selectedPolicy: AirbnbCancellationTier =
    value.defaultCancellationPolicy || DEFAULT_CANCELLATION_POLICY;

  return (
    <div
      data-testid={`${testIdPrefix}-section`}
      className={`${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-4'
      } rounded-2xl bg-slate-900/80 border border-slate-800`}
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
          <Building2 className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-white leading-snug">
            Alta de Anfitrión estilo Airbnb + Mandato por Cuenta y Orden
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
            El bar es el vendedor legal de las entradas y factura al público con su CUIT. DeGira cobra por Mercado Pago, retiene {PLATFORM_COMMISSION_PERCENT}% de comisión y liquida tras confirmar el show.
          </p>
        </div>
      </div>

      {/* Titular y contacto */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Titular responsable *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-owner-name`}
            placeholder="Nombre y Apellido"
            value={value.ownerFullName || ''}
            onChange={(e) => patch({ ownerFullName: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            DNI del titular *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-owner-dni`}
            placeholder="Ej: 30123456"
            value={value.ownerDni || ''}
            onChange={(e) => patch({ ownerDni: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Teléfono / WhatsApp *
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-owner-phone`}
            placeholder="+54 9 11 ..."
            value={value.ownerPhone || ''}
            onChange={(e) => patch({ ownerPhone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
          />
        </div>
      </div>

      {/* Datos fiscales ARCA / AFIP */}
      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-wider">
          <FileText className="w-3.5 h-3.5 text-amber-400" />
          <span>Datos Fiscales del Bar (Vendedor Legal)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CUIT (11 dígitos) *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cuit`}
              placeholder="30-71234567-8"
              value={value.cuit || ''}
              onChange={(e) => patch({ cuit: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Razón Social *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-razon-social`}
              placeholder="Ej: Jazz Bar Palermo SRL"
              value={value.razonSocial || ''}
              onChange={(e) => patch({ razonSocial: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Condición frente al IVA *
            </label>
            <select
              data-testid={`${testIdPrefix}-iva`}
              value={value.ivaCondition || 'responsable_inscripto'}
              onChange={(e) => patch({ ivaCondition: e.target.value as IvaCondition })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
            >
              {IVA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Punto de Venta (ARCA) *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-punto-venta`}
              placeholder="0001"
              value={value.puntoVenta || ''}
              onChange={(e) => patch({ puntoVenta: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none font-mono"
            />
          </div>
        </div>
      </div>

      {/* Cuenta receptora del bar */}
      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
          <Landmark className="w-3.5 h-3.5 text-emerald-400" />
          <span>Cuenta del Bar para Liquidaciones</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CBU / CVU / Alias del Bar *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cbu`}
              placeholder="alias.bar.mp o 22 dígitos"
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
              placeholder="Razón Social o Titular"
              value={value.payoutHolderName || ''}
              onChange={(e) => patch({ payoutHolderName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Detalles opcionales estilo Airbnb cuando se registra sala */}
      {includeVenueDetails && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-200 mb-1">
              Reglas de la casa / Horario de prueba de sonido y carga *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-house-rules`}
              placeholder="Ej: Carga por puerta lateral desde 18:30, prueba de sonido 19:30."
              value={value.houseRules || ''}
              onChange={(e) => patch({ houseRules: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
            />
          </div>
        </div>
      )}

      {/* Política de cancelación estilo Airbnb */}
      <div className="space-y-2">
        <label className="block text-[11px] font-bold text-slate-200 uppercase tracking-wider">
          Política de Cancelación de Entradas (estilo Airbnb) *
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['flexible', 'moderada', 'estricta'] as AirbnbCancellationTier[]).map((tier) => {
            const info = AIRBNB_POLICY_DETAILS[tier];
            const active = selectedPolicy === tier;
            return (
              <button
                key={tier}
                type="button"
                data-testid={`${testIdPrefix}-policy-${tier}`}
                onClick={() => patch({ defaultCancellationPolicy: tier })}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'bg-amber-500/15 border-amber-500 text-white shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold capitalize">{tier}</span>
                  {active && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </div>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">{info.summary}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mandato por cuenta y orden */}
      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/35 border border-amber-500/30 cursor-pointer select-none">
        <input
          type="checkbox"
          data-testid={`${testIdPrefix}-mandate-checkbox`}
          checked={Boolean(value.mandateAccepted)}
          onChange={(e) =>
            patch({
              mandateAccepted: e.target.checked,
              mandateAcceptedAt: e.target.checked ? new Date().toISOString() : undefined,
            })
          }
          className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 accent-amber-500 shrink-0"
        />
        <span className="text-[11px] text-slate-300 leading-relaxed">
          <strong className="text-amber-300 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400 inline" /> Acepto mandato por cuenta y orden de terceros:
          </strong>{' '}
          El bar actúa como vendedor legal de las entradas y emite factura al espectador con su CUIT. DeGira recauda online por Mercado Pago, retiene {PLATFORM_COMMISSION_PERCENT}% de comisión y liquida el saldo 1 h después del show confirmado.
        </span>
      </label>
    </div>
  );
};
