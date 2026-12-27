import '@testing-library/jest-dom'

// Node 26+ exposes a stubbed global localStorage unless --localstorage-file is passed,
// which can shadow jsdom's implementation in Vitest 2. Provide an in-memory fallback.
if (typeof window !== 'undefined' && typeof window.localStorage?.getItem !== 'function') {
  const store = new Map<string, string>()
  const memoryStorage: Storage = {
    get length() {
      return store.size
    },
    clear: () => {
      store.clear()
    },
    getItem: (key: string) => store.get(String(key)) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(String(key))
    },
    setItem: (key: string, value: string) => {
      store.set(String(key), String(value))
    },
  }
  Object.defineProperty(window, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  })
}

if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
  // JSDOM logs "Not implemented: window.scrollTo" on route transitions in SmoothScrollProvider.
  window.scrollTo = () => {}
}
