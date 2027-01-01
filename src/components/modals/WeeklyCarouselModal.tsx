import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Images,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { EventProposal } from '../../types/index.ts';
import { ModalBackButton } from '../common/ModalBackButton.tsx';
import {
  downloadDataUrl,
  INSTAGRAM_HANDLE,
  type InstagramStatusResponse,
  uploadInstagramFlyerDataUrl,
} from '../../utils/instagramShare.ts';
import {
  buildWeeklyCarouselCaption,
  buildWeeklyCarouselPlan,
  groupEventsByWeek,
  renderWeeklyCarouselSlide,
  type WeeklyCarouselSlidePlan,
} from '../../utils/weeklyCarousel.ts';

interface WeeklyCarouselModalProps {
  isOpen: boolean;
  events: EventProposal[];
  status: InstagramStatusResponse | null;
  isAdminUser: boolean;
  isVerifiedCloudAdmin: boolean;
  getAuthIdToken: () => Promise<string | null>;
  onClose: () => void;
}

interface RenderedSlide {
  index: number;
  total: number;
  kind: WeeklyCarouselSlidePlan['kind'];
  label: string;
  sublabel: string;
  dataUrl: string;
  filename: string;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const WeeklyCarouselModal: React.FC<WeeklyCarouselModalProps> = ({
  isOpen,
  events,
  status,
  isAdminUser,
  isVerifiedCloudAdmin,
  getAuthIdToken,
  onClose,
}) => {
  const weeks = useMemo(() => groupEventsByWeek(events), [events]);
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const [slides, setSlides] = useState<RenderedSlide[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState('');
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState('');
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const renderTokenRef = useRef(0);
  const activeHandle = status?.handle || INSTAGRAM_HANDLE;

  // Pick upcoming week on open if none selected (or selection vanished).
  useEffect(() => {
    if (!isOpen) return;
    if (weeks.length === 0) {
      setSelectedWeekKey('');
      return;
    }
    if (selectedWeekKey && weeks.some((w) => w.weekKey === selectedWeekKey)) {
      return;
    }
    const today = todayIso();
    const upcoming = weeks.find((w) => w.weekEnd >= today);
    setSelectedWeekKey((upcoming || weeks[0]).weekKey);
  }, [isOpen, weeks, selectedWeekKey]);

  const selectedWeek = useMemo(
    () => weeks.find((w) => w.weekKey === selectedWeekKey) || null,
    [weeks, selectedWeekKey]
  );

  const plan = useMemo(
    () => (selectedWeek ? buildWeeklyCarouselPlan(selectedWeek) : null),
    [selectedWeek]
  );

  // Sync caption when selected week changes
  useEffect(() => {
    if (!selectedWeek) {
      setCaption('');
      return;
    }
    setCaption(buildWeeklyCarouselCaption(selectedWeek));
    setFeedback(null);
  }, [selectedWeek]);

  const generatePreviews = useCallback(async () => {
    if (!selectedWeek || !plan) {
      setSlides([]);
      return;
    }
    const token = ++renderTokenRef.current;
    setIsRendering(true);
    setFeedback(null);
    setSlides([]);
    const built: RenderedSlide[] = [];

    try {
      for (let i = 0; i < plan.slides.length; i += 1) {
        const s = plan.slides[i];
        setRenderProgress(`Generando hoja ${i + 1} de ${plan.slides.length}…`);
        const rendered = await renderWeeklyCarouselSlide(s, selectedWeek);
        if (renderTokenRef.current !== token) return;
        const label =
          s.kind === 'cover'
            ? 'Portada'
            : s.kind === 'single'
            ? s.event.title
            : `Fechas ${s.rangeStart} a ${s.rangeEnd}`;
        const sublabel =
          s.kind === 'cover'
            ? `${selectedWeek.events.length} ${selectedWeek.events.length === 1 ? 'fecha' : 'fechas'}`
            : s.kind === 'single'
            ? s.event.venueName || s.event.date
            : `${s.events.length} eventos en esta hoja`;
        built.push({
          index: s.index,
          total: s.total,
          kind: s.kind,
          label,
          sublabel,
          dataUrl: rendered.dataUrl,
          filename: rendered.filename,
        });
        setSlides([...built]);
      }
    } catch (err: any) {
      if (renderTokenRef.current === token) {
        setFeedback({
          tone: 'error',
          text: err?.message || 'No se pudieron generar las hojas del carrusel.',
        });
      }
    } finally {
      if (renderTokenRef.current === token) {
        setIsRendering(false);
        setRenderProgress('');
      }
    }
  }, [selectedWeek, plan]);

  // Auto-generate preview slides when modal opens or selected week changes
  useEffect(() => {
    if (!isOpen || !selectedWeek) return;
    void generatePreviews();
    return () => {
      renderTokenRef.current += 1;
    };
  }, [isOpen, selectedWeek?.weekKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setFeedback({
        tone: 'error',
        text: 'No se pudo copiar el texto automáticamente. Seleccionalo y copialo manualmente.',
      });
    }
  };

  const handleDownloadAll = async () => {
    if (slides.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      for (const slide of slides) {
        downloadDataUrl(slide.dataUrl, slide.filename);
        await new Promise((r) => window.setTimeout(r, 220));
      }
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleSendCarousel = async () => {
    if (!selectedWeek || !plan || isSending) return;
    if (!isAdminUser || !isVerifiedCloudAdmin) {
      setFeedback({
        tone: 'error',
        text: 'Iniciá sesión con tu cuenta Google de administrador verificada para enviar a Instagram.',
      });
      return;
    }
    if (!status?.webhookConfigured) {
      setFeedback({
        tone: 'error',
        text: 'El carrusel requiere tener configurado INSTAGRAM_WEBHOOK_URL (Make.com) en el servidor.',
      });
      return;
    }
    if (slides.length < 2) {
      setFeedback({
        tone: 'error',
        text: 'Instagram requiere entre 2 y 10 hojas para publicar un carrusel.',
      });
      return;
    }

    setIsSending(true);
    setFeedback(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setFeedback({
          tone: 'error',
          text: 'Tu sesión expiró. Volvé a iniciar sesión con tu cuenta Google de administrador.',
        });
        return;
      }

      const uploadedUrls: string[] = [];
      for (let i = 0; i < slides.length; i += 1) {
        const slide = slides[i];
        setSendProgress(`Subiendo hoja ${i + 1} de ${slides.length}…`);
        const res = await uploadInstagramFlyerDataUrl(
          `carousel-${selectedWeek.weekKey}-s${String(slide.index).padStart(2, '0')}`,
          slide.dataUrl,
          idToken
        );
        if (!res.url) {
          throw new Error(
            `No se pudo subir la hoja ${slide.index} para obtener un enlace público HTTPS.`
          );
        }
        uploadedUrls.push(res.url);
      }

      setSendProgress('Enviando carrusel a Make.com…');
      const resp = await fetch('/api/instagram/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          eventId: `weekly-${selectedWeek.weekKey}`,
          title: `Agenda semanal: ${selectedWeek.shortLabel}`,
          caption: caption.trim(),
          imageUrl: uploadedUrls[0],
          imageUrls: uploadedUrls,
          date: selectedWeek.weekStart,
          promoNote: `Carrusel semanal con ${selectedWeek.events.length} eventos (${slides.length} hojas)`,
          trigger: 'manual',
          allowRepublish: true,
          mediaType: 'carousel',
        }),
      });

      const rawText = await resp.text();
      let data: { ok?: boolean; error?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { ok?: boolean; error?: string }) : {};
      } catch {
        data = {};
      }

      if (!resp.ok || !data.ok) {
        throw new Error(
          data.error ||
            `El servidor devolvió un error (HTTP ${resp.status}) al enviar el carrusel.`
        );
      }

      setFeedback({
        tone: 'success',
        text: `¡Listo! Carrusel de ${slides.length} hojas (${selectedWeek.events.length} eventos) enviado al webhook de Make para @${activeHandle}.`,
      });
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err?.message || 'No se pudo enviar el carrusel semanal.',
      });
    } finally {
      setIsSending(false);
      setSendProgress('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Generador de carrusel semanal para Instagram"
    >
      <div className="w-full max-w-3xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ModalBackButton onClick={onClose} label="Volver" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2 truncate">
                <Images className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Carrusel semanal</span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Todos los eventos de la semana en hasta 10 hojas para @{activeHandle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void generatePreviews()}
            disabled={!selectedWeek || isRendering || isSending}
            className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
            title="Regenerar hojas"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRendering ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Regenerar</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {weeks.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center space-y-2">
              <Calendar className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-200">
                No hay eventos activos con fecha para armar un carrusel semanal.
              </p>
            </div>
          ) : (
            <>
              {/* Week selector */}
              <div className="space-y-2">
                <label
                  htmlFor="weekly-carousel-select"
                  className="text-xs font-bold text-slate-300 flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Elegí la semana (lunes a domingo)</span>
                </label>
                <select
                  id="weekly-carousel-select"
                  data-testid="weekly-carousel-week-select"
                  value={selectedWeekKey}
                  onChange={(e) => setSelectedWeekKey(e.target.value)}
                  disabled={isSending}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm font-semibold focus:outline-none focus:border-cyan-400"
                >
                  {weeks.map((w) => (
                    <option key={w.weekKey} value={w.weekKey}>
                      {w.label} ({w.events.length} {w.events.length === 1 ? 'evento' : 'eventos'})
                    </option>
                  ))}
                </select>

                {selectedWeek && plan && (
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="text-slate-300">
                      <strong className="text-amber-300">{selectedWeek.events.length}</strong>{' '}
                      {selectedWeek.events.length === 1 ? 'evento' : 'eventos'} →{' '}
                      <strong className="text-cyan-300">{plan.slides.length} hojas</strong>{' '}
                      (1 portada + {plan.slides.length - 1}{' '}
                      {plan.isGrouped ? 'hojas agrupadas' : 'flyers individuales'})
                    </div>
                    {plan.isGrouped && (
                      <span className="text-emerald-300 font-semibold">
                        Todos los eventos incluidos (0 omitidos)
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Slides preview strip */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-slate-200 uppercase tracking-wide">
                    Vista previa ({slides.length}/{plan?.slides.length || 0} hojas)
                  </h3>
                  <button
                    type="button"
                    data-testid="weekly-carousel-download-all-btn"
                    onClick={() => void handleDownloadAll()}
                    disabled={slides.length === 0 || isRendering || isDownloadingAll}
                    className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    {isDownloadingAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>Descargar todas ({slides.length})</span>
                  </button>
                </div>

                {isRendering && renderProgress && (
                  <p className="text-[11px] text-cyan-300 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{renderProgress}</span>
                  </p>
                )}

                <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                  {slides.map((slide) => (
                    <div
                      key={slide.filename}
                      className="snap-start shrink-0 w-[168px] sm:w-[190px] rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-[4/5] bg-slate-950">
                        <img
                          src={slide.dataUrl}
                          alt={`Hoja ${slide.index}: ${slide.label}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-slate-950/85 border border-amber-400/50 text-[10px] font-extrabold text-amber-300">
                          {slide.index}/{slide.total}
                        </span>
                      </div>
                      <div className="p-2.5 flex flex-col gap-1.5 flex-1">
                        <p className="text-[11px] font-bold text-white leading-tight line-clamp-2">
                          {slide.label}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{slide.sublabel}</p>
                        <button
                          type="button"
                          onClick={() => downloadDataUrl(slide.dataUrl, slide.filename)}
                          className="mt-auto min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Bajar hoja</span>
                        </button>
                      </div>
                    </div>
                  ))}
                  {isRendering && slides.length < (plan?.slides.length || 0) && (
                    <div className="shrink-0 w-[168px] sm:w-[190px] aspect-[4/5] rounded-2xl bg-slate-900/50 border border-dashed border-slate-700 flex items-center justify-center text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                  )}
                </div>
              </div>

              {/* Caption editor */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="weekly-carousel-caption"
                    className="text-xs font-extrabold text-slate-200 uppercase tracking-wide"
                  >
                    Texto de la publicación
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        selectedWeek && setCaption(buildWeeklyCarouselCaption(selectedWeek))
                      }
                      className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Restaurar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCaption()}
                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      {copiedCaption ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <textarea
                  id="weekly-carousel-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, 2200))}
                  rows={6}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400 resize-y"
                />
                <p className="text-[10px] text-slate-400 text-right">{caption.length} / 2200</p>
              </div>

              {/* Make tip */}
              <div className="rounded-xl bg-cyan-950/35 border border-cyan-500/30 p-3 text-[11px] text-cyan-100 leading-relaxed">
                <strong>Tip Make.com:</strong> Agregá una rama en tu Router con el filtro{' '}
                <code className="px-1 py-0.5 rounded bg-slate-900 text-amber-300">
                  mediaType = carousel
                </code>{' '}
                conectada a <strong>Instagram for Business → Create a Carousel Post</strong>{' '}
                mapeando <code className="px-1 py-0.5 rounded bg-slate-900 text-amber-300">imageUrls</code>{' '}
                y <code className="px-1 py-0.5 rounded bg-slate-900 text-amber-300">caption</code>.
              </div>

              {/* Feedback */}
              {feedback && (
                <div
                  className={`rounded-xl p-3 border text-xs flex items-start gap-2 ${
                    feedback.tone === 'success'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {feedback.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  )}
                  <span className="leading-relaxed">{feedback.text}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3.5 sm:px-6 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-400">
            {isSending && sendProgress ? (
              <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {sendProgress}
              </span>
            ) : !status?.webhookConfigured ? (
              <span>Configurá el webhook de Make para envío automático.</span>
            ) : !isVerifiedCloudAdmin ? (
              <span>Iniciá sesión como admin verificado para enviar.</span>
            ) : (
              <span>Listo para enviar como carrusel a @{activeHandle}.</span>
            )}
          </div>
          <button
            type="button"
            data-testid="weekly-carousel-send-btn"
            onClick={() => void handleSendCarousel()}
            disabled={
              !selectedWeek ||
              slides.length < 2 ||
              isRendering ||
              isSending ||
              !status?.webhookConfigured ||
              !isVerifiedCloudAdmin
            }
            className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-amber-400 hover:from-cyan-300 hover:to-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {isSending
                ? 'Enviando…'
                : `Enviar carrusel a @${activeHandle}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
