import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureFreshAuthToken,
  getFriendlyCloudSyncError,
  isBrowserOnline,
  isPermanentAuthSessionError,
  isPermissionDeniedError,
  isTransientNetworkError,
} from './cloudSyncResilience';

test('classifies Firebase auth/network-request-failed and Firestore offline errors as transient, never permission-denied', () => {
  const firestoreWrapped = Object.assign(
    new Error(
      'Fetching auth token failed: Firebase: Error (auth/network-request-failed).'
    ),
    { code: 'unknown' }
  );
  assert.equal(isTransientNetworkError(firestoreWrapped), true);
  assert.equal(isPermissionDeniedError(firestoreWrapped), false);
  assert.equal(isPermanentAuthSessionError(firestoreWrapped), false);

  const authNet = Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
    code: 'auth/network-request-failed',
  });
  assert.equal(isTransientNetworkError(authNet), true);

  const unavailable = Object.assign(
    new Error('Failed to get document because the client is offline.'),
    { code: 'unavailable' }
  );
  assert.equal(isTransientNetworkError(unavailable), true);

  const permDenied = Object.assign(new Error('Missing or insufficient permissions.'), {
    code: 'permission-denied',
  });
  assert.equal(isPermissionDeniedError(permDenied), true);
  assert.equal(isTransientNetworkError(permDenied), false);

  const expired = Object.assign(new Error('Token expired'), {
    code: 'auth/user-token-expired',
  });
  assert.equal(isPermanentAuthSessionError(expired), true);
  assert.equal(isTransientNetworkError(expired), false);

  assert.equal(isBrowserOnline({ onLine: false }), false);
  assert.equal(isBrowserOnline({ onLine: true }), true);
  assert.equal(isBrowserOnline({}), true);
});

test('ensureFreshAuthToken short-circuits when offline without calling getIdToken', async () => {
  let calls = 0;
  const res = await ensureFreshAuthToken({
    isOnline: () => false,
    getIdToken: async () => {
      calls += 1;
      return 'tok';
    },
  });
  assert.deepEqual(res, { ok: false, kind: 'offline' });
  assert.equal(calls, 0);
});

test('ensureFreshAuthToken retries once on transient network blip and succeeds', async () => {
  let calls = 0;
  let sleptMs = 0;
  const res = await ensureFreshAuthToken({
    isOnline: () => true,
    maxRetries: 1,
    retryDelayMs: 500,
    sleep: async (ms) => {
      sleptMs += ms;
    },
    getIdToken: async () => {
      calls += 1;
      if (calls === 1) {
        throw Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
          code: 'auth/network-request-failed',
        });
      }
      return 'fresh-token';
    },
  });
  assert.deepEqual(res, { ok: true, token: 'fresh-token' });
  assert.equal(calls, 2);
  assert.equal(sleptMs, 500);
});

test('ensureFreshAuthToken returns network after exhausting retries and does not retry expired sessions', async () => {
  let netCalls = 0;
  const netRes = await ensureFreshAuthToken({
    isOnline: () => true,
    maxRetries: 1,
    retryDelayMs: 10,
    sleep: async () => {},
    getIdToken: async () => {
      netCalls += 1;
      throw Object.assign(new Error('auth/network-request-failed'), {
        code: 'auth/network-request-failed',
      });
    },
  });
  assert.equal(netRes.ok, false);
  if (!netRes.ok) assert.equal(netRes.kind, 'network');
  assert.equal(netCalls, 2);

  let expCalls = 0;
  const expRes = await ensureFreshAuthToken({
    isOnline: () => true,
    maxRetries: 2,
    sleep: async () => {},
    getIdToken: async () => {
      expCalls += 1;
      throw Object.assign(new Error('revoked'), { code: 'auth/token-revoked' });
    },
  });
  assert.equal(expRes.ok, false);
  if (!expRes.ok) assert.equal(expRes.kind, 'expired');
  assert.equal(expCalls, 1);

  // Stops immediately if device drops offline during retry sleep
  let online = true;
  let dropCalls = 0;
  const dropRes = await ensureFreshAuthToken({
    isOnline: () => online,
    maxRetries: 2,
    retryDelayMs: 10,
    sleep: async () => {
      online = false;
    },
    getIdToken: async () => {
      dropCalls += 1;
      throw Object.assign(new Error('auth/network-request-failed'), {
        code: 'auth/network-request-failed',
      });
    },
  });
  assert.equal(dropRes.ok, false);
  if (!dropRes.ok) assert.equal(dropRes.kind, 'offline');
  assert.equal(dropCalls, 1);
});

test('getFriendlyCloudSyncError produces clear Spanish copy for network, expired session, and auth domain errors', () => {
  const netMsg = getFriendlyCloudSyncError(
    Object.assign(new Error('auth/network-request-failed'), { code: 'auth/network-request-failed' })
  );
  assert.match(netMsg, /Sin conexión/i);

  const expiredMsg = getFriendlyCloudSyncError(
    Object.assign(new Error('expired'), { code: 'auth/user-token-expired' })
  );
  assert.match(expiredMsg, /sesión de Google venció/i);

  const domainMsg = getFriendlyCloudSyncError(
    Object.assign(new Error('unauthorized'), { code: 'auth/unauthorized-domain' }),
    { hostname: 'example.com' }
  );
  assert.match(domainMsg, /example\.com/);
});
