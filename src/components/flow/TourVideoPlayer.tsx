import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { TOUR_TOTAL_DURATION_SEC, type TourStep } from '../../content/tour.ts';
import {
  clampTourStepIndex,
  findTourStepForTime,
  formatSecondsMMSS,
  selectSpanishVoice,
} from '../../utils/tourNarration.ts';

interface TourVideoPlayerProps {
  videoSrc: string;
  steps: TourStep[];
  activeStepIndex: number;
  onSelectStepIndex: (index: number) => void;
}

export const TourVideoPlayer: React.FC<TourVideoPlayerProps> = ({
  videoSrc,
  steps,
  activeStepIndex,
  onSelectStepIndex,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(TOUR_TOTAL_DURATION_SEC);
  const lastSpokenStepRef = useRef<number | null>(null);
  const hasUserInteractedRef = useRef(false);

  const safeIndex = clampTourStepIndex(activeStepIndex, steps.length);
  const currentStep = steps[safeIndex];

  const stopSpeech = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis cancellation errors in restricted browsers
    }
    setIsSpeaking(false);
  }, []);

  const speakNarration = useCallback(
    (text: string) => {
      if (!voiceEnabled || !text) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (typeof SpeechSynthesisUtterance === 'undefined') return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'es-AR';
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices?.() ?? [];
        const preferred = selectSpanishVoice(voices);
        if (preferred) {
          utterance.voice = preferred;
          utterance.lang = preferred.lang;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [voiceEnabled]
  );

  // Stop voice cleanly on unmount or video source change
  useEffect(() => {
    lastSpokenStepRef.current = null;
    return () => {
      stopSpeech();
    };
  }, [videoSrc, stopSpeech]);

  // Keep video timestamp aligned when user clicks "Anterior" / "Siguiente paso" outside player
  useEffect(() => {
    const video = videoRef.current;
    const step = steps[safeIndex];
    if (!step) return;

    if (video && Math.abs(video.currentTime - step.startSec) > 1.2) {
      try {
        video.currentTime = step.startSec;
        setCurrentTime(step.startSec);
      } catch {
        // Ignore seek before metadata ready
      }
    }

    if (
      (isPlaying || hasUserInteractedRef.current) &&
      voiceEnabled &&
      lastSpokenStepRef.current !== safeIndex
    ) {
      lastSpokenStepRef.current = safeIndex;
      speakNarration(step.narration);
    }
  }, [safeIndex, steps, isPlaying, voiceEnabled, speakNarration]);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    hasUserInteractedRef.current = true;
    if (!video) return;

    if (isPlaying || !video.paused) {
      video.pause();
      setIsPlaying(false);
      stopSpeech();
      return;
    }

    if (video.ended || video.currentTime >= duration - 0.3) {
      video.currentTime = 0;
      onSelectStepIndex(0);
    }

    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
    setIsPlaying(true);

    const active = steps[findTourStepForTime(steps, video.currentTime)];
    if (active && voiceEnabled) {
      lastSpokenStepRef.current = findTourStepForTime(steps, video.currentTime);
      speakNarration(active.narration);
    }
  };

  const handleSelectChapter = (idx: number) => {
    hasUserInteractedRef.current = true;
    const bounded = clampTourStepIndex(idx, steps.length);
    const step = steps[bounded];
    if (!step) return;

    const video = videoRef.current;
    if (video) {
      try {
        video.currentTime = step.startSec;
      } catch {
        // Ignore seek failure in headless test DOM
      }
    }
    setCurrentTime(step.startSec);
    onSelectStepIndex(bounded);

    if (voiceEnabled) {
      lastSpokenStepRef.current = bounded;
      speakNarration(step.narration);
    }
  };

  const handleToggleVoice = () => {
    hasUserInteractedRef.current = true;
    if (voiceEnabled) {
      setVoiceEnabled(false);
      stopSpeech();
    } else {
      setVoiceEnabled(true);
      if (currentStep) {
        lastSpokenStepRef.current = safeIndex;
        // Direct call because voiceEnabled state flips next render
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
          try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(currentStep.narration);
            utterance.lang = 'es-AR';
            const voices = window.speechSynthesis.getVoices?.() ?? [];
            const preferred = selectSpanishVoice(voices);
            if (preferred) {
              utterance.voice = preferred;
              utterance.lang = preferred.lang;
            }
            utterance.onstart = () => setIsSpeaking(true);
            utterance.onend = () => setIsSpeaking(false);
            utterance.onerror = () => setIsSpeaking(false);
            window.speechSynthesis.speak(utterance);
          } catch {
            setIsSpeaking(false);
          }
        }
      }
    }
  };

  const handleReplayStepVoice = () => {
    hasUserInteractedRef.current = true;
    if (!currentStep) return;
    if (!voiceEnabled) {
      setVoiceEnabled(true);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(currentStep.narration);
        utterance.lang = 'es-AR';
        const voices = window.speechSynthesis.getVoices?.() ?? [];
        const preferred = selectSpanishVoice(voices);
        if (preferred) {
          utterance.voice = preferred;
          utterance.lang = preferred.lang;
        }
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    }
  };

  const handleSeekBar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    const video = videoRef.current;
    if (video && Number.isFinite(nextSec)) {
      try {
        video.currentTime = nextSec;
      } catch {
        // Ignore seek errors before metadata is loaded
      }
    }
    setCurrentTime(nextSec);
    const nextIdx = findTourStepForTime(steps, nextSec);
    if (nextIdx !== safeIndex) {
      onSelectStepIndex(nextIdx);
    }
  };

  return (
    <div className="space-y-3">
      {/* 16:9 Screen-by-Screen Walkthrough Video (unobstructed screen view) */}
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
        <div
          className="relative w-full aspect-video cursor-pointer group"
          onClick={handleTogglePlay}
          role="button"
          tabIndex={0}
          aria-label={isPlaying ? 'Pausar video del tour' : 'Reproducir video del tour'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
        >
          <video
            ref={videoRef}
            data-testid="tour-video-player"
            src={videoSrc}
            playsInline
            preload="metadata"
            className="w-full h-full object-contain bg-slate-950"
            onLoadedMetadata={(e) => {
              const vidDur = e.currentTarget.duration;
              if (Number.isFinite(vidDur) && vidDur > 0) {
                setDuration(vidDur);
              }
            }}
            onPlay={() => {
              hasUserInteractedRef.current = true;
              setIsPlaying(true);
              const idx = findTourStepForTime(steps, videoRef.current?.currentTime ?? 0);
              if (voiceEnabled && steps[idx] && lastSpokenStepRef.current !== idx) {
                lastSpokenStepRef.current = idx;
                speakNarration(steps[idx].narration);
              }
            }}
            onPause={() => {
              setIsPlaying(false);
            }}
            onEnded={() => {
              setIsPlaying(false);
              stopSpeech();
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              const nextIdx = findTourStepForTime(steps, t);
              if (nextIdx !== safeIndex) {
                onSelectStepIndex(nextIdx);
              }
            }}
          />
          {!isPlaying && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/20 group-hover:bg-slate-950/10 transition-colors">
              <div className="w-12 h-12 rounded-full bg-amber-500/95 text-slate-950 flex items-center justify-center shadow-lg">
                <Play className="w-5 h-5 stroke-[2.5] ml-0.5" />
              </div>
            </div>
          )}
        </div>

        {/* Unobstructed timeline scrubber below the video frame */}
        <div className="px-3 py-2 bg-slate-900/90 border-t border-slate-800 flex items-center gap-2.5">
          <input
            type="range"
            min={0}
            max={duration || TOUR_TOTAL_DURATION_SEC}
            step={0.5}
            value={Math.min(currentTime, duration || TOUR_TOTAL_DURATION_SEC)}
            onChange={handleSeekBar}
            aria-label="Posición del video explicativo"
            className="flex-1 h-1.5 accent-amber-400 cursor-pointer"
          />
          <span className="text-[11px] font-semibold text-slate-300 tabular-nums shrink-0">
            {formatSecondsMMSS(currentTime)} / {formatSecondsMMSS(duration)}
          </span>
        </div>
      </div>

      {/* Unified Playback & Spanish Voiceover Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="tour-play-toggle"
          onClick={handleTogglePlay}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4 stroke-[2.5]" /> : <Play className="w-4 h-4 stroke-[2.5]" />}
          <span>{isPlaying ? 'Pausar video' : 'Reproducir con voz'}</span>
        </button>

        <button
          type="button"
          data-testid="tour-voice-toggle"
          onClick={handleToggleVoice}
          aria-pressed={voiceEnabled}
          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
            voiceEnabled
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
              : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
          }`}
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{voiceEnabled ? (isSpeaking ? 'Voz: Hablando' : 'Voz: Activa') : 'Voz: Silenciada'}</span>
        </button>

        <button
          type="button"
          data-testid="tour-replay-voice"
          onClick={handleReplayStepVoice}
          className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          title="Volver a escuchar la explicación de esta pantalla"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Escuchar paso</span>
        </button>
      </div>

      {/* Clickable Screen-by-Screen Chapters (1 to 4) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="tablist" aria-label="Pantallas del recorrido">
        {steps.map((s, idx) => {
          const active = idx === safeIndex;
          return (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`tour-chapter-${idx}`}
              onClick={() => handleSelectChapter(idx)}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-colors ${
                active
                  ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider opacity-80">
                <span>Pantalla {idx + 1}</span>
                <span className="tabular-nums">{formatSecondsMMSS(s.startSec)}</span>
              </div>
              <div className="text-xs font-bold leading-snug line-clamp-1 mt-0.5">
                {s.title}
              </div>
            </button>
          );
        })}
      </div>

      {/* Synchronized Caption & Explained Options */}
      {currentStep && (
        <div
          data-testid="tour-step-explainer"
          className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                {currentStep.screenLabel}
              </p>
              <h3 className="text-sm sm:text-base font-black text-slate-100 mt-0.5">
                {currentStep.emoji} {currentStep.title}
              </h3>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {currentStep.body}
          </p>

          <p className="text-xs text-emerald-300/95 leading-relaxed pt-1 border-t border-slate-800/80">
            <span className="font-bold text-emerald-300">Voz en castellano: </span>
            “{currentStep.narration}”
          </p>

          <ul className="space-y-1 pt-1">
            {currentStep.options.map((opt) => (
              <li key={opt} className="text-xs text-slate-300 flex items-start gap-2">
                <span className="text-amber-400 font-bold shrink-0">•</span>
                <span>{opt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
