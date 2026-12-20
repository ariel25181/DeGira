import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_DURATION_24H_MS,
  clearActiveSession,
  clearSessionConfirmedInCurrentTab,
  getActiveSession,
  getSessionRemainingInfo,
  isSessionConfirmedInCurrentTab,
  markSessionConfirmedInCurrentTab,
  saveActiveSession,
  shouldPromptSessionResume,
} from './degiraSession.ts';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
  };
}

function withMockStorages(fn: (local: Storage, session: Storage) => void) {
  const origLocal = (globalThis as any).localStorage;
  const origSession = (globalThis as any).sessionStorage;
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  (globalThis as any).localStorage = local;
  (globalThis as any).sessionStorage = session;
  try {
    fn(local, session);
  } finally {
    (globalThis as any).localStorage = origLocal;
    (globalThis as any).sessionStorage = origSession;
  }
}

test('saveActiveSession persists 24h session and marks current tab confirmed until app reopen', () => {
  withMockStorages((_local, sessionStore) => {
    const saved = saveActiveSession({
      role: 'bar',
      userName: 'Bar Test 1',
      userEmail: 'bar1@degira.com.ar',
      remember24h: true,
    });

    assert.equal(saved.remember24h, true);
    assert.ok(saved.expiresAt && saved.expiresAt - saved.loginTimestamp === SESSION_DURATION_24H_MS);

    // Same open tab (e.g., F5 refresh) should NOT re-prompt
    assert.equal(isSessionConfirmedInCurrentTab(saved), true);
    assert.equal(
      shouldPromptSessionResume({
        session: saved,
        isConfirmedInTab: isSessionConfirmedInCurrentTab(saved),
      }),
      false
    );

    // Closing and reopening app clears sessionStorage while localStorage persists
    sessionStore.clear();
    const reopened = getActiveSession(saved.loginTimestamp + 60_000);
    assert.ok(reopened);
    assert.equal(isSessionConfirmedInCurrentTab(reopened), false);
    assert.equal(
      shouldPromptSessionResume({
        session: reopened,
        isConfirmedInTab: isSessionConfirmedInCurrentTab(reopened),
      }),
      true
    );

    // Confirming resume silences prompt for this tab again
    markSessionConfirmedInCurrentTab(reopened);
    assert.equal(isSessionConfirmedInCurrentTab(reopened), true);
    assert.equal(
      shouldPromptSessionResume({
        session: reopened,
        isConfirmedInTab: isSessionConfirmedInCurrentTab(reopened),
      }),
      false
    );

    // Deep links / autostart bypass prompt
    clearSessionConfirmedInCurrentTab();
    assert.equal(
      shouldPromptSessionResume({
        session: reopened,
        skipAutoPrompt: true,
        isConfirmedInTab: false,
      }),
      false
    );
  });
});

test('unchecked remember24h does not persist across app reopen and expired sessions clear storage', () => {
  withMockStorages((_local, sessionStore) => {
    const ephemeral = saveActiveSession({
      role: 'musico',
      userName: 'Músico Test 1',
      userEmail: 'musico1@degira.com.ar',
      remember24h: false,
    });
    assert.equal(ephemeral.expiresAt, null);
    sessionStore.clear();
    assert.equal(getActiveSession(), null);

    // Expired 24h session returns null and clears localStorage/sessionStorage
    const saved = saveActiveSession({
      role: 'espectador',
      userName: 'Usuario Público 1',
      userEmail: 'publico1@degira.com.ar',
      remember24h: true,
    });
    sessionStore.clear();
    assert.equal(getActiveSession((saved.expiresAt ?? 0) + 1), null);
    assert.equal(isSessionConfirmedInCurrentTab(saved), false);
  });
});

test('clearActiveSession clears both persisted session and current tab confirmation', () => {
  withMockStorages(() => {
    const saved = saveActiveSession({
      role: 'bar',
      userName: 'Bar Test 1',
      userEmail: 'bar1@degira.com.ar',
      remember24h: true,
    });
    assert.equal(isSessionConfirmedInCurrentTab(saved), true);
    clearActiveSession();
    assert.equal(getActiveSession(), null);
    assert.equal(isSessionConfirmedInCurrentTab(saved), false);
  });
});

test('getSessionRemainingInfo formats hours and minutes accurately', () => {
  const now = 1_700_000_000_000;
  const baseSession = {
    role: 'bar' as const,
    userName: 'Bar Test 1',
    userEmail: 'bar1@degira.com.ar',
    remember24h: true,
    loginTimestamp: now,
    expiresAt: now + 2 * 60 * 60_000 + 15 * 60_000,
  };
  assert.equal(getSessionRemainingInfo(baseSession, now).label, '2 h 15 min restantes');
  assert.equal(
    getSessionRemainingInfo({ ...baseSession, expiresAt: now + 3 * 60 * 60_000 }, now).label,
    '3 h restantes'
  );
  assert.equal(
    getSessionRemainingInfo({ ...baseSession, expiresAt: now + 45 * 60_000 }, now).label,
    '45 min restantes'
  );
  assert.equal(getSessionRemainingInfo({ ...baseSession, expiresAt: now - 1000 }, now).expired, true);
});
