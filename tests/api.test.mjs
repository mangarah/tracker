import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "../mock/server.mjs";

let server;
let base;
const auth = { Authorization: `Basic ${Buffer.from("kazokuu:kazoku123").toString("base64")}` };

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function get(path, headers = auth) {
  return fetch(`${base}${path}`, { headers });
}

function post(body, headers = {}) {
  return fetch(`${base}/tracker/simpan`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body)
  });
}

test("tanpa login data ditolak", async () => {
  const res = await get("/tracker/data", {});
  assert.equal(res.status, 401);
});

test("GET data berisi tiga tab dengan bentuk API asli", async () => {
  const res = await get("/tracker/data");
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.ok(data.diambil);
  assert.deepEqual(Object.keys(data.platform).sort(), ["instagram", "tiktok", "youtube"]);
  assert.equal(data.platform.tiktok.konten.length, 43);
  assert.equal(data.platform.youtube.konten.length, 8);
  assert.equal(data.platform.instagram.konten.length, 6);

  const no4 = data.platform.tiktok.konten.find((c) => c.no === 4);
  assert.equal(no4.h7.views, 17484);
  assert.equal(no4.live.diperbarui, "2026-11-30 06:05");
  assert.equal(no4.batasLink, "2026-11-21");
});

test("link platform lain ditolak", async () => {
  const res = await post({
    aksi: "link",
    platform: "youtube",
    no: 5,
    link: "https://www.tiktok.com/@a/video/1"
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.ok, false);
  assert.match(data.pesan, /tidak dikenali/);
});

test("link YouTube disimpan ke No yang benar", async () => {
  const res = await post({
    aksi: "link",
    platform: "youtube",
    no: 5,
    link: "https://youtu.be/abcdefghij5"
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.no, 5);

  const again = await post({
    aksi: "link",
    platform: "youtube",
    no: 5,
    link: "https://youtu.be/abcdefghij5"
  });
  assert.equal(again.status, 200);
  assert.match((await again.json()).pesan, /sudah tersimpan/);
});

test("link ganda ditolak", async () => {
  const res = await post({
    aksi: "link",
    platform: "youtube",
    no: 2,
    link: "https://youtu.be/abcdefghij1"
  });
  assert.equal(res.status, 409);
  const data = await res.json();
  assert.match(data.pesan, /sudah dipakai di No 1/);
});

test("ganti link butuh konfirmasi dan linkLama", async () => {
  const first = await post({
    aksi: "link",
    platform: "youtube",
    no: 1,
    link: "https://youtu.be/abcdefghij9"
  });
  assert.equal(first.status, 409);
  const conflict = await first.json();
  assert.equal(conflict.perluKonfirmasi, true);
  assert.equal(conflict.linkLama, "https://youtu.be/abcdefghij1");
  assert.equal(conflict.adaAngka, true);

  const second = await post({
    aksi: "link",
    platform: "youtube",
    no: 1,
    link: "https://youtu.be/abcdefghij9",
    ganti: true,
    linkLama: conflict.linkLama
  });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).ok, true);
});

test("konten baru masuk setelah baris terakhir", async () => {
  const res = await post({
    aksi: "konten",
    platform: "instagram",
    judul: "Konten baru",
    pilar: "Promo",
    tanggal: "2026-12-01"
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.no, 7);
  assert.match(data.pesan, /Konten No 7 ditambahkan/);

  const feed = await (await get("/tracker/data")).json();
  assert.equal(feed.platform.instagram.konten.length, 7);
  assert.equal(feed.platform.instagram.konten[6].judul, "Konten baru");
});

test("konten divalidasi dan harus JSON", async () => {
  const long = await post({
    aksi: "konten",
    platform: "tiktok",
    judul: "a".repeat(151),
    pilar: "Promo",
    tanggal: "2026-12-01"
  });
  assert.equal(long.status, 400);

  const plain = await fetch(`${base}/tracker/simpan`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "text/plain" },
    body: "x"
  });
  assert.equal(plain.status, 415);
});

test("workflow API asli memakai dua endpoint dan tiga tab", async () => {
  const wf = JSON.parse(await readFile(new URL("../tracker-api.n8n.json", import.meta.url), "utf8"));
  const paths = wf.nodes
    .filter((n) => n.type === "n8n-nodes-base.webhook")
    .map((n) => `${n.parameters.httpMethod} ${n.parameters.path}`)
    .sort();
  assert.deepEqual(paths, ["GET tracker/data", "POST tracker/simpan"]);

  const httpNodes = wf.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest");
  assert.equal(httpNodes.length, 3);
  assert.ok(httpNodes.some((n) => n.parameters.url.includes("batchGet")));
  assert.ok(httpNodes.some((n) => n.parameters.url.includes(":batchUpdate")));
  assert.ok(wf.nodes.some((n) => n.parameters.jsCode?.includes("'Sheet1'")));
  assert.ok(wf.nodes.some((n) => n.parameters.jsCode?.includes("'YouTube'")));
  assert.ok(wf.nodes.some((n) => n.parameters.jsCode?.includes("'Instagram'")));
});
