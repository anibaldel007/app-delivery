import "@testing-library/jest-dom/vitest";

// Node 22 exposes a partial `localStorage` stub that shadows jsdom's Storage in
// Vitest. Provide a complete in-memory implementation for the store tests.
const memory = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  writable: true,
  value: {
    get length() {
      return memory.size;
    },
    clear: () => memory.clear(),
    getItem: (key: string) => memory.get(key) ?? null,
    key: (index: number) => [...memory.keys()][index] ?? null,
    removeItem: (key: string) => memory.delete(key),
    setItem: (key: string, value: string) => memory.set(key, String(value)),
  },
});

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
