import React, { useState, useEffect } from 'react';
import { X, Star, Calendar, MessageSquare } from 'lucide-react';
import {
  formatReputationCount,
  formatReputationScore,
  type ReputationTargetType,
  type UnifiedReputationSummary,
} from '../../utils/reputationDisplay.ts';
import { formatDateBA } from '../../utils/bookingLogic.ts';

interface ReputationReviewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetName: string;
  targetType: ReputationTargetType;
  summary: UnifiedReputationSummary;
  initialCategoryKey: string | null;
}

export const ReputationReviewsModal: React.FC<ReputationReviewsModalProps> = ({
  isOpen,
  onClose,
  targetName,
  targetType,
  summary,
  initialCategoryKey,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategoryKey);

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory(initialCategoryKey);
    }
  }, [isOpen, initialCategoryKey]);

  if (!isOpen) return null;

  const activeCategory = selectedCategory
    ? summary.categories.find((c) => c.key === selectedCategory) || null
    : null;

  const filteredReviews = selectedCategory
    ? summary.reviews.filter((rev) => {
        const val = Number(rev.categoryRatings?.[selectedCategory]);
        return Number.isFinite(val) && val > 0;
      })
    : summary.reviews;

  const formatReviewDate = (raw: string) => {
    if (!raw) return '';
    try {
      return formatDateBA(raw);
    } catch {
      return raw;
    }
  };

  return (
    <div
      data-testid="reputation-reviews-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                Calificaciones y reseñas
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 break-words">
              {targetName} · {targetType === 'venue' ? 'Anfitrión / Sala' : 'Músico / Banda'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reseñas"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="text-3xl font-black text-amber-400 tabular-nums">
              {formatReputationScore(summary.average, summary.count, 2)}
            </span>
            <span className="text-xs font-medium text-slate-300">
              {formatReputationCount(summary.count, 'bilateral')}
            </span>
          </div>
          {activeCategory && (
            <div className="text-right text-xs">
              <span className="text-slate-400 block">{activeCategory.label}</span>
              <strong className="text-white tabular-nums">
                {formatReputationScore(activeCategory.average, activeCategory.count, 1)}{' '}
                <span className="text-slate-400 font-normal">({activeCategory.count})</span>
              </strong>
            </div>
          )}
        </div>

        {/* Horizontally scrollable category filter */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-max">
            <button
              type="button"
              data-testid="reputation-filter-all"
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                selectedCategory === null
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              Todas ({summary.count})
            </button>
            {summary.categories.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  data-testid={`reputation-filter-${cat.key}`}
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`tabular-nums ${
                      isSelected ? 'text-slate-900/80' : 'text-amber-400'
                    }`}
                  >
                    {formatReputationScore(cat.average, cat.count, 1)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Vertically scrollable review list */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
          {filteredReviews.length === 0 ? (
            <div
              data-testid="reputation-reviews-empty"
              className="py-10 px-4 text-center rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2"
            >
              <MessageSquare className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-200">
                {activeCategory
                  ? `Todavía no hay calificaciones en "${activeCategory.label}".`
                  : 'Todavía no hay reseñas para este perfil.'}
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Cuando finalice un show confirmado y se envíen calificaciones, vas a ver aquí cada puntaje, quién calificó y su comentario.
              </p>
            </div>
          ) : (
            filteredReviews.map((rev) => {
              const displayScore =
                selectedCategory && Number(rev.categoryRatings?.[selectedCategory]) > 0
                  ? Number(rev.categoryRatings[selectedCategory])
                  : rev.rating;
              const initial = (rev.authorName || 'U').trim().charAt(0).toUpperCase();
              const formattedDate = formatReviewDate(rev.date);

              return (
                <article
                  key={rev.id}
                  data-testid={`reputation-review-item-${rev.id}`}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {rev.authorAvatar ? (
                        <img
                          src={rev.authorAvatar}
                          alt={rev.authorName}
                          className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-sm flex items-center justify-center shrink-0">
                          {initial}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white break-words">
                            {rev.authorName}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                            {rev.authorRoleLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className="break-words">{rev.eventTitle}</span>
                          {formattedDate && (
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Calendar className="w-3 h-3 text-slate-500" />
                              {formattedDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-black text-sm tabular-nums shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{displayScore.toFixed(1)}</span>
                    </div>
                  </div>

                  {rev.comment ? (
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 italic">Sin comentario escrito.</p>
                  )}

                  {rev.tags && rev.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rev.tags.map((tag, idx) => (
                        <span
                          key={`${rev.id}-tag-${idx}`}
                          className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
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
