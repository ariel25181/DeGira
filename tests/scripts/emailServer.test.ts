import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EmailHttpError,
  EmailRateLimiter,
  getAdminEmailAllowlist,
  getEmailPublicStatus,
  isSameOriginEmailRequest,
  isValidEmailAddress,
  renderEmailHtml,
  resolveEmailConfig,
  sanitizeQrCodeUrl,
  sendAdminTestEmailOnServer,
  sendEmailOnServer,
  type SmtpSendOptions,
  type VerifiedFirebaseCaller,
} from '../../server/email.ts';

const verifiedUser: VerifiedFirebaseCaller = {
  uid: 'user-123',
  email: 'musico.real@example.com',
  emailVerified: true,
};

const verifiedAdmin: VerifiedFirebaseCaller = {
  uid: 'admin-matias',
  email: 'matiasnamad@gmail.com',
  emailVerified: true,
};

const smtpEnv: NodeJS.ProcessEnv = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_USER: 'notificaciones@gmail.com',
  SMTP_PASS: 'app-password-secret',
};

const resendEnv: NodeJS.ProcessEnv = {
  RESEND_API_KEY: 're_test_123456',
  EMAIL_FROM: 'DeGira <hola@degira.app>',
};

test('resolveEmailConfig and getEmailPublicStatus handle none, SMTP, Resend, and priority', () => {
  const none = resolveEmailConfig({});
  assert.deepEqual(none, { provider: 'none' });
  const noneStatus = getEmailPublicStatus({});
  assert.deepEqual(noneStatus, {
    configured: false,
    provider: 'none',
    hasFrom: false,
    mode: 'local_only',
  });
  assert.equal('adminRecipients' in noneStatus, false);

  const smtpDefault = resolveEmailConfig(smtpEnv);
  assert.equal(smtpDefault.provider, 'smtp');
  if (smtpDefault.provider === 'smtp') {
    assert.equal(smtpDefault.port, 587);
    assert.equal(smtpDefault.secure, false);
    assert.equal(smtpDefault.from, 'DeGira <notificaciones@gmail.com>');
  }

  const smtpSecure = resolveEmailConfig({ ...smtpEnv, SMTP_SECURE: 'true' });
  assert.equal(smtpSecure.provider, 'smtp');
  if (smtpSecure.provider === 'smtp') {
    assert.equal(smtpSecure.port, 465);
    assert.equal(smtpSecure.secure, true);
  }

  const resend = resolveEmailConfig(resendEnv);
  assert.deepEqual(resend, {
    provider: 'resend',
    apiKey: 're_test_123456',
    from: 'DeGira <hola@degira.app>',
  });

  // SMTP takes priority when both are set
  const both = resolveEmailConfig({ ...smtpEnv, ...resendEnv });
  assert.equal(both.provider, 'smtp');

  const statusJson = JSON.stringify(getEmailPublicStatus({ ...smtpEnv, ...resendEnv }));
  assert.equal(statusJson.includes('app-password-secret'), false);
  assert.equal(statusJson.includes('re_test_123456'), false);
  assert.equal(statusJson.includes('matiasnamad@gmail.com'), false);
});

test('getAdminEmailAllowlist defaults to Ariel and Matías (matiasnamad@gmail.com) and respects env override', () => {
  assert.deepEqual(getAdminEmailAllowlist({}), [
    'ariel.najlis@gmail.com',
    'matiasnamad@gmail.com',
  ]);
  assert.deepEqual(
    getAdminEmailAllowlist({ MATIAS_NOTIFICATION_EMAIL: 'otro.matias@example.com' }),
    ['ariel.najlis@gmail.com', 'otro.matias@example.com']
  );
  assert.deepEqual(
    getAdminEmailAllowlist({ VITE_MATIAS_NOTIFICATION_EMAIL: '  Matias.Alt@Example.com ' }),
    ['ariel.najlis@gmail.com', 'matias.alt@example.com']
  );
});

test('isValidEmailAddress validates single address and blocks header injection / multiple recipients', () => {
  assert.equal(isValidEmailAddress('matiasnamad@gmail.com'), true);
  assert.equal(isValidEmailAddress('a@b.com,c@d.com'), false);
  assert.equal(isValidEmailAddress('a@b.com;c@d.com'), false);
  assert.equal(isValidEmailAddress('a@b.com\r\nBcc:evil@x.com'), false);
  assert.equal(isValidEmailAddress('a@b.com\nX:1'), false);
  assert.equal(isValidEmailAddress('Nombre <a@b.com>'), false);
  assert.equal(isValidEmailAddress('user with space@b.com'), false);
  assert.equal(isValidEmailAddress('missing-domain@'), false);
  assert.equal(isValidEmailAddress('localhost@localhost'), false);
  assert.equal(isValidEmailAddress(''), false);
  assert.equal(isValidEmailAddress(null), false);
});

