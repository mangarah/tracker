# Panduan Pasang — Tracker Konten

Build ini memakai **`tracker-api.n8n.json`** yang sudah ada di folder ini (API asli), dengan halaman statis tiga platform: TikTok (`Sheet1`), YouTube (`YouTube`), Instagram (`Instagram`).

Sudah lulus 18 tes dan diuji di Edge 390 px + desktop dengan API tiruan. **Belum diuji dengan n8n dan sheet asli.**

## Alur GitHub → VPS

Repo sebaiknya **private** karena berisi ID spreadsheet dan dokumen internal.

Di komputer:

```bash
git init -b main
git add .
git commit -m "Tracker konten tiga tab"
# buat repo kosong (private) di github.com/new, lalu:
git remote add origin https://github.com/USER/REPO.git
git push -u origin main
```

Di VPS:

```bash
sudo mkdir -p /opt/tracker
sudo chown "$USER":"$USER" /opt/tracker
git clone https://github.com/USER/REPO.git /opt/tracker
cd /opt/tracker
docker network create web
docker network connect web n8n
docker compose up -d
```

Update berikutnya:

```bash
cd /opt/tracker
bash deploy.sh
```

`deploy.sh` menjalankan `git pull --ff-only` lalu `docker compose up -d`. Caddy langsung menyajikan file baru.

## Coba lokal

```bash
npm run mock
```

Buka `http://localhost:8787`, login `kazokuu` / `kazoku123`, pilih tab platform.

```bash
npm test
```

## Yang dibaca halaman

`GET /tracker/data` mengembalikan:

```json
{
  "diambil": "2026-11-30T03:00:00.000Z",
  "platform": {
    "tiktok": { "konten": [ { "no": 4, "judul": "...", "j6": {}, "j24": {}, "h7": {}, "live": {} } ] },
    "youtube": { "konten": [] },
    "instagram": { "konten": [] }
  }
}
```

Halaman menampilkan **6 jam, 24 jam, 7 hari, dan Live**. Tidak ada 12 jam atau 30 hari di sheet/API ini; kalau dibutuhkan, kolom dan bot harus ditambah lebih dulu.

ER dihitung halaman dari snapshot 7 hari:
`(likes + komentar + share + saves) / views × 100`. Share/saves yang kosong tidak dihitung.

## Syarat sheet

- Tiga tab: `Sheet1`, `YouTube`, `Instagram`.
- Judul baris 8 harus persis seperti yang diperiksa `tracker-api.n8n.json`:
  - `A` `No`, `B` `Judul / Topik Konten`, `C` `Pilar / Format`, `D` `Tanggal Upload`
  - `F` `Views`, `N` `Views`, `AA` `Views`, `AH` `Views`
  - `Y` `Link Konten`, `Z` `Catatan Bot`, `AN` `Diperbarui (WIB)`
- Snapshot: `AA–AF` = 6 jam, `F–K` = 24 jam, `N–S` = 7 hari, `AH–AN` = Live.
- `E` dibaca sebagai followers awal (opsional).
- No 1–200 baris. Aplikasi hanya menulis `B–D` dan `Y`.

## 1. Pasang API di n8n

1. Buat workflow **baru**, **Import from file** → `tracker-api.n8n.json`. Jangan impor ke workflow bot.
2. ID spreadsheet sudah terisi di file. Ganti bila memakai sheet lain.
3. Di 3 node HTTP (`Baca Sheet`, `Baca Sheet Simpan`, `Tulis Link`), pilih kredensial **Google Sheets OAuth2**.
4. Buat kredensial **Basic Auth** (kata sandi panjang/acak), pilih di 2 node Webhook (`Minta Data`, `Minta Simpan`).
5. Alamat origin di file adalah `https://tracker.kazokugames.my.id`. Ganti di 2 node Webhook bila alamat halaman berbeda.
6. **Publish**. Tes:

```bash
curl -u USER:PASS https://<n8n>/webhook/tracker/data
```

Harus `200` dan berisi `platform.tiktok`, `platform.youtube`, `platform.instagram`. Tanpa login harus `401`.

