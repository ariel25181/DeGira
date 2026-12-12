import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  clearVerifiedPaymentsCacheForTests,
  computeServerPaymentAmountARS,
  createMercadoPagoPreferenceOnServer,
  getCachedVerifiedPayment,
  getMercadoPagoPublicConfig,
  handleMercadoPagoWebhookOnServer,
  MercadoPagoHttpError,
  processMercadoPagoPaymentOnServer,
  verifyMercadoPagoPaymentForReservationOnServer,
  verifyMercadoPagoWebhookSignature,
} from '../../server/mercadopago.ts';
import {
  isSafeMercadoPagoCheckoutUrl,
  isWalletPaymentSubmission,
  parseMercadoPagoReturnParams,
  selectMercadoPagoWalletUrl,
} from '../../src/utils/mercadoPago.ts';

function buildSignedHeader(params: { dataId: string; requestId: string; ts: string; secret: string }): string {
  const manifest = `id:${params.dataId.toLowerCase()};request-id:${params.requestId};ts:${params.ts};`;
  const v1 = crypto.createHmac('sha256', params.secret).update(manifest).digest('hex');
  return `ts=${params.ts},v1=${v1}`;
}

test('getMercadoPagoPublicConfig never exposes secrets and reflects public key + token availability', () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  const prevPub = process.env.VITE_MP_PUBLIC_KEY;
  const prevSecret = process.env.MP_WEBHOOK_SECRET;

  try {
    process.env.MP_ACCESS_TOKEN = 'APP_USR-secret-token';
    process.env.VITE_MP_PUBLIC_KEY = 'APP_USR-public-key';
    process.env.MP_WEBHOOK_SECRET = 'whsec-123';

    const cfg = getMercadoPagoPublicConfig();
    assert.equal(cfg.enabled, true);
    assert.equal(cfg.hasAccessToken, true);
    assert.equal(cfg.hasWebhookSecret, true);
    assert.equal(cfg.publicKey, 'APP_USR-public-key');
    assert.equal((cfg as any).accessToken, undefined);
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    process.env.VITE_MP_PUBLIC_KEY = prevPub;
    process.env.MP_WEBHOOK_SECRET = prevSecret;
  }
});

test('computeServerPaymentAmountARS validates partySize and price bounds', () => {
  assert.equal(computeServerPaymentAmountARS({ ticketPriceARS: 8500, partySize: 3 }), 25500);
  assert.throws(
    () => computeServerPaymentAmountARS({ ticketPriceARS: 8500, partySize: 0 }),
    MercadoPagoHttpError
  );
  assert.throws(
    () => computeServerPaymentAmountARS({ ticketPriceARS: 0, partySize: 2 }),
    MercadoPagoHttpError
  );
  assert.throws(
    () => computeServerPaymentAmountARS({ ticketPriceARS: 5000, partySize: 1.5 }),
    MercadoPagoHttpError
  );
});

test('verifyMercadoPagoWebhookSignature validates HMAC-SHA256 signatures and rejects tampering', () => {
  const secret = 'test-mp-webhook-secret';
  const header = buildSignedHeader({
    dataId: '99887766',
    requestId: 'req-abc-1',
    ts: '1730000000',
    secret,
  });

  assert.equal(
    verifyMercadoPagoWebhookSignature({
      xSignature: header,
      xRequestId: 'req-abc-1',
      dataId: '99887766',
      secret,
    }),
    true
  );

  assert.equal(
    verifyMercadoPagoWebhookSignature({
      xSignature: header,
      xRequestId: 'req-abc-1',
      dataId: '99887767',
      secret,
    }),
    false
  );

  assert.equal(
    verifyMercadoPagoWebhookSignature({
      xSignature: header,
      xRequestId: 'req-abc-1',
      dataId: '99887766',
      secret: 'wrong-secret',
    }),
    false
  );
});

