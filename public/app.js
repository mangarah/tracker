import {
  buildDashboard,
  buildNeedLink,
  isoToday,
  normalizeData,
  platformInfo,
  PLATFORMS,
  validateKonten,
  validateLinkForPlatform
} from "./core.js";

const $ = (selector, root = document) => root.querySelector(selector);
const nf = new Intl.NumberFormat("id-ID");
const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

const state = {
  platform: localStorage.getItem("tracker.platform") || "tiktok",
  tabs: [],
  updatedAt: null
};

const apiBase = window.TRACKER_API || "";
let auth = sessionStorage.getItem("tracker.auth") || "";

function fmtNum(value) {
  return value === null || value === undefined ? "–" : nf.format(value);
}

function fmtDate(iso) {
  if (!iso) return "–";
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "–" : dateFmt.format(d);
}

function fmtDateTime(value) {
  if (!value) return "–";
  const d = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? String(value) : dateTimeFmt.format(d);
}

function fmtMonth(key) {
  const [y, m] = key.split("-").map(Number);
  return monthFmt.format(new Date(Date.UTC(y, m - 1, 1)));
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function truncate(value, max) {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function toBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

let toastTimer = 0;
function toast(message, bad = false) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.toggle("bad", bad);
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 4000);
}

async function api(path, { method = "GET", body } = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Basic ${auth}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      data = {};
    }
  }

  if (response.status === 401) {
    logout();
    throw new Error("Nama pengguna atau kata sandi salah.");
  }
  if (!response.ok || data.ok === false) {
    const error = new Error(data.pesan || data.error || `Permintaan gagal (${response.status}).`);
    error.data = data;
    error.status = response.status;
    throw error;
  }
  return data;
}

function currentTab() {
  return (
    state.tabs.find((tab) => tab.platform === state.platform) || {
      platform: state.platform,
      tab: platformInfo(state.platform)?.tab || "",
      contents: [],
      lastLiveAt: null,
      error: "Data tab belum dimuat."
    }
  );
}

async function load() {
  const data = await api("/tracker/data");
  const normalized = normalizeData(data);
  state.tabs = normalized.tabs;
  state.updatedAt = normalized.updatedAt;
  if (!state.tabs.some((tab) => tab.platform === state.platform)) state.platform = "tiktok";
  $("#login").hidden = true;
  $("#app").hidden = false;
  renderAll();
}

function logout() {
  auth = "";
  sessionStorage.removeItem("tracker.auth");
  showLogin();
}

function showLogin(message = "") {
  $("#app").hidden = true;
  $("#login").hidden = false;
  $("#login-error").textContent = message;
  $("#login-user").focus();
}

function showView(name) {
  const target = document.querySelector(`main section[data-view="${name}"]`);
  if (!target) return;
  for (const button of document.querySelectorAll(".tabs button")) {
    button.classList.toggle("active", button.dataset.view === name);
  }
  for (const section of document.querySelectorAll("main section[data-view]")) {
    section.hidden = section.dataset.view !== name;
  }
}

function switchPlatform(platform) {
  if (!PLATFORMS[platform]) return;
  state.platform = platform;
  localStorage.setItem("tracker.platform", platform);
  renderAll();
}

function renderPlatforms() {
  for (const button of document.querySelectorAll("#platforms button")) {
    button.classList.toggle("active", button.dataset.platform === state.platform);
  }
}

function renderAll() {
  const tab = currentTab();

  $("#updated").textContent = state.updatedAt
    ? `Tab ${tab.tab} · Dimuat ${fmtDateTime(state.updatedAt)}`
    : "";
  $("#tab-error").hidden = !tab.error;
  $("#tab-error").textContent = tab.error ? `Tab ${tab.tab} tidak terbaca: ${tab.error}` : "";

  renderPlatforms();
  renderDashboard(tab);
  renderNeed(tab);
  renderTable(tab);
  renderBot(tab);
}

function renderDashboard(tab) {
  const data = buildDashboard(tab.contents);
  const need = buildNeedLink(tab.contents);

  $("#stat-total").textContent = tab.error ? "–" : nf.format(data.total);
  $("#stat-views").textContent = tab.error ? "–" : fmtNum(data.views7d);
  $("#stat-er").textContent = tab.error || data.er === null ? "–" : `${data.er.toFixed(2)}%`;
  $("#stat-need").textContent = tab.error ? "–" : nf.format(need.length);

  renderChart(tab.error ? [] : data.chart);
  renderTop3(tab.error ? [] : data.top3);
  renderPilar(tab.error ? [] : data.perPilar);
}

