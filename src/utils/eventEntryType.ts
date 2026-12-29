import type { EventProposal } from '../types/index.ts';

export type ResolvedEntryType = 'gratis' | 'con_entrada' | 'sin_confirmar';

export interface EventEntryInfo {
  type: ResolvedEntryType;
  label: string;
  shortLabel: string;
  isFree: boolean;
  isPaid: boolean;
}

const FREE_NOTE_RE = /\b(gratis|gratuita|gratuito|libre y gratuita|entrada libre|sin cargo|acceso libre)\b/i;
const PAID_NOTE_RE = /\b(entrada|entradas|ticket|tickets|ticketera|venta|preventa|allaccess|ticketek|plateanet|passline|tuentrada|alpogo|livepass|autoentrada|movistar arena|entrada play)\b|\$/i;

function formatPriceARS(amount: number): string {
  return `$ ${Math.round(amount).toLocaleString('es-AR')}`;
}

export function resolveEventEntryType(
  event: Pick<EventProposal, 'isPromoOnly' | 'ticketPriceARS' | 'promoNote' | 'publicEntryMode'>
): EventEntryInfo {
  if (!event.isPromoOnly) {
    if (event.publicEntryMode === 'a_la_gorra') {
      return { type: 'gratis', label: 'A la gorra', shortLabel: 'A la gorra', isFree: true, isPaid: false };
    }
    const isFree = (event.ticketPriceARS ?? 8000) === 0;
    return isFree
      ? { type: 'gratis', label: 'Gratis', shortLabel: 'Gratis', isFree: true, isPaid: false }
      : { type: 'con_entrada', label: 'Con entrada', shortLabel: 'Con entrada', isFree: false, isPaid: true };
  }

  const price = Number(event.ticketPriceARS || 0);
  if (event.publicEntryMode === 'paga' || price > 0) {
    if (price > 0) {
      const formatted = formatPriceARS(price);
      return {
        type: 'con_entrada',
        label: `Con entrada · ${formatted}`,
        shortLabel: formatted,
        isFree: false,
        isPaid: true,
      };
    }
    return { type: 'con_entrada', label: 'Con entrada', shortLabel: 'Con entrada', isFree: false, isPaid: true };
  }

  if (event.publicEntryMode === 'a_la_gorra') {
    return { type: 'gratis', label: 'A la gorra', shortLabel: 'A la gorra', isFree: true, isPaid: false };
  }

  const note = String(event.promoNote || '').trim();
  if (FREE_NOTE_RE.test(note)) {
    return { type: 'gratis', label: 'Gratis', shortLabel: 'Gratis', isFree: true, isPaid: false };
  }
  if (PAID_NOTE_RE.test(note)) {
    return { type: 'con_entrada', label: 'Con entrada', shortLabel: 'Con entrada', isFree: false, isPaid: true };
  }
  return { type: 'sin_confirmar', label: 'Consultar', shortLabel: 'Consultar', isFree: false, isPaid: false };
}
