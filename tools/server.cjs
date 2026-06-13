const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 4000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
};

function safeJoin(root, urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const normalized = decoded.replace(/\\/g, "/");
  const joined = path.join(root, normalized);
  const resolvedRoot = path.resolve(root);
  const resolvedJoined = path.resolve(joined);
  if (!resolvedJoined.startsWith(resolvedRoot)) return null;
  return resolvedJoined;
}

function send(res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, {
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    let reqPath = url.pathname;
    if (reqPath === "/") reqPath = "/index.html";

    const filePath = safeJoin(ROOT, reqPath);
    if (!filePath) return send(res, 400, "Bad request");

    fs.readFile(filePath, (err, data) => {
      if (err) return send(res, 404, "Not found");
      const ext = path.extname(filePath).toLowerCase();
      const type = MIME[ext] || "application/octet-stream";
      send(res, 200, data, { "Content-Type": type });
    });
  } catch (e) {
    send(res, 500, "Server error");
  }
});
// handle listen errors (e.g. port already in use)
server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    // eslint-disable-next-line no-console
    console.error(`Port ${PORT} is already in use. Stop the other process or set PORT env var.`);
    process.exit(1);
  }
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running at http://localhost:${PORT}`);
  // eslint-disable-next-line no-console
  console.log("Press Ctrl+C to stop.");
});

