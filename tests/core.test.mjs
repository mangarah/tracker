import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contentId,
  validateLink,
  validateLinkForPlatform,
  validateKonten,
  engagementRate,
  normalizeData,
  buildNeedLink,
  buildDashboard,
  lastLiveAt,
  addDays,
  diffDays,
  isoToday,
  PLATFORMS
} from "../public/core.js";
import { buildRows, toApi } from "../mock/sample.mjs";

const tiktokRows = buildRows("tiktok");
const youtubeRows = buildRows("youtube");
const instagramRows = buildRows("instagram");
const apiResponse = {
  diambil: "2026-11-30T03:00:00.000Z",
  platform: {
    tiktok: { konten: toApi(tiktokRows) },
    youtube: { konten: toApi(youtubeRows) },
    instagram: { konten: toApi(instagramRows) }
  }
};
const normalized = normalizeData(apiResponse);
const tiktok = normalized.tabs[0];

test("contentId mengenali link konten, bukan link profil", () => {
  assert.equal(contentId("tiktok", "https://www.tiktok.com/@a/video/7300000000000000004"), "7300000000000000004");
  assert.equal(contentId("tiktok", "https://vt.tiktok.com/abc123/"), "abc123");
  assert.equal(contentId("tiktok", "https://www.tiktok.com/@a"), null);
  assert.equal(contentId("tiktok", "https://www.tiktok.com/@a/video/"), null);

  assert.equal(contentId("youtube", "https://youtu.be/abcdefghijk"), "abcdefghijk");
  assert.equal(contentId("youtube", "https://www.youtube.com/watch?v=abcdefghijk"), "abcdefghijk");
  assert.equal(contentId("youtube", "https://www.youtube.com/shorts/abcdefghijk"), "abcdefghijk");
  assert.equal(contentId("youtube", "https://www.youtube.com/@a"), null);

  assert.equal(contentId("instagram", "https://www.instagram.com/reel/AbC123/"), "AbC123");
  assert.equal(contentId("instagram", "https://www.instagram.com/p/AbC123"), "AbC123");
  assert.equal(contentId("instagram", "https://www.instagram.com/a"), null);

  assert.equal(contentId("tiktok", "http://www.tiktok.com/@a/video/1"), null);
  assert.equal(contentId("tiktok", "https://www.tiktok.com/@a/video/1 "), "1");
  assert.equal(contentId("tiktok", "https://www.tiktok.com/@a/video/1 x"), null);
});

test("validateLinkForPlatform menolak link platform lain dan link profil", () => {
  assert.equal(validateLinkForPlatform("https://youtu.be/abcdefghijk", "youtube").ok, true);
  assert.equal(validateLinkForPlatform("https://www.tiktok.com/@a/video/1", "tiktok").ok, true);
  assert.equal(validateLinkForPlatform("https://www.instagram.com/reel/abc", "instagram").ok, true);

  const cross = validateLinkForPlatform("https://youtu.be/abcdefghijk", "tiktok");
  assert.equal(cross.ok, false);
  assert.match(cross.error, /bukan dari TikTok/);

  const profile = validateLinkForPlatform("https://www.youtube.com/@a", "youtube");
  assert.equal(profile.ok, false);
  assert.match(profile.error, /bukan link profil/);

  assert.equal(validateLinkForPlatform("http://youtu.be/abcdefghijk", "youtube").ok, false);
  assert.equal(validateLinkForPlatform("https://youtu.be/abcdefghijk", "lain").ok, false);
  assert.equal(validateLink("").ok, false);
});

test("validateKonten mengikuti batas API simpan", () => {
  const ok = validateKonten({ judul: "  =SUM(A1)   test ", pilar: "Promo", tanggal: "2026-12-01" });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.judul, "=SUM(A1) test");

  assert.equal(validateKonten({ judul: "", pilar: "Promo", tanggal: "2026-12-01" }).ok, false);
  assert.equal(validateKonten({ judul: "a".repeat(151), pilar: "Promo", tanggal: "2026-12-01" }).ok, false);
  assert.equal(validateKonten({ judul: "A", pilar: "p".repeat(51), tanggal: "2026-12-01" }).ok, false);
  assert.equal(validateKonten({ judul: "A", pilar: "Promo", tanggal: "2026-02-31" }).ok, false);
  assert.equal(validateKonten({ judul: "A", pilar: "Promo", tanggal: "01/12/2026" }).ok, false);
});

