import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import healthHandler from "./api/health.mjs";
import corpusHandler from "./api/corpus.mjs";
import ingestHandler from "./api/ingest.mjs";
import chatHandler from "./api/chat.mjs";
import evalHandler from "./api/eval.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function wrapRes(nodeRes) {
  const wrapped = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      nodeRes.writeHead(this.statusCode, { "Content-Type": "application/json; charset=utf-8" });
      nodeRes.end(JSON.stringify(payload));
    }
  };
  return wrapped;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname.startsWith("/api/")) {
    try {
      req.body = req.method === "POST" ? await readJsonBody(req) : {};
      const wrapped = wrapRes(res);
      if (pathname === "/api/health") return await healthHandler(req, wrapped);
      if (pathname === "/api/corpus") return await corpusHandler(req, wrapped);
      if (pathname === "/api/ingest") return await ingestHandler(req, wrapped);
      if (pathname === "/api/chat") return await chatHandler(req, wrapped);
      if (pathname === "/api/eval") return await evalHandler(req, wrapped);
      return wrapped.status(404).json({ error: "API route not found" });
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
      return;
    }
  }

  let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`ScholarRAG running at http://127.0.0.1:${PORT}`);
});