test('sanitizeQrCodeUrl allowlists only qrserver HTTPS endpoint with data param', () => {
  const valid = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=DG-123';
  assert.equal(sanitizeQrCodeUrl(valid), valid);
  assert.equal(sanitizeQrCodeUrl('https://api.qrserver.com/v1/create-qr-code/?size=300x300'), undefined);
  assert.equal(sanitizeQrCodeUrl('http://api.qrserver.com/v1/create-qr-code/?data=DG-123'), undefined);
  assert.equal(sanitizeQrCodeUrl('https://evil.example.com/v1/create-qr-code/?data=DG-123'), undefined);
  assert.equal(sanitizeQrCodeUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeQrCodeUrl('data:image/svg+xml,<svg/>'), undefined);
  assert.equal(sanitizeQrCodeUrl('https://api.qrserver.com/other/?data=1'), undefined);
});

test('renderEmailHtml escapes HTML in subject/body and omits unsafe qrCodeUrl', () => {
  const html = renderEmailHtml({
    subject: 'Show <script>alert(1)</script>',
    bodyText: 'Hola <b>mundo</b>\n"comillas" & \'simples\'',
    qrCodeUrl: 'javascript:alert(2)',
  });
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(html.includes('&lt;b&gt;mundo&lt;/b&gt;<br />'), true);
  assert.equal(html.includes('javascript:'), false);
  assert.equal(html.includes('<img'), false);

  const htmlWithQr = renderEmailHtml({
    subject: 'Tu entrada',
    bodyText: 'Código listo',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=TICKET-1',
  });
  assert.equal(htmlWithQr.includes('<img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&amp;data=TICKET-1"'), true);
});

test('isSameOriginEmailRequest enforces custom header, Sec-Fetch-Site, and Origin/Host match', () => {
  assert.equal(isSameOriginEmailRequest({ host: 'localhost:3000' }), false);
  assert.equal(
    isSameOriginEmailRequest({ 'x-requested-with': 'wrong', host: 'localhost:3000' }),
    false
  );
  assert.equal(
    isSameOriginEmailRequest({
      'x-requested-with': 'degira-email',
      'sec-fetch-site': 'cross-site',
      host: 'localhost:3000',
    }),
    false
  );
  assert.equal(
    isSameOriginEmailRequest({
      'x-requested-with': 'degira-email',
      host: 'degira.app',
      origin: 'https://evil.example.com',
    }),
    false
  );
  assert.equal(
    isSameOriginEmailRequest({
      'x-requested-with': 'degira-email',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
    }),
    true
  );
  assert.equal(
    isSameOriginEmailRequest({
      'x-requested-with': 'degira-email',
      host: '127.0.0.1:3000',
      'x-forwarded-host': 'degira.app',
      origin: 'https://degira.app',
    }),
    true
  );
  assert.equal(
    isSameOriginEmailRequest({
      'x-requested-with': 'degira-email',
      host: 'localhost:3000',
      origin: 'https://ais-dev-example.us-east1.run.app',
    }),
    true
  );
});

test('sendEmailOnServer skips synthetic demo addresses and falls back to local_only when unconfigured', async () => {
  const skipped = await sendEmailOnServer(
    {
      to: 'bar1@degira.com.ar',
      subject: 'Prueba',
      bodyText: 'Contenido',
      type: 'qr_ticket',
    },
    { env: smtpEnv, rateLimiter: new EmailRateLimiter() }
  );
  assert.equal(skipped.delivered, false);
  assert.equal(skipped.skipped, true);

  const localOnly = await sendEmailOnServer(
    {
      to: 'matiasnamad@gmail.com',
      subject: 'Liquidación',
      bodyText: 'Detalle',
      type: 'post_show_confirmation',
    },
    { env: {}, rateLimiter: new EmailRateLimiter() }
  );
  assert.equal(localOnly.delivered, false);
  assert.equal(localOnly.provider, 'none');
  assert.equal(localOnly.mode, 'local_only');
});

