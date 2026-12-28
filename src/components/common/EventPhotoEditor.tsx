import React, { useRef, useState } from 'react';
import { Camera, Link2, RotateCcw, Upload } from 'lucide-react';
import {
  compressEventPhotoFile,
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../../utils/eventPhoto.ts';

interface EventPhotoEditorProps {
  photoUrl: string;
  onChange: (nextPhotoUrl: string) => void;
  defaultPhotoUrl?: string;
  label?: string;
  helperText?: string;
  testIdPrefix?: string;
  accent?: 'amber' | 'cyan' | 'emerald';
  allowUrl?: boolean;
  allowUpload?: boolean;
  errorMessage?: string | null;
}

export const EventPhotoEditor: React.FC<EventPhotoEditorProps> = ({
  photoUrl,
  onChange,
  defaultPhotoUrl = DEFAULT_EVENT_PHOTO,
  label = 'Foto del evento',
  helperText = 'Podés subir una imagen desde tu dispositivo o pegar el enlace de una foto.',
  testIdPrefix = 'event-photo',
  accent = 'amber',
  allowUrl = true,
  allowUpload = true,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlField, setShowUrlField] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const previewSrc = resolveEventPhotoUrl(photoUrl, defaultPhotoUrl);
  const effectiveError = errorMessage || localError;
  const accentBtnClass =
    accent === 'cyan'
      ? 'bg-cyan-500 hover:bg-cyan-400 border-cyan-500 text-slate-950'
      : accent === 'emerald'
      ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-500 text-slate-950'
      : 'bg-amber-500 hover:bg-amber-400 border-amber-500 text-slate-950';
  const accentIconClass =
    accent === 'cyan'
      ? 'text-cyan-400'
      : accent === 'emerald'
      ? 'text-emerald-400'
      : 'text-amber-400';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    setIsProcessing(true);
    try {
      const compressed = await compressEventPhotoFile(file);
      onChange(compressed);
    } catch (err: any) {
      setLocalError(err?.message || 'No se pudo cargar la foto seleccionada.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApplyUrl = () => {
    const check = validateEventPhotoInput(urlDraft);
    if (!check.valid || !check.sanitized) {
      setLocalError(check.error || 'Ingresá una URL de imagen válida (https://...).');
      return;
    }
    setLocalError(null);
    onChange(check.sanitized);
    setUrlDraft('');
    setShowUrlField(false);
  };

  const showRestore =
    Boolean(defaultPhotoUrl) && photoUrl.trim() !== '' && photoUrl.trim() !== defaultPhotoUrl.trim();

  return (
    <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
          <Camera className={`w-3.5 h-3.5 shrink-0 ${accentIconClass}`} />
          <span>{label}</span>
        </span>
        {showRestore && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-reset-btn`}
            onClick={() => {
              setLocalError(null);
              onChange(defaultPhotoUrl);
            }}
            className="text-[11px] font-semibold text-slate-400 hover:text-white inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Usar foto por defecto</span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <img
          src={previewSrc}
          alt={label}
          referrerPolicy="no-referrer"
          data-testid={`${testIdPrefix}-preview`}
          onError={(e) => {
            const target = e.currentTarget;
            if (target.dataset.fallbackApplied) return;
            target.dataset.fallbackApplied = '1';
            target.src = defaultPhotoUrl;
          }}
          className="w-28 h-[64px] rounded-xl object-cover border border-slate-700 bg-slate-950 shrink-0"
        />

        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {allowUpload && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  data-testid={`${testIdPrefix}-file-input`}
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isProcessing}
                  data-testid={`${testIdPrefix}-upload-btn`}
                  onClick={() => fileInputRef.current?.click()}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${accentBtnClass}`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>{isProcessing ? 'Procesando...' : showRestore ? 'Cambiar foto' : 'Subir foto'}</span>
                </button>
              </>
            )}

            {allowUrl && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-toggle-url-btn`}
                onClick={() => {
                  setShowUrlField((prev) => !prev);
                  setLocalError(null);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>{showUrlField ? 'Ocultar enlace' : 'Pegar URL de foto'}</span>
              </button>
            )}
          </div>

          {helperText && <p className="text-[11px] text-slate-400 leading-snug">{helperText}</p>}
        </div>
      </div>

      {showUrlField && (
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="url"
            data-testid={`${testIdPrefix}-url-input`}
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="https://... (enlace directo a la imagen)"
            className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
          />
          <button
            type="button"
            data-testid={`${testIdPrefix}-apply-url-btn`}
            onClick={handleApplyUrl}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shrink-0"
          >
            Aplicar enlace
          </button>
        </div>
      )}

      {effectiveError && (
        <p
          data-testid={`${testIdPrefix}-error`}
          className="text-[11px] text-rose-400 font-semibold"
        >
          {effectiveError}
        </p>
      )}
    </div>
  );
};
