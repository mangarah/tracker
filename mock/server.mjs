// Server demo lokal yang meniru kontrak tracker-api.n8n.json.
// Jalankan: npm run mock  ->  http://localhost:8787
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PLATFORMS, platformInfo, contentId, validateKonten } from "../public/core.js";
import { buildPlatforms, toApi } from "./sample.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "..", "public");
const PORT = Number(process.env.PORT || 8787);
const USER = process.env.TRACKER_USER || "kazokuu";
const PASS = process.env.TRACKER_PASS || "kazoku123";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon"
};

function cors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
}

function json(req, res, status, data) {
  cors(req, res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 65536) reject(new Error("Body terlalu besar."));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Body bukan JSON."));
      }
    });
    req.on("error", reject);
  });
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  const file = path.resolve(PUBLIC, rel);
  if (!file.startsWith(path.resolve(PUBLIC))) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

function hasNumbers(row) {
  return Boolean(row.followersAwal) || [row.j6, row.j24, row.h7, row.live].some(Boolean);
}

function clean(value) {
  return typeof value === "string" ? value.replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim() : "";
}

export function createServer({ user = USER, pass = PASS } = {}) {
  const state = buildPlatforms();

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (req.method === "OPTIONS") {
      cors(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (!pathname.startsWith("/tracker/")) {
      await serveStatic(req, res, pathname);
      return;
    }

    const pair = req.headers.authorization || "";
    const okAuth =
      pair.startsWith("Basic ") &&
      Buffer.from(pair.slice(6), "base64").toString("utf8") === `${user}:${pass}`;
    if (!okAuth) {
      cors(req, res);
      res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Tracker"' });
      res.end(JSON.stringify({ ok: false, pesan: "Perlu masuk." }));
      return;
    }

    try {
      if (req.method === "GET" && pathname === "/tracker/data") {
        return json(req, res, 200, {
          diambil: new Date().toISOString(),
          platform: Object.fromEntries(
            Object.keys(PLATFORMS).map((platform) => [platform, { konten: toApi(state[platform].rows) }])
          )
        });
      }

      if (req.method === "POST" && pathname === "/tracker/simpan") {
        if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] || "")) {
          return json(req, res, 415, { ok: false, pesan: "Permintaan harus berupa JSON" });
        }

        const body = await readBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return json(req, res, 400, { ok: false, pesan: "Permintaan tidak valid" });
        }
        if (body.aksi !== "link" && body.aksi !== "konten") {
          return json(req, res, 400, { ok: false, pesan: "Aksi tidak dikenal" });
        }
        if (!platformInfo(body.platform)) {
          return json(req, res, 400, { ok: false, pesan: "Platform tidak dikenal" });
        }

        const rows = state[body.platform].rows;

        if (body.aksi === "konten") {
          const valid = validateKonten(body);
          if (!valid.ok) return json(req, res, 400, { ok: false, pesan: valid.error });

          const last = rows.reduce(
            (found, row, index) => (row.judul || row.pilar || row.tanggal || row.link ? index : found),
            -1
          );
          const next = rows[last + 1];
          if (!next) return json(req, res, 409, { ok: false, pesan: "Nomor di tab ini sudah habis" });

          next.judul = valid.value.judul;
          next.pilar = valid.value.pilar;
          next.tanggal = valid.value.tanggal;
          return json(req, res, 200, {
            ok: true,
            no: next.no,
            pesan: `Konten No ${next.no} ditambahkan`
          });
        }

        if (!Number.isInteger(body.no) || body.no < 1) {
          return json(req, res, 400, { ok: false, pesan: "Nomor konten tidak valid" });
        }
        const link = typeof body.link === "string" ? body.link.trim() : "";
        const id = contentId(body.platform, link);
        if (!id) {
          return json(req, res, 400, {
            ok: false,
            pesan: "Link tidak dikenali. Pakai link video atau postingan dari platform ini, bukan link profil"
          });
        }

        const target = rows.find((row) => row.no === body.no && (row.judul || row.link));
        if (!target) {
          return json(req, res, 404, {
            ok: false,
            pesan: `Konten No ${body.no} belum ada. Tambahkan kontennya dulu`
          });
        }
        if (target.link === link) {
          return json(req, res, 200, { ok: true, no: body.no, pesan: "Link ini sudah tersimpan" });
        }

        const duplicate = rows.find(
          (row) =>
            row !== target &&
            row.link &&
            (contentId(body.platform, row.link) ?? row.link) === id
        );
        if (duplicate) {
          return json(req, res, 409, { ok: false, pesan: `Link ini sudah dipakai di No ${duplicate.no}` });
        }

        if (target.link && !(body.ganti === true && body.linkLama === target.link)) {
          return json(req, res, 409, {
            ok: false,
            pesan: `No ${body.no} sudah punya link`,
            perluKonfirmasi: true,
            linkLama: target.link,
            adaAngka: hasNumbers(target)
          });
        }

        target.link = link;
        return json(req, res, 200, {
          ok: true,
          no: body.no,
          pesan: `Link No ${body.no} tersimpan. Angka diisi bot pada putaran berikutnya`
        });
      }

      return json(req, res, 404, { ok: false, pesan: "Endpoint tidak ada" });
    } catch (error) {
      return json(req, res, 400, { ok: false, pesan: error.message || "Permintaan gagal" });
    }
  });
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  createServer().listen(PORT, () => {
    console.log(`Mock tracker: http://localhost:${PORT}`);
    console.log(`Login demo: ${USER} / ${PASS}`);
  });
}
