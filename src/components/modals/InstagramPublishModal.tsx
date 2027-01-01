import React, { useEffect, useState } from 'react';
import {
  Instagram,
  Copy,
  Check,
  Download,
  Share2,
  Send,
  ExternalLink,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type { EventProposal } from '../../types/index.ts';
import { useApp } from '../../context/AppContext.tsx';
import { isAdminEmail } from '../../config/platformConfig.ts';
import { ModalBackButton } from '../common/ModalBackButton.tsx';
import {
  buildInstagramCaption,
  buildInstagramEventPayload,
  downloadDataUrl,
  DUPLICATE_IG_PUBLISH_ERROR,
  fetchInstagramStatus,
  INSTAGRAM_HANDLE,
  INSTAGRAM_PROFILE_URL,
  type InstagramStatusResponse,
  isEventPublishedToInstagram,
  markInstagramEventPublished,
  readPublishedInstagramIds,
  renderInstagramFlyerDataUrl,
  uploadInstagramFlyerDataUrl,
} from '../../utils/instagramShare.ts';

interface InstagramPublishModalProps {
  event: EventProposal | null;
  onClose: () => void;
}

export const InstagramPublishModal: React.FC<InstagramPublishModalProps> = ({
  event,
  onClose,
}) => {
  const { isAdminUser, firebaseUser, getAuthIdToken, markPromoInstagramPublished } = useApp();
  const isVerifiedCloudAdmin = Boolean(
    isAdminUser &&
      firebaseUser &&
      firebaseUser.emailVerified === true &&
      isAdminEmail(firebaseUser.email)
  );
  const [caption, setCaption] = useState('');
  const [flyerDataUrl, setFlyerDataUrl] = useState<string | null>(null);
  const [usedRemotePhoto, setUsedRemotePhoto] = useState(true);
  const [isRenderingFlyer, setIsRenderingFlyer] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<InstagramStatusResponse | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [confirmRepublish, setConfirmRepublish] = useState(false);
  const [deletedOldPostConfirmed, setDeletedOldPostConfirmed] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isAlreadyPublished, setIsAlreadyPublished] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
    permalink?: string;
  } | null>(null);

  const eventId = event?.id ?? null;

  useEffect(() => {
    if (!event) return;
    setCaption(buildInstagramCaption(event));
    setCopied(false);
    setPublishFeedback(null);
    setConfirmRepublish(false);
    setDeletedOldPostConfirmed(false);
    setIsAlreadyPublished(isEventPublishedToInstagram(event, readPublishedInstagramIds()));
    setFlyerDataUrl(null);
    setIsRenderingFlyer(true);

    let cancelled = false;
    renderInstagramFlyerDataUrl(event)
      .then((res) => {
        if (!cancelled) {
          setFlyerDataUrl(res.dataUrl);
          setUsedRemotePhoto(res.usedRemotePhoto);
        }
      })
      .catch(() => {
        if (!cancelled) setFlyerDataUrl(null);
      })
      .finally(() => {
        if (!cancelled) setIsRenderingFlyer(false);
      });

    setStatus(null);
    setIsCheckingStatus(true);
    fetchInstagramStatus()
      .then((data) => {
        if (!cancelled) {
          setStatus(data);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingStatus(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // Only re-initialize when switching to a different event
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  useEffect(() => {
    if (!event) return;
    if (isEventPublishedToInstagram(event, readPublishedInstagramIds())) {
      setIsAlreadyPublished(true);
    }
  }, [event?.instagramPublishedAt, event?.id]);

  if (!event) return null;

  const activeHandle = status?.handle || INSTAGRAM_HANDLE;

  const handleRecheckStatus = async () => {
    if (isCheckingStatus) return;
    setIsCheckingStatus(true);
    try {
      const data = await fetchInstagramStatus();
      setStatus(data);
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadFlyer = () => {
    if (!flyerDataUrl) return;
    const slug = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    downloadDataUrl(flyerDataUrl, `degira-${slug || 'evento'}-4x5.png`);
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      if (flyerDataUrl && typeof fetch === 'function') {
        const blob = await (await fetch(flyerDataUrl)).blob();
        const file = new File([blob], 'degira-flyer.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: event.title,
            text: caption,
          });
          return;
        }
      }
      await navigator.share({
        title: event.title,
        text: caption,
      });
    } catch {
      // user cancelled
    }
  };

  const handleAutoPublish = async (allowRepublish = false) => {
    if (!isAdminUser || !status?.configured) return;
    if (!isVerifiedCloudAdmin) {
      setPublishFeedback({
        tone: 'error',
        text: 'Iniciá sesión con tu cuenta Google de administrador verificada para publicar y sincronizar en todos los dispositivos.',
      });
      return;
    }
    if (allowRepublish && !deletedOldPostConfirmed) {
      setPublishFeedback({
        tone: 'error',
        text: `Primero confirmá que ya borraste el post anterior en @${activeHandle}.`,
      });
      return;
    }
    if (
      !allowRepublish &&
      (isAlreadyPublished || isEventPublishedToInstagram(event, readPublishedInstagramIds()))
    ) {
      setIsAlreadyPublished(true);
      setPublishFeedback({
        tone: 'error',
        text: DUPLICATE_IG_PUBLISH_ERROR,
        permalink: event.instagramPermalink,
      });
      return;
    }
    setConfirmRepublish(false);
    setDeletedOldPostConfirmed(false);
    setIsPublishing(true);
    setPublishFeedback(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setPublishFeedback({
          tone: 'error',
          text: 'Iniciá sesión con Google como administrador para publicar automáticamente.',
        });
        return;
      }
      let uploadedFlyerUrl: string | undefined;
      let flyerSource: 'firebase_storage' | 'server_flyer' | 'fallback_original' = 'fallback_original';
      try {
        const sourceDataUrl =
          flyerDataUrl || (await renderInstagramFlyerDataUrl(event, 'image/jpeg')).dataUrl;
        const uploaded = await uploadInstagramFlyerDataUrl(event.id, sourceDataUrl, idToken);
        if (uploaded.url) {
          uploadedFlyerUrl = uploaded.url;
          flyerSource = uploaded.source;
        }
      } catch {
        // Fall back safely to the event's original public photo URL
      }

      const resp = await fetch('/api/instagram/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(
          buildInstagramEventPayload(
            event,
            caption,
            'manual',
            uploadedFlyerUrl,
            allowRepublish ? { allowRepublish: true } : undefined
          )
        ),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        mediaId?: string;
        permalink?: string;
        error?: string;
      };
      if (resp.status === 409) {
        const saveRes = await markPromoInstagramPublished(event.id, {
          mediaId: data.mediaId,
          permalink: data.permalink,
        });
        if (saveRes.ok) {
          markInstagramEventPublished(event.id);
          setIsAlreadyPublished(true);
        }
        setPublishFeedback({
          tone: 'error',
          text: saveRes.ok
            ? data.error || DUPLICATE_IG_PUBLISH_ERROR
            : `${data.error || DUPLICATE_IG_PUBLISH_ERROR} (además no se pudo guardar en la nube: ${saveRes.error || 'error'}).`,
          permalink: event.instagramPermalink || data.permalink,
        });
        return;
      }
      if (!resp.ok || !data.ok) {
        setPublishFeedback({
          tone: 'error',
          text: data.error || 'No se pudo publicar en Instagram.',
        });
        return;
      }
      const saveRes = await markPromoInstagramPublished(event.id, {
        mediaId: data.mediaId,
        permalink: data.permalink,
      });
      if (!saveRes.ok) {
        setPublishFeedback({
          tone: 'error',
          text: `Se envió a @${activeHandle}, pero NO se pudo guardar en la nube (${saveRes.error || 'error'}). No se marcó en local hasta que Firestore confirme; se reintentará al reconectar.`,
          permalink: data.permalink,
        });
        return;
      }
      markInstagramEventPublished(event.id);
      setIsAlreadyPublished(true);
      setPublishFeedback({
        tone: 'success',
        text:
          flyerSource === 'fallback_original'
            ? `¡Enviado a @${activeHandle}! Se usó la foto original porque aún falta habilitar Firebase Storage o publicar la app en degira.onrender.com para hospedar el flyer.`
            : `¡Enviado a @${activeHandle} con el flyer completo (fecha, lugar y links sobre la imagen)!`,
        permalink: data.permalink,
      });
    } catch {
      setPublishFeedback({
        tone: 'error',
        text: 'Error de conexión al publicar en Instagram.',
      });
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        data-testid="instagram-publish-modal"
        className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/70 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="order-1 shrink-0">
            <ModalBackButton
              onClick={onClose}
              ariaLabel="Volver"
              testId="instagram-modal-back-btn"
            />
          </div>

          <a
            href={INSTAGRAM_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="order-2 sm:order-3 px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <span>Abrir perfil</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
              <Instagram className="w-4 h-4 text-pink-400 shrink-0" />
              <span className="break-words">Instagram · @{activeHandle}</span>
            </h2>
            <p className="text-[11px] text-slate-400 truncate">{event.title}</p>
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Flyer 4:5 preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">Flyer 4:5 listo para feed</span>
              <span className="text-[10px] font-mono text-slate-500">1080 × 1350 px</span>
            </div>

            <div className="aspect-[4/5] w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
              {isRenderingFlyer ? (
                <div className="flex flex-col items-center gap-2 text-slate-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                  <span>Generando flyer…</span>
                </div>
              ) : flyerDataUrl ? (
                <img
                  src={flyerDataUrl}
                  alt={`Flyer Instagram ${event.title}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-500 px-4 text-center">
                  No se pudo previsualizar el flyer.
                </span>
              )}
            </div>

            {!usedRemotePhoto && flyerDataUrl && (
              <p className="text-[11px] text-amber-300/90 leading-snug">
                El servidor de la foto externa no permite exportarla al flyer; se generó un póster estilizado de DeGira.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadFlyer}
                disabled={!flyerDataUrl}
                data-testid="instagram-download-flyer-btn"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Descargar flyer</span>
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Compartir</span>
                </button>
              )}
            </div>
          </div>

          {/* Caption + Auto-publish */}
          <div className="space-y-4 flex flex-col">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="instagram-caption-textarea"
                  className="text-xs font-bold text-slate-300"
                >
                  Texto para la publicación
                </label>
                <span className="text-[10px] font-mono text-slate-500">
                  {caption.length} / 2200
                </span>
              </div>
              <textarea
                id="instagram-caption-textarea"
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, 2200))}
                rows={9}
                className="w-full rounded-2xl bg-slate-950 border border-slate-800 focus:border-pink-400/60 focus:outline-none p-3 text-xs text-slate-100 leading-relaxed resize-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyCaption()}
                data-testid="instagram-copy-caption-btn"
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Texto copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar texto y hashtags</span>
                  </>
                )}
              </button>
            </div>

            {/* Phase 2: Direct publish via server-side Meta Graph API */}
            <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5 mt-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                  <span>Publicación directa en @{activeHandle}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    isCheckingStatus && !status
                      ? 'bg-slate-800 text-slate-300 border-slate-700'
                      : status?.configured
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  }`}
                >
                  {isCheckingStatus && !status
                    ? 'Verificando…'
                    : status?.provider === 'webhook'
                    ? 'Make / Zapier'
                    : status?.configured
                    ? 'Conectado'
                    : status?.checkError
                    ? 'Sin respuesta'
                    : 'Pendiente webhook'}
                </span>
              </div>

              {isAlreadyPublished && publishFeedback?.tone !== 'success' && (
                <div
                  data-testid="instagram-already-published-banner"
                  className="flex items-start gap-2 text-[11px] rounded-xl p-2.5 border bg-amber-950/40 border-amber-500/40 text-amber-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  <div className="min-w-0 space-y-1">
                    <p>
                      Este evento <strong>ya fue publicado en @{activeHandle}</strong>
                      {event.instagramPublishedAt
                        ? ` el ${new Date(event.instagramPublishedAt).toLocaleDateString('es-AR')}`
                        : ''}
                      . El envío normal está bloqueado para evitar duplicados.
                    </p>
                    {event.instagramPermalink && (
                      <a
                        href={event.instagramPermalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-bold inline-flex items-center gap-1 text-amber-300"
                      >
                        <span>Ver publicación</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {isCheckingStatus && !status ? (
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>Comprobando conexión con el webhook…</span>
                </div>
              ) : status?.configured ? (
                isAdminUser ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleAutoPublish(false)}
                      disabled={isPublishing || isAlreadyPublished || !caption.trim()}
                      data-testid="instagram-autopublish-btn"
                      className={`w-full min-h-[42px] px-4 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-all disabled:cursor-not-allowed ${
                        isAlreadyPublished
                          ? 'bg-slate-800/80 border border-amber-500/40 text-amber-200/80 opacity-85'
                          : 'bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 disabled:opacity-50'
                      }`}
                    >
                      {isPublishing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isAlreadyPublished ? (
                        <CheckCircle2 className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>
                        {isPublishing
                          ? 'Enviando…'
                          : isAlreadyPublished
                          ? `Ya publicado en @${activeHandle}`
                          : status.provider === 'webhook'
                          ? `Enviar a @${activeHandle} (Make/Zapier)`
                          : `Publicar ahora en @${activeHandle}`}
                      </span>
                    </button>
                    {isAlreadyPublished && (
                      confirmRepublish ? (
                        <div
                          data-testid="instagram-republish-confirm"
                          className="p-2.5 rounded-xl bg-amber-950/45 border border-amber-500/45 space-y-2.5 text-[11px] text-amber-100"
                        >
                          <p>
                            Usá esto <strong>solo</strong> si primero borraste el post anterior en Instagram; si no, va a salir repetido.
                          </p>
                          <label className="flex items-start gap-2 cursor-pointer text-[11px] text-amber-50 font-semibold">
                            <input
                              type="checkbox"
                              checked={deletedOldPostConfirmed}
                              onChange={(e) => setDeletedOldPostConfirmed(e.target.checked)}
                              data-testid="instagram-republish-checkbox"
                              className="w-3.5 h-3.5 mt-0.5 accent-amber-400 shrink-0"
                            />
                            <span>Confirmo que ya borré el post anterior en @{activeHandle}</span>
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleAutoPublish(true)}
                              disabled={isPublishing || !deletedOldPostConfirmed}
                              data-testid="instagram-republish-confirm-btn"
                              className="flex-1 min-h-[34px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Sí, republicar ahora
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRepublish(false);
                                setDeletedOldPostConfirmed(false);
                              }}
                              className="px-3 min-h-[34px] rounded-lg bg-slate-800 text-slate-200 text-[11px] font-semibold"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid="instagram-republish-btn"
                          onClick={() => {
                            setDeletedOldPostConfirmed(false);
                            setConfirmRepublish(true);
                          }}
                          className="w-full min-h-[34px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Republicar (solo si borraste el post)</span>
                        </button>
                      )
                    )}
                    {!isAlreadyPublished && (
                      <button
                        type="button"
                        data-testid="instagram-mark-published-btn"
                        onClick={async () => {
                          if (!isVerifiedCloudAdmin) {
                            setPublishFeedback({
                              tone: 'error',
                              text: 'Iniciá sesión con Google como administrador verificado para guardar la marca en todos los dispositivos.',
                            });
                            return;
                          }
                          const saveRes = await markPromoInstagramPublished(event.id);
                          if (!saveRes.ok) {
                            setPublishFeedback({
                              tone: 'error',
                              text: `NO se pudo guardar en la nube (${saveRes.error || 'error'}). No se marcó localmente para evitar desfasajes.`,
                            });
                            return;
                          }
                          markInstagramEventPublished(event.id);
                          setIsAlreadyPublished(true);
                          setPublishFeedback({
                            tone: 'success',
                            text: `Listo: "${event.title}" quedó marcado como publicado en @${activeHandle} en la nube (sin reenviar). Ya está protegido contra duplicados en todos los dispositivos.`,
                          });
                        }}
                        className="w-full min-h-[34px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-amber-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Ya lo publiqué antes (marcar sin enviar)</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    El envío manual a @{activeHandle} está reservado para administradores de DeGira. Podés descargar el flyer y copiar el texto para compartirlo en tu cuenta.
                  </p>
                )
              ) : (
                <div className="space-y-2">
                  {isAdminUser && !isAlreadyPublished && (
                    <button
                      type="button"
                      data-testid="instagram-mark-published-btn"
                      onClick={async () => {
                        if (!isVerifiedCloudAdmin) {
                          setPublishFeedback({
                            tone: 'error',
                            text: 'Iniciá sesión con Google como administrador verificado para guardar la marca en todos los dispositivos.',
                          });
                          return;
                        }
                        const saveRes = await markPromoInstagramPublished(event.id);
                        if (!saveRes.ok) {
                          setPublishFeedback({
                            tone: 'error',
                            text: `NO se pudo guardar en la nube (${saveRes.error || 'error'}). No se marcó localmente para evitar desfasajes.`,
                          });
                          return;
                        }
                        markInstagramEventPublished(event.id);
                        setIsAlreadyPublished(true);
                        setPublishFeedback({
                          tone: 'success',
                          text: `Listo: "${event.title}" quedó marcado como publicado en @${activeHandle} en la nube (sin reenviar). Ya está protegido contra duplicados en todos los dispositivos.`,
                        });
                      }}
                      className="w-full min-h-[34px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-amber-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Ya lo publiqué antes (marcar sin enviar)</span>
                    </button>
                  )}
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {status?.checkError ? (
                      <>
                        {status.checkError}{' '}
                        Probá actualizar el estado o recargar la página.
                      </>
                    ) : (
                      <>
                        Para publicar automático sin pelear con Meta Developers, cargá{' '}
                        <strong className="text-slate-200">INSTAGRAM_WEBHOOK_URL</strong> (de Make.com o Zapier) en{' '}
                        <strong className="text-slate-200">Settings → Secrets</strong>. Mientras tanto ya podés descargar el flyer y copiar el texto.
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRecheckStatus()}
                    disabled={isCheckingStatus}
                    className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                    <span>Verificar conexión de nuevo</span>
                  </button>
                </div>
              )}

              {publishFeedback && (
                <div
                  className={`flex items-start gap-2 text-[11px] rounded-xl p-2.5 border ${
                    publishFeedback.tone === 'success'
                      ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/35 text-rose-200'
                  }`}
                >
                  {publishFeedback.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <p>{publishFeedback.text}</p>
                    {publishFeedback.permalink && (
                      <a
                        href={publishFeedback.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-bold inline-flex items-center gap-1"
                      >
                        <span>Ver publicación</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
