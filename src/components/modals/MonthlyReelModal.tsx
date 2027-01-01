import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Mic,
  Music,
  Play,
  Square,
  Download,
  Send,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Upload,
  ExternalLink,
  Copy,
  Check,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import type { EventProposal } from '../../types/index.ts';
import { formatDateBA } from '../../utils/bookingLogic.ts';
import { resolveEventPhotoUrl, DEFAULT_EVENT_PHOTO } from '../../utils/eventPhoto.ts';
import { ModalBackButton } from '../common/ModalBackButton.tsx';
import {
  buildMonthlyReelCaption,
  buildMonthlyReelScript,
  compressFlyerForReel,
  downloadDataUrl,
  formatMonthLabelEs,
  INSTAGRAM_HANDLE,
  type InstagramStatusResponse,
  REEL_ROCK_TRACKS,
  type ReelRockTrackOption,
  renderInstagramFlyerDataUrl,
  renderMonthlyReelCoverDataUrl,
  uploadInstagramFlyerDataUrl,
  uploadInstagramReelDataUrl,
} from '../../utils/instagramShare.ts';

const MAX_SELECTABLE_EVENTS = 11; // Slide 1 is the monthly cover card -> max 12 slides total
const DEFAULT_SELECTED_EVENTS = 8;

interface MonthlyReelModalProps {
  isOpen: boolean;
  events: EventProposal[];
  status: InstagramStatusResponse | null;
  isAdminUser: boolean;
  getAuthIdToken: () => Promise<string | null>;
  onClose: () => void;
}

