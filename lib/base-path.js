/* Where the site is served from. Empty on a server at a domain's root; the
   static copy on GitHub Pages lives under /album-club, so a root-relative
   path to a file in public/ has to carry that prefix
   (docs/restart.md → the static copy). next/link and the router add it to
   page links by themselves; this is for <img src>, script src and fetch. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** "/pixel-icons/x.svg" → "/album-club/pixel-icons/x.svg" on the static copy.
    Anything that is not a root-relative path comes back as it was. */
export const withBase = (path) =>
  typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? `${BASE_PATH}${path}`
    : path;