function renderChart(items) {
  const box = $("#chart");
  box.replaceChildren();
  if (!items.length) {
    box.append(el("p", { class: "muted" }, "Belum ada angka views 7 hari."));
    return;
  }

  const max = Math.max(...items.map((item) => item.views7d || 0), 1);
  for (const item of items) {
    const bar = el("span", { class: "chart-bar" });
    bar.style.width = `${Math.max(2, ((item.views7d || 0) / max) * 100)}%`;
    box.append(
      el(
        "div",
        { class: "chart-row" },
        el("span", { class: "chart-label", title: item.judul }, truncate(`${item.no}. ${item.judul}`, 36)),
        el("span", { class: "chart-track" }, bar),
        el("span", { class: "chart-value" }, fmtNum(item.views7d))
      )
    );
  }
}

function renderTop3(items) {
  const list = $("#top3");
  list.replaceChildren();
  if (!items.length) {
    list.append(el("li", { class: "muted" }, "Belum ada angka views."));
    return;
  }
  items.forEach((item, index) => {
    list.append(
      el(
        "li",
        {},
        el("span", { class: "rank" }, String(index + 1)),
        el("div", {}, el("div", {}, item.judul), el("div", { class: "sub" }, `No ${item.no} · ${item.pilar || "Tanpa pilar"}`)),
        el("span", { class: "views" }, fmtNum(item.views7d))
      )
    );
  });
}

function renderPilar(rows) {
  const box = $("#pilar-table");
  box.replaceChildren();
  if (!rows.length) {
    box.append(el("p", { class: "muted" }, "Belum ada data pilar."));
    return;
  }
  const body = el("tbody");
  for (const row of rows) {
    body.append(
      el(
        "tr",
        {},
        el("td", {}, row.pilar),
        el("td", { class: "num" }, nf.format(row.count)),
        el("td", { class: "num" }, row.avgViews7d === null ? "–" : fmtNum(Math.round(row.avgViews7d)))
      )
    );
  }
  box.append(
    el(
      "table",
      {},
      el(
        "thead",
        {},
        el("tr", {}, el("th", {}, "Pilar"), el("th", { class: "num" }, "Konten"), el("th", { class: "num" }, "Rata-rata views 7 hari"))
      ),
      body
    )
  );
}

function renderNeed(tab) {
  const box = $("#need-list");
  box.replaceChildren();

  if (tab.error) {
    box.append(el("p", { class: "muted" }, `Tab ${tab.tab} tidak bisa dibaca.`));
    return;
  }

  const need = buildNeedLink(tab.contents);
  if (!need.length) {
    box.append(el("p", { class: "muted" }, "Semua konten sudah punya link."));
    return;
  }

  for (const item of need) {
    let badge = el("span", { class: "badge" }, "Belum ada link");
    let deadline = "Tanggal upload belum diisi.";
    if (item.deadline) {
      if (item.overdue) {
        badge = el("span", { class: "badge over" }, `Lewat ${Math.abs(item.daysLeft)} hari`);
        deadline = `Batas ${fmtDate(item.deadline)} · sudah lewat`;
      } else if (item.daysLeft === 0) {
        badge = el("span", { class: "badge soon" }, "Hari ini");
        deadline = `Batas ${fmtDate(item.deadline)}`;
      } else {
        badge = el("span", { class: `badge${item.daysLeft <= 2 ? " soon" : ""}` }, `${item.daysLeft} hari lagi`);
        deadline = `Batas ${fmtDate(item.deadline)}`;
      }
    }

    box.append(
      el(
        "article",
        { class: `need-card${item.overdue ? " overdue" : ""}` },
        el(
          "div",
          {},
          el("div", { class: "meta" }, `No ${item.no} · ${item.pilar || "Tanpa pilar"} · upload ${fmtDate(item.tanggalUpload)}`),
          el("h3", {}, item.judul || "(tanpa judul)"),
          el("div", { class: "deadline" }, deadline)
        ),
        el("div", {}, badge, " ", el("button", { class: "ghost", onclick: () => openLink(item.no) }, "Tempel link"))
      )
    );
  }
}

