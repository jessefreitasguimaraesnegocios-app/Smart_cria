import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTabAuthStorage } from './tabAuthStorage';

const project = 'sb-test-auth-token';

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('tab auth storage', () => {
  it('restores this tab after reload and ignores the legacy shared session', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    localStorage.setItem(project, 'legacy token');
    const first = createTabAuthStorage(project);
    expect(await first.storage.getItem(first.storageKey)).toBeNull();
    expect(localStorage.getItem(project)).toBeNull();

    await first.storage.setItem(first.storageKey, 'account A');
    await first.storage.setItem(first.storageKey + '-code-verifier', 'verifier A');
    const reloaded = createTabAuthStorage(project);
    expect(reloaded.storageKey).not.toBe(first.storageKey);
    expect(await reloaded.storage.getItem(reloaded.storageKey)).toBe('account A');
    expect(await reloaded.storage.getItem(reloaded.storageKey + '-code-verifier')).toBe('verifier A');
    await reloaded.clear();
    expect(await reloaded.storage.getItem(reloaded.storageKey)).toBeNull();
    expect(await reloaded.storage.getItem(reloaded.storageKey + '-code-verifier')).toBeNull();
  });

  it('discards the copied token and verifier when another tab owns the stored identity', async () => {
    sessionStorage.setItem(project + '-tab-v1:id', 'original');
    sessionStorage.setItem(project + '-tab-v1:auth', 'copied token');
    sessionStorage.setItem(project + '-tab-v1:auth-code-verifier', 'copied verifier');
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: async (name: string, _: unknown, callback: (lock: object | null) => Promise<void>) =>
        callback(name.endsWith(':original') ? null : {}) },
    });
    try {
      const duplicate = createTabAuthStorage(project);
      expect(await duplicate.storage.getItem(duplicate.storageKey)).toBeNull();
      expect(await duplicate.storage.getItem(duplicate.storageKey + '-code-verifier')).toBeNull();
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'locks', descriptor);
      else Reflect.deleteProperty(navigator, 'locks');
    }
  });
});