test('sendEmailOnServer rejects invalid inputs and unauthenticated callers when configured', async () => {
  await assert.rejects(
    () =>
      sendEmailOnServer(
        { to: 'matiasnamad@gmail.com', subject: 'Hola\r\nBcc:x@y.com', bodyText: 'ok', type: 'qr_ticket' },
        { env: {} }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 400
  );

  await assert.rejects(
    () =>
      sendEmailOnServer(
        { to: 'matiasnamad@gmail.com', subject: 'Hola', bodyText: 'ok', type: 'test_email' },
        { env: {} }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 400
  );

  await assert.rejects(
    () =>
      sendEmailOnServer(
        { to: 'matiasnamad@gmail.com', subject: 'Hola', bodyText: 'ok', type: 'invalid_type' },
        { env: {} }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 400
  );

  await assert.rejects(
    () =>
      sendEmailOnServer(
        { to: 'matiasnamad@gmail.com', subject: 'Hola', bodyText: 'ok', type: 'qr_ticket' },
        { env: smtpEnv, rateLimiter: new EmailRateLimiter() }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 401
  );

  await assert.rejects(
    () =>
      sendEmailOnServer(
        {
          to: 'matiasnamad@gmail.com',
          subject: 'Hola',
          bodyText: 'ok',
          type: 'qr_ticket',
          bearerToken: 'bad-token',
        },
        { env: smtpEnv, verifyToken: async () => null, rateLimiter: new EmailRateLimiter() }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 401
  );
});

test('sendEmailOnServer dispatches via SMTP and Resend and enforces rate limits', async () => {
  const sentSmtp: SmtpSendOptions[] = [];
  const smtpResult = await sendEmailOnServer(
    {
      to: 'matiasnamad@gmail.com',
      subject: 'Liquidación lista',
      bodyText: 'Total $10.000',
      type: 'post_show_confirmation',
      replyTo: 'bar1@degira.com.ar', // synthetic demo replyTo should be omitted
      bearerToken: 'valid-token',
      clientIp: '10.0.0.1',
    },
    {
      env: smtpEnv,
      verifyToken: async () => verifiedUser,
      createSmtpTransport: () => ({
        async sendMail(options) {
          sentSmtp.push(options);
          return { messageId: 'smtp-msg-1' };
        },
      }),
      rateLimiter: new EmailRateLimiter(),
    }
  );
  assert.equal(smtpResult.delivered, true);
  assert.equal(smtpResult.provider, 'smtp');
  assert.equal(smtpResult.messageId, 'smtp-msg-1');
  assert.equal(sentSmtp.length, 1);
  assert.equal(sentSmtp[0].to, 'matiasnamad@gmail.com');
  assert.equal(sentSmtp[0].replyTo, undefined);

  let resendUrl = '';
  let resendAuth = '';
  const limiter = new EmailRateLimiter();
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    resendUrl = String(url);
    resendAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
    return new Response(JSON.stringify({ id: 're_msg_99' }), { status: 200 });
  }) as typeof fetch;

  for (let i = 0; i < 5; i++) {
    const res = await sendEmailOnServer(
      {
        to: 'dest@example.com',
        subject: `Aviso ${i}`,
        bodyText: 'Cuerpo',
        type: 'qr_ticket',
        bearerToken: 'valid-token',
        clientIp: '10.0.0.2',
      },
      {
        env: resendEnv,
        verifyToken: async () => verifiedUser,
        fetchImpl: mockFetch,
        rateLimiter: limiter,
        now: () => 1_700_000_000_000,
      }
    );
    assert.equal(res.delivered, true);
    assert.equal(res.provider, 'resend');
  }
  assert.equal(resendUrl, 'https://api.resend.com/emails');
  assert.equal(resendAuth, 'Bearer re_test_123456');

  // 6th email within 60s to the same recipient must be rate-limited (429)
  await assert.rejects(
    () =>
      sendEmailOnServer(
        {
          to: 'dest@example.com',
          subject: 'Aviso 6',
          bodyText: 'Cuerpo',
          type: 'qr_ticket',
          bearerToken: 'valid-token',
          clientIp: '10.0.0.2',
        },
        {
          env: resendEnv,
          verifyToken: async () => verifiedUser,
          fetchImpl: mockFetch,
          rateLimiter: limiter,
          now: () => 1_700_000_000_000,
        }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 429
  );
});

test('sendAdminTestEmailOnServer checks configuration, verified admin caller, and admin recipient allowlist', async () => {
  await assert.rejects(
    () => sendAdminTestEmailOnServer({ bearerToken: 't' }, { env: {} }),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 503
  );

  await assert.rejects(
    () =>
      sendAdminTestEmailOnServer(
        { bearerToken: 't' },
        { env: smtpEnv, verifyToken: async () => verifiedUser, rateLimiter: new EmailRateLimiter() }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 403
  );

  await assert.rejects(
    () =>
      sendAdminTestEmailOnServer(
        { bearerToken: 't' },
        {
          env: smtpEnv,
          verifyToken: async () => ({ ...verifiedAdmin, emailVerified: false }),
          rateLimiter: new EmailRateLimiter(),
        }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 403
  );

  await assert.rejects(
    () =>
      sendAdminTestEmailOnServer(
        { to: 'externo@example.com', bearerToken: 't' },
        { env: smtpEnv, verifyToken: async () => verifiedAdmin, rateLimiter: new EmailRateLimiter() }
      ),
    (err: unknown) => err instanceof EmailHttpError && err.statusCode === 400
  );

  const ok = await sendAdminTestEmailOnServer(
    { to: 'matiasnamad@gmail.com', bearerToken: 't' },
    {
      env: smtpEnv,
      verifyToken: async () => verifiedAdmin,
      createSmtpTransport: () => ({ async sendMail() { return { messageId: 'test-1' }; } }),
      rateLimiter: new EmailRateLimiter(),
      now: () => 1_700_000_000_000,
    }
  );
  assert.equal(ok.delivered, true);
  assert.equal(ok.sentTo, 'matiasnamad@gmail.com');
  assert.equal(ok.provider, 'smtp');
});