function renderTable(tab) {
  const monthSelect = $("#filter-bulan");
  const months = [
    ...new Set(
      tab.contents
        .map((item) => (item.tanggalUpload || "").slice(0, 7))
        .filter((key) => /^\d{4}-\d{2}$/.test(key))
    )
  ].sort().reverse();
  const previousMonth = monthSelect.value;
  monthSelect.replaceChildren(
    new Option("Semua bulan", "all"),
    ...months.map((key) => new Option(fmtMonth(key), key))
  );
  monthSelect.value = months.includes(previousMonth) ? previousMonth : "all";

  const filter = $("#filter-status").value;
  const month = monthSelect.value;
  const rows = tab.contents
    .slice()
    .sort((a, b) => a.no - b.no)
    .filter((item) => month === "all" || (item.tanggalUpload || "").startsWith(month))
    .filter((item) => {
      if (filter === "linked") return Boolean(item.link);
      if (filter === "unlinked") return !item.link;
      if (filter === "error") return Boolean(item.catatan);
      return true;
    });

  const body = $("#content-rows");
  body.replaceChildren();

  if (tab.error) {
    body.append(el("tr", {}, el("td", { colspan: "9", class: "muted" }, `Tab ${tab.tab} tidak bisa dibaca.`)));
    return;
  }
  if (!rows.length) {
    body.append(el("tr", {}, el("td", { colspan: "9", class: "muted" }, "Tidak ada konten pada filter ini.")));
    return;
  }

  for (const item of rows) {
    const linkCell = el("td");
    if (!item.link) {
      linkCell.append("–");
    } else {
      const checked = validateLinkForPlatform(item.link, state.platform);
      if (checked.ok) {
        linkCell.append(el("a", { href: item.link, target: "_blank", rel: "noopener noreferrer" }, "Buka"));
      } else {
        linkCell.append(el("span", { class: "muted", title: checked.error }, "Tidak valid"));
      }
    }

    body.append(
      el(
        "tr",
        {},
        el("td", { class: "num" }, String(item.no)),
        el(
          "td",
          {},
          el("div", { class: "title" }, item.judul || "(tanpa judul)"),
          item.catatan ? el("div", { class: "sub" }, `⚠ ${item.catatan}`) : null
        ),
        el("td", {}, item.pilar || "–"),
        el("td", { class: "num" }, fmtNum(item.views6h)),
        el("td", { class: "num" }, fmtNum(item.views24h)),
        el("td", { class: "num" }, fmtNum(item.views7d)),
        el("td", { class: "num" }, fmtNum(item.liveViews)),
        linkCell,
        el("td", {}, el("button", { class: "ghost", onclick: () => openLink(item.no) }, item.link ? "Ganti" : "Tempel"))
      )
    );
  }
}

function renderBot(tab) {
  $("#bot-live").textContent = fmtDateTime(tab.lastLiveAt);
  $("#bot-updated").textContent = fmtDateTime(state.updatedAt);

  const box = $("#bot-errors");
  box.replaceChildren();
  if (tab.error) {
    box.append(el("p", { class: "muted" }, `Tab ${tab.tab} tidak bisa dibaca.`));
    return;
  }
  const errors = tab.contents.filter((item) => item.catatan).sort((a, b) => a.no - b.no);
  if (!errors.length) {
    box.append(el("p", { class: "muted" }, "Tidak ada baris bercatatan error."));
    return;
  }
  for (const item of errors) {
    box.append(
      el(
        "div",
        { class: "error-row" },
        el("span", { class: "no" }, `No ${item.no}`),
        el("div", {}, el("div", {}, item.judul || "(tanpa judul)"), el("div", { class: "note" }, item.catatan))
      )
    );
  }
}

function updateLinkExisting() {
  const no = Number($("#link-no").value);
  const item = currentTab().contents.find((entry) => entry.no === no);
  const submit = $("#link-form button[type=submit]");
  if (!item) {
    $("#link-existing").textContent = "";
    submit.textContent = "Simpan link";
    return;
  }
  if (item.link) {
    $("#link-existing").textContent = `Link sekarang: ${item.link}`;
    submit.textContent = "Ganti link";
  } else {
    $("#link-existing").textContent = `Upload ${fmtDate(item.tanggalUpload)} · batas ${fmtDate(item.batasLink)}`;
    submit.textContent = "Simpan link";
  }
}

function openLink(no) {
  const dialog = $("#link-dialog");
  const select = $("#link-no");
  const contents = currentTab().contents.slice().sort((a, b) => a.no - b.no);
  $("#link-platform").textContent = platformInfo(state.platform)?.label || state.platform;
  select.replaceChildren(
    ...contents.map((item) => new Option(`No ${item.no} — ${item.judul}${item.link ? " (ada link)" : ""}`, String(item.no)))
  );
  if (no) select.value = String(no);
  $("#link-url").value = "";
  $("#link-error").textContent = "";
  updateLinkExisting();
  if (!dialog.open) dialog.showModal();
  $("#link-url").focus();
}

function openContent() {
  const dialog = $("#content-dialog");
  $("#content-form").reset();
  $("#content-error").textContent = "";
  $("#content-tanggal").value = isoToday();
  $("#content-platform").textContent = platformInfo(state.platform)?.label || state.platform;
  const pillars = [...new Set(currentTab().contents.map((item) => item.pilar).filter(Boolean))].sort();
  $("#pilar-list").replaceChildren(...pillars.map((pillar) => el("option", { value: pillar })));
  if (!dialog.open) dialog.showModal();
  $("#content-judul").focus();
}

