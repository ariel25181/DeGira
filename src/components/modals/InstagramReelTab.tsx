import React, { useEffect, useRef, useState } from 'react';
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
  RefreshCw,
} from 'lucide-react';
import type { EventProposal } from '../../types/index.ts';
import {
  buildInstagramEventPayload,
  buildReelScript,
  downloadDataUrl,
  type InstagramStatusResponse,
  markInstagramEventPublished,
  REEL_ROCK_TRACKS,
  type ReelRockTrackOption,
  renderInstagramFlyerDataUrl,
  uploadInstagramFlyerDataUrl,
  uploadInstagramReelDataUrl,
} from '../../utils/instagramShare.ts';

interface InstagramReelTabProps {
  event: EventProposal;
  caption: string;
  flyerDataUrl: string | null;
  status: InstagramStatusResponse | null;
  isAdminUser: boolean;
  activeHandle: string;
  isAlreadyPublished: boolean;
  getAuthIdToken: () => Promise<string | null>;
  onPublished: (meta: { mediaId?: string; permalink?: string }) => void;
}

export const InstagramReelTab: React.FC<InstagramReelTabProps> = ({
  event,
  caption,
  flyerDataUrl,
  status,
  isAdminUser,
  activeHandle,
  isAlreadyPublished,
  getAuthIdToken,
  onPublished,
}) => {
  const [script, setScript] = useState('');
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [trackId, setTrackId] = useState<ReelRockTrackOption['id']>('rock-power-120');
  const [customAudioDataUrl, setCustomAudioDataUrl] = useState<string | null>(null);
  const [customAudioName, setCustomAudioName] = useState<string | null>(null);
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [confirmRepublish, setConfirmRepublish] = useState(false);
  const [generatedReel, setGeneratedReel] = useState<{
    videoDataUrl?: string;
    publicUrl?: string;
    filename: string;
    durationSec: number;
    voiceUsed: 'gemini_tts' | 'custom_upload' | 'none';
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
    permalink?: string;
  } | null>(null);

  useEffect(() => {
    setScript(buildReelScript(event));
    setGeneratedReel(null);
    setFeedback(null);
    setConfirmRepublish(false);
    setCustomAudioDataUrl(null);
    setCustomAudioName(null);
    stopTrackPreview();
  }, [event]);

  useEffect(() => {
    return () => {
      stopTrackPreview();
    };
  }, []);

  const stopTrackPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPreviewingTrackId(null);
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

  const handleGenerateReel = async () => {
    if (!isAdminUser || isGenerating) return;
    stopTrackPreview();
    setIsGenerating(true);
    setFeedback(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setFeedback({
          tone: 'error',
          text: 'Iniciá sesión como administrador para generar el Reel.',
        });
        return;
      }

      const sourceFlyer =
        flyerDataUrl || (await renderInstagramFlyerDataUrl(event, 'image/jpeg')).dataUrl;

      const resp = await fetch('/api/instagram/reel/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          eventId: event.id,
          flyerDataUrl: sourceFlyer,
          script,
          trackId,
          includeVoiceover: includeVoiceover && !customAudioDataUrl,
          ...(customAudioDataUrl ? { customAudioDataUrl } : {}),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        filename?: string;
        durationSec?: number;
        voiceUsed?: 'gemini_tts' | 'custom_upload' | 'none';
        publicUrl?: string;
        videoDataUrl?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.filename) {
        setFeedback({
          tone: 'error',
          text: data.error || 'No se pudo generar el Reel. Probá nuevamente.',
        });
        return;
      }
      setGeneratedReel({
        filename: data.filename,
        durationSec: data.durationSec || 15,
        voiceUsed: data.voiceUsed || 'none',
        publicUrl: data.publicUrl,
        videoDataUrl: data.videoDataUrl,
      });
      setFeedback({
        tone: 'success',
        text:
          data.voiceUsed === 'gemini_tts'
            ? `¡Reel listo (${Math.round(data.durationSec || 15)}s) con voz argentina rockera y pista de fondo!`
            : data.voiceUsed === 'custom_upload'
            ? `¡Reel listo (${Math.round(data.durationSec || 15)}s) con tu audio de voz y pista rock!`
            : `¡Reel listo (${Math.round(data.durationSec || 15)}s) con flyer animado y pista rock!`,
      });
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Error de conexión al generar el Reel.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadReel = () => {
    if (!generatedReel) return;
    const slug = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 44);
    const fname = `degira-reel-${slug || 'evento'}-9x16.mp4`;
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

  const handleSendReelToInstagram = async (allowRepublish: boolean) => {
    if (!isAdminUser || !status?.configured || !generatedReel || isSending) return;
    setIsSending(true);
    setConfirmRepublish(false);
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

      let hostedVideoUrl = generatedReel.publicUrl || null;
      if (!hostedVideoUrl && generatedReel.videoDataUrl) {
        hostedVideoUrl = await uploadInstagramReelDataUrl(event.id, generatedReel.videoDataUrl);
      }
      if (!hostedVideoUrl) {
        setFeedback({
          tone: 'error',
          text: 'Para enviar Reels automático a Make hace falta un link público HTTPS del MP4 (subí la app a degira.onrender.com o habilitá Firebase Storage). Mientras tanto, ya podés descargarlo y subirlo directo.',
        });
        return;
      }

      let hostedCoverUrl: string | undefined;
      if (flyerDataUrl) {
        const uploadedFlyer = await uploadInstagramFlyerDataUrl(event.id, flyerDataUrl, idToken);
        if (uploadedFlyer.url) hostedCoverUrl = uploadedFlyer.url;
      }

      const payload = buildInstagramEventPayload(event, caption, 'manual', hostedCoverUrl, {
        mediaType: 'reel',
        videoUrl: hostedVideoUrl,
        allowRepublish,
      });

      const resp = await fetch('/api/instagram/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        mediaId?: string;
        permalink?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({
          tone: 'error',
          text: data.error || 'No se pudo enviar el Reel al webhook.',
        });
        return;
      }
      markInstagramEventPublished(event.id);
      onPublished({ mediaId: data.mediaId, permalink: data.permalink });
      setFeedback({
        tone: 'success',
        text: `¡Reel enviado a @${activeHandle} (mediaType: "reel")! En Make, asegurate de tener la rama "Create a Reel" apuntando a videoUrl.`,
        permalink: data.permalink,
      });
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Error de conexión al enviar el Reel.',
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
    <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
      {/* Preview 9:16 */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            <span>Reel vertical 9:16</span>
          </span>
          <span className="text-[10px] font-mono text-slate-500">1080 × 1920 MP4</span>
        </div>

        <div className="aspect-[9/16] max-h-[430px] mx-auto w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
          {isGenerating ? (
            <div className="flex flex-col items-center gap-2 text-slate-300 text-xs px-4 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
              <span className="font-bold">Armando el Reel…</span>
              <span className="text-[11px] text-slate-400">
                Mezclando flyer animado, voz argentina y pista rock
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
          ) : flyerDataUrl ? (
            <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
              <img
                src={flyerDataUrl}
                alt="Fondo del Reel"
                className="absolute inset-0 w-full h-full object-cover blur-md opacity-45 scale-110"
              />
              <img
                src={flyerDataUrl}
                alt={`Vista previa ${event.title}`}
                className="relative z-10 w-[86%] rounded-xl shadow-2xl border border-white/15"
              />
              <div className="absolute bottom-3 inset-x-3 z-20 text-center">
                <span className="inline-block px-2.5 py-1 rounded-full bg-black/75 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                  Vista previa · Generá para animar con audio
                </span>
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-500 px-4 text-center">
              Esperando el flyer del evento…
            </span>
          )}
        </div>

        {generatedReel && (
          <button
            type="button"
            onClick={handleDownloadReel}
            data-testid="instagram-download-reel-btn"
            className="w-full min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Descargar Reel MP4 ({Math.round(generatedReel.durationSec)}s)</span>
          </button>
        )}
      </div>

      {/* Controls: voice + rock tracks + send */}
      <div className="space-y-4 flex flex-col">
        {!isAdminUser && (
          <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/35 text-[11px] text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <span>
              La generación de Reels con voz y música está habilitada para administradores de DeGira.
            </span>
          </div>
        )}

        {/* Rock backing tracks */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <Music className="w-3.5 h-3.5 text-amber-400" />
            <span>Pista rock libre de derechos</span>
          </div>
          <div className="space-y-1.5">
            {REEL_ROCK_TRACKS.map((track) => {
              const selected = trackId === track.id;
              const isPreviewing = previewingTrackId === track.id;
              return (
                <div
                  key={track.id}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-amber-500/15 border-amber-400/50'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setTrackId(track.id)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="text-xs font-bold text-slate-100">{track.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{track.description}</div>
                  </button>
                  {track.previewUrl && (
                    <button
                      type="button"
                      onClick={() => toggleTrackPreview(track)}
                      aria-label={isPreviewing ? 'Detener vista previa' : `Escuchar ${track.label}`}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 inline-flex items-center justify-center shrink-0"
                    >
                      {isPreviewing ? (
                        <Square className="w-3.5 h-3.5 fill-amber-300" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-amber-300 ml-0.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Voiceover controls */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer">
              <Mic className="w-3.5 h-3.5 text-pink-400" />
              <span>Locución argentina rockera</span>
            </label>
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

          {includeVoiceover && !customAudioDataUrl && (
            <div className="space-y-1">
              <textarea
                value={script}
                onChange={(e) => setScript(e.target.value.slice(0, 580))}
                rows={4}
                disabled={!isAdminUser}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-pink-400/60 focus:outline-none p-2.5 text-xs text-slate-100 leading-relaxed resize-none"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Acento rioplatense · radio rock</span>
                <span className="font-mono">{script.length} / 580</span>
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
          {isAdminUser && (
            <button
              type="button"
              onClick={() => void handleGenerateReel()}
              disabled={isGenerating || (!includeVoiceover && !customAudioDataUrl && trackId === 'none')}
              data-testid="instagram-generate-reel-btn"
              className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Film className="w-4 h-4" />
              )}
              <span>
                {isGenerating
                  ? 'Generando Reel…'
                  : generatedReel
                  ? 'Volver a generar Reel'
                  : 'Generar Reel 9:16'}
              </span>
            </button>
          )}

          {isAdminUser && generatedReel && status?.configured && (
            !isAlreadyPublished ? (
              <button
                type="button"
                onClick={() => void handleSendReelToInstagram(false)}
                disabled={isSending}
                data-testid="instagram-send-reel-btn"
                className="w-full min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Enviar Reel a @{activeHandle} (Make)</span>
              </button>
            ) : confirmRepublish ? (
              <div className="p-2.5 rounded-xl bg-amber-950/45 border border-amber-500/45 space-y-2 text-[11px] text-amber-100">
                <p>
                  Este evento ya figuraba como publicado. Si ya borraste el post viejo en Instagram (o querés subir este Reel aparte), confirmá el envío.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSendReelToInstagram(true)}
                    disabled={isSending}
                    className="flex-1 min-h-[34px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px]"
                  >
                    Sí, enviar Reel
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRepublish(false)}
                    className="px-3 min-h-[34px] rounded-lg bg-slate-800 text-slate-200 text-[11px] font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRepublish(true)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-500/45 text-amber-200 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Enviar como Reel en @{activeHandle}</span>
              </button>
            )
          )}

          {generatedReel && (
            <p className="text-[10px] text-slate-400 leading-snug">
              En Make.com agregá un filtro por <strong className="text-slate-200">mediaType = reel</strong> conectado al módulo <em>Instagram → Create a Reel</em> usando <strong className="text-slate-200">videoUrl</strong>.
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
  );
};
