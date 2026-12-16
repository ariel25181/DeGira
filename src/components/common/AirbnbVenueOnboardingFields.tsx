import React from 'react';
import { Building2, ShieldCheck, Landmark, CheckCircle2, ClipboardCheck, Lock } from 'lucide-react';
import {
  AIRBNB_POLICY_DETAILS,
  getVenueComplianceSummary,
  type AirbnbCancellationTier,
  type JurisdictionBA,
  type VenueFiscalProfile,
  type VenueSpaceType,
  type VenueTenureType,
} from '../../domain/cuentaYOrdenRules';
import { DEFAULT_CANCELLATION_POLICY, PLATFORM_COMMISSION_PERCENT } from '../../config/platformConfig';
import { DEFAULT_BAR_PHOTO } from '../../utils/eventPhoto';
import { EventPhotoEditor } from './EventPhotoEditor';

interface AirbnbVenueOnboardingFieldsProps {
  value: Partial<VenueFiscalProfile>;
  onChange: (next: Partial<VenueFiscalProfile>) => void;
  includeVenueDetails?: boolean;
  compact?: boolean;
  testIdPrefix?: string;
  locked?: { mandate?: boolean; compliance?: boolean };
  showLockNotice?: boolean;
}

const DISABLED_FIELD_CLASS =
  'disabled:opacity-65 disabled:cursor-not-allowed disabled:border-slate-800 disabled:text-slate-400';

const formatSignedDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const SPACE_TYPE_OPTIONS: { value: VenueSpaceType; label: string }[] = [
  { value: 'local_comercial', label: 'Local / bar a la calle' },
  { value: 'sala_cultural', label: 'Sala / centro cultural' },
  { value: 'edificio_consorcio', label: 'Espacio en edificio / consorcio' },
  { value: 'espacio_privado', label: 'Casa / espacio privado' },
];

const TENURE_TYPE_OPTIONS: { value: VenueTenureType; label: string }[] = [
  { value: 'titular', label: 'Titular / propietario' },
  { value: 'inquilino', label: 'Inquilino' },
  { value: 'representante', label: 'Representante / apoderado' },
];

