import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

/* Next 16 removed `next lint` and `next build` no longer lints, so this is
   the only lint pass: `npm run lint`, also run by CI. Errors fail it. */
export default defineConfig([
  ...nextVitals,
  {
    rules: {
      /* Kept as a warning, not fixed. Every component reads its saved state
         from localStorage in an effect after mount, so the server HTML and
         the first client render agree. useSyncExternalStore is the modern
         shape for that; moving to it is a refactor of its own. */
      "react-hooks/set-state-in-effect": "warn",
      /* Covers are other sites' URLs and the static export has no image
         optimizer (images.unoptimized in next.config.mjs), so next/image
         would add nothing a plain <img> lacks. */
      "@next/next/no-img-element": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "public/**", "data/**", ".claude/**"]),
]);