function busy(form, isBusy) {
  const button = form.querySelector("button[type=submit]");
  if (button) button.disabled = isBusy;
}

async function submitLink(event) {
  event.preventDefault();
  const form = $("#link-form");
  const platform = state.platform;
  const no = Number($("#link-no").value);
  const url = $("#link-url").value.trim();
  const checked = validateLinkForPlatform(url, platform);
  if (!checked.ok) {
    $("#link-error").textContent = checked.error;
    return;
  }

  const existing = currentTab().contents.find((item) => item.no === no);
  const body = { aksi: "link", platform, no, link: checked.url };
  if (existing && existing.link) {
    if (!confirm(`No ${no} sudah punya link.\n\n${existing.link}\n\nGanti dengan link baru?`)) return;
    body.ganti = true;
    body.linkLama = existing.link;
  }

  busy(form, true);
  try {
    const result = await api("/tracker/simpan", { method: "POST", body });
    $("#link-dialog").close();
    toast(result.pesan || "Link tersimpan.");
    await load();
  } catch (error) {
    if (error.data && error.data.perluKonfirmasi) {
      const note = error.data.adaAngka ? "\n\nAngka lama tetap tersimpan." : "";
      if (confirm(`Link sudah ada:\n\n${error.data.linkLama}${note}\n\nTimpa?`)) {
        try {
          const result = await api("/tracker/simpan", {
            method: "POST",
            body: {
              aksi: "link",
              platform,
              no,
              link: checked.url,
              ganti: true,
              linkLama: error.data.linkLama
            }
          });
          $("#link-dialog").close();
          toast(result.pesan || "Link tersimpan.");
          await load();
        } catch (second) {
          $("#link-error").textContent = second.message;
        }
      }
    } else {
      $("#link-error").textContent = error.message;
    }
  } finally {
    busy(form, false);
  }
}

async function submitContent(event) {
  event.preventDefault();
  const form = $("#content-form");
  const platform = state.platform;
  const checked = validateKonten({
    judul: $("#content-judul").value,
    pilar: $("#content-pilar").value,
    tanggal: $("#content-tanggal").value
  });
  if (!checked.ok) {
    $("#content-error").textContent = checked.error;
    return;
  }

  busy(form, true);
  try {
    const result = await api("/tracker/simpan", {
      method: "POST",
      body: { aksi: "konten", platform, ...checked.value }
    });
    $("#content-dialog").close();
    toast(result.pesan || "Konten ditambahkan.");
    await load();
  } catch (error) {
    $("#content-error").textContent = error.message;
  } finally {
    busy(form, false);
  }
}

async function refresh() {
  try {
    await load();
    toast("Data dimuat ulang.");
  } catch (error) {
    toast(error.message, true);
  }
}

function init() {
  if (!PLATFORMS[state.platform]) state.platform = "tiktok";

  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    auth = toBase64(`${$("#login-user").value}:${$("#login-pass").value}`);
    sessionStorage.setItem("tracker.auth", auth);
    $("#login-error").textContent = "";
    busy(form, true);
    try {
      await load();
    } catch (error) {
      auth = "";
      sessionStorage.removeItem("tracker.auth");
      $("#login-error").textContent = error.message;
    } finally {
      busy(form, false);
    }
  });

  $("#logout-btn").addEventListener("click", logout);
  $("#refresh-btn").addEventListener("click", refresh);
  $("#bot-refresh").addEventListener("click", refresh);
  $("#add-btn").addEventListener("click", openContent);
  $("#filter-status").addEventListener("change", () => renderTable(currentTab()));
  $("#filter-bulan").addEventListener("change", () => renderTable(currentTab()));
  $("#link-no").addEventListener("change", updateLinkExisting);
  $("#link-form").addEventListener("submit", submitLink);
  $("#content-form").addEventListener("submit", submitContent);
  $("#link-cancel").addEventListener("click", () => $("#link-dialog").close());
  $("#content-cancel").addEventListener("click", () => $("#content-dialog").close());
  $("#need-paste").addEventListener("click", () => {
    const first = buildNeedLink(currentTab().contents)[0];
    openLink(first ? first.no : undefined);
  });

  for (const button of document.querySelectorAll("#platforms button")) {
    button.addEventListener("click", () => switchPlatform(button.dataset.platform));
  }

  for (const button of document.querySelectorAll(".tabs button")) {
    button.addEventListener("click", () => {
      showView(button.dataset.view);
      history.replaceState(null, "", `#${button.dataset.view}`);
    });
  }

  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  const start = location.hash.slice(1);
  if (start) showView(start);

  if (auth) {
    load().catch((error) => showLogin(error.message));
  } else {
    showLogin();
  }
}

init();