export const AirbnbVenueOnboardingFields: React.FC<AirbnbVenueOnboardingFieldsProps> = ({
  value,
  onChange,
  includeVenueDetails = false,
  compact = false,
  testIdPrefix = 'bar-airbnb',
  locked,
  showLockNotice = false,
}) => {
  const mandateLocked = Boolean(locked?.mandate);
  const complianceLocked = Boolean(locked?.compliance);
  const mandateDate = formatSignedDate(value.mandateAcceptedAt);
  const complianceDate = formatSignedDate(value.complianceDeclarationAcceptedAt);

  const patch = (partial: Partial<VenueFiscalProfile>) => {
    const safePartial: Partial<VenueFiscalProfile> = { ...partial };
    if (mandateLocked) {
      delete safePartial.ownerFullName;
      delete safePartial.ownerDni;
      delete safePartial.cuit;
      delete safePartial.razonSocial;
      delete safePartial.mandateAccepted;
      delete safePartial.mandateAcceptedAt;
    }
    if (complianceLocked) {
      delete safePartial.jurisdiction;
      delete safePartial.municipality;
      delete safePartial.spaceType;
      delete safePartial.tenureType;
      delete safePartial.licenseNumber;
      delete safePartial.insuranceProvider;
      delete safePartial.insurancePolicyNumber;
      delete safePartial.insuranceExpiresAt;
      delete safePartial.consortiumApprovalDeclared;
      delete safePartial.ownerAuthorizationDeclared;
      delete safePartial.complianceDeclarationAccepted;
      delete safePartial.complianceDeclarationAcceptedAt;
    }
    onChange({
      ...value,
      defaultCancellationPolicy: value.defaultCancellationPolicy || DEFAULT_CANCELLATION_POLICY,
      payoutAccountType: value.payoutAccountType || 'mercadopago',
      ...safePartial,
    });
  };

  const selectedPolicy: AirbnbCancellationTier =
    value.defaultCancellationPolicy || DEFAULT_CANCELLATION_POLICY;
  const complianceSummary = getVenueComplianceSummary(value);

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
            Alta liviana de Anfitrión
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
            Solo pedimos tus datos básicos y la cuenta donde recibís las liquidaciones. En entradas pagas, DeGira retiene {PLATFORM_COMMISSION_PERCENT}% de comisión y liquida tras confirmar el show.
          </p>
        </div>
      </div>

      {/* Foto de perfil del bar (opcional, siempre editable) */}
      <EventPhotoEditor
        photoUrl={value.photoUrl || DEFAULT_BAR_PHOTO}
        onChange={(nextUrl) => patch({ photoUrl: nextUrl })}
        defaultPhotoUrl={DEFAULT_BAR_PHOTO}
        label="Foto del bar o sala"
        helperText="Opcional. Si no subís una, usamos una imagen genérica de bar. Podés cambiarla cuando quieras."
        testIdPrefix={`${testIdPrefix}-photo`}
        accent="amber"
      />

      {/* Titular y contacto */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            Titular responsable *
            {mandateLocked && <Lock className="w-3 h-3 text-slate-400 inline ml-1" aria-label="Bloqueado" />}
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-owner-name`}
            placeholder="Nombre y Apellido"
            value={value.ownerFullName || ''}
            disabled={mandateLocked}
            onChange={(e) => patch({ ownerFullName: e.target.value })}
            className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-200 mb-1">
            DNI del titular *
            {mandateLocked && <Lock className="w-3 h-3 text-slate-400 inline ml-1" aria-label="Bloqueado" />}
          </label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-owner-dni`}
            placeholder="Ej: 30123456"
            value={value.ownerDni || ''}
            disabled={mandateLocked}
            onChange={(e) => patch({ ownerDni: e.target.value })}
            className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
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

      {/* Cuenta receptora del bar */}
      <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
            <Landmark className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cuenta del Bar para Liquidaciones</span>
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
              placeholder="Nombre y apellido del titular"
              value={value.payoutHolderName || ''}
              onChange={(e) => patch({ payoutHolderName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Normativa y Seguridad (bloque liviano, opcional por ahora) */}
      <div
        data-testid={`${testIdPrefix}-compliance-section`}
        className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 uppercase tracking-wider">
            <ClipboardCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>Normativa y Seguridad del Espacio</span>
            {!complianceLocked && (
              <span className="text-[10px] font-normal normal-case text-slate-400">(opcional)</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {complianceLocked && (
              <span
                data-testid={`${testIdPrefix}-compliance-locked-badge`}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300"
              >
                <Lock className="w-3 h-3 text-amber-400" />
                DDJJ firmada{complianceDate ? ` (${complianceDate})` : ''} · Bloqueada
              </span>
            )}
            <span
              data-testid={`${testIdPrefix}-compliance-status`}
              className={`text-[10px] font-bold ${
                complianceSummary.status === 'verificado'
                  ? 'text-emerald-400'
                  : complianceSummary.status === 'en_revision'
                  ? 'text-cyan-300'
                  : 'text-amber-300'
              }`}
            >
              {complianceSummary.status === 'verificado'
                ? 'Verificado'
                : complianceSummary.status === 'en_revision'
                ? 'Pendiente de revisión'
                : `Pendiente (${complianceSummary.completedCount}/${complianceSummary.totalCount})`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Jurisdicción
            </label>
            <select
              data-testid={`${testIdPrefix}-jurisdiction`}
              value={value.jurisdiction || ''}
              disabled={complianceLocked}
              onChange={(e) => {
                const next = (e.target.value || undefined) as JurisdictionBA | undefined;
                patch({
                  jurisdiction: next,
                  municipality: next === 'pba' ? value.municipality : '',
                });
              }}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
            >
              <option value="">Seleccionar...</option>
              <option value="caba">CABA (Ciudad de Buenos Aires)</option>
              <option value="pba">Provincia de Buenos Aires (PBA)</option>
            </select>
          </div>

          {value.jurisdiction === 'pba' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Municipio (PBA)
              </label>
              <input
                type="text"
                data-testid={`${testIdPrefix}-municipality`}
                maxLength={80}
                placeholder="Ej: San Isidro, Vicente López, La Plata"
                value={value.municipality || ''}
                disabled={complianceLocked}
                onChange={(e) => patch({ municipality: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {value.jurisdiction === 'caba'
                  ? 'N.º de habilitación GCBA / AGC'
                  : 'N.º de habilitación / registro'}
              </label>
              <input
                type="text"
                data-testid={`${testIdPrefix}-license-number`}
                maxLength={80}
                placeholder="Ej: EXP-2025-123456"
                value={value.licenseNumber || ''}
                disabled={complianceLocked}
                onChange={(e) => patch({ licenseNumber: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none font-mono ${DISABLED_FIELD_CLASS}`}
              />
            </div>
          )}

          {value.jurisdiction === 'pba' && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                N.º de habilitación municipal
              </label>
              <input
                type="text"
                data-testid={`${testIdPrefix}-license-number`}
                maxLength={80}
                placeholder="Ej: HAB-MUN-4589"
                value={value.licenseNumber || ''}
                disabled={complianceLocked}
                onChange={(e) => patch({ licenseNumber: e.target.value })}
                className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none font-mono ${DISABLED_FIELD_CLASS}`}
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Tipo de espacio
            </label>
            <select
              data-testid={`${testIdPrefix}-space-type`}
              value={value.spaceType || ''}
              disabled={complianceLocked}
              onChange={(e) => {
                const next = (e.target.value || undefined) as VenueSpaceType | undefined;
                patch({
                  spaceType: next,
                  consortiumApprovalDeclared:
                    next === 'edificio_consorcio' ? value.consortiumApprovalDeclared : undefined,
                });
              }}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
            >
              <option value="">Seleccionar...</option>
              {SPACE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Tenencia del espacio
            </label>
            <select
              data-testid={`${testIdPrefix}-tenure-type`}
              value={value.tenureType || ''}
              disabled={complianceLocked}
              onChange={(e) => {
                const next = (e.target.value || undefined) as VenueTenureType | undefined;
                patch({
                  tenureType: next,
                  ownerAuthorizationDeclared:
                    next === 'inquilino' ? value.ownerAuthorizationDeclared : undefined,
                });
              }}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
            >
              <option value="">Seleccionar...</option>
              {TENURE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Seguro de responsabilidad civil */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Seguro RC (aseguradora)
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-insurance-provider`}
              maxLength={120}
              placeholder="Ej: La Caja, Sancor"
              value={value.insuranceProvider || ''}
              disabled={complianceLocked}
              onChange={(e) => patch({ insuranceProvider: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none ${DISABLED_FIELD_CLASS}`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              N.º de póliza
            </label>
            <input
              type="text"
              data-testid={`${testIdPrefix}-insurance-policy`}
              maxLength={80}
              placeholder="Ej: 001-998877"
              value={value.insurancePolicyNumber || ''}
              disabled={complianceLocked}
              onChange={(e) => patch({ insurancePolicyNumber: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none font-mono ${DISABLED_FIELD_CLASS}`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Vencimiento póliza
            </label>
            <input
              type="date"
              data-testid={`${testIdPrefix}-insurance-expires`}
              value={value.insuranceExpiresAt || ''}
              disabled={complianceLocked}
              onChange={(e) => patch({ insuranceExpiresAt: e.target.value })}
              className={`w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none [color-scheme:dark] ${DISABLED_FIELD_CLASS}`}
            />
          </div>
        </div>

        {/* Checkboxes condicionales */}
        {value.spaceType === 'edificio_consorcio' && (
          <label
            className={`flex items-start gap-2 text-[11px] text-slate-300 select-none pt-0.5 ${
              complianceLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              data-testid={`${testIdPrefix}-consortium-checkbox`}
              checked={Boolean(value.consortiumApprovalDeclared)}
              disabled={complianceLocked}
              onChange={(e) => patch({ consortiumApprovalDeclared: e.target.checked })}
              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 accent-amber-500 shrink-0 disabled:cursor-not-allowed"
            />
            <span>Cuento con permiso / notificación al consorcio y cumplimiento del reglamento de copropiedad.</span>
          </label>
        )}

        {value.tenureType === 'inquilino' && (
          <label
            className={`flex items-start gap-2 text-[11px] text-slate-300 select-none pt-0.5 ${
              complianceLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              data-testid={`${testIdPrefix}-owner-auth-checkbox`}
              checked={Boolean(value.ownerAuthorizationDeclared)}
              disabled={complianceLocked}
              onChange={(e) => patch({ ownerAuthorizationDeclared: e.target.checked })}
              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 accent-amber-500 shrink-0 disabled:cursor-not-allowed"
            />
            <span>Cuento con autorización del propietario / contrato vigente para realizar eventos en el espacio.</span>
          </label>
        )}

        <label
          className={`flex items-start gap-2 text-[11px] text-slate-300 select-none pt-1 border-t border-slate-800/80 ${
            complianceLocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            data-testid={`${testIdPrefix}-compliance-checkbox`}
            checked={Boolean(value.complianceDeclarationAccepted)}
            disabled={complianceLocked}
            onChange={(e) =>
              patch({
                complianceDeclarationAccepted: e.target.checked,
                complianceDeclarationAcceptedAt: e.target.checked
                  ? new Date().toISOString()
                  : undefined,
              })
            }
            className="mt-0.5 w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 accent-amber-500 shrink-0 disabled:cursor-not-allowed"
          />
          <span className="leading-relaxed">
            <strong className="text-slate-100">
              Declaración jurada de seguridad y normativa:
              {complianceLocked && <Lock className="w-3 h-3 text-amber-400 inline ml-1" aria-label="Bloqueado" />}
            </strong>{' '}
            Declaro que el espacio cumple las normas locales vigentes y que las habilitaciones del lugar son responsabilidad exclusiva del anfitrión.
          </span>
        </label>

        {complianceLocked ? (
          <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            <span>Declaración jurada firmada y bloqueada. Para modificar estos datos, contactá a soporte.</span>
          </p>
        ) : showLockNotice ? (
          <p className="text-[10px] text-slate-400">
            Una vez guardada y aceptada, la declaración jurada y sus datos asociados quedarán bloqueados para edición.
          </p>
        ) : null}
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
      <div className="space-y-1.5">
        <label
          className={`flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/35 border border-amber-500/30 select-none ${
            mandateLocked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            data-testid={`${testIdPrefix}-mandate-checkbox`}
            checked={Boolean(value.mandateAccepted)}
            disabled={mandateLocked}
            onChange={(e) =>
              patch({
                mandateAccepted: e.target.checked,
                mandateAcceptedAt: e.target.checked ? new Date().toISOString() : undefined,
              })
            }
            className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 accent-amber-500 shrink-0 disabled:cursor-not-allowed"
          />
          <span className="text-[11px] text-slate-300 leading-relaxed">
            <strong className="text-amber-300 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400 inline" /> Declaración de anfitrión:
              {mandateLocked && <Lock className="w-3 h-3 text-amber-300 inline" aria-label="Bloqueado" />}
            </strong>{' '}
            Confirmo que los datos cargados son reales, que represento al espacio y que acepto publicar y gestionar mis fechas en DeGira. En entradas pagas, DeGira retiene {PLATFORM_COMMISSION_PERCENT}% de comisión y liquida el saldo 1 h después del show confirmado.
          </span>
        </label>
        {mandateLocked ? (
          <p className="text-[10px] text-slate-400 flex items-center gap-1.5 px-1">
            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
            <span>
              Declaración firmada{mandateDate ? ` el ${mandateDate}` : ''} · No editable. Para cambiar el titular o el DNI, contactá a soporte.
            </span>
          </p>
        ) : showLockNotice ? (
          <p className="text-[10px] text-slate-400 px-1">
            Una vez guardada y aceptada, la declaración y los datos del titular (nombre y DNI) quedarán bloqueados.
          </p>
        ) : null}
      </div>
    </div>
  );
};
