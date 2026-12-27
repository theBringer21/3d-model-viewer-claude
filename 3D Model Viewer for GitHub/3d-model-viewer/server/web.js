// Serves the viewer page and the models, to this computer only.
import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream";

export const PORT = 47615;
const ORIGIN = `http://localhost:${PORT}`;
const APP_NAME = "3d-model-viewer";
const RETRY_MS = 5000;

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm", ".glb": "model/gltf-binary",
  // Browsers refuse pictures that are not labelled as pictures.
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp",
};

export const viewerUrl = (modelId) => ORIGIN + "/" + (modelId ? "#" + encodeURIComponent(modelId) : "");

function sendJson(res, value) {
  res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

async function sendFile(res, file) {
  const info = file && (await stat(file).catch(() => null));
  if (!info?.isFile()) return void res.writeHead(404).end("Not found");
  res.writeHead(200, {
    "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": info.size,
    "Cache-Control": "no-cache",
  });
  pipeline(createReadStream(file), res, () => {}); // the window may close mid-download
}

export function createWebServer(library, pageFolder) {
  const pageFile = (pathname) => {
    const file = path.join(pageFolder, pathname === "/" ? "index.html" : pathname);
    return file.startsWith(pageFolder + path.sep) ? file : null;
  };

  async function handle(req, res) {
    // Refuse other sites that try to reach the viewer through the browser.
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return void res.writeHead(403).end();
    if (req.method !== "GET") return void res.writeHead(405).end();
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");

    const pathname = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
    if (pathname === "/api/about") return sendJson(res, { app: APP_NAME });
    if (pathname === "/api/models") return sendJson(res, await library.list());
    if (pathname.startsWith("/models/")) return sendFile(res, library.fileFor(pathname.slice("/models/".length)));
    return sendFile(res, pageFile(pathname));
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => (res.headersSent ? res.destroy() : res.writeHead(400).end()));
  });

  // Claude can run two copies of an extension. One serves; the other waits to take over.
  const listen = () => server.listen(PORT, "127.0.0.1");
  server.on("error", () => setTimeout(listen, RETRY_MS));
  listen();
}

/** True once this viewer (from any copy of the extension) answers on its address. */
export async function isViewerRunning() {
  const about = await fetch(`http://127.0.0.1:${PORT}/api/about`).then((r) => r.json()).catch(() => null);
  return about?.app === APP_NAME;
}
