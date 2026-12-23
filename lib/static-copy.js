/* Whether this is the static copy (docs/restart.md → the static copy), where
   nobody else's vote can ever arrive. Copy that promises "the room" reads
   this. Set by scripts/build-static.mjs and inlined at build time. */
export const STATIC_COPY = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
