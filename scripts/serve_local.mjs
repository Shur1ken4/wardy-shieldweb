// Zero-dependency local static server for Wardy ShieldWeb & Meridian Market.
// Mirrors production _headers rules: sends Access-Control-Allow-Origin: * on all
// public agent artifacts (.json, .well-known/*, scenarios/*), applies sandbox-worker.js
// CSP, and never blocks bridge/ iframe loading.
//
// Usage:
//   node scripts/serve_local.mjs shieldweb --port 8080 --open-as 127.0.0.1
//   node scripts/serve_local.mjs demo-merchant --port 8081 --open-as localhost

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jsonld": "application/ld+json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const CORS_PATHS = new Set([
  "/agent-manifest.json",
  "/links.json",
  "/agent-mcp.json",
  "/otari-routing-policy.json",
]);

function needsCors(pathname) {
  return (
    CORS_PATHS.has(pathname) ||
    pathname.endsWith(".network.json") ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/scenarios/")
  );
}

const args = process.argv.slice(2);
const dirArg = args[0];
if (!dirArg) {
  console.error("Usage: node scripts/serve_local.mjs <folder> [--port 8080] [--open-as 127.0.0.1] [--host 127.0.0.1]");
  process.exit(1);
}

let port = 8080;
let host = "127.0.0.1";
let openAs = null;
for (let i = 1; i < args.length; i += 1) {
  if (args[i] === "--port" && args[i + 1]) port = Number(args[++i]);
  else if (args[i] === "--host" && args[i + 1]) host = args[++i];
  else if (args[i] === "--open-as" && args[i + 1]) openAs = args[++i];
}

const rootDir = path.resolve(dirArg);

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", `http://${host}:${port}`);
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (req.method === "OPTIONS" && needsCors(pathname)) {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "*",
      });
      res.end();
      return;
    }

    if (pathname.endsWith("/")) {
      pathname += "index.html";
    }
    const targetPath = path.resolve(rootDir, `.${pathname}`);
    if (!targetPath.startsWith(rootDir + path.sep) && targetPath !== rootDir) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    let finalPath = targetPath;
    const info = await stat(finalPath).catch(() => null);
    if (!info || info.isDirectory()) {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        ...(needsCors(pathname) ? { "Access-Control-Allow-Origin": "*" } : {}),
      });
      res.end("Not found");
      return;
    }

    const ext = path.extname(finalPath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    };
    if (needsCors(pathname)) {
      headers["Access-Control-Allow-Origin"] = "*";
    }
    if (pathname === "/runtime/sandbox-worker.js") {
      headers["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    }

    const body = await readFile(finalPath);
    res.writeHead(200, headers);
    if (req.method === "HEAD") res.end();
    else res.end(body);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Server error: ${err.message}`);
  }
});

server.listen(port, host, () => {
  const displayHost = openAs || host;
  console.log(`Open http://${displayHost}:${port}/`);
});
