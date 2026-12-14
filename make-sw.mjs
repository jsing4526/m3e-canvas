// 为静态产物生成 service worker（离线可用），并在 HTML 里注册
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "out");
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push("/" + path.relative(OUT, full).split(path.sep).join("/"));
  }
  return acc;
}

const files = walk(OUT).filter((f) => f !== "/sw.js");
const precache = files.map((f) => base + f);

const sw = `const CACHE = "m3e-canvas-v1";
const PRECACHE = ${JSON.stringify(precache, null, 2)};

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function pick(pathname) {
  return [pathname, pathname.replace(/\\/$/, "") + "/index.html", pathname + "/index.html", pathname + ".html"];
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      for (const k of pick(url.pathname)) {
        const hit = await cache.match(k);
        if (hit) return hit;
      }
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        if (req.mode === "navigate") {
          const shell = await cache.match("${base}/index.html") || await cache.match("${base}/");
          if (shell) return shell;
        }
        throw err;
      }
    })
  );
});
`;

writeFileSync(path.join(OUT, "sw.js"), sw);

const register = `<script>if("serviceWorker" in navigator){addEventListener("load",function(){navigator.serviceWorker.register("${base}/sw.js",{scope:"${base}/"}).catch(function(){})})}</script>`;

let patched = 0;
for (const f of files.filter((x) => x.endsWith(".html"))) {
  const p = path.join(OUT, f);
  let html = readFileSync(p, "utf8");
  if (html.includes("serviceWorker.register")) continue;
  html = html.replace("</head>", register + "</head>");
  writeFileSync(p, html);
  patched++;
}

console.log(`sw.js written: ${precache.length} files precached, ${patched} html patched`);
