/** The SDK key is unique per document. Only this adapter knows the stable keys
 * in sessionStorage, so SDK broadcasts never carry sessions between tabs. */
export function createTabAuthStorage(projectKey: string) {
  const documentId = crypto.randomUUID();
  const storageKey = `${projectKey}-document-${documentId}`;
  const prefix = `${projectKey}-tab-v1:`;
  const tabKey = prefix + 'id';
  const memory = new Map<string, string>();
  let storage: Storage | undefined;
  try {
    storage = window.sessionStorage;
    storage.setItem(prefix + 'probe', '');
    storage.removeItem(prefix + 'probe');
  } catch {
    storage = undefined;
  }

  function clearTab() {
    memory.clear();
    if (!storage) return;
    for (const key of Object.keys(storage)) {
      if (key.startsWith(prefix) && key !== tabKey) storage.removeItem(key);
    }
  }

  const ready = (async () => {
    if (!storage) return;
    // Discard legacy shared sessions instead of restoring one into multiple tabs.
    for (const key of [projectKey, projectKey + '-code-verifier', projectKey + '-user', 'beautyhub_remember_me']) {
      storage.removeItem(key);
      try { window.localStorage.removeItem(key); } catch { /* unavailable */ }
    }
    const savedId = storage.getItem(tabKey);
    if (navigator.locks) {
      const claim = (id: string) => new Promise<boolean>((resolve, reject) => {
        void navigator.locks.request(prefix + id, { ifAvailable: true }, async (lock) => {
          resolve(Boolean(lock));
          if (lock) {
            await new Promise<void>((release) => {
              window.addEventListener('pagehide', function onHide(event) {
                if (event.persisted) return;
                window.removeEventListener('pagehide', onHide);
                release();
              });
            });
          }
        }).catch(reject);
      });
      try {
        if (savedId && await claim(savedId)) return;
        clearTab();
        await claim(documentId);
        storage.setItem(tabKey, documentId);
        return;
      } catch {
        // Some embedded browsers expose Web Locks but deny access.
      }
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel(prefix + 'ownership');
        let tabId = savedId ?? documentId;
        let owned = !savedId;
        let conflict = false;
        channel.onmessage = ({ data }) => {
          if (data?.tabId !== tabId || data.documentId === documentId) return;
          if (data.type === 'probe' && (owned || documentId < data.documentId)) {
            channel.postMessage({ type: 'owned', tabId, documentId });
          }
          if (data.type === 'owned') conflict = true;
        };
        if (savedId) {
          channel.postMessage({ type: 'probe', tabId, documentId });
          await new Promise((resolve) => window.setTimeout(resolve, 150));
          if (conflict) {
            clearTab();
            tabId = documentId;
          }
        }
        owned = true;
        storage.setItem(tabKey, tabId);
        return;
      } catch {
        // Fall through when the browser blocks channels.
      }
    }
    // Without an ownership primitive, discard opener copies on new navigation.
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (window.opener && navigation?.type !== 'reload') clearTab();
    storage.setItem(tabKey, savedId ?? documentId);
  })();

  function tabStorageKey(key: string) {
    return prefix + 'auth' + key.slice(storageKey.length);
  }

  return {
    storageKey,
    async clear() { await ready; clearTab(); },
    storage: {
      async getItem(key: string) {
        await ready;
        return storage ? storage.getItem(tabStorageKey(key)) : memory.get(key) ?? null;
      },
      async setItem(key: string, value: string) {
        await ready;
        if (storage) storage.setItem(tabStorageKey(key), value);
        else memory.set(key, value);
      },
      async removeItem(key: string) {
        await ready;
        if (storage) storage.removeItem(tabStorageKey(key));
        else memory.delete(key);
      },
    },
  };
}
