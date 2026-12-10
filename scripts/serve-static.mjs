/**
 * Serve out/ the way GitHub Pages does, to try the static copy locally
 * (docs/restart.md → the static copy): under BASE_PATH, a folder answers with
 * its index.html, and anything missing gets 404.html with a 404.
 *
 *   node scripts/serve-static.mjs /album-club   # or BASE_PATH=…; PORT, default 4173
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve("out");
const base = (process.argv[2] || process.env.BASE_PATH || "").replace(
  /\/$/,
  "",
);
const port = Number(process.env.PORT || 4173);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

const fileFor = (urlPath) => {
  if (!urlPath.startsWith(`${base}/`) && urlPath !== base) return null;
  const rel = decodeURIComponent(urlPath.slice(base.length)) || "/";
  let file = path.join(root, rel);
  if (!file.startsWith(root)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    file = path.join(file, "index.html");
  }
  return fs.existsSync(file) ? file : null;
};

http
  .createServer((req, res) => {
    const urlPath = new URL(req.url, "http://local").pathname;
    const file = fileFor(urlPath);
    const status = file ? 200 : 404;
    const body = file || path.join(root, "404.html");
    res.writeHead(status, {
      "Content-Type": TYPES[path.extname(body)] || "application/octet-stream",
    });
    fs.createReadStream(body).pipe(res);
  })
  .listen(port, () =>
    console.log(`Static copy at http://localhost:${port}${base}/`),
  );
