import React, { useState, useEffect } from 'react';
import { Star, CheckCircle, MessageSquare, ShieldCheck, X, Lock, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { Review } from '../../types/index.ts';
import { formatDateBA } from '../../utils/bookingLogic.ts';
import { getEventEndTimestampMs, getReviewAvailability, PendingReviewItem } from '../../utils/reviewEligibility.ts';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: 'musician' | 'venue';
  targetId: string;
  targetName: string;
  showDate: string;
  showVenueName: string;
  showIdToComplete?: string;
  showStartTime?: string;
  showEndTime?: string;
  remainingPendingCount?: number;
  nextPendingItem?: PendingReviewItem | null;
  onContinueNext?: (item: PendingReviewItem) => void;
  onOpenAllPending?: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetName,
  showDate,
  showVenueName,
  showIdToComplete,
  showStartTime,
  showEndTime,
  remainingPendingCount = 0,
  nextPendingItem = null,
  onContinueNext,
  onOpenAllPending,
}) => {
  const { currentMusician, currentVenue, submitReview } = useApp();

  const [overallRating, setOverallRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<boolean>(false);

  // Criteria for Venue (reviewed by Musician)
  const [soundQuality, setSoundQuality] = useState<number>(5);
  const [paymentReliability, setPaymentReliability] = useState<number>(5);
  const [hospitality, setHospitality] = useState<number>(5);
  const [respect, setRespect] = useState<number>(5);

  // Criteria for Musician (reviewed by Venue)
  const [punctuality, setPunctuality] = useState<number>(5);
  const [liveSound, setLiveSound] = useState<number>(5);
  const [crowdDrawing, setCrowdDrawing] = useState<number>(5);
  const [professionalism, setProfessionalism] = useState<number>(5);

  useEffect(() => {
    setSubmitted(false);
    setOverallRating(5);
    setComment('');
    setSelectedTags([]);
    setSoundQuality(5);
    setPaymentReliability(5);
    setHospitality(5);
    setRespect(5);
    setPunctuality(5);
    setLiveSound(5);
    setCrowdDrawing(5);
    setProfessionalism(5);
  }, [isOpen, showIdToComplete, targetId, showDate]);

  if (!isOpen) return null;

  const endMs = getEventEndTimestampMs(showDate, showStartTime, showEndTime);
  const availability = getReviewAvailability(endMs);

  const availableTags =
    targetType === 'venue'
      ? [
          'Sonido impecable',
          'Pago en mano al toque',
          'Cena riquísima',
          'Camarín cómodo',
          'Sonidista dedicado',
          'Público atento',
          'Trato súper respetuoso',
        ]
      : [
          'Puntualidad británica',
          'Sonido sublime',
          'Llenaron la sala',
          'Cuidaron los equipos',
          'Repertorio de primera',
          'Muy buena onda',
          'Volveríamos a convocarlos',
        ];

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!availability.isAvailable) return;

    const authorType = targetType === 'venue' ? 'musician' : 'venue';
    const authorId = authorType === 'musician' ? currentMusician?.id || 'mus-1' : currentVenue?.id || 'venue-1';
    const authorName = authorType === 'musician' ? currentMusician?.stageName || 'Músico' : currentVenue?.name || 'Anfitrión';
    const authorAvatar =
      authorType === 'musician'
        ? currentMusician?.avatarUrl || ''
        : currentVenue?.photos[0] || '';

    const criteriaBreakdown: Record<string, number> =
      targetType === 'venue'
        ? {
            soundQuality,
            paymentReliability,
            hospitality,
            respect,
          }
        : {
            punctuality,
            liveSound,
            crowdDrawing,
            professionalism,
          };

    submitReview(
      {
        targetType,
        targetId,
        authorType,
        authorId,
        authorName,
        authorAvatar,
        showDate,
        showVenueName,
        rating: overallRating,
        criteriaBreakdown,
        comment:
          comment.trim() ||
          (targetType === 'venue'
            ? 'Excelente experiencia tocando en este lugar. Muy profesionales.'
            : 'Gran presentación musical, con buena convocatoria y respeto a los horarios.'),
        tags: selectedTags.length > 0 ? selectedTags : ['Recomendado'],
      },
      showIdToComplete
    );

    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 text-slate-100 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white font-display">
                Calificar a {targetName}
              </h3>
              <p className="text-xs text-slate-400">
                Feedback bilateral • Fecha: {formatDateBA(showDate)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar modal de reseña"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-6 flex-1 text-slate-300 bg-slate-900">
          {submitted ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-white">
                  ¡Calificación Registrada!
                </h4>
                <p className="text-xs text-slate-400">
                  Tu reseña ya se publicó en el perfil de <strong className="text-white">{targetName}</strong>.
                </p>
              </div>

              {remainingPendingCount > 0 && nextPendingItem ? (
                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-left space-y-3">
                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {remainingPendingCount} {remainingPendingCount === 1 ? 'pendiente' : 'pendientes'}
                    </span>
                    <p className="text-sm font-bold text-white">
                      ¿Querés seguir calificando los shows pendientes?
                    </p>
                    <p className="text-xs text-slate-300">
                      Todavía tenés {remainingPendingCount}{' '}
                      {remainingPendingCount === 1 ? 'calificación habilitada' : 'calificaciones habilitadas'}. Siguiente:{' '}
                      <strong className="text-white">{nextPendingItem.title}</strong>.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    {onContinueNext && (
                      <button
                        type="button"
                        data-testid="continue-next-review-btn"
                        onClick={() => onContinueNext(nextPendingItem)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <span>Sí, seguir calificando</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onOpenAllPending && (
                      <button
                        type="button"
                        data-testid="view-all-pending-reviews-btn"
                        onClick={onOpenAllPending}
                        className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition-colors"
                      >
                        Ver todos ({remainingPendingCount})
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="finish-review-later-btn"
                      onClick={onClose}
                      className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white font-bold text-xs transition-colors"
                    >
                      Más tarde
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-emerald-400">
                    ¡Al día! Ya no te quedan calificaciones pendientes.
                  </p>
                  <button
                    type="button"
                    data-testid="review-done-btn"
                    onClick={onClose}
                    className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-colors"
                  >
                    Listo
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
          {!availability.isAvailable && (
            <div className="bg-cyan-950/40 border border-cyan-500/30 rounded-2xl p-3.5 flex items-start space-x-3 text-xs text-cyan-200 leading-relaxed">
              <Lock className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-cyan-300">Calificación aún no habilitada</p>
                <p>
                  Las calificaciones solo están disponibles <strong>2 horas después</strong> de finalizado el evento. {availability.waitLabel}.
                </p>
              </div>
            </div>
          )}

          {/* Reputation badge note */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 flex items-start space-x-3 text-xs text-amber-200 leading-relaxed">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p>
              Tu calificación impacta directamente en la reputación pública de <strong className="text-white">{targetName}</strong> en el ecosistema musical de Buenos Aires.
            </p>
          </div>

          {/* Overall Rating */}
          <div className="text-center bg-slate-950/70 rounded-2xl border border-slate-800 p-4">
            <label className="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
              Calificación General
            </label>
            <div className="flex items-center justify-center space-x-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setOverallRating(star)}
                  aria-label={`Calificar con ${star} estrellas`}
                  className="p-1 focus:outline-none transition-transform hover:scale-125"
                >
                  <Star
                    className={`w-8 h-8 transition-colors ${
                      star <= overallRating
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-700 hover:text-slate-500'
                    }`}
                  />
                </button>
              ))}
            </div>
            <span className="text-sm font-bold text-white mt-1.5 block">
              {overallRating === 5
                ? '⭐ 5.0 - Experiencia Excelente'
                : overallRating === 4
                ? '⭐ 4.0 - Muy buena experiencia'
                : overallRating === 3
                ? '⭐ 3.0 - Aceptable / Regular'
                : '⭐ Regular o con puntos a mejorar'}
            </span>
          </div>

          {/* Breakdown Criteria */}
          <div className="space-y-4">
            <h4 className="text-xs uppercase font-bold tracking-wider text-slate-400">
              Desglose detallado de criterios (1 a 5)
            </h4>

            {targetType === 'venue' ? (
              <>
                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Calidad de Sonido & Acústica</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setSoundQuality(val)}
                        aria-label={`Sonido: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= soundQuality
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Puntualidad en el Pago del Caché</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setPaymentReliability(val)}
                        aria-label={`Pago: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= paymentReliability
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Hospitalidad, Comida & Camarín</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setHospitality(val)}
                        aria-label={`Hospitalidad: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= hospitality
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Trato y Respeto a los Artistas</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setRespect(val)}
                        aria-label={`Trato: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= respect
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Puntualidad (Prueba y Show)</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setPunctuality(val)}
                        aria-label={`Puntualidad: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= punctuality
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Nivel de Sonido en Vivo</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setLiveSound(val)}
                        aria-label={`Sonido: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= liveSound
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Convocatoria de Público & Consumo</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setCrowdDrawing(val)}
                        aria-label={`Convocatoria: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= crowdDrawing
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm text-slate-200">
                  <span>Profesionalismo & Cuidado de Equipos</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        type="button"
                        key={val}
                        onClick={() => setProfessionalism(val)}
                        aria-label={`Profesionalismo: ${val} puntos`}
                        className={`w-7 h-7 text-xs rounded-lg font-bold transition-colors border ${
                          val <= professionalism
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Highlights / Badges */}
          <div>
            <label className="block text-xs uppercase font-bold tracking-wider text-slate-400 mb-2">
              Destacados rápidos (Etiquetas de reputación)
            </label>
            <div className="flex flex-wrap gap-2">
              {availableTags.map((tag) => {
                const isSelected = selectedTags.includes(tag);
                return (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors flex items-center space-x-1 ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                        : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {isSelected && <CheckCircle className="w-3 h-3 text-slate-950" />}
                    <span>{tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comment */}
          <div>
            <label className="block text-xs uppercase font-bold tracking-wider text-slate-400 mb-2">
              Comentario público sincero
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`Contá cómo fue la experiencia con ${targetName}: cumplimiento de acuerdos, sonido, comida, onda del lugar...`}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Actions */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={!availability.isAvailable}
              className={`w-full py-3.5 px-4 font-black rounded-xl transition-all flex items-center justify-center space-x-2 ${
                availability.isAvailable
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              {availability.isAvailable ? (
                <>
                  <Star className="w-4 h-4 fill-slate-950" />
                  <span>Publicar Calificación & Reseña</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>{availability.waitLabel}</span>
                </>
              )}
            </button>
          </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