test('processMercadoPagoPaymentOnServer uses authoritative Firestore price, blocks offline cash, and is idempotent', async () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  clearVerifiedPaymentsCacheForTests();

  try {
    process.env.MP_ACCESS_TOKEN = 'TEST-ACCESS-TOKEN';
    let mpCalls = 0;
    let capturedMpBody: any = null;

    const mockFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('firestore.googleapis.com')) {
        return new Response(
          JSON.stringify({
            fields: {
              ticketPriceARS: { integerValue: '12000' },
              remainingCapacity: { integerValue: '40' },
              status: { stringValue: 'publicada' },
              title: { stringValue: 'Noche de Jazz en Palermo' },
            },
          }),
          { status: 200 }
        );
      }

      if (urlStr === 'https://api.mercadopago.com/v1/payments') {
        mpCalls += 1;
        capturedMpBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            id: 123456789,
            status: 'approved',
            status_detail: 'accredited',
            date_approved: '2026-12-10T01:00:00.000Z',
          }),
          { status: 201 }
        );
      }

      return new Response('{}', { status: 404 });
    }) as any;

    // 1. Offline cash must be rejected
    await assert.rejects(
      () =>
        processMercadoPagoPaymentOnServer(
          {
            reservationId: 'res-cash-1',
            eventId: 'ev-jazz-1',
            partySize: 2,
            unitPriceARS: 12000,
            formData: { payment_method_id: 'rapipago' },
          },
          mockFetch
        ),
      (err: any) => err instanceof MercadoPagoHttpError && err.statusCode === 400
    );

    // 2. Tampered client unitPriceARS=100 is overridden by Firestore's 12000 * 2 = 24000
    const res1 = await processMercadoPagoPaymentOnServer(
      {
        reservationId: 'res-mp-1',
        eventId: 'ev-jazz-1',
        partySize: 2,
        unitPriceARS: 100,
        payerEmail: 'fan@degira.com.ar',
        bearerToken: 'fake-firebase-id-token',
        formData: {
          token: 'card-tok-xyz',
          payment_method_id: 'visa',
          installments: 1,
          payer: { email: 'fan@degira.com.ar' },
        },
        appUrl: 'https://degira.example.run.app',
      },
      mockFetch
    );

    assert.equal(res1.ok, true);
    assert.equal(res1.paymentId, '123456789');
    assert.equal(res1.transactionAmount, 24000);
    assert.equal(capturedMpBody.transaction_amount, 24000);
    assert.equal(capturedMpBody.external_reference, 'res-mp-1');
    assert.equal(capturedMpBody.notification_url, 'https://degira.example.run.app/api/mercadopago/webhook');
    assert.equal(mpCalls, 1);

    // 3. Second submit for same reservationId returns cached verified payment without double-charging
    const res2 = await processMercadoPagoPaymentOnServer(
      {
        reservationId: 'res-mp-1',
        eventId: 'ev-jazz-1',
        partySize: 2,
        unitPriceARS: 12000,
        formData: { token: 'card-tok-xyz', payment_method_id: 'visa' },
      },
      mockFetch
    );
    assert.equal(res2.ok, true);
    assert.equal(res2.paymentId, '123456789');
    assert.equal(mpCalls, 1);
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    clearVerifiedPaymentsCacheForTests();
  }
});