## 2. Pasang halaman

Pilih salah satu.

### A. VPS Docker (disarankan)

Ikuti alur GitHub di atas. `Caddyfile` dan `docker-compose.yml` ada di root repo. `config.js` biarkan kosong.

1. Arahkan DNS `tracker.kazokugames.my.id` ke IP VPS; buka port 80 dan 443.
2. Jalankan:

```bash
cd /opt/tracker
docker compose up -d
docker compose logs -f caddy
```

3. Tunggu Caddy selesai mengambil sertifikat HTTPS, lalu buka halaman.

Catatan:
- `-p 127.0.0.1:5678:5678` pada n8n tidak masalah; Caddy menghubungi `n8n:5678` lewat jaringan Docker.
- Kalau nama container n8n bukan `n8n`, ganti `reverse_proxy n8n:5678` di `Caddyfile`.
- Kalau n8n memakai compose sendiri, tambahkan jaringan `web` ke service n8n, bukan `docker network connect`.
- Jangan buka port 5678 ke internet.
- Batasi percobaan login di Caddy/Cloudflare atau firewall VPS; n8n tidak membatasi.

### A2. VPS sudah punya proxy (port 80/443 terpakai)

Kalau port 80/443 sudah dipegang nginx/Traefik/panel (mis. `kazoku-proxy`), jangan jalankan compose utama. Pakai compose khusus:

```bash
cd /opt/tracker
docker compose -f docker-compose.yml down
docker compose -f docker-compose.proxy.yml up -d
```

Container `tracker-caddy` hanya listen di jaringan internal (`kazoku-net` dan `n8n_default`), tanpa port host. Lalu pilih salah satu:

1. **Cloudflare Tunnel** (tidak menyentuh proxy): tambahkan Public Hostname `tracker.kazokugames.my.id` → `http://tracker-caddy:80` di tunnel yang sudah dipakai `n8n-cloudflared-1`.
2. **kazoku-proxy**: tambahkan server block yang meneruskan seluruh request ke `http://tracker-caddy:80`, lalu reload nginx.

`config.js` tetap kosong. Caddy meneruskan `/tracker/` ke container `n8n-n8n-1:5678`.

### B. Cloudflare Pages

1. Isi `public/config.js`:

```js
window.TRACKER_API = "https://<n8n>/webhook";
```

2. Unggah `tracker-web.zip` ke Cloudflare Pages.
3. Pasang custom domain dan HTTPS.
4. Batasi percobaan login di WAF/rate limit.



## 3. Uji terima

- [ ] Tanpa login `401`; dengan login `200`.
- [ ] Ketiga tab tampil; angka 6 jam/24 jam/7 hari/Live sama dengan sheet.
- [ ] Tempel link TikTok di tab TikTok: masuk ke `Y` baris benar.
- [ ] Link TikTok ditolak di tab YouTube/Instagram; link profil ditolak.
- [ ] Link ganda ditolak; ganti link meminta konfirmasi.
- [ ] Tambah konten masuk ke baris kosong berikutnya; angka bot tidak tersentuh.
- [ ] Satu link terisi angkanya oleh bot pada putaran berikutnya.
- [ ] Baris `Z` berisi error terlihat di Status bot.
- [ ] HP 390 px nyaman; tempel link selesai < 30 detik.
- [ ] Salinan sheet sudah dibuat sebelum dipakai penuh.

## Batas

- Dua orang menambah konten bersamaan bisa memilih baris yang sama; API belum mengunci.
- Ganti link memakai `linkLama`; kalau orang lain mengubahnya lebih dulu, API minta konfirmasi ulang.
- `1 jam`, `12 jam`, dan `30 hari` tidak ada di API/sheet ini.
- Kalau respons `Jawab` dari n8n terkirim sebagai string JSON, halaman sudah mencoba mem-parse ulang; tetap cek satu kali setelah import.
- Preflight CORS bergantung pada opsi **Allowed Origins** di Webhook. Bila browser memblokir, tambahkan header CORS di node Respond atau reverse proxy.
- Jangan unggah folder `mock/` ke produksi.
