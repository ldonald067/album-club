/* STATIC_EXPORT builds the static copy of the site, a folder of files for
   GitHub Pages with no server behind it. Only scripts/build-static.mjs sets
   it, in a scratch copy of the repo: see that script and docs/restart.md →
   the static copy. Without it this is the server build, unchanged. */
const staticExport = process.env.STATIC_EXPORT === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Hostnames only, no scheme or port; localhost is allowed already
  allowedDevOrigins: ["127.0.0.1"],
  ...(staticExport && {
    output: "export",
    // GitHub Pages serves a project's site under /<repo>
    basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
    // /archive/ as archive/index.html, which any static host serves
    trailingSlash: true,
    images: { unoptimized: true },
  }),
};

export default nextConfig;
