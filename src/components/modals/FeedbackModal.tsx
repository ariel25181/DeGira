import React, { useEffect, useState } from 'react';
import {
  Wrench,
  Bug,
  Lightbulb,
  MessageSquare,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  X,
  Send,
  Monitor,
  Camera,
  ImagePlus,
  RotateCcw,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { UserRole } from '../../types/index.ts';
import { readImageFilesAsDataUrls } from '../../utils/captureScreenshot.ts';
import { useApp } from '../../context/AppContext.tsx';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  currentTab: string;
  initialScreenshot?: string;
  onRetakeScreenshot?: () => string | undefined;
}

type FeedbackType = 'bug' | 'feature' | 'general';

interface StoredFeedback {
  id: string;
  type: FeedbackType;
  title: string;
  description: string;
  email?: string;
  role: UserRole;
  tab: string;
  timestamp: string;
  userAgent: string;
  screenshot?: string;
  attachments?: string[];
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  currentRole,
  currentTab,
  initialScreenshot,
  onRetakeScreenshot,
}) => {
  const [type, setType] = useState<FeedbackType>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const { eventProposals, clearAllEvents } = useApp();
  const [confirmClearEvents, setConfirmClearEvents] = useState(false);
  const [isClearingEvents, setIsClearingEvents] = useState(false);
  const [clearEventsResult, setClearEventsResult] = useState<string | null>(null);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [screenshot, setScreenshot] = useState<string | undefined>(initialScreenshot);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setScreenshot(initialScreenshot);
      setUploadError(null);
    }
  }, [isOpen, initialScreenshot]);

  if (!isOpen) return null;

  const technicalInfo = {
    appVersion: '1.0.0 (PWA)',
    activeRole: currentRole,
    activeTab: currentTab,
    currentUrl: typeof window !== 'undefined' ? window.location.href : '',
    screen: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    timestamp: new Date().toISOString(),
  };

  const generateMarkdownReport = () => {
    const typeLabel =
      type === 'bug' ? '🐛 Bug / Error' : type === 'feature' ? '💡 Sugerencia / Mejora' : '💬 Feedback General';

    const mediaSummary = [
      screenshot ? '- **Captura automática:** Adjuntada al reporte local' : null,
      attachments.length > 0 ? `- **Fotos adjuntas:** ${attachments.length} imagen(es)` : null,
    ]
      .filter(Boolean)
      .join('\n');

    return `### [${typeLabel}] ${title || 'Sin título'}

**Descripción:**
${description || 'Sin descripción provista.'}

${contactEmail ? `**Contacto:** ${contactEmail}\n` : ''}${mediaSummary ? `\n${mediaSummary}\n` : ''}
---
**Información Técnica:**
- **Rol Activo:** ${technicalInfo.activeRole}
- **Pestaña Actual:** ${technicalInfo.activeTab}
- **Versión:** ${technicalInfo.appVersion}
- **Resolución:** ${technicalInfo.screen}
- **URL:** ${technicalInfo.currentUrl}
- **Fecha:** ${technicalInfo.timestamp}
- **Navegador:** ${technicalInfo.userAgent}
`;
  };

  const typePrefix = type === 'bug' ? '[Bug] ' : type === 'feature' ? '[Mejora] ' : '[Feedback] ';
  const issueTitle = encodeURIComponent(`${typePrefix}${title || 'Nuevo reporte desde DeGira'}`);
  const issueBody = encodeURIComponent(generateMarkdownReport());
  const githubIssueUrl = `https://github.com/ariel25181/DeGira/issues/new?title=${issueTitle}&body=${issueBody}`;

  const handleCopyMarkdown = async () => {
    const md = generateMarkdownReport();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(md);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRetakeScreenshot = () => {
    if (!onRetakeScreenshot) return;
    const next = onRetakeScreenshot();
    if (next) {
      setScreenshot(next);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, 5 - attachments.length);
    if (remainingSlots === 0) {
      setUploadError('Podés adjuntar hasta 5 fotos adicionales.');
      e.target.value = '';
      return;
    }

    setUploadError(null);
    const urls = await readImageFilesAsDataUrls(files, remainingSlots);
    if (urls.length === 0) {
      setUploadError('No se pudieron leer las imágenes seleccionadas.');
    } else {
      setAttachments((prev) => [...prev, ...urls].slice(0, 5));
    }
    e.target.value = '';
  };

  const handleRemoveAttachment = (indexToRemove: number) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    // Save report to localStorage for offline resilience
    try {
      const existing: StoredFeedback[] = JSON.parse(
        localStorage.getItem('suenaba:feedback_reports:v1') || '[]'
      );
      const newReport: StoredFeedback = {
        id: `fb-${Date.now()}`,
        type,
        title: title.trim(),
        description: description.trim(),
        email: contactEmail.trim() || undefined,
        role: currentRole,
        tab: currentTab,
        timestamp: new Date().toISOString(),
        userAgent: technicalInfo.userAgent,
        screenshot,
        attachments: attachments.length > 0 ? attachments : undefined,
      };
      existing.unshift(newReport);
      localStorage.setItem('suenaba:feedback_reports:v1', JSON.stringify(existing.slice(0, 50)));
    } catch {
      // ignore
    }

    setSubmitted(true);
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setTitle('');
    setDescription('');
    setContactEmail('');
    setAttachments([]);
    setScreenshot(undefined);
    setUploadError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
    >
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 id="feedback-title" className="text-base font-extrabold text-white flex items-center gap-1.5">
                Bugs, Mejoras & Feedback
              </h2>
              <p className="text-xs text-slate-400">
                Tu reporte ayuda a construir la mejor app musical de Buenos Aires
              </p>
            </div>
          </div>
          <button
            onClick={handleResetAndClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
            aria-label="Cerrar modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 bg-slate-900">
          {submitted ? (
            <div className="py-6 text-center space-y-4 animate-in zoom-in-95 duration-200">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-sm">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-white">
                  ¡Gracias por tu aporte!
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-sm mx-auto leading-relaxed">
                  Tu reporte{(screenshot || attachments.length > 0) ? ' con capturas adjuntas' : ''} fue guardado con éxito. También podés publicarlo directamente como Issue en nuestro repositorio de GitHub.
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
                <a
                  href={githubIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Crear Issue en GitHub</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? '¡Copiado en Markdown!' : 'Copiar Reporte'}</span>
                </button>
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="text-xs text-amber-400 hover:underline font-semibold"
                >
                  Volver a la aplicación
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Category picker pills */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  ¿Qué querés reportar o compartir?
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setType('bug')}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      type === 'bug'
                        ? 'bg-rose-950/40 border-rose-500/40 text-rose-300 shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Bug className="w-4 h-4 mb-1" />
                    <div className="text-xs font-bold">Bug / Error</div>
                    <div className="text-[10px] text-slate-400">Algo no funciona</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setType('feature')}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      type === 'feature'
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Lightbulb className="w-4 h-4 mb-1" />
                    <div className="text-xs font-bold">Idea o Mejora</div>
                    <div className="text-[10px] text-slate-400">Nueva función</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setType('general')}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      type === 'general'
                        ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-300 shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 mb-1" />
                    <div className="text-xs font-bold">Feedback</div>
                    <div className="text-[10px] text-slate-400">Opinión general</div>
                  </button>
                </div>
              </div>

              {/* Title Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Título o resumen breve <span className="text-amber-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    type === 'bug'
                      ? 'Ej: Error al filtrar shows por Palermo'
                      : type === 'feature'
                      ? 'Ej: Poder agregar videos de YouTube al perfil de la banda'
                      : 'Ej: Experiencia de reserva muy fluida'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none transition-colors"
                />
              </div>

              {/* Description Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Descripción detallada <span className="text-amber-400">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder={
                    type === 'bug'
                      ? 'Describí qué estabas haciendo, qué botón presionaste y qué error apareció...'
                      : type === 'feature'
                      ? 'Contanos cómo te imaginas esta nueva función y por qué sería útil para músicos o anfitriones...'
                      : 'Dejanos tus comentarios sobre DeGira...'
                  }
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none transition-colors resize-none"
                />
              </div>

              {/* Auto-Screenshot & Photo Attachments */}
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                    <Camera className="w-4 h-4 text-amber-400" />
                    <span>Captura de pantalla y fotos adjuntas</span>
                  </div>
                  {onRetakeScreenshot && (
                    <button
                      type="button"
                      onClick={handleRetakeScreenshot}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{screenshot ? 'Recapturar' : 'Tomar captura'}</span>
                    </button>
                  )}
                </div>

                {screenshot && (
                  <div className="space-y-1.5" data-testid="feedback-screenshot-preview">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="text-emerald-400 font-semibold">Captura automática de pantalla</span>
                      <button
                        type="button"
                        onClick={() => setScreenshot(undefined)}
                        className="text-rose-400 hover:text-rose-300 font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Quitar</span>
                      </button>
                    </div>
                    <img
                      src={screenshot}
                      alt="Captura automática de pantalla"
                      className="w-full max-h-36 object-cover rounded-xl border border-slate-700 bg-slate-950"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Subir otras fotos ({attachments.length}/5)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      data-testid="feedback-photo-input"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>

                  {uploadError && (
                    <p className="text-[11px] text-rose-400 font-semibold">{uploadError}</p>
                  )}

                  {attachments.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {attachments.map((imgSrc, idx) => (
                        <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                          <img
                            src={imgSrc}
                            alt={`Foto adjunta ${idx + 1}`}
                            className="w-full h-20 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(idx)}
                            aria-label={`Quitar foto ${idx + 1}`}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/90 text-rose-400 hover:text-rose-300 flex items-center justify-center border border-slate-700 shadow-sm"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Contact Email (optional) */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tu correo electrónico (opcional, para avisarte cuando esté resuelto)
                </label>
                <input
                  type="email"
                  placeholder="tunombre@ejemplo.com"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none transition-colors"
                />
              </div>

              {/* Technical context toggle */}
              <div className="pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                  className="w-full flex items-center justify-between py-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  <div className="flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                    <span>Información técnica del entorno ({technicalInfo.activeRole} / {technicalInfo.activeTab})</span>
                  </div>
                  <span>{showTechnicalDetails ? '▲' : '▼'}</span>
                </button>

                {showTechnicalDetails && (
                  <div className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 space-y-1">
                    <div><strong className="text-slate-100">Rol Activo:</strong> {technicalInfo.activeRole}</div>
                    <div><strong className="text-slate-100">Sección Activa:</strong> {technicalInfo.activeTab}</div>
                    <div><strong className="text-slate-100">Resolución:</strong> {technicalInfo.screen}</div>
                    <div><strong className="text-slate-100">URL:</strong> {technicalInfo.currentUrl}</div>
                    <div className="truncate"><strong className="text-slate-100">Navegador:</strong> {technicalInfo.userAgent}</div>
                  </div>
                )}
              </div>

              {/* Submit & GitHub actions */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <button
                  type="submit"
                  disabled={!title.trim() || !description.trim()}
                  className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm tracking-wide shadow-sm disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>Enviar Reporte</span>
                </button>

                <a
                  href={githubIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition-colors flex items-center justify-center gap-2"
                  title="Abrir directamente un nuevo issue en GitHub"
                >
                  <ExternalLink className="w-4 h-4 text-slate-300" />
                  <span>Abrir en GitHub Issues</span>
                </a>
              </div>
            </form>
          )}

          {/* Discreet test events cleanup tool */}
          <div className="mt-4 pt-3.5 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>Limpiar eventos de prueba ({eventProposals.length})</span>
                </p>
                <p className="text-[10px] text-slate-400 leading-snug mt-0.5">
                  Borra todos los eventos, postulaciones y reservas creadas. Conserva todos tus locales y Mi Alta & Cobro.
                </p>
              </div>
              {!confirmClearEvents && (
                <button
                  type="button"
                  data-testid="open-clear-events-confirm"
                  disabled={eventProposals.length === 0 || isClearingEvents}
                  onClick={() => {
                    setConfirmClearEvents(true);
                    setClearEventsResult(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-rose-300 text-[11px] font-bold disabled:opacity-40 shrink-0 transition-colors"
                >
                  Borrar eventos
                </button>
              )}
            </div>

            {confirmClearEvents && (
              <div
                data-testid="clear-events-confirm-panel"
                className="p-3 rounded-xl bg-rose-950/35 border border-rose-500/35 space-y-2"
              >
                <p className="text-[11px] text-rose-200 font-semibold flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    ¿Confirmás borrar los {eventProposals.length} eventos de prueba de todas las cuentas de anfitrión? Tus locales y datos de cobro NO se borran.
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-clear-events-btn"
                    disabled={isClearingEvents}
                    onClick={async () => {
                      setIsClearingEvents(true);
                      const res = await clearAllEvents();
                      setIsClearingEvents(false);
                      setConfirmClearEvents(false);
                      setClearEventsResult(
                        res.ok
                          ? `Listo: se borraron ${res.count} evento${res.count === 1 ? '' : 's'}. Tus locales y Mi Alta & Cobro quedaron intactos.`
                          : 'Se limpiaron localmente, pero hubo un error al borrar algunos documentos en la nube.'
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] disabled:opacity-50"
                  >
                    {isClearingEvents ? 'Borrando...' : 'Sí, borrar todos los eventos'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearEvents(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {clearEventsResult && (
              <p
                data-testid="clear-events-result"
                className="text-[11px] text-emerald-300 font-semibold bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-2.5 py-1.5"
              >
                {clearEventsResult}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
