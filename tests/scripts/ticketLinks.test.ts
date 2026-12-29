import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTicketUrl, resolveEventTicketLink } from '../../src/utils/ticketLinks.ts';
import { ADMIN_PROMO_CATALOG_EVENTS } from '../../src/data/adminPromoCatalog.ts';
import { resolveEventEntryType } from '../../src/utils/eventEntryType.ts';

test('returns null for free or unconfirmed events even if note has a URL or platform name', () => {
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'Entrada libre y gratuita con QR previo en rosario.gob.ar.',
    }),
    null
  );
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'Gratis. Passline.',
      ticketUrl: 'https://www.passline.com/eventos/algo',
    }),
    null
  );
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'Ciclo al aire libre. Consultar ticketeras oficiales de Rosario.',
    }),
    null
  );
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: false,
      ticketPriceARS: 0,
      ticketUrl: 'https://www.passline.com/eventos/gratis',
    }),
    null
  );
});

test('returns null for vague ticketing notes without a real platform or domain', () => {
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'CABA · World Tour en el Templo del Rock. Entradas vía ticketera oficial.',
    }),
    null
  );
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'CABA · Show en estadio. Consultar ticketera oficial.',
    }),
    null
  );
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'CABA · Entradas vía Thelonious Club.',
    }),
    null
  );
});

test('resolves explicit direct ticketUrl only for paid events and rejects unsafe/search URLs', () => {
  const direct = resolveEventTicketLink({
    isPromoOnly: true,
    promoNote: 'Entradas vía Passline.',
    ticketUrl: 'https://www.passline.com/eventos/show-especial',
  });
  assert.deepEqual(direct, {
    url: 'https://www.passline.com/eventos/show-especial',
    label: 'Passline',
    isDirect: true,
  });

  assert.equal(cleanTicketUrl('javascript:alert(1)'), undefined);
  assert.equal(cleanTicketUrl('data:text/html,hi'), undefined);
  assert.equal(cleanTicketUrl('https://www.google.com/search?q=entradas'), undefined);
  assert.equal(cleanTicketUrl('https://www.youtube.com/results?search_query=show'), undefined);
});

test('resolves explicit domains and verified Argentine ticketing platforms from promoNote', () => {
  assert.deepEqual(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'CABA · Parador Konex 2027 al aire libre. Entradas vía cckonex.org.',
    }),
    { url: 'https://www.cckonex.org/', label: 'CC Konex', isDirect: false }
  );
  assert.deepEqual(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'CABA · Show en vivo. Entradas vía Venti.',
    }),
    { url: 'https://venti.live', label: 'Venti', isDirect: false }
  );
  assert.deepEqual(
    resolveEventTicketLink({
      isPromoOnly: true,
      promoNote: 'Córdoba · Entradas vía Quality Tickets.',
    }),
    { url: 'https://tickets.qualitycenter.com', label: 'Quality Tickets', isDirect: false }
  );
});

test('non-promo paid events return null unless an explicit external ticketUrl is provided', () => {
  assert.equal(
    resolveEventTicketLink({
      isPromoOnly: false,
      ticketPriceARS: 12000,
    }),
    null
  );
  assert.deepEqual(
    resolveEventTicketLink({
      isPromoOnly: false,
      ticketPriceARS: 12000,
      ticketUrl: 'https://www.allaccess.com.ar/event/test',
    }),
    { url: 'https://www.allaccess.com.ar/event/test', label: 'AllAccess', isDirect: true }
  );
});

test('catalog events only expose verified https ticket links for con_entrada events', () => {
  let resolvedCount = 0;
  let skippedPaidCount = 0;
  for (const ev of ADMIN_PROMO_CATALOG_EVENTS) {
    const info = resolveEventEntryType(ev);
    const link = resolveEventTicketLink(ev);
    if (info.type !== 'con_entrada') {
      assert.equal(link, null, `Expected null ticket link for ${ev.id} (${info.type})`);
    } else if (link) {
      assert.match(link.url, /^https:\/\//);
      resolvedCount += 1;
    } else {
      skippedPaidCount += 1;
    }
  }
  assert.ok(resolvedCount > 140, `Expected >140 resolved links, got ${resolvedCount}`);
  assert.ok(skippedPaidCount > 0, 'Expected vague ticket notes to remain null');
  console.log(`Catalog ticket links: ${resolvedCount} resolved, ${skippedPaidCount} paid skipped (no real link)`);
});
