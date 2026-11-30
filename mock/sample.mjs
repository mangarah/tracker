import { addDays, PLATFORMS } from "../public/core.js";

const PILAR = ["Edukasi", "Hiburan", "Komunitas", "Promo"];
const TOPIK = {
  tiktok: [
    "Tips rank Mobile Legends",
    "Highlight turnamen mingguan",
    "Review skin baru",
    "Tutorial aim Valorant",
    "Keseruan nobar komunitas",
    "Reaksi update patch",
    "Challenge 24 jam",
    "Behind the scene roster",
    "Panduan hero support",
    "Kuis berhadiah diamond",
    "Sorotan clip penonton",
    "Promo merchandise"
  ],
  youtube: [
    "Review lengkap patch baru",
    "Turnamen akbar akhir pekan",
    "Panduan rank untuk pemula",
    "Dokumenter roster Kazoku"
  ],
  instagram: [
    "Reels momen turnamen",
    "Foto behind the scene",
    "Kuis story mingguan",
    "Sorotan komunitas"
  ]
};

const CONFIG = {
  tiktok: { count: 43, linked: [4, 33], upload: "2026-11-01", step: 3, liveAt: "2026-11-30 06:05" },
  youtube: { count: 8, linked: [1, 3], upload: "2026-11-12", step: 2, liveAt: "2026-11-30 05:10" },
  instagram: { count: 6, linked: [2, 5], upload: "2026-11-18", step: 1, liveAt: "2026-11-29 22:00" }
};

const ERRORS = {
  tiktok: { 7: "Error: video tidak ditemukan", 19: "Error: token Instagram belum diisi" },
  youtube: { 6: "Error: YouTube API key belum diisi" },
  instagram: { 4: "Error: token Instagram belum diisi" }
};

function emptyRow(no) {
  return {
    no,
    judul: "",
    pilar: "",
    tanggal: null,
    link: "",
    catatan: "",
    followersAwal: null,
    j6: null,
    j24: null,
    h7: null,
    live: null
  };
}

function viewsFor(platform, no) {
  if (platform === "tiktok") return 12000 + ((no * 1371) % 90000);
  if (platform === "youtube") return 26000 - no * 1000;
  return 13000 - no * 500;
}

function linkFor(platform, no) {
  if (platform === "tiktok") {
    return no === 4
      ? "https://www.tiktok.com/@kazoku/video/7300000000000000004"
      : `https://www.tiktok.com/@kazoku/video/73000000000000000${no}`;
  }
  if (platform === "youtube") return `https://youtu.be/abcdefghij${no}`;
  return `https://www.instagram.com/reel/kazokuIG${no}`;
}

function snapshot(views, platform) {
  return {
    views,
    likes: Math.round(views * 0.04),
    komentar: Math.round(views * 0.005),
    share: platform === "youtube" ? null : Math.round(views * 0.002),
    saves: platform === "tiktok" || platform === "youtube" ? null : Math.round(views * 0.001),
    followers: 0
  };
}

export function buildRows(platform) {
  const config = CONFIG[platform];
  if (!config) throw new Error(`Platform tidak dikenal: ${platform}`);

  const rows = Array.from({ length: 100 }, (_, index) => emptyRow(index + 1));
  const topics = TOPIK[platform];

  for (let no = 1; no <= config.count; no++) {
    const row = rows[no - 1];
    row.judul = `${topics[no % topics.length]} #${no}`;
    row.pilar = PILAR[no % PILAR.length];
    row.tanggal = addDays(config.upload, (no * config.step) % (platform === "tiktok" ? 28 : 16));

    if (config.linked.includes(no)) {
      const views = viewsFor(platform, no);
      row.link = linkFor(platform, no);
      row.followersAwal = platform === "tiktok" ? 1200 + no * 10 : null;
      row.j6 = snapshot(Math.round(views * 0.28), platform);
      row.j24 = snapshot(Math.round(views * 0.61), platform);
      row.h7 = snapshot(views, platform);
      row.live = { ...snapshot(views + 4500, platform), diperbarui: config.liveAt };
    }

    const error = ERRORS[platform][no];
    if (error) row.catatan = error;
  }

  return rows;
}

export function toApi(rows) {
  return rows
    .filter((row) => row.judul || row.link)
    .map((row) => ({
      no: row.no,
      judul: row.judul,
      pilar: row.pilar,
      tanggal: row.tanggal,
      batasLink: row.tanggal ? addDays(row.tanggal, 8) : null,
      link: row.link,
      catatan: row.catatan,
      followersAwal: row.followersAwal,
      j6: row.j6,
      j24: row.j24,
      h7: row.h7,
      live: row.live
    }));
}

export function buildPlatforms() {
  return Object.fromEntries(Object.keys(PLATFORMS).map((platform) => [platform, { rows: buildRows(platform) }]));
}
