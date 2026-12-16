import React from 'react';
import { Music2, ShieldCheck, Landmark, Lock } from 'lucide-react';
import type {
  JurisdictionBA,
  MusicianTrustProfile,
} from '../../domain/cuentaYOrdenRules';
import { DEFAULT_MUSICIAN_PHOTO } from '../../utils/eventPhoto';
import { EventPhotoEditor } from './EventPhotoEditor';

interface MusicianTrustPayoutFieldsProps {
  value: Partial<MusicianTrustProfile>;
  onChange: (next: Partial<MusicianTrustProfile>) => void;
  compact?: boolean;
  testIdPrefix?: string;
  locked?: { trust?: boolean };
  showLockNotice?: boolean;
}

const DISABLED_FIELD_CLASS =
  'disabled:opacity-65 disabled:cursor-not-allowed disabled:border-slate-800 disabled:text-slate-400';

export const MusicianTrustPayoutFields: React.FC<MusicianTrustPayoutFieldsProps> = ({
  value,
  onChange,
  compact = false,
  testIdPrefix = 'musician-trust',
  locked,
  showLockNotice = false,
}) => {
  const trustLocked = Boolean(locked?.trust);

  const patch = (partial: Partial<MusicianTrustProfile>) => {
    const safePartial: Partial<MusicianTrustProfile> = { ...partial };
    if (trustLocked) {
      delete safePartial.responsibleFullName;
      delete safePartial.dni;
      delete safePartial.payoutCuil;
      delete safePartial.trustAccepted;
      delete safePartial.adultAndMediaConsentAccepted;
    }
    onChange({
      ...value,
      payoutAccountType: value.payoutAccountType || 'mercadopago',
      ...safePartial,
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
            Alta liviana de Músico o Banda
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
            Esta información presenta tu proyecto ante los bares y define dónde recibirás tu cachet tras confirmar el show. Los músicos solo publican fechas gratuitas o a la gorra ($ 0).
          </p>
        </div>
      </div>

      {/* Foto de perfil del músico o banda (opcional, siempre editable) */}
      <EventPhotoEditor
        photoUrl={value.photoUrl || DEFAULT_MUSICIAN_PHOTO}
        onChange={(nextUrl) => patch({ photoUrl: nextUrl })}
        defaultPhotoUrl={DEFAULT_MUSICIAN_PHOTO}
        label="Foto del músico o banda"
        helperText="Opcional. Si no subís una, usamos una imagen genérica musical. Podés cambiarla cuando quieras."
        testIdPrefix={`${testIdPrefix}-photo`}
        accent="emerald"
      />

      {/* Identidad y confianza */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Responsable / Líder *
            {trustLocked && <Lock className="w-3 h-3 text-slate-400 inline ml-1" aria-label="Bloqueado" />}
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-name`}
            placeholder="Nombre y Apellido"
            value={value.responsibleFullName || ''}
            disabled={trustLocked}
            onChange={(e) => patch({ responsibleFullName: e.target.value })}
            className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            DNI *
            {trustLocked && <Lock className="w-3 h-3 text-slate-400 inline ml-1" aria-label="Bloqueado" />}
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-dni`}
            placeholder="Ej: 33456789"
            value={value.dni || ''}
            disabled={trustLocked}
            onChange={(e) => patch({ dni: e.target.value })}
            className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
        </div>
        <div className="pt-2 border-t border-slate-800/80">
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Zona base <span className="text-[10px] font-normal text-slate-400">(opcional)</span>
          </label>
          <select
            data-testid={`${testIdPrefix}-base-zone`}
            value={value.baseZone || ''}
            onChange={(e) =>
              patch({
                baseZone: (e.target.value || undefined) as JurisdictionBA | undefined,
              })
            }
            className="w-full sm:max-w-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-emerald-500 outline-none"
          >
            <option value="">Sin especificar</option>
            <option value="caba">CABA (Ciudad de Buenos Aires)</option>
            <option value="pba">Provincia de Buenos Aires (GBA)</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          className={`flex items-start gap-2.5 p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/30 select-none ${
            trustLocked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            data-testid={`${testIdPrefix}-checkbox`}
            checked={Boolean(value.trustAccepted)}
            disabled={trustLocked}
            onChange={(e) =>
              patch({
                trustAccepted: e.target.checked,
                adultAndMediaConsentAccepted: e.target.checked,
              })
            }
            className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-emerald-500 accent-emerald-500 shrink-0 disabled:cursor-not-allowed"
          />
          <span className="text-[11px] text-slate-300 leading-relaxed">
            <strong className="text-emerald-300 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 inline" /> Declaración de confianza artística:
              {trustLocked && <Lock className="w-3 h-3 text-emerald-300 inline" aria-label="Bloqueado" />}
            </strong>{' '}
            Confirmo que soy mayor de edad (o represento al proyecto), que los datos de identidad y cuenta receptora son reales, autorizo el uso de imagen/audio para difundir mis fechas en DeGira y entiendo que mis eventos propios solo pueden publicarse gratuitos o a la gorra ($ 0).
          </span>
        </label>
        {trustLocked ? (
          <p className="text-[10px] text-slate-400 flex items-center gap-1.5 px-1">
            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            <span>
              Declaración firmada · Los datos de identidad y esta declaración no se pueden editar. Para cambios, contactá a soporte.
            </span>
          </p>
        ) : showLockNotice ? (
          <p className="text-[10px] text-slate-400 px-1">
            Una vez guardada y aceptada, la declaración y los datos de identidad (responsable y DNI) quedarán bloqueados.
          </p>
        ) : null}
      </div>
    </div>
  );
};
