import type { EventProposal } from '../types/index.ts';

/**
 * Resolves the display name of the user who contributed a solo difusión event
 * to the community. Seeded and admin-created events always display "Admin".
 */
export function resolvePromoContributorName(ev: EventProposal): string {
  const explicit = ev.promoContributorName?.trim();
  if (explicit) {
    if (explicit.toLowerCase().startsWith('admin')) return 'Admin';
    return explicit;
  }
  if (ev.directCreatorRole === 'admin' || ev.id.startsWith('ev-promo-seed-')) {
    return 'Admin';
  }
  const actor = ev.lastActionActor?.trim();
  if (actor) {
    if (actor.toLowerCase().startsWith('admin')) return 'Admin';
    return actor;
  }
  return 'Comunidad';
}

/**
 * Formats the contribution date (DD/MM/YYYY) from promoContributedAt or createdAt.
 */
export function resolvePromoContributedDateLabel(ev: EventProposal): string {
  const raw = ev.promoContributedAt || ev.createdAt;
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    return isoMatch ? `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}` : '';
  }
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
