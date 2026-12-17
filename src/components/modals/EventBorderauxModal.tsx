import React, { useState, useEffect } from 'react';
import {
  X,
  DollarSign,
  Building2,
  Lock,
  CheckCircle,
  FileText,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import type { EventProposal } from '../../types/index.ts';
import { formatARS, formatCachet, formatDateBA } from '../../utils/bookingLogic.ts';
import { getEffectiveEventStatus, getEventLastActionInfo } from '../../utils/slotBidding.ts';
import { getEventAgreedCachetTotal } from '../../utils/eventHierarchy.ts';
import {
  computeExtendedBorderaux,
  formatEconomicTermsSummary,
} from '../../utils/musicianOpportunities.ts';
import {
  computeCuentaYOrdenSettlement,
  type BarInvoiceType,
} from '../../domain/cuentaYOrdenRules.ts';

interface EventBorderauxModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: EventProposal | null;
  onOpenPostShowConfirmation?: (eventId?: string) => void;
  readOnly?: boolean;
}

export const EventBorderauxModal: React.FC<EventBorderauxModalProps> = ({
  isOpen,
  onClose,
  event,
  onOpenPostShowConfirmation,
  readOnly = false,
}) => {
  const {
    publicEventReservations,
    slotBids,
    musicianTrustProfiles,
    venueFiscalProfiles,
    registerBarManualInvoice,
    liquidateMusicianCachet,
  } = useApp();

  const [isInvoiceFormOpen, setIsInvoiceFormOpen] = useState(false);
  const [invoiceType, setInvoiceType] = useState<BarInvoiceType>('B');
  const [invoicePuntoVenta, setInvoicePuntoVenta] = useState('0001');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceIssuedDate, setInvoiceIssuedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [invoiceAmountText, setInvoiceAmountText] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [invoiceFeedback, setInvoiceFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    setIsInvoiceFormOpen(false);
    setInvoiceFeedback(null);
    setInvoiceNumber('');
    setInvoiceNotes('');
  }, [isOpen, event?.id]);

  if (!isOpen || !event) return null;

  const p = event;
  const effectiveStatus = getEffectiveEventStatus(p);
  const isArchived = effectiveStatus === 'archivado';
  const isCancelled = effectiveStatus === 'cancelada';
  const lastActionInfo = getEventLastActionInfo(p, slotBids);
  const extBorderaux = computeExtendedBorderaux(p, publicEventReservations);
  const cachetInfo = getEventAgreedCachetTotal(p);
  const attendees = extBorderaux.attendees;
  const ticketPrice = extBorderaux.ticketPriceARS;
  const grossRevenue = extBorderaux.grossRevenueARS;
  const netRevenue = extBorderaux.netRevenueARS;
  const netMargin = extBorderaux.barNetMarginARS;
  const cachetDisplayLabel = p.agreedEconomicTerms
    ? formatEconomicTermsSummary(p.agreedEconomicTerms)
    : cachetInfo.modeLabel === 'a_la_gorra'
    ? 'A la gorra'
    : cachetInfo.modeLabel === 'mixto'
    ? `${formatARS(cachetInfo.totalFixedARS)} + Gorra`
    : formatCachet(cachetInfo.totalFixedARS, 'fijo');
  const musicianNames =
    p.slots.map((s) => s.assignedMusicianName).filter(Boolean).join(', ') || 'Artista Convocado';

  const assignedMusicianId = p.slots.find((s) => s.assignedMusicianId)?.assignedMusicianId;
  const musTrust = assignedMusicianId ? musicianTrustProfiles[assignedMusicianId] : undefined;
  const barFiscal = venueFiscalProfiles[p.venueId];
  const isPaidEventForCustody =
    p.publicEntryMode === 'paga' || ticketPrice > 0 || grossRevenue > 0;

  const cyoSettlement = computeCuentaYOrdenSettlement({
    grossCollectedARS: grossRevenue,
    refundsARS: p.refundsARS || 0,
    musicianFeeFixedARS:
      p.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas'
        ? 0
        : p.agreedEconomicTerms?.fixedCachetARS ?? cachetInfo.totalFixedARS,
    musicianSharePercent:
      p.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas' ||
      p.agreedEconomicTerms?.remunerationMode === 'mixto'
        ? p.agreedEconomicTerms.percentageConfig?.percentage || 0
        : 0,
    commissionPercent: p.platformFeePercent,
    postShowConfirmation: p.postShowConfirmation,
    musicianName: musicianNames,
    musicianPayout: musTrust
      ? {
          cbuOrAlias: musTrust.payoutCbuOrAlias,
          holderName: musTrust.payoutHolderName,
          cuil: musTrust.payoutCuil,
        }
      : undefined,
    barName: p.venueName,
    barPayout: barFiscal
      ? {
          cbuOrAlias: barFiscal.payoutCbuOrAlias,
          holderName: barFiscal.payoutHolderName,
          cuit: barFiscal.cuit,
        }
      : undefined,
  });

  const canLiquidateFinal =
    extBorderaux.canLiquidate && (!isPaidEventForCustody || cyoSettlement.canSettle);

  return (
    <div
      data-testid={`borderaux-modal-${p.id}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                Borderaux & Balance del Evento
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 break-words">
                Recaudación por entradas, remuneración pactada y margen neto de sala
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar borderaux"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          <div
            data-testid={`borderaux-event-${p.id}`}
            className={`space-y-4 ${isCancelled ? 'opacity-85' : ''}`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-white break-words">{p.title}</h3>
                  <span className="text-[11px] font-semibold text-amber-400 tabular-nums">
                    • {formatDateBA(p.date)}
                  </span>
                  {(isArchived || isCancelled) && (
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        isCancelled ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    >
                      • {isCancelled ? 'Cancelado' : 'Archivado'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Músico asignado: <strong className="text-slate-200">{musicianNames}</strong>
                  <span className="text-slate-500"> • </span>
                  <span
                    data-testid={`borderaux-origin-${p.id}`}
                    className={
                      extBorderaux.originType === 'musico'
                        ? 'text-cyan-400 font-semibold'
                        : 'text-slate-300 font-semibold'
                    }
                  >
                    {extBorderaux.originType === 'musico'
                      ? `Origen: Músico (Oportunidad${
                          extBorderaux.acceptedEconomicVersion
                            ? ` • v${extBorderaux.acceptedEconomicVersion}`
                            : ''
                        })`
                      : 'Origen: Evento de Anfitrión'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Último cambio:{' '}
                  <span className="text-slate-300 font-semibold">{lastActionInfo.formattedTime}</span>{' '}
                  • {lastActionInfo.summary}
                </p>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <span className="text-[10px] text-slate-400 block uppercase font-medium">
                  Precio Entrada
                </span>
                <span className="text-sm font-black text-amber-400 tabular-nums">
                  {ticketPrice === 0 ? 'Gratis ($ 0)' : `${formatARS(ticketPrice)} / pers`}
                </span>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Cupo Disponible</span>
                <strong
                  className={`font-bold tabular-nums ${
                    p.remainingCapacity === 0 ? 'text-rose-400' : 'text-amber-400'
                  }`}
                >
                  {p.remainingCapacity} / {p.totalCapacity} pers.
                </strong>
              </div>
              <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Público Confirmado</span>
                <strong className="text-white font-bold tabular-nums">{attendees} personas</strong>
              </div>
              <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Recaudación Bruta / Neta</span>
                <strong className="text-emerald-400 font-bold tabular-nums">
                  {formatARS(grossRevenue)}
                </strong>
                {(extBorderaux.discountsARS > 0 || extBorderaux.platformFeesARS > 0) && (
                  <span className="block text-[10px] text-slate-400 tabular-nums">
                    Neto: {formatARS(netRevenue)}
                  </span>
                )}
              </div>
              <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Remuneración Músico</span>
                <strong className="text-amber-400 font-bold tabular-nums">
                  {extBorderaux.percentageRate === null && !p.agreedEconomicTerms
                    ? cachetDisplayLabel
                    : formatARS(extBorderaux.totalMusicianRemunerationARS)}
                </strong>
                {(extBorderaux.percentageRate !== null || p.agreedEconomicTerms) && (
                  <span className="block text-[10px] text-slate-400">
                    {cachetDisplayLabel}
                    {extBorderaux.percentageRate !== null &&
                    extBorderaux.percentageCalculationBaseLabel
                      ? ` (${extBorderaux.percentageRate}% para el músico sobre ${extBorderaux.percentageCalculationBaseLabel} = ${formatARS(
                          extBorderaux.percentageAmountARS
                        )})`
                      : ''}
                  </span>
                )}
              </div>
              <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 col-span-2 sm:col-span-1">
                <span className="text-[10px] text-slate-400 block">Margen Neto Anfitrión</span>
                <strong
                  className={`font-bold tabular-nums ${
                    netMargin >= 0 ? 'text-cyan-400' : 'text-rose-400'
                  }`}
                >
                  {formatARS(netMargin)}
                </strong>
              </div>
            </div>

            {/* Bloque Cuenta y Orden + Lock +1 h Post-Show + Transferencias + Facturas del Bar */}
            {isPaidEventForCustody && !isCancelled && (
              <div
                data-testid={`borderaux-cuenta-orden-${p.id}`}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Intermediación Cuenta y Orden • Custodia Mercado Pago</span>
                  </span>
                  <span className="text-[11px] text-slate-400 font-semibold">
                    Comisión DeGira: {cyoSettlement.commissionPercent}%
                  </span>
                </div>

                {!cyoSettlement.canSettle ? (
                  <div
                    data-testid={`borderaux-postshow-lock-${p.id}`}
                    className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2 text-rose-300 text-[11px] leading-relaxed">
                      <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{cyoSettlement.lockReason}</span>
                    </div>
                    {!readOnly && onOpenPostShowConfirmation && (
                      <button
                        type="button"
                        data-testid={`borderaux-open-postshow-${p.id}`}
                        onClick={() => onOpenPostShowConfirmation(p.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shrink-0"
                      >
                        Confirmar show (+1 h)
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    data-testid={`borderaux-settlement-unlocked-${p.id}`}
                    className="space-y-3"
                  >
                    <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-300 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>
                          Show confirmado (
                          {p.postShowConfirmation?.outcome === 'completed_ok'
                            ? 'Finalizado OK'
                            : 'Con observaciones'}
                          )
                        </span>
                      </div>
                      <p className="text-slate-300">
                        Detalle del anfitrión: &ldquo;{p.postShowConfirmation?.description}&rdquo;
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-slate-400 block">Custodia MP Neta</span>
                        <strong className="text-white tabular-nums">
                          {formatARS(cyoSettlement.netCustodyARS)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-slate-400 block">
                          Comisión DeGira ({cyoSettlement.commissionPercent}%)
                        </span>
                        <strong className="text-amber-400 tabular-nums">
                          - {formatARS(cyoSettlement.commissionARS)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-slate-400 block">Neto a Transferir</span>
                        <strong className="text-emerald-400 tabular-nums">
                          {formatARS(cyoSettlement.netAfterCommissionARS)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <span className="text-slate-400 block">Reembolsos</span>
                        <strong className="text-rose-400 tabular-nums">
                          {formatARS(cyoSettlement.refundsARS)}
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-300 block">
                        Cuentas y Montos a Transferir:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {cyoSettlement.transferInstructions.map((instr) => (
                          <div
                            key={`${p.id}-${instr.recipientRole}`}
                            data-testid={`transfer-instr-${p.id}-${instr.recipientRole}`}
                            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-0.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-white min-w-0 break-words">
                                {instr.recipientRole === 'musico' ? 'Músico' : 'Anfitrión'}:{' '}
                                {instr.recipientName}
                              </span>
                              <strong className="text-emerald-400 tabular-nums shrink-0">
                                {formatARS(instr.amountARS)}
                              </strong>
                            </div>
                            <div className="text-slate-400 font-mono break-all">
                              CBU/CVU/Alias: {instr.cbuOrAlias}
                            </div>
                            <div className="text-slate-400 break-words">
                              Titular: {instr.holderName}
                              {instr.taxId ? ` · CUIT/CUIL: ${instr.taxId}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Facturas Manuales del Bar */}
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>
                            Facturas del Anfitrión por Venta de Entradas ({p.barInvoices?.length || 0})
                          </span>
                        </span>
                        {!readOnly && (
                          <button
                            type="button"
                            data-testid={`open-invoice-form-${p.id}`}
                            onClick={() => {
                              if (isInvoiceFormOpen) {
                                setIsInvoiceFormOpen(false);
                              } else {
                                setIsInvoiceFormOpen(true);
                                setInvoicePuntoVenta(barFiscal?.puntoVenta || '0001');
                                setInvoiceAmountText(
                                  String(cyoSettlement.grossCollectedARS || grossRevenue || '')
                                );
                                setInvoiceFeedback(null);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-[11px] font-bold"
                          >
                            {isInvoiceFormOpen ? 'Cerrar carga' : '+ Cargar Factura del Anfitrión'}
                          </button>
                        )}
                      </div>

                      {!readOnly && isInvoiceFormOpen && (
                        <div
                          data-testid={`invoice-form-${p.id}`}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                        >
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Tipo</label>
                              <select
                                data-testid={`invoice-type-${p.id}`}
                                value={invoiceType}
                                onChange={(e) => setInvoiceType(e.target.value as BarInvoiceType)}
                                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                              >
                                <option value="A">Factura A</option>
                                <option value="B">Factura B</option>
                                <option value="C">Factura C</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">
                                Punto Venta
                              </label>
                              <input
                                type="text"
                                data-testid={`invoice-pv-${p.id}`}
                                value={invoicePuntoVenta}
                                onChange={(e) => setInvoicePuntoVenta(e.target.value)}
                                placeholder="0001"
                                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 font-mono focus:border-amber-500 outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">
                                Número
                              </label>
                              <input
                                type="text"
                                data-testid={`invoice-num-${p.id}`}
                                value={invoiceNumber}
                                onChange={(e) => setInvoiceNumber(e.target.value)}
                                placeholder="00000123"
                                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 font-mono focus:border-amber-500 outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">
                                Fecha
                              </label>
                              <input
                                type="date"
                                data-testid={`invoice-date-${p.id}`}
                                value={invoiceIssuedDate}
                                onChange={(e) => setInvoiceIssuedDate(e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="text-[10px] text-slate-400 block mb-0.5">
                                Importe ($ ARS)
                              </label>
                              <input
                                type="number"
                                data-testid={`invoice-amount-${p.id}`}
                                value={invoiceAmountText}
                                onChange={(e) => setInvoiceAmountText(e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 font-mono focus:border-amber-500 outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              data-testid={`invoice-notes-${p.id}`}
                              value={invoiceNotes}
                              onChange={(e) => setInvoiceNotes(e.target.value)}
                              placeholder="Observaciones fiscales opcionales (ej: Lote de entradas MP)"
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                            />
                            <button
                              type="button"
                              data-testid={`submit-invoice-${p.id}`}
                              onClick={() => {
                                const res = registerBarManualInvoice(p.id, {
                                  invoiceType,
                                  puntoVenta: invoicePuntoVenta,
                                  invoiceNumber,
                                  issuedDate: invoiceIssuedDate,
                                  amountARS: Number(invoiceAmountText),
                                  notes: invoiceNotes,
                                });
                                if (res.ok) {
                                  setInvoiceFeedback({
                                    ok: true,
                                    msg: `Factura ${res.invoice?.invoiceType} ${res.invoice?.puntoVenta}-${res.invoice?.invoiceNumber} registrada.`,
                                  });
                                  setInvoiceNumber('');
                                  setInvoiceNotes('');
                                } else {
                                  setInvoiceFeedback({
                                    ok: false,
                                    msg: res.message || 'No se pudo registrar la factura.',
                                  });
                                }
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shrink-0"
                            >
                              Guardar Factura
                            </button>
                          </div>
                          {invoiceFeedback && (
                            <p
                              className={`text-[11px] font-semibold ${
                                invoiceFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {invoiceFeedback.msg}
                            </p>
                          )}
                        </div>
                      )}

                      {p.barInvoices && p.barInvoices.length > 0 && (
                        <div className="space-y-1">
                          {p.barInvoices.map((inv) => (
                            <div
                              key={inv.id}
                              data-testid={`bar-invoice-row-${inv.id}`}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-mono text-white font-bold">
                                Factura {inv.invoiceType} {inv.puntoVenta}-{inv.invoiceNumber}
                              </span>
                              <span className="text-slate-400">
                                {formatDateBA(inv.issuedDate)}
                                {inv.notes ? ` · ${inv.notes}` : ''}
                              </span>
                              <strong className="text-emerald-400 tabular-nums">
                                {formatARS(inv.amountARS)}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Estado de liquidación */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="text-xs text-slate-400">
                {isCancelled ? (
                  <span className="inline-flex items-center gap-1.5 text-rose-400 font-semibold">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Evento cancelado — sin liquidación</span>
                  </span>
                ) : p.cachetPaid ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>
                      Cachet liquidado el {formatDateBA(p.cachetPaidAt || new Date().toISOString())}
                    </span>
                  </span>
                ) : !canLiquidateFinal ? (
                  <span
                    data-testid={`borderaux-liquidation-blocked-${p.id}`}
                    className="inline-flex items-center gap-1.5 text-rose-400 font-semibold"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      {!extBorderaux.canLiquidate
                        ? extBorderaux.liquidationBlockReason ||
                          'Liquidación bloqueada hasta confirmar reglas económicas.'
                        : cyoSettlement.lockReason}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Liquidación pendiente de pago al músico</span>
                  </span>
                )}
              </div>

              {!readOnly && !isCancelled && !p.cachetPaid && (
                <button
                  type="button"
                  disabled={!canLiquidateFinal}
                  data-testid={`liquidate-cachet-btn-${p.id}`}
                  onClick={() => liquidateMusicianCachet(p.id)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto ${
                    canLiquidateFinal
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                  }`}
                >
                  <DollarSign className="w-4 h-4 stroke-[3]" />
                  <span className="tabular-nums">
                    Liquidar al Músico ({formatARS(extBorderaux.totalMusicianRemunerationARS)})
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
