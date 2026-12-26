import React from 'react';
import {
  Search,
  X,
  SlidersHorizontal,
  Ticket,
  Heart,
  Music,
  Music2,
  Guitar,
  Disc3,
  Mic2,
  Headphones,
  Megaphone,
} from 'lucide-react';

export type CatalogQuickCategory =
  | 'todos'
  | 'favoritos'
  | 'difusion'
  | 'gratis'
  | 'pagos'
  | 'Jazz'
  | 'Rock'
  | 'Acústico'
  | 'Indie';

interface AirbnbSearchBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  activeCategory: CatalogQuickCategory;
  onSelectCategory: (cat: CatalogQuickCategory) => void;
  favoritesCount: number;
  showFilters: boolean;
  onToggleFilters: () => void;
  activeFiltersCount: number;
}

const CATEGORIES: {
  id: CatalogQuickCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'todos', label: 'Todos', icon: Music2 },
  { id: 'favoritos', label: 'Favoritos', icon: Heart },
  { id: 'difusion', label: 'Solo difusión', icon: Megaphone },
  { id: 'gratis', label: 'Gratis / Gorra', icon: Music },
  { id: 'pagos', label: 'Con entrada', icon: Ticket },
  { id: 'Jazz', label: 'Jazz', icon: Disc3 },
  { id: 'Rock', label: 'Rock', icon: Guitar },
  { id: 'Acústico', label: 'Acústico', icon: Mic2 },
  { id: 'Indie', label: 'Indie', icon: Headphones },
];

export const AirbnbSearchBar: React.FC<AirbnbSearchBarProps> = ({
  searchQuery,
  onSearchChange,
  activeCategory,
  onSelectCategory,
  favoritesCount,
  showFilters,
  onToggleFilters,
  activeFiltersCount,
}) => {
  return (
    <div className="space-y-3">
      {/* Floating Search Pill */}
      <div className="flex items-center gap-2">
        <div className="flex-1 flex items-center gap-2.5 bg-slate-900 border border-slate-800 rounded-full px-4 py-2.5 shadow-lg focus-within:border-amber-500/60 transition-all">
          <Search className="w-4 h-4 text-amber-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar banda, show, lugar o barrio/ciudad"
            aria-label="Buscar shows en cartelera"
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-400 font-medium focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="w-6 h-6 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleFilters}
          aria-expanded={showFilters}
          aria-label="Filtros por barrio, local y género"
          className={`relative min-h-[44px] px-3.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-[0.96] shrink-0 whitespace-nowrap ${
            showFilters || activeFiltersCount > 0
              ? 'bg-gradient-to-r from-amber-400 to-amber-500 border-amber-400 text-slate-950 font-bold shadow-sm shadow-amber-500/20'
              : 'bg-slate-900 border-slate-700/80 hover:border-amber-500/40 hover:bg-slate-800/80 text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Filtros</span>
          {activeFiltersCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 text-[10px] font-bold flex items-center justify-center tabular-nums">
              {activeFiltersCount}
            </span>
          )}
        </button>
      </div>

      {/* Horizontal Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {CATEGORIES.map((cat) => {
          const IconComp = cat.icon;
          const isActive = activeCategory === cat.id;
          const showFavBadge = cat.id === 'favoritos' && favoritesCount > 0;

          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`catalog-category-pill-${cat.id}`}
              onClick={() => onSelectCategory(cat.id)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all active:scale-[0.96] whitespace-nowrap shrink-0 border ${
                isActive
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 font-bold shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              <IconComp
                className={`w-3.5 h-3.5 shrink-0 ${
                  cat.id === 'favoritos' && !isActive
                    ? 'text-rose-400'
                    : isActive
                    ? 'text-slate-950'
                    : 'text-amber-400/80'
                }`}
              />
              <span>{cat.label}</span>
              {showFavBadge && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums ${
                    isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {favoritesCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
