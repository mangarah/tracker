// Logika bersama halaman, mock, dan tes. Mengikuti kontrak tracker-api.n8n.json.
export const PLATFORMS = {
  tiktok: { tab: "Sheet1", label: "TikTok", hosts: ["tiktok.com"] },
  youtube: { tab: "YouTube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  instagram: { tab: "Instagram", label: "Instagram", hosts: ["instagram.com"] }
};

export function platformInfo(platform) {
  return PLATFORMS[platform] || null;
}

export function text(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function pad(n) {
  return String(n).padStart(2, "0");
}

export function isoDate(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isoToday() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso, days) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return isoDate(new Date(Date.UTC(y, m - 1, d) + days * 86400000));
}

export function diffDays(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

// ID konten dari sebuah link, sama seperti yang dipakai API simpan.
export function contentId(platform, value) {
  const link = text(value);
  if (!link || link.length > 500 || /[\u0000- \u007f]/.test(link)) return null;
  const [, hostAsli, path, query = ""] =
    link.match(/^https:\/\/([a-z0-9.-]+)(\/[^?#]*)(\?[^#]*)?(?:#.*)?$/i) || [];
  if (!hostAsli) return null;

  const host = hostAsli.toLowerCase();
  const cocok = (re) => path.match(re)?.[1] ?? null;

  if (platform === "tiktok") {
    if (host === "vt.tiktok.com" || host === "vm.tiktok.com") return cocok(/^\/([\w-]+)\/?$/);
    if (!/^((www|m)\.)?tiktok\.com$/.test(host)) return null;
    return (
      cocok(/^\/@[\w.-]+\/(?:video|photo)\/(\d+)\/?$/) ??
      (host === "m.tiktok.com" ? null : cocok(/^\/t\/([\w-]+)\/?$/))
    );
  }

  if (platform === "youtube") {
    if (host === "youtu.be") return cocok(/^\/([\w-]{11})\/?$/);
    if (!/^((www|m)\.)?youtube\.com$/.test(host)) return null;
    if (path === "/watch") return query.match(/[?&]v=([\w-]{11})(?=&|$)/)?.[1] ?? null;
    return cocok(/^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/);
  }

  if (platform === "instagram") {
    if (!/^(www\.)?instagram\.com$/.test(host)) return null;
    return cocok(/^(?:\/[\w.]+)?\/(?:p|reel|reels|tv)\/([\w-]+)\/?$/);
  }

  return null;
}

export function validateLink(value) {
  const raw = text(value);
  if (!raw) return { ok: false, error: "Link kosong." };
  if (raw.length > 500) return { ok: false, error: "Link terlalu panjang." };
  if (/[\u0000- \u007f]/.test(raw)) return { ok: false, error: "Link tidak boleh memuat spasi." };

  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "Link tidak valid." };
  }
  if (url.protocol !== "https:") return { ok: false, error: "Link harus https." };
  if (url.username || url.password) return { ok: false, error: "Link tidak boleh memuat nama pengguna atau kata sandi." };
  return { ok: true, url: raw };
}

export function validateLinkForPlatform(value, platform) {
  const info = PLATFORMS[platform];
  if (!info) return { ok: false, error: "Platform tidak dikenal." };

  const link = validateLink(value);
  if (!link.ok) return link;

  const host = new URL(link.url).hostname.toLowerCase().replace(/^www\./, "");
  if (!info.hosts.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    return { ok: false, error: `Link bukan dari ${info.label}.` };
  }

  const id = contentId(platform, link.url);
  if (!id) {
    return { ok: false, error: "Link tidak dikenali. Pakai link video atau postingan dari platform ini, bukan link profil." };
  }
  return { ok: true, url: link.url, id };
}

export function validateKonten(body = {}) {
  const judul = text(body.judul).replace(/\s+/g, " ");
  const pilar = text(body.pilar).replace(/\s+/g, " ");
  const tanggal = typeof body.tanggal === "string" ? body.tanggal : "";

  if (!judul || judul.length > 150) return { ok: false, error: "Judul wajib diisi, paling panjang 150 huruf." };
  if (!pilar || pilar.length > 50) return { ok: false, error: "Pilar wajib diisi, paling panjang 50 huruf." };
  if (!/^20[2-9]\d-\d\d-\d\d$/.test(tanggal)) return { ok: false, error: "Tanggal upload tidak valid." };
  const ms = Date.parse(tanggal);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== tanggal) {
    return { ok: false, error: "Tanggal upload tidak valid." };
  }
  return { ok: true, value: { judul, pilar, tanggal } };
}

export function engagementRate(snapshot) {
  if (!snapshot || typeof snapshot.views !== "number" || snapshot.views <= 0) return null;
  const parts = [snapshot.likes, snapshot.komentar, snapshot.share, snapshot.saves].filter(
    (value) => typeof value === "number"
  );
  if (!parts.length) return null;
  return (parts.reduce((sum, value) => sum + value, 0) / snapshot.views) * 100;
}

export function normalizeContent(item) {
  const live = item.live || null;
  return {
    no: item.no,
    judul: text(item.judul),
    pilar: text(item.pilar),
    tanggalUpload: item.tanggal || null,
    batasLink: item.batasLink || null,
    link: text(item.link),
    catatan: text(item.catatan),
    followersAwal: item.followersAwal ?? null,
    j6: item.j6 || null,
    j24: item.j24 || null,
    h7: item.h7 || null,
    live,
    views6h: item.j6?.views ?? null,
    views24h: item.j24?.views ?? null,
    views7d: item.h7?.views ?? null,
    liveViews: live?.views ?? null,
    er: engagementRate(item.h7),
    liveUpdatedAt: live?.diperbarui || ""
  };
}

export function normalizeData(raw) {
  const source = raw && typeof raw === "object" ? raw.platform || {} : {};
  const tabs = Object.entries(PLATFORMS).map(([platform, info]) => {
    const entry = source[platform] || {};
    const contents = Array.isArray(entry.konten) ? entry.konten.map(normalizeContent) : [];
    return {
      platform,
      tab: info.tab,
      contents,
      lastLiveAt: lastLiveAt(contents),
      error: entry.error || null
    };
  });
  return { tabs, updatedAt: raw?.diambil || null };
}

export function buildNeedLink(contents, today = isoToday()) {
  return contents
    .filter((c) => !c.link)
    .map((c) => {
      const deadline = c.batasLink || (c.tanggalUpload ? addDays(c.tanggalUpload, 8) : null);
      if (!deadline) return { ...c, deadline: null, daysLeft: null, overdue: false };
      const daysLeft = diffDays(today, deadline);
      return { ...c, deadline, daysLeft, overdue: daysLeft < 0 };
    })
    .sort((a, b) => {
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return a.deadline.localeCompare(b.deadline);
    });
}

export function buildDashboard(contents) {
  const withViews = contents.filter((c) => c.views7d !== null);
  const views7d = withViews.reduce((sum, c) => sum + c.views7d, 0);
  const erValues = contents.map((c) => c.er).filter((v) => v !== null);
  const er = erValues.length ? erValues.reduce((sum, v) => sum + v, 0) / erValues.length : null;

  const byPilar = new Map();
  for (const c of contents) {
    const key = c.pilar || "Tanpa pilar";
    const bucket = byPilar.get(key) || { pilar: key, count: 0, views: 0, withViews: 0 };
    bucket.count += 1;
    if (c.views7d !== null) {
      bucket.views += c.views7d;
      bucket.withViews += 1;
    }
    byPilar.set(key, bucket);
  }
  const perPilar = [...byPilar.values()]
    .map((b) => ({ pilar: b.pilar, count: b.count, avgViews7d: b.withViews ? b.views / b.withViews : null }))
    .sort((a, b) => (b.avgViews7d ?? -1) - (a.avgViews7d ?? -1));

  const ranked = [...withViews].sort((a, b) => b.views7d - a.views7d);
  return {
    total: contents.length,
    withLink: contents.filter((c) => c.link).length,
    views7d,
    er,
    top3: ranked.slice(0, 3),
    chart: ranked.slice(0, 12),
    perPilar
  };
}

export function lastLiveAt(contents) {
  let best = null;
  let bestTime = -Infinity;
  for (const c of contents) {
    if (!c.liveUpdatedAt) continue;
    const t = Date.parse(String(c.liveUpdatedAt).replace(" ", "T"));
    if (!Number.isNaN(t) && t > bestTime) {
      bestTime = t;
      best = c.liveUpdatedAt;
    }
  }
  return best;
}
