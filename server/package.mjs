import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const root = "dist/client";
const paths = fs
  .readdirSync(root, { recursive: true })
  .filter((p) => fs.statSync(path.join(root, p)).isFile())
  .map((p) => "/" + p.replaceAll("\\", "/"));
const hash = crypto.createHash("sha256");
for (const p of paths) hash.update(fs.readFileSync(root + p));
const cache = "yaad-" + hash.digest("hex").slice(0, 12);
fs.writeFileSync(
  root + "/sw.js",
  `const cache=${JSON.stringify(cache)};self.addEventListener('install',e=>{e.waitUntil(caches.open(cache).then(c=>c.addAll(${JSON.stringify(["/", ...paths])})).then(()=>self.skipWaiting()))});self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('yaad-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;e.respondWith(caches.open(cache).then(async c=>await c.match(e.request,{ignoreVary:true})||(e.request.mode==='navigate'?await c.match('/index.html'):await fetch(e.request))))});self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>list[0]?list[0].focus():clients.openWindow('/')))})`,
);
paths.push("/sw.js");
const mime = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const assets = Object.fromEntries(
  paths.map((p) => [
    p,
    [
      mime[path.extname(p)] || "application/octet-stream",
      fs.readFileSync(root + p).toString("base64"),
    ],
  ]),
);
fs.mkdirSync("dist/server", { recursive: true });
fs.writeFileSync(
  "dist/server/index.js",
  fs.readFileSync("server/api.mjs", "utf8") +
    "\nconst assets=" +
    JSON.stringify(assets) +
    `;export default {async fetch(req,env){let p=new URL(req.url).pathname;if(p==='/api/gemini')return api(req,env);const item=assets[p==='/'?'/index.html':p];if(!item)return new Response('Missing',{status:404});return new Response(Uint8Array.from(atob(item[1]),c=>c.charCodeAt(0)),{headers:{'content-type':item[0],'cache-control':'no-cache'}})}}`,
);
fs.mkdirSync("dist/.openai", { recursive: true });
if (fs.existsSync(".openai/hosting.json"))
  fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
