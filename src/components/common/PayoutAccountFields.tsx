import React from 'react';
import { Landmark } from 'lucide-react';
import type { PayoutAccountType, PayoutBankAccountType } from '../../domain/cuentaYOrdenRules';

export interface PayoutAccountPatch {
  payoutAccountType?: PayoutAccountType;
  payoutBankName?: string;
  payoutBankAccountType?: PayoutBankAccountType;
  payoutCbuOrAlias?: string;
  payoutHolderName?: string;
}

interface PayoutAccountFieldsProps {
  title: string;
  accountType: PayoutAccountType;
  bankName?: string;
  bankAccountType?: PayoutBankAccountType;
  cbuOrAlias?: string;
  holderName?: string;
  onChange: (patch: PayoutAccountPatch) => void;
  testIdPrefix: string;
  mpPlaceholder: string;
  bankPlaceholder: string;
  holderPlaceholder: string;
  footer?: React.ReactNode;
}

export const PayoutAccountFields: React.FC<PayoutAccountFieldsProps> = ({
  title,
  accountType,
  bankName,
  bankAccountType,
  cbuOrAlias,
  holderName,
  onChange,
  testIdPrefix,
  mpPlaceholder,
  bankPlaceholder,
  holderPlaceholder,
  footer,
}) => {
  const isBank = accountType === 'banco';

  return (
    <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
          <Landmark className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{title}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['mercadopago', 'banco'] as const).map((type) => (
            <button
              key={type}
              type="button"
              data-testid={`${testIdPrefix}-account-${type}`}
              onClick={() => onChange({ payoutAccountType: type })}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all whitespace-nowrap ${
                accountType === type
                  ? 'bg-amber-500 border-amber-500 text-slate-950'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-600'
              }`}
            >
              {type === 'mercadopago' ? 'Mercado Pago' : 'Cuenta Bancaria'}
            </button>
          ))}
        </div>
      </div>

      {isBank ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Banco / Entidad bancaria *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-bank-name`}
              maxLength={100}
              placeholder="Ej: Banco Galicia, Santander, BBVA, Nación"
              value={bankName || ''}
              onChange={(e) => onChange({ payoutBankName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Tipo de cuenta{' '}
              <span className="text-[10px] font-normal text-slate-400">(opcional)</span>
            </label>
            <select
              data-testid={`${testIdPrefix}-bank-account-type`}
              value={bankAccountType || ''}
              onChange={(e) =>
                onChange({
                  payoutBankAccountType: (e.target.value || undefined) as
                    | PayoutBankAccountType
                    | undefined,
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-emerald-500 outline-none"
            >
              <option value="">Seleccionar...</option>
              <option value="caja_ahorro">Caja de ahorro en pesos</option>
              <option value="cuenta_corriente">Cuenta corriente en pesos</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CBU o Alias bancario *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cbu`}
              placeholder={bankPlaceholder}
              value={cbuOrAlias || ''}
              onChange={(e) => onChange({ payoutCbuOrAlias: e.target.value })}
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
              placeholder={holderPlaceholder}
              value={holderName || ''}
              onChange={(e) => onChange({ payoutHolderName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              CVU o Alias de Mercado Pago *
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-cbu`}
              placeholder={mpPlaceholder}
              value={cbuOrAlias || ''}
              onChange={(e) => onChange({ payoutCbuOrAlias: e.target.value })}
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
              placeholder={holderPlaceholder}
              value={holderName || ''}
              onChange={(e) => onChange({ payoutHolderName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
        </div>
      )}

      {footer}
    </div>
  );
};