test("engagementRate memakai snapshot 7 hari", () => {
  assert.equal(engagementRate({ views: 1000, likes: 40, komentar: 5, share: 2, saves: 1 }), 4.8);
  assert.equal(engagementRate({ views: 1000, likes: 40, komentar: 5, share: null, saves: null }), 4.5);
  assert.equal(engagementRate(null), null);
  assert.equal(engagementRate({ views: 0, likes: 1 }), null);
  assert.equal(engagementRate({ views: 1000, likes: null, komentar: null, share: null, saves: null }), null);
});

test("normalizeData mengubah tiga tab menjadi data halaman", () => {
  assert.equal(normalized.tabs.length, 3);
  assert.equal(normalized.updatedAt, "2026-11-30T03:00:00.000Z");

  assert.equal(tiktok.platform, "tiktok");
  assert.equal(tiktok.tab, "Sheet1");
  assert.equal(tiktok.contents.length, 43);
  assert.equal(tiktok.lastLiveAt, "2026-11-30 06:05");

  const no4 = tiktok.contents.find((c) => c.no === 4);
  assert.equal(no4.views6h, 4896);
  assert.equal(no4.views24h, 10665);
  assert.equal(no4.views7d, 17484);
  assert.equal(no4.liveViews, 21984);
  assert.equal(no4.tanggalUpload, "2026-11-13");
  assert.equal(no4.batasLink, "2026-11-21");
  assert.equal(no4.liveUpdatedAt, "2026-11-30 06:05");
  assert.ok(no4.er > 4 && no4.er < 5);

  assert.equal(normalized.tabs[1].contents.length, 8);
  assert.equal(normalized.tabs[2].contents.length, 6);
  assert.equal(PLATFORMS.youtube.tab, "YouTube");
});

test("normalizeData membawa error tab", () => {
  const out = normalizeData({ platform: { tiktok: { konten: [], error: "Sheet berubah" } } });
  assert.equal(out.tabs[0].error, "Sheet berubah");
  assert.equal(out.tabs[1].contents.length, 0);
});

test("perlu link memakai batas dari API", () => {
  const contents = [
    { no: 1, link: "", tanggalUpload: "2026-11-01", batasLink: "2026-11-09" },
    { no: 2, link: "https://youtu.be/abcdefghijk", tanggalUpload: "2026-11-01", batasLink: "2026-11-09" },
    { no: 3, link: "", tanggalUpload: null, batasLink: null }
  ];
  const need = buildNeedLink(contents, "2026-11-30");
  assert.deepEqual(need.map((c) => c.no), [1, 3]);
  assert.equal(need[0].overdue, true);
  assert.equal(need[0].daysLeft, -21);
  assert.equal(need[1].deadline, null);
});

test("dasbor menjumlahkan snapshot 7 hari", () => {
  const d = buildDashboard(tiktok.contents);
  assert.equal(d.total, 43);
  assert.equal(d.withLink, 2);
  assert.equal(d.views7d, 74727);
  assert.equal(d.top3.length, 2);
  assert.ok(d.er !== null);
  assert.equal(d.perPilar.reduce((sum, p) => sum + p.count, 0), 43);
  assert.equal(d.top3[0].views7d, 57243);
});

test("tanggal dan Live terakhir", () => {
  assert.equal(addDays("2026-11-20", 8), "2026-11-28");
  assert.equal(diffDays("2026-11-20", "2026-11-28"), 8);
  assert.match(isoToday(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(lastLiveAt(tiktok.contents), "2026-11-30 06:05");
  assert.equal(lastLiveAt([{ liveUpdatedAt: "" }]), null);
});