export const MonthlyReelModal: React.FC<MonthlyReelModalProps> = ({
  isOpen,
  events,
  status,
  isAdminUser,
  getAuthIdToken,
  onClose,
}) => {
  const eventsByMonth = useMemo(() => {
    const map = new Map<string, EventProposal[]>();
    for (const ev of events) {
      if (!ev.date || ev.date.length < 7) continue;
      const monthKey = ev.date.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
      const list = map.get(monthKey);
      if (list) {
        list.push(ev);
      } else {
        map.set(monthKey, [ev]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const cmp = (a.date || '').localeCompare(b.date || '');
        if (cmp !== 0) return cmp;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [events]);

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [script, setScript] = useState('');
  const [caption, setCaption] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [trackId, setTrackId] = useState<ReelRockTrackOption['id']>('none');
  const [transitionStyle, setTransitionStyle] = useState<'dynamic' | 'slide' | 'smooth'>('dynamic');
  const [pace, setPace] = useState<'fast' | 'normal' | 'slow'>('normal');
  const [customMusicDataUrl, setCustomMusicDataUrl] = useState<string | null>(null);
  const [customMusicName, setCustomMusicName] = useState<string | null>(null);
  const [customAudioDataUrl, setCustomAudioDataUrl] = useState<string | null>(null);
  const [customAudioName, setCustomAudioName] = useState<string | null>(null);
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [generatedReel, setGeneratedReel] = useState<{
    videoDataUrl?: string;
    publicUrl?: string;
    filename: string;
    durationSec: number;
    voiceUsed: 'gemini_tts' | 'custom_upload' | 'none';
    slideCount: number;
    monthKey: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
    permalink?: string;
  } | null>(null);

  const activeHandle = status?.handle || INSTAGRAM_HANDLE;

  const stopTrackPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPreviewingTrackId(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopTrackPreview();
      return;
    }
    if (eventsByMonth.length === 0) {
      setSelectedMonth('');
      return;
    }
    const todayMonth = new Date().toISOString().slice(0, 7);
    const hasCurrent = eventsByMonth.some(([key]) => key === selectedMonth);
    if (!hasCurrent) {
      const nextUpcoming =
        eventsByMonth.find(([key]) => key >= todayMonth)?.[0] || eventsByMonth[0][0];
      setSelectedMonth(nextUpcoming);
    }
  }, [isOpen, eventsByMonth, selectedMonth]);

  const monthEvents = useMemo(() => {
    const found = eventsByMonth.find(([key]) => key === selectedMonth);
    return found ? found[1] : [];
  }, [eventsByMonth, selectedMonth]);

  useEffect(() => {
    if (!isOpen || !selectedMonth) return;
    const defaultSlice = monthEvents.slice(0, DEFAULT_SELECTED_EVENTS);
    setSelectedIds(defaultSlice.map((e) => e.id));
    setScript(buildMonthlyReelScript(selectedMonth, defaultSlice, monthEvents.length));
    setCaption(buildMonthlyReelCaption(selectedMonth, defaultSlice, monthEvents.length));
    setCoverPreviewUrl(renderMonthlyReelCoverDataUrl(selectedMonth, monthEvents.length));
    setGeneratedReel(null);
    setFeedback(null);
    setCopiedCaption(false);
    setGenerationProgress('');
    stopTrackPreview();
  }, [isOpen, selectedMonth, monthEvents]);

  useEffect(() => {
    return () => {
      stopTrackPreview();
    };
  }, []);

  if (!isOpen) return null;

  const selectedEvents = monthEvents.filter((ev) => selectedIds.includes(ev.id));

  const toggleEventSelection = (eventId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(eventId)) {
        return prev.filter((id) => id !== eventId);
      }
      if (prev.length >= MAX_SELECTABLE_EVENTS) {
        setFeedback({
          tone: 'error',
          text: `Podés incluir hasta ${MAX_SELECTABLE_EVENTS} fechas por Reel (más la portada del mes).`,
        });
        return prev;
      }
      setFeedback(null);
      return [...prev, eventId];
    });
  };

  const applySelectionPreset = (count: number) => {
    const next = monthEvents.slice(0, count).map((e) => e.id);
    setSelectedIds(next);
    setFeedback(null);
  };

  const handleRegenerateText = () => {
    if (!selectedMonth) return;
    const base = selectedEvents.length > 0 ? selectedEvents : monthEvents.slice(0, DEFAULT_SELECTED_EVENTS);
    setScript(buildMonthlyReelScript(selectedMonth, base, monthEvents.length));
    setCaption(buildMonthlyReelCaption(selectedMonth, base, monthEvents.length));
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const toggleTrackPreview = (track: ReelRockTrackOption) => {
    if (!track.previewUrl) return;
    if (previewingTrackId === track.id) {
      stopTrackPreview();
      return;
    }
    stopTrackPreview();
    const audio = new Audio(track.previewUrl);
    audio.volume = 0.65;
    audio.onended = () => setPreviewingTrackId(null);
    audioRef.current = audio;
    setPreviewingTrackId(track.id);
    void audio.play().catch(() => setPreviewingTrackId(null));
  };

  const handleCustomMusicChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setFeedback({
        tone: 'error',
        text: 'El archivo de música supera los 6 MB. Probá con un MP3 más liviano.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        stopTrackPreview();
        setCustomMusicDataUrl(result);
        setCustomMusicName(file.name);
        setFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleCustomMusicPreview = () => {
    if (!customMusicDataUrl) return;
    if (previewingTrackId === 'custom_music') {
      stopTrackPreview();
      return;
    }
    stopTrackPreview();
    const audio = new Audio(customMusicDataUrl);
    audio.volume = 0.7;
    audio.onended = () => setPreviewingTrackId(null);
    audioRef.current = audio;
    setPreviewingTrackId('custom_music');
    void audio.play().catch(() => setPreviewingTrackId(null));
  };

  const handleCustomAudioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setFeedback({
        tone: 'error',
        text: 'El audio elegido supera los 6 MB. Probá con un archivo más liviano.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        setCustomAudioDataUrl(result);
        setCustomAudioName(file.name);
        setFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateMonthlyReel = async () => {
    if (!isAdminUser || isGenerating || !selectedMonth) return;
    if (selectedEvents.length === 0) {
      setFeedback({
        tone: 'error',
        text: 'Seleccioná al menos 1 fecha del mes para armar el Reel.',
      });
      return;
    }
    stopTrackPreview();
    setIsGenerating(true);
    setFeedback(null);
    setGenerationProgress('Generando portada del mes…');
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setFeedback({
          tone: 'error',
          text: 'Iniciá sesión como administrador para generar el Reel mensual.',
        });
        return;
      }

      const flyerDataUrls: string[] = [];
      const cover = renderMonthlyReelCoverDataUrl(selectedMonth, monthEvents.length);
      if (cover) {
        flyerDataUrls.push(cover);
      }

      for (let i = 0; i < selectedEvents.length; i++) {
        const ev = selectedEvents[i];
        setGenerationProgress(`Preparando flyers ${i + 1}/${selectedEvents.length}…`);
        try {
          const rendered = await renderInstagramFlyerDataUrl(ev, 'image/jpeg');
          const compressed = await compressFlyerForReel(rendered.dataUrl, 720, 900);
          flyerDataUrls.push(compressed);
        } catch {
          // Skip unreadable flyer so the rest of the monthly reel still renders
        }
      }

      if (flyerDataUrls.length === 0) {
        setFeedback({
          tone: 'error',
          text: 'No se pudieron preparar los flyers del mes. Probá nuevamente.',
        });
        return;
      }

      setGenerationProgress(`Armando video con ${flyerDataUrls.length} placas…`);
      const resp = await fetch('/api/instagram/reel/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          eventId: `reel-mes-${selectedMonth}`,
          flyerDataUrls,
          script,
          trackId: customMusicDataUrl ? 'none' : trackId,
          includeVoiceover: includeVoiceover && !customAudioDataUrl,
          transitionStyle,
          pace,
          ...(customAudioDataUrl ? { customAudioDataUrl } : {}),
          ...(customMusicDataUrl ? { customMusicDataUrl } : {}),
        }),
      });
      const rawText = await resp.text().catch(() => '');
      let data: {
        ok?: boolean;
        filename?: string;
        durationSec?: number;
        voiceUsed?: 'gemini_tts' | 'custom_upload' | 'none';
        musicUsed?: 'custom_upload' | 'built_in' | 'none';
        publicUrl?: string;
        videoDataUrl?: string;
        error?: string;
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!resp.ok || !data.ok || !data.filename) {
        const statusHint =
          resp.status === 502 || resp.status === 504
            ? `El servidor tardó demasiado o se quedó sin memoria (HTTP ${resp.status}). Probá con menos eventos o ritmo rápido.`
            : resp.status === 413
            ? 'Los flyers superan el tamaño permitido (HTTP 413). Probá con menos eventos.'
            : !resp.ok
            ? `Error del servidor (HTTP ${resp.status}).`
            : 'No se pudo generar el Reel mensual. Probá nuevamente.';
        setFeedback({
          tone: 'error',
          text: data.error || statusHint,
        });
        return;
      }

      setGeneratedReel({
        filename: data.filename,
        durationSec: data.durationSec || 24,
        voiceUsed: data.voiceUsed || 'none',
        publicUrl: data.publicUrl,
        videoDataUrl: data.videoDataUrl,
        slideCount: flyerDataUrls.length,
        monthKey: selectedMonth,
      });
      const musicLabel =
        data.musicUsed === 'custom_upload'
          ? 'con tu MP3'
          : data.musicUsed === 'built_in'
          ? 'con pista rock'
          : 'sin música (listo para Instagram)';
      const voiceLabel =
        data.voiceUsed === 'gemini_tts'
          ? 'voz argentina + '
          : data.voiceUsed === 'custom_upload'
          ? 'tu locución + '
          : '';
      setFeedback({
        tone: 'success',
        text: `¡Reel de ${formatMonthLabelEs(selectedMonth)} listo (${Math.round(data.durationSec || 24)}s, ${flyerDataUrls.length} placas) · ${voiceLabel}${musicLabel}!`,
      });
    } catch (err: any) {
      const detail = typeof err?.message === 'string' && err.message ? ` (${err.message})` : '';
      setFeedback({
        tone: 'error',
        text: `Se cortó la conexión con el servidor al generar el Reel${detail}. Probá nuevamente o con menos eventos.`,
      });
    } finally {
      setIsGenerating(false);
      setGenerationProgress('');
    }
  };

  const handleDownloadReel = () => {
    if (!generatedReel) return;
    const fname = `degira-reel-${generatedReel.monthKey}-9x16.mp4`;
    if (generatedReel.videoDataUrl) {
      downloadDataUrl(generatedReel.videoDataUrl, fname);
    } else if (generatedReel.publicUrl) {
      const a = document.createElement('a');
      a.href = `/api/instagram/reel/${encodeURIComponent(generatedReel.filename)}`;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleSendReelToInstagram = async () => {
    if (!isAdminUser || !status?.configured || !generatedReel || isSending) return;
    setIsSending(true);
    setFeedback(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setFeedback({
          tone: 'error',
          text: 'Iniciá sesión como administrador para enviar el Reel.',
        });
        return;
      }

      const reelEventId = `reel-mes-${generatedReel.monthKey}`;
      let hostedVideoUrl = generatedReel.publicUrl || null;
      if (!hostedVideoUrl && generatedReel.videoDataUrl) {
        hostedVideoUrl = await uploadInstagramReelDataUrl(reelEventId, generatedReel.videoDataUrl);
      }
      if (!hostedVideoUrl) {
        setFeedback({
          tone: 'error',
          text: 'Para enviar el Reel automático a Make hace falta un link público HTTPS del MP4 (en degira.onrender.com o con Firebase Storage habilitado). Mientras tanto ya podés descargarlo y subirlo directo.',
        });
        return;
      }

      let hostedCoverUrl: string | undefined;
      if (coverPreviewUrl) {
        try {
          const uploadedCover = await uploadInstagramFlyerDataUrl(
            reelEventId,
            coverPreviewUrl,
            idToken
          );
          if (uploadedCover.url) hostedCoverUrl = uploadedCover.url;
        } catch {
          // fall back to first event photo or video host
        }
      }
      const fallbackPhoto = selectedEvents[0]
        ? resolveEventPhotoUrl(selectedEvents[0].venuePhoto, DEFAULT_EVENT_PHOTO)
        : '';
      const imageUrl =
        hostedCoverUrl ||
        (fallbackPhoto.startsWith('https://') ? fallbackPhoto : hostedVideoUrl);

      const monthLabel = formatMonthLabelEs(generatedReel.monthKey);
      const resp = await fetch('/api/instagram/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          eventId: reelEventId,
          title: `Agenda ${monthLabel}`,
          caption,
          imageUrl,
          videoUrl: hostedVideoUrl,
          mediaType: 'reel',
          date: `${generatedReel.monthKey}-01`,
          startTime: '',
          endTime: '',
          venueName: 'Agenda Mensual DeGira',
          venueNeighborhood: 'Argentina',
          venueAddress: '',
          lineup: selectedEvents.map((e) => e.title).join(' · ').slice(0, 280),
          genres: [],
          contributorName: 'DeGira Oficial',
          trigger: 'manual',
          allowRepublish: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        permalink?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({
          tone: 'error',
          text: data.error || 'No se pudo enviar el Reel mensual al webhook.',
        });
        return;
      }
      setFeedback({
        tone: 'success',
        text: `¡Reel de ${monthLabel} enviado a @${activeHandle}! En Make, verificá que la rama "Create a Reel" use videoUrl.`,
        permalink: data.permalink,
      });
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Error de conexión al enviar el Reel mensual.',
      });
    } finally {
      setIsSending(false);
    }
  };

  const previewVideoSrc =
    generatedReel?.videoDataUrl ||
    (generatedReel?.filename
      ? `/api/instagram/reel/${encodeURIComponent(generatedReel.filename)}`
      : null);

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        data-testid="monthly-reel-modal"
        className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/75 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shrink-0">
          <div className="order-1 shrink-0">
            <ModalBackButton
              onClick={onClose}
              ariaLabel="Volver"
              testId="monthly-reel-back-btn"
            />
          </div>
          <div className="order-2 flex-1 min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
              <Film className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Reel del mes · @{activeHandle}</span>
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Portada mensual + hasta {MAX_SELECTABLE_EVENTS} fechas en un solo video 9:16
            </p>
          </div>
          {eventsByMonth.length > 0 && (
            <div className="order-3 w-full sm:w-auto flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                data-testid="monthly-reel-month-select"
                className="w-full sm:w-auto min-h-[36px] px-3 rounded-xl bg-slate-950 border border-amber-500/40 text-xs font-bold text-amber-200 focus:outline-none focus:border-amber-400"
              >
                {eventsByMonth.map(([key, list]) => (
                  <option key={key} value={key}>
                    {formatMonthLabelEs(key)} · {list.length} {list.length === 1 ? 'fecha' : 'fechas'}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {eventsByMonth.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Film className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-200">No hay eventos publicados para armar un Reel</p>
            <p className="text-xs text-slate-400">
              Publicá al menos un evento en Cartelera para generar el resumen mensual.
            </p>
          </div>
        ) : (
          <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left column: 9:16 Preview + Download + Caption */}
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">Vista previa 9:16</span>
                  <span className="text-[10px] font-mono text-slate-500">
                    1080 × 1920 MP4 · {selectedEvents.length + 1} placas
                  </span>
                </div>

                <div className="aspect-[9/16] max-h-[380px] mx-auto w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
                  {isGenerating ? (
                    <div className="flex flex-col items-center gap-2 text-slate-300 text-xs px-4 text-center">
                      <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                      <span className="font-bold">Armando Reel de {formatMonthLabelEs(selectedMonth)}…</span>
                      <span className="text-[11px] text-amber-200/90">
                        {generationProgress || 'Procesando video y audio…'}
                      </span>
                    </div>
                  ) : previewVideoSrc ? (
                    <video
                      key={generatedReel?.filename}
                      src={previewVideoSrc}
                      controls
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : coverPreviewUrl ? (
                    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                      <img
                        src={coverPreviewUrl}
                        alt="Fondo portada mensual"
                        className="absolute inset-0 w-full h-full object-cover blur-md opacity-45 scale-110"
                      />
                      <img
                        src={coverPreviewUrl}
                        alt={`Portada ${formatMonthLabelEs(selectedMonth)}`}
                        className="relative z-10 w-[86%] rounded-xl shadow-2xl border border-white/15"
                      />
                      <div className="absolute bottom-3 inset-x-3 z-20 text-center">
                        <span className="inline-block px-2.5 py-1 rounded-full bg-black/75 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                          Portada + {selectedEvents.length} {selectedEvents.length === 1 ? 'show' : 'shows'} seleccionados
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">Sin vista previa</span>
                  )}
                </div>

                {generatedReel && (
                  <button
                    type="button"
                    onClick={handleDownloadReel}
                    data-testid="monthly-reel-download-btn"
                    className="w-full min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      Descargar Reel MP4 ({Math.round(generatedReel.durationSec)}s · {generatedReel.slideCount} placas)
                    </span>
                  </button>
                )}
              </div>

              {/* Caption */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="monthly-reel-caption" className="text-xs font-bold text-slate-300">
                    Texto para Instagram
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyCaption()}
                    className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar texto</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="monthly-reel-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, 2100))}
                  rows={5}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-pink-400/60 focus:outline-none p-2.5 text-xs text-slate-100 leading-relaxed resize-none"
                />
              </div>
            </div>

            {/* Right column: Event selector + script + voice + music + actions */}
            <div className="space-y-4 flex flex-col">
              {/* Event selection for the month */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-300">
                    Fechas de {formatMonthLabelEs(selectedMonth)} ({selectedEvents.length}/{MAX_SELECTABLE_EVENTS})
                  </span>
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => applySelectionPreset(DEFAULT_SELECTED_EVENTS)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                    >
                      Primeros {Math.min(DEFAULT_SELECTED_EVENTS, monthEvents.length)}
                    </button>
                    <button
                      type="button"
                      onClick={() => applySelectionPreset(MAX_SELECTABLE_EVENTS)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                    >
                      Primeros {Math.min(MAX_SELECTABLE_EVENTS, monthEvents.length)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-400 font-semibold"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="max-h-[168px] overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/75 divide-y divide-slate-800/80">
                  {monthEvents.map((ev) => {
                    const checked = selectedIds.includes(ev.id);
                    return (
                      <label
                        key={ev.id}
                        className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer text-xs transition-colors ${
                          checked ? 'bg-amber-500/10 text-white' : 'text-slate-300 hover:bg-slate-900'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEventSelection(ev.id)}
                          className="w-3.5 h-3.5 accent-amber-400 shrink-0"
                        />
                        <span className="font-mono text-[10px] text-amber-300 shrink-0">
                          {formatDateBA(ev.date).split(',')[0]}
                        </span>
                        <span className="truncate flex-1 font-medium">{ev.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Edition style & pace */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <Film className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Edición y transiciones (zoom + movimiento)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'dynamic', label: 'Dinámico', hint: 'Mix tipo CapCut' },
                    { id: 'slide', label: 'Slides', hint: 'Deslizado suave' },
                    { id: 'smooth', label: 'Fundido', hint: 'Corte elegante' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTransitionStyle(opt.id)}
                      data-testid={`reel-transition-${opt.id}`}
                      className={`p-2 rounded-xl border text-left transition-colors ${
                        transitionStyle === opt.id
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate">{opt.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{opt.hint}</div>
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-400 mr-1">Ritmo:</span>
                  {([
                    { id: 'fast', label: 'Rápido (~1.9s)' },
                    { id: 'normal', label: 'Normal (~2.6s)' },
                    { id: 'slow', label: 'Pausado (~3.4s)' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPace(opt.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition-colors ${
                        pace === opt.id
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom music upload + built-in backing tracks */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Music className="w-3.5 h-3.5 text-amber-400" />
                    <span>Música del Reel</span>
                  </div>
                  <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" />
                    <span>{customMusicName ? 'Cambiar MP3' : 'Subir mi MP3'}</span>
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/m4a,audio/ogg,audio/webm"
                      onChange={handleCustomMusicChange}
                      className="sr-only"
                      disabled={!isAdminUser}
                      data-testid="monthly-reel-music-upload"
                    />
                  </label>
                </div>

                {customMusicName && (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-amber-500/15 border border-amber-400/50">
                    <button
                      type="button"
                      onClick={toggleCustomMusicPreview}
                      aria-label={previewingTrackId === 'custom_music' ? 'Detener vista previa' : 'Escuchar MP3'}
                      className="w-7 h-7 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 inline-flex items-center justify-center shrink-0"
                    >
                      {previewingTrackId === 'custom_music' ? (
                        <Square className="w-3 h-3 fill-slate-950" />
                      ) : (
                        <Play className="w-3 h-3 fill-slate-950 ml-0.5" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-amber-100 truncate">{customMusicName}</div>
                      <div className="text-[10px] text-amber-300/80">Tu música personalizada (reemplaza la pista base)</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (previewingTrackId === 'custom_music') stopTrackPreview();
                        setCustomMusicDataUrl(null);
                        setCustomMusicName(null);
                      }}
                      className="text-[10px] text-rose-300 hover:text-rose-200 underline shrink-0"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {REEL_ROCK_TRACKS.map((track) => {
                    const selected = !customMusicDataUrl && trackId === track.id;
                    const isPreviewing = previewingTrackId === track.id;
                    return (
                      <div
                        key={track.id}
                        className={`flex items-center gap-1.5 p-2 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-amber-500/15 border-amber-400/50'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (customMusicDataUrl) {
                              setCustomMusicDataUrl(null);
                              setCustomMusicName(null);
                            }
                            setTrackId(track.id);
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-[11px] font-bold text-slate-100 truncate">{track.label}</div>
                          <div className="text-[10px] text-slate-400 truncate">{track.description}</div>
                        </button>
                        {track.previewUrl && (
                          <button
                            type="button"
                            onClick={() => toggleTrackPreview(track)}
                            aria-label={isPreviewing ? 'Detener vista previa' : `Escuchar ${track.label}`}
                            className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 inline-flex items-center justify-center shrink-0"
                          >
                            {isPreviewing ? (
                              <Square className="w-3 h-3 fill-amber-300" />
                            ) : (
                              <Play className="w-3 h-3 fill-amber-300 ml-0.5" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {!customMusicDataUrl && trackId === 'none' ? (
                  <p className="text-[11px] text-emerald-300/90 bg-emerald-950/30 border border-emerald-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
                    El MP4 se genera sin música de fondo para que elijas un tema real desde la biblioteca oficial de Instagram al publicar el Reel.
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-500">
                    Tip: subí un MP3 propio (máx. 6 MB) o elegí &ldquo;Sin música&rdquo; y agregá un tema real desde Instagram al subir el Reel.
                  </p>
                )}
              </div>

              {/* Voiceover */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer">
                    <Mic className="w-3.5 h-3.5 text-pink-400" />
                    <span>Locución argentina rockera</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRegenerateText}
                      className="text-[10px] font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Regenerar guion</span>
                    </button>
                    <input
                      type="checkbox"
                      checked={includeVoiceover && !customAudioDataUrl}
                      onChange={(e) => {
                        setIncludeVoiceover(e.target.checked);
                        if (e.target.checked) {
                          setCustomAudioDataUrl(null);
                          setCustomAudioName(null);
                        }
                      }}
                      className="w-4 h-4 accent-pink-500 rounded cursor-pointer"
                    />
                  </div>
                </div>

                {includeVoiceover && !customAudioDataUrl && (
                  <div className="space-y-1">
                    <textarea
                      value={script}
                      onChange={(e) => setScript(e.target.value.slice(0, 850))}
                      rows={4}
                      disabled={!isAdminUser}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-pink-400/60 focus:outline-none p-2.5 text-xs text-slate-100 leading-relaxed resize-none"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Acento rioplatense · radio rock</span>
                      <span className="font-mono">{script.length} / 850</span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{customAudioName ? 'Cambiar audio' : 'Subir mi voz (opcional)'}</span>
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/m4a,audio/ogg,audio/webm"
                      onChange={handleCustomAudioChange}
                      className="sr-only"
                      disabled={!isAdminUser}
                    />
                  </label>
                  {customAudioName && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAudioDataUrl(null);
                        setCustomAudioName(null);
                      }}
                      className="text-[11px] text-rose-300 hover:text-rose-200 underline"
                    >
                      Quitar ({customAudioName})
                    </button>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-2 mt-auto pt-2 border-t border-slate-800">
                {isAdminUser ? (
                  <button
                    type="button"
                    onClick={() => void handleGenerateMonthlyReel()}
                    disabled={isGenerating || selectedEvents.length === 0}
                    data-testid="monthly-reel-generate-btn"
                    className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all"
                  >
                    {isGenerating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Film className="w-4 h-4" />
                    )}
                    <span>
                      {isGenerating
                        ? 'Generando Reel del mes…'
                        : generatedReel
                        ? 'Volver a generar Reel del mes'
                        : `Generar Reel de ${formatMonthLabelEs(selectedMonth)}`}
                    </span>
                  </button>
                ) : (
                  <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/35 text-[11px] text-amber-200">
                    La generación de Reels mensuales está habilitada solo para administradores de DeGira.
                  </div>
                )}

                {isAdminUser && generatedReel && status?.configured && (
                  <button
                    type="button"
                    onClick={() => void handleSendReelToInstagram()}
                    disabled={isSending}
                    data-testid="monthly-reel-send-btn"
                    className="w-full min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Enviar Reel a @{activeHandle} (Make)</span>
                  </button>
                )}

                {generatedReel && (
                  <p className="text-[10px] text-slate-400 leading-snug">
                    En Make.com agregá un Router con filtro <strong className="text-slate-200">mediaType = reel</strong> conectado a <em>Instagram → Create a Reel</em> usando <strong className="text-slate-200">videoUrl</strong>.
                  </p>
                )}

                {feedback && (
                  <div
                    className={`flex items-start gap-2 text-[11px] rounded-xl p-2.5 border ${
                      feedback.tone === 'success'
                        ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    {feedback.tone === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p>{feedback.text}</p>
                      {feedback.permalink && (
                        <a
                          href={feedback.permalink}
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
        )}
      </div>
    </div>
  );
};
