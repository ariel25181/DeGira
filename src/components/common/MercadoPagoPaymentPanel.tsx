import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { PublicEventReservation } from '../../types/index.ts';
import { formatARS } from '../../utils/bookingLogic.ts';
import {
  loadMercadoPagoSdkScript,
  mapMercadoPagoStatusToSpanish,
  type MercadoPagoBrickSubmission,
  type MercadoPagoConfigResponse,
  type MercadoPagoPreferenceResult,
  type MercadoPagoProcessResult,
} from '../../utils/mercadoPago.ts';

interface MercadoPagoPaymentPanelProps {
  reservation: PublicEventReservation;
  eventTitle: string;
  unitPriceARS: number;
  getAuthIdToken?: () => Promise<string | null>;
  onPaymentApproved: (result: MercadoPagoProcessResult) => void;
  onSwitchToTransfer?: () => void;
}

export const MercadoPagoPaymentPanel: React.FC<MercadoPagoPaymentPanelProps> = ({
  reservation,
  eventTitle,
  unitPriceARS,
  getAuthIdToken,
  onPaymentApproved,
  onSwitchToTransfer,
}) => {
  const reactId = useId().replace(/:/g, '');
  const brickContainerId = `mp-payment-brick-${reactId}`;

  const [config, setConfig] = useState<MercadoPagoConfigResponse | null>(null);
  const [apiReachable, setApiReachable] = useState<boolean>(true);
  const [loadingConfig, setLoadingConfig] = useState<boolean>(true);
  const [brickReady, setBrickReady] = useState<boolean>(false);
  const [preferenceId, setPreferenceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [checkingStatus, setCheckingStatus] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const brickControllerRef = useRef<{ unmount?: () => void } | null>(null);
  const onPaymentApprovedRef = useRef(onPaymentApproved);
  onPaymentApprovedRef.current = onPaymentApproved;

  const getAuthIdTokenRef = useRef(getAuthIdToken);
  getAuthIdTokenRef.current = getAuthIdToken;

  useEffect(() => {
    let cancelled = false;
    setLoadingConfig(true);
    setErrorMsg(null);

    const envPublicKey =
      (import.meta as any).env?.VITE_MP_PUBLIC_KEY
        ? String((import.meta as any).env.VITE_MP_PUBLIC_KEY).trim()
        : '';

    fetch('/api/mercadopago/config')
      .then(async (res) => {
        const contentType = res.headers?.get?.('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('No se pudo consultar la configuración del servidor.');
        }
        const raw = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
        if (raw.trim().startsWith('<')) {
          throw new Error('Respuesta HTML inesperada desde el servidor.');
        }
        return JSON.parse(raw) as MercadoPagoConfigResponse;
      })
      .then((data) => {
        if (cancelled) return;
        setApiReachable(true);
        const resolvedPublicKey = data.publicKey || envPublicKey || null;
        setConfig({
          ...data,
          publicKey: resolvedPublicKey,
          enabled: Boolean(data.hasAccessToken && resolvedPublicKey),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setApiReachable(false);
        setConfig({
          enabled: false,
          hasAccessToken: false,
          hasWebhookSecret: false,
          publicKey: envPublicKey || null,
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingConfig(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reservation.id]);

  useEffect(() => {
    if (!config?.enabled || !config.publicKey) {
      return;
    }

    let cancelled = false;
    setBrickReady(false);
    setPreferenceId(null);
    setErrorMsg(null);

    const mountBrick = async () => {
      try {
        const token = getAuthIdTokenRef.current
          ? await getAuthIdTokenRef.current().catch(() => null)
          : null;

        let resolvedPrefId: string | null = null;

        try {
          const prefResp = await fetch('/api/mercadopago/create-preference', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              reservationId: reservation.id,
              eventId: reservation.eventId,
              eventTitle,
              partySize: reservation.partySize,
              unitPriceARS,
              payerEmail: reservation.userEmail,
            }),
          });
          const prefData = (await prefResp.json().catch(() => ({}))) as Partial<MercadoPagoPreferenceResult> & {
            error?: string;
          };
          if (prefResp.ok && prefData?.preferenceId) {
            resolvedPrefId = prefData.preferenceId;
          } else if (prefData?.error && (prefResp.status === 400 || prefResp.status === 409)) {
            if (!cancelled) setErrorMsg(prefData.error);
          }
        } catch {
          // Fallback to card-only initialization without preferenceId
        }

        if (cancelled) return;
        setPreferenceId(resolvedPrefId);

        const MercadoPagoCtor = await loadMercadoPagoSdkScript();
        if (cancelled) return;

        const container = document.getElementById(brickContainerId);
        if (!container) return;
        container.innerHTML = '';

        const mp = new MercadoPagoCtor(config.publicKey, { locale: 'es-AR' });
        const bricksBuilder = mp.bricks();

        const initialization: Record<string, any> = {
          amount: reservation.totalARS,
          payer: {
            email: reservation.userEmail || 'espectador@degira.com.ar',
            entityType: 'individual',
          },
        };
        if (resolvedPrefId) {
          initialization.preferenceId = resolvedPrefId;
        }

        const controller = await bricksBuilder.create('payment', brickContainerId, {
          initialization,
          customization: {
            visual: {
              style: {
                theme: 'default',
              },
            },
            paymentMethods: {
              creditCard: 'all',
              debitCard: 'all',
              maxInstallments: 6,
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setBrickReady(true);
            },
            onSubmit: async (submission: MercadoPagoBrickSubmission) => {
              setSubmitting(true);
              setErrorMsg(null);
              setInfoMsg(null);

              try {
                const authToken = getAuthIdTokenRef.current
                  ? await getAuthIdTokenRef.current().catch(() => null)
                  : null;
                const resp = await fetch('/api/mercadopago/process-payment', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                  },
                  body: JSON.stringify({
                    reservationId: reservation.id,
                    eventId: reservation.eventId,
                    eventTitle,
                    partySize: reservation.partySize,
                    unitPriceARS,
                    payerEmail: reservation.userEmail,
                    paymentType: submission?.paymentType,
                    formData: submission?.formData || {},
                  }),
                });

                const data = (await resp.json().catch(() => ({}))) as Partial<MercadoPagoProcessResult> & {
                  error?: string;
                };

                if (!resp.ok) {
                  setErrorMsg(
                    data.error ||
                      data.message ||
                      'No se pudo procesar el pago con Mercado Pago.'
                  );
                  return;
                }

                if (data.ok && data.status === 'approved' && data.paymentId) {
                  onPaymentApprovedRef.current({
                    ok: true,
                    paymentId: data.paymentId,
                    status: data.status,
                    statusDetail: data.statusDetail || 'accredited',
                    transactionAmount: Number(data.transactionAmount) || reservation.totalARS,
                    paidAt: data.paidAt,
                    reservationId: reservation.id,
                    verificationToken: data.verificationToken,
                    message: data.message || mapMercadoPagoStatusToSpanish('approved'),
                  });
                  return;
                }

                setErrorMsg(
                  data.message ||
                    mapMercadoPagoStatusToSpanish(data.status, data.statusDetail)
                );
              } catch {
                setErrorMsg('Error de red al conectar con Mercado Pago. Reintentá.');
              } finally {
                setSubmitting(false);
              }
            },
            onError: (err: any) => {
              if (cancelled) return;
              const msg =
                typeof err?.message === 'string' && err.message.trim()
                  ? err.message
                  : 'Error en el formulario de Mercado Pago. Revisá los datos ingresados.';
              setErrorMsg(msg);
            },
          },
        });

        if (cancelled) {
          controller?.unmount?.();
          return;
        }
        brickControllerRef.current = controller;
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(
            err?.message ||
              'No se pudo cargar el formulario de Mercado Pago. Podés abonar por transferencia.'
          );
        }
      }
    };

    mountBrick();

    return () => {
      cancelled = true;
      try {
        brickControllerRef.current?.unmount?.();
      } catch {
        // ignore unmount errors
      }
      brickControllerRef.current = null;
    };
  }, [
    brickContainerId,
    config?.enabled,
    config?.isSandbox,
    config?.publicKey,
    eventTitle,
    reservation.eventId,
    reservation.id,
    reservation.partySize,
    reservation.totalARS,
    reservation.userEmail,
    unitPriceARS,
  ]);

  const handleCheckRemoteStatus = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (!silent) {
      setCheckingStatus(true);
      setErrorMsg(null);
      setInfoMsg(null);
    }
    try {
      const res = await fetch(
        `/api/mercadopago/payment-status/${encodeURIComponent(reservation.id)}`
      );
      const data = await res.json().catch(() => ({}));
      if (data?.found && data?.status === 'approved' && data?.paymentId) {
        onPaymentApprovedRef.current({
          ok: true,
          paymentId: data.paymentId,
          status: data.status,
          statusDetail: data.statusDetail || 'accredited',
          transactionAmount: Number(data.transactionAmount) || reservation.totalARS,
          paidAt: data.paidAt,
          reservationId: reservation.id,
          verificationToken: data.verificationToken,
          message: mapMercadoPagoStatusToSpanish('approved'),
        });
        return;
      }
      if (!silent) {
        if (data?.found && (data?.status === 'in_process' || data?.status === 'pending')) {
          setInfoMsg(mapMercadoPagoStatusToSpanish(data.status, data.statusDetail));
        } else if (data?.found && data?.status === 'rejected') {
          setErrorMsg(mapMercadoPagoStatusToSpanish(data.status, data.statusDetail));
        } else {
          setInfoMsg('Todavía no figura un pago aprobado para esta reserva en Mercado Pago.');
        }
      }
    } catch {
      if (!silent) {
        setErrorMsg('No se pudo consultar el estado del pago en el servidor.');
      }
    } finally {
      if (!silent) {
        setCheckingStatus(false);
      }
    }
  }, [reservation.id, reservation.totalARS]);

  return (
    <div data-testid="mp-payment-panel" className="space-y-3">
      <div className="p-3 bg-slate-950 rounded-xl border border-[#009EE3]/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#009EE3]/15 border border-[#009EE3]/40 flex items-center justify-center text-[#009EE3] shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-white block leading-tight">
              Mercado Pago • Acreditación inmediata
            </span>
            <span className="text-[10px] text-slate-400 block leading-tight mt-0.5">
              Reserva {reservation.eventCode} • {reservation.partySize}{' '}
              {reservation.partySize === 1 ? 'entrada' : 'entradas'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[10px] text-slate-400 block">Total</span>
          <strong className="text-sm font-black text-[#009EE3] tabular-nums">
            {formatARS(reservation.totalARS)}
          </strong>
        </div>
      </div>

      {loadingConfig ? (
        <div
          data-testid="mp-loading-config"
          className="p-6 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-center gap-2 text-xs text-slate-300"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#009EE3]" />
          <span>Conectando con Mercado Pago...</span>
        </div>
      ) : config?.enabled ? (
        <div className="space-y-2.5">
          {!brickReady && (
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#009EE3]" />
              <span>Cargando medios de pago de Mercado Pago...</span>
            </div>
          )}

          <div
            id={brickContainerId}
            data-testid="mp-payment-brick-container"
            data-preference-id={preferenceId || ''}
            className={`rounded-2xl overflow-hidden bg-white border border-slate-700 ${submitting ? 'opacity-70 pointer-events-none' : ''}`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>QR emitido al instante al aprobarse el pago</span>
            </span>
            <button
              type="button"
              data-testid="mp-check-status-btn"
              onClick={() => void handleCheckRemoteStatus()}
              disabled={checkingStatus}
              className="inline-flex items-center gap-1 text-[#009EE3] hover:text-sky-300 font-semibold"
            >
              <RefreshCw className={`w-3 h-3 ${checkingStatus ? 'animate-spin' : ''}`} />
              <span>Verificar estado</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="mp-config-pending-banner"
          className="p-4 bg-amber-950/35 border border-amber-500/30 rounded-2xl space-y-2.5 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-bold text-white">
                {!apiReachable
                  ? 'El servidor de pagos no está disponible en esta URL estática'
                  : 'Faltan credenciales de Mercado Pago para habilitar el cobro online'}
              </h4>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {!apiReachable ? (
                  <>
                    Esta versión no tiene activo el backend <code className="text-amber-300 font-semibold">/api</code>{' '}
                    (por ejemplo, en un sitio estático sin servidor). Usá la app con servidor activo o aboná por transferencia.
                  </>
                ) : (
                  <>
                    Para cobrar con Payment Brick desde acá (incluyendo la app compartida), cargá en{' '}
                    <strong className="text-white">Settings → Secrets</strong>:
                  </>
                )}
              </p>
              <ul className="text-[11px] space-y-0.5 text-slate-300">
                <li>
                  • <code className="text-amber-300 font-semibold">MP_ACCESS_TOKEN</code>:{' '}
                  {config?.hasAccessToken ? (
                    <span className="text-emerald-400 font-bold">Configurado</span>
                  ) : (
                    <span className="text-amber-300 font-semibold">
                      {!apiReachable ? 'Sin conexión al servidor' : 'Pendiente'}
                    </span>
                  )}
                </li>
                <li>
                  • <code className="text-amber-300 font-semibold">VITE_MP_PUBLIC_KEY</code>:{' '}
                  {config?.publicKey ? (
                    <span className="text-emerald-400 font-bold">Configurado</span>
                  ) : (
                    <span className="text-amber-300 font-semibold">Pendiente</span>
                  )}
                </li>
              </ul>
            </div>
          </div>

          {onSwitchToTransfer && (
            <button
              type="button"
              data-testid="mp-fallback-transfer-btn"
              onClick={onSwitchToTransfer}
              className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="inline-flex flex-wrap items-center justify-center gap-x-1">
                <span>Usar Transferencia Bancaria</span>
                <span className="whitespace-nowrap">({reservation.eventCode})</span>
              </span>
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          data-testid="mp-payment-error"
          className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div
          data-testid="mp-payment-info"
          className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-200 flex items-start gap-2"
        >
          <CheckCircle className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}
    </div>
  );
};
