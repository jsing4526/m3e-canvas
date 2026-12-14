// 极简静态服务器：把 out/ 目录以站点形式提供给浏览器
import http from "node:http";
import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
const PORT = Number(process.env.PORT || 8123);
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp4": "video/mp4",
};

function resolveFile(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  const abs = path.normalize(path.join(ROOT, p));
  if (!abs.startsWith(ROOT)) return null; // 防目录穿越
  const candidates = [abs, path.join(abs, "index.html"), abs + ".html"];
  for (const c of candidates) {
    try {
      const st = statSync(c);
      if (st.isFile()) return { file: c, size: st.size };
    } catch {}
  }
  return null;
}

const server = http.createServer((req, res) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url} ua=${(req.headers["user-agent"] || "").slice(0, 40)}`);
  const hit = resolveFile(req.url || "/");
  if (!hit) {
    const nf = path.join(ROOT, "404.html");
    try {
      const st = statSync(nf);
      res.writeHead(404, {
        "Content-Type": MIME[".html"],
        "Content-Length": st.size,
      });
      return createReadStream(nf).pipe(res);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("404");
    }
  }
  const type = MIME[path.extname(hit.file).toLowerCase()] || "application/octet-stream";
  const headers = {
    "Content-Type": type,
    "Content-Length": hit.size,
    "Cache-Control": hit.file.endsWith(".html") ? "no-cache" : "public, max-age=3600",
    "Service-Worker-Allowed": "/",
  };
  res.writeHead(200, headers);
  createReadStream(hit.file).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`m3e-canvas serving ${ROOT} at http://127.0.0.1:${PORT}/`);
});