test('handleMercadoPagoWebhookOnServer verifies HMAC signature and fetches real payment status from MP API', async () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  const prevSecret = process.env.MP_WEBHOOK_SECRET;
  clearVerifiedPaymentsCacheForTests();

  try {
    process.env.MP_ACCESS_TOKEN = 'TEST-ACCESS-TOKEN';
    process.env.MP_WEBHOOK_SECRET = 'whsec-prod-123';

    const mockFetch: typeof fetch = (async (url: string | URL | Request) => {
      if (String(url) === 'https://api.mercadopago.com/v1/payments/777888') {
        return new Response(
          JSON.stringify({
            id: 777888,
            status: 'approved',
            status_detail: 'accredited',
            transaction_amount: 16000,
            external_reference: 'res-webhook-1',
            date_approved: '2026-12-10T02:00:00.000Z',
            metadata: { event_id: 'ev-1' },
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    // Invalid signature -> 401
    await assert.rejects(
      () =>
        handleMercadoPagoWebhookOnServer(
          {
            headers: {
              'x-signature': 'ts=1730000000,v1=deadbeef',
              'x-request-id': 'req-1',
            },
            query: { 'data.id': '777888' },
            body: { type: 'payment', data: { id: '777888' } },
          },
          mockFetch
        ),
      (err: any) => err instanceof MercadoPagoHttpError && err.statusCode === 401
    );

    // Valid signature -> processes and caches payment
    const sig = buildSignedHeader({
      dataId: '777888',
      requestId: 'req-1',
      ts: '1730000000',
      secret: 'whsec-prod-123',
    });
    const out = await handleMercadoPagoWebhookOnServer(
      {
        headers: {
          'x-signature': sig,
          'x-request-id': 'req-1',
        },
        query: { 'data.id': '777888' },
        body: { type: 'payment', data: { id: '777888' } },
      },
      mockFetch
    );

    assert.equal(out.processed, true);
    assert.equal(out.reservationId, 'res-webhook-1');
    assert.equal(out.status, 'approved');
    const cached = getCachedVerifiedPayment('res-webhook-1');
    assert.equal(cached?.paymentId, '777888');
    assert.equal(cached?.transactionAmount, 16000);
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    process.env.MP_WEBHOOK_SECRET = prevSecret;
    clearVerifiedPaymentsCacheForTests();
  }
});

test('processMercadoPagoPaymentOnServer falls back to Orders API (/v1/orders) when /v1/payments rejects with Unauthorized use of live credentials', async () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  const prevPub = process.env.VITE_MP_PUBLIC_KEY;
  clearVerifiedPaymentsCacheForTests();

  try {
    process.env.MP_ACCESS_TOKEN = 'APP_USR-live-token';
    process.env.VITE_MP_PUBLIC_KEY = 'TEST-public-key';

    await assert.rejects(
      () =>
        processMercadoPagoPaymentOnServer(
          {
            reservationId: 'res-mismatch-1',
            eventId: 'ev-jazz-1',
            partySize: 1,
            unitPriceARS: 5000,
            formData: { token: 'tok-1', payment_method_id: 'visa' },
          },
          (async () => new Response('{}', { status: 200 })) as any
        ),
      (err: any) =>
        err instanceof MercadoPagoHttpError &&
        err.statusCode === 400 &&
        /mezcladas/i.test(err.message)
    );

    process.env.MP_ACCESS_TOKEN = 'APP_USR-testapp-token';
    process.env.VITE_MP_PUBLIC_KEY = 'APP_USR-testapp-pk';

    let capturedOrderBody: any = null;
    const fallbackFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr === 'https://api.mercadopago.com/v1/payments') {
        return new Response(
          JSON.stringify({ message: 'Unauthorized use of live credentials' }),
          { status: 401 }
        );
      }
      if (urlStr === 'https://api.mercadopago.com/v1/orders') {
        capturedOrderBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            id: 'ORDTST01TESTORDER',
            status: 'processed',
            status_detail: 'accredited',
            last_updated_date: '2026-12-11T04:24:49.032Z',
            transactions: {
              payments: [
                {
                  id: 'PAY01TESTPAYMENT',
                  amount: '16000.00',
                  status: 'processed',
                  status_detail: 'accredited',
                },
              ],
            },
          }),
          { status: 201 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    const okOrderResult = await processMercadoPagoPaymentOnServer(
      {
        reservationId: 'res-orders-ok-1',
        eventId: 'ev-jazz-1',
        partySize: 2,
        unitPriceARS: 8000,
        paymentType: 'debit_card',
        formData: { token: 'card-tok-1', payment_method_id: 'debmaster', installments: 3 },
      },
      fallbackFetch
    );

    assert.equal(okOrderResult.ok, true);
    assert.equal(okOrderResult.status, 'approved');
    assert.equal(okOrderResult.paymentId, 'PAY01TESTPAYMENT');
    assert.equal(capturedOrderBody.total_amount, '16000.00');
    assert.equal(capturedOrderBody.transactions.payments[0].payment_method.type, 'debit_card');
    assert.equal(capturedOrderBody.transactions.payments[0].payment_method.installments, 1);

    const rejectedOrderFetch: typeof fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr === 'https://api.mercadopago.com/v1/payments') {
        return new Response(
          JSON.stringify({ message: 'Unauthorized use of live credentials' }),
          { status: 401 }
        );
      }
      if (urlStr === 'https://api.mercadopago.com/v1/orders') {
        return new Response(
          JSON.stringify({
            errors: [{ code: 'failed', message: 'The following transactions failed' }],
            data: {
              id: 'ORDTST01REJECTED',
              status: 'failed',
              transactions: {
                payments: [
                  {
                    id: 'PAY01REJECTED',
                    status: 'failed',
                    status_detail: 'cc_rejected_insufficient_amount',
                  },
                ],
              },
            },
          }),
          { status: 402 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    const rejectedOut = await processMercadoPagoPaymentOnServer(
      {
        reservationId: 'res-orders-rej-1',
        eventId: 'ev-jazz-1',
        partySize: 1,
        unitPriceARS: 5000,
        formData: { token: 'card-tok-2', payment_method_id: 'master' },
      },
      rejectedOrderFetch
    );
    assert.equal(rejectedOut.ok, false);
    assert.equal(rejectedOut.status, 'rejected');
    assert.match(rejectedOut.message, /saldo o límite suficiente/i);
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    process.env.VITE_MP_PUBLIC_KEY = prevPub;
    clearVerifiedPaymentsCacheForTests();
  }
});

test('Mercado Pago wallet URL & return param helpers enforce HTTPS allowlist and safe IDs', () => {
  assert.equal(
    isSafeMercadoPagoCheckoutUrl('https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=123-abc'),
    true
  );
  assert.equal(
    isSafeMercadoPagoCheckoutUrl('https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=123'),
    true
  );
  assert.equal(isSafeMercadoPagoCheckoutUrl('http://www.mercadopago.com.ar/checkout/v1/redirect'), false);
  assert.equal(isSafeMercadoPagoCheckoutUrl('https://evil-mercadopago.com/phish'), false);
  assert.equal(isSafeMercadoPagoCheckoutUrl('javascript:alert(1)'), false);

  assert.equal(
    selectMercadoPagoWalletUrl({
      initPoint: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=live',
      sandboxInitPoint: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=test',
      publicKey: 'TEST-123',
      isSandbox: true,
    }),
    'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=test'
  );
  assert.equal(
    selectMercadoPagoWalletUrl({
      initPoint: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=live',
      sandboxInitPoint: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=test',
      publicKey: 'APP_USR-123',
      isSandbox: false,
    }),
    'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=live'
  );

  assert.equal(isWalletPaymentSubmission({ paymentType: 'wallet_purchase', formData: {} }), true);
  assert.equal(isWalletPaymentSubmission({ selectedPaymentMethod: 'mercadopago' }), true);
  assert.equal(isWalletPaymentSubmission({ formData: { payment_method_id: 'account_money' } }), true);
  assert.equal(
    isWalletPaymentSubmission({ paymentType: 'credit_card', formData: { payment_method_id: 'visa' } }),
    false
  );

  const parsed = parseMercadoPagoReturnParams(
    '?mp_return=success&reservation_id=res_123&payment_id=987654&collection_status=approved'
  );
  assert.deepEqual(parsed, {
    mpReturn: 'success',
    reservationId: 'res_123',
    paymentId: '987654',
    status: 'approved',
    preferenceId: null,
  });

  const unsafeParsed = parseMercadoPagoReturnParams(
    '?mp_return=pending&external_reference=../../etc&collection_id=null&status=pending'
  );
  assert.deepEqual(unsafeParsed, {
    mpReturn: 'pending',
    reservationId: null,
    paymentId: null,
    status: 'pending',
    preferenceId: null,
  });
});

test('createMercadoPagoPreferenceOnServer uses authoritative Firestore price, excludes cash tickets, and caches result', async () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  const prevPub = process.env.VITE_MP_PUBLIC_KEY;
  clearVerifiedPaymentsCacheForTests();

  try {
    process.env.MP_ACCESS_TOKEN = 'TEST-PREF-TOKEN';
    process.env.VITE_MP_PUBLIC_KEY = 'TEST-PREF-PK';

    let prefCalls = 0;
    let capturedBody: any = null;

    const mockFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('firestore.googleapis.com')) {
        return new Response(
          JSON.stringify({
            fields: {
              ticketPriceARS: { integerValue: '9500' },
              remainingCapacity: { integerValue: '20' },
              status: { stringValue: 'publicada' },
              title: { stringValue: 'Noche de Blues' },
            },
          }),
          { status: 200 }
        );
      }
      if (urlStr === 'https://api.mercadopago.com/checkout/preferences') {
        prefCalls += 1;
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            id: '12345-pref-test',
            init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=12345-pref-test',
            sandbox_init_point: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=12345-pref-test',
          }),
          { status: 201 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as any;

    const pref = await createMercadoPagoPreferenceOnServer(
      {
        reservationId: 'res-wallet-1',
        eventId: 'ev-blues-1',
        partySize: 2,
        unitPriceARS: 50,
        payerEmail: 'fan@degira.com.ar',
        bearerToken: 'fake-token',
        appUrl: 'https://degira.example.run.app/',
      },
      mockFetch
    );

    assert.equal(pref.ok, true);
    assert.equal(pref.preferenceId, '12345-pref-test');
    assert.equal(pref.transactionAmount, 19000);
    assert.equal(pref.isSandbox, true);
    assert.equal(capturedBody.items[0].unit_price, 19000);
    assert.equal(capturedBody.payer, undefined);
    assert.equal(capturedBody.external_reference, 'res-wallet-1');
    assert.equal(capturedBody.purpose, undefined);
    assert.deepEqual(capturedBody.payment_methods.excluded_payment_types, [
      { id: 'ticket' },
      { id: 'atm' },
    ]);
    assert.equal(
      capturedBody.back_urls.success,
      'https://degira.example.run.app/?mp_return=success&reservation_id=res-wallet-1'
    );
    assert.equal(capturedBody.auto_return, 'approved');
    assert.equal(
      capturedBody.notification_url,
      'https://degira.example.run.app/api/mercadopago/webhook'
    );

    // Cached second call does not hit MP again
    const cachedPref = await createMercadoPagoPreferenceOnServer(
      {
        reservationId: 'res-wallet-1',
        eventId: 'ev-blues-1',
        partySize: 2,
        unitPriceARS: 50,
        payerEmail: 'fan@degira.com.ar',
        bearerToken: 'fake-token',
        appUrl: 'https://degira.example.run.app',
      },
      mockFetch
    );
    assert.equal(cachedPref.preferenceId, '12345-pref-test');
    assert.equal(prefCalls, 1);

    // Localhost appUrl omits back_urls and auto_return, and preserves real payer email
    await createMercadoPagoPreferenceOnServer(
      {
        reservationId: 'res-wallet-local',
        eventId: 'ev-blues-1',
        partySize: 1,
        unitPriceARS: 9500,
        payerEmail: 'comprador@gmail.com',
        appUrl: 'http://localhost:3000',
      },
      mockFetch
    );
    assert.equal(capturedBody.back_urls, undefined);
    assert.equal(capturedBody.auto_return, undefined);
    assert.deepEqual(capturedBody.payer, { email: 'comprador@gmail.com' });
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    process.env.VITE_MP_PUBLIC_KEY = prevPub;
    clearVerifiedPaymentsCacheForTests();
  }
});

test('verifyMercadoPagoPaymentForReservationOnServer verifies external_reference ownership and resolves wallet payments via search', async () => {
  const prevToken = process.env.MP_ACCESS_TOKEN;
  clearVerifiedPaymentsCacheForTests();

  try {
    process.env.MP_ACCESS_TOKEN = 'APP_USR-VERIFY-TOKEN';

    const mockFetch: typeof fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr === 'https://api.mercadopago.com/v1/payments/999001') {
        // Spoofed payment belonging to another reservation
        return new Response(
          JSON.stringify({
            id: 999001,
            status: 'approved',
            status_detail: 'accredited',
            transaction_amount: 1000,
            external_reference: 'res-someone-else',
          }),
          { status: 200 }
        );
      }
      if (urlStr.includes('/v1/payments/search?external_reference=res-wallet-check')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 888777,
                status: 'approved',
                status_detail: 'accredited',
                transaction_amount: 16000,
                external_reference: 'res-wallet-check',
                payment_method_id: 'account_money',
                date_approved: '2026-12-12T10:00:00.000Z',
                metadata: { event_id: 'ev-1' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as any;

    const resolved = await verifyMercadoPagoPaymentForReservationOnServer(
      {
        reservationId: 'res-wallet-check',
        paymentId: '999001',
      },
      mockFetch
    );

    assert.equal(resolved.found, true);
    if (resolved.found) {
      assert.equal(resolved.paymentId, '888777');
      assert.equal(resolved.status, 'approved');
      assert.equal(resolved.transactionAmount, 16000);
      assert.ok(resolved.verificationToken);
    }

    // Spoofed payment for a reservation without real payment returns found: false
    const notFound = await verifyMercadoPagoPaymentForReservationOnServer(
      {
        reservationId: 'res-unpaid-1',
        paymentId: '999001',
      },
      mockFetch
    );
    assert.equal(notFound.found, false);
  } finally {
    process.env.MP_ACCESS_TOKEN = prevToken;
    clearVerifiedPaymentsCacheForTests();
  }
});
