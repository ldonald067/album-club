/* Storage for browsers that block it.

   With site data blocked, touching window.localStorage throws. ForumPage
   reads it in a dozen effects, and one throw in an effect takes the page to
   the error card (app/error.js), so those visitors got no site at all.
   Wrapping every read would have to be remembered in every new one, so the
   page is given somewhere to write instead: the same interface, kept in
   memory until the page is closed. Votes and rounds work and then are
   forgotten, which is what blocking storage asks for. The visitor has to be
   told, though: writes succeed here, so nothing fails to say it for us. Ask
   isTemporary() wherever the page claims to have kept something.

   Only blocked storage is replaced. Storage that is full still reads, and
   swapping it out would hide a visitor's own history from them. */

export function memoryStorage() {
  const items = new Map();
  return {
    temporary: true,
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (key) => items.get(String(key)) ?? null,
    setItem: (key, value) => void items.set(String(key), String(value)),
    removeItem: (key) => void items.delete(String(key)),
    clear: () => items.clear(),
  };
}

/** Whether `storage` is the stand-in, so what it holds goes with the page. */
export const isTemporary = (storage) => storage?.temporary === true;

/** Put a memory-only stand-in where `win` blocks storage. Idempotent, and a
    no-op on the server. */
export function installStorageFallback(
  win = typeof window === "undefined" ? undefined : window,
) {
  if (!win) return;
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      // Throws when blocked; null where the browser has switched it off
      if (win[name]) continue;
    } catch {
      // Blocked: replaced below
    }
    try {
      Object.defineProperty(win, name, {
        value: memoryStorage(),
        configurable: true,
      });
    } catch {
      // Not replaceable here; the error card is still the fallback
    }
  }
}
