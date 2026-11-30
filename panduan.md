# Panduan Pasang: Tracker Konten Otomatis

Sudah diuji dengan API tiruan (31 skenario). **Belum diuji dengan n8n dan akun asli Anda**, jadi coba dulu di salinan sheet.

Sheet saat ini berisi konten TikTok, jadi langkah 5 yang dibutuhkan. Langkah 4 hanya untuk Instagram.

## 1. Sheet (sudah disiapkan)
Di tab `Sheet1`: kolom **Y** `Link Konten` dan **Z** `Catatan Bot` sudah ada, dan rumus kolom L, T, U, V, W, X terpasang di baris 9-108. M52-M108 juga berumus.

- Jangan ketik di kolom berumus.
- Ganti nama tab atau tambah tab (misalnya Instagram, dengan susunan kolom yang sama)? Perbarui `SHEET_NAMES` di node Pengaturan.
- Ringkasan baris 5 dan total baris 109 masih angka ketikan.

## 2. Pasang n8n di VPS
Lewati jika sudah punya n8n. Perlu Docker.

```bash
docker volume create n8n_data
docker run -d --restart unless-stopped --name n8n \
  -p 127.0.0.1:5678:5678 \
  -e GENERIC_TIMEZONE=Asia/Jakarta -e TZ=Asia/Jakarta \
  -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n
```

Port sengaja tidak dibuka ke internet. Dari laptop, jalankan lalu buka http://localhost:5678

```bash
ssh -L 5678:localhost:5678 root@IP_VPS_ANDA
```

## 3. Hubungkan Google Sheets
1. Di n8n: Credentials > New > **Google Sheets OAuth2 API**. Salin "OAuth Redirect URL".
2. Di console.cloud.google.com: buat project, aktifkan **Google Sheets API**, buat OAuth Client (Web application), tempel redirect URL tadi.
3. Di OAuth consent screen, ubah status ke **In production**. Kalau dibiarkan "Testing", login putus tiap 7 hari.
4. Salin Client ID dan Secret ke n8n, klik **Sign in with Google**.

## 4. Token Instagram
1. Akun Instagram harus **Business** atau **Creator**.
2. Di developers.facebook.com: buat app, tambahkan produk Instagram.
3. Buka Instagram > **API setup with Instagram business login**, tambahkan akun Anda, pastikan izin `instagram_business_basic` dan `instagram_business_manage_insights` aktif.
4. Klik **Generate token**. Token berlaku 60 hari dan diperpanjang otomatis oleh bot selama workflow aktif.

## 5. Token TikTok
1. Di developers.tiktok.com: buat app, tambahkan **Login Kit** dan scope `user.info.basic`, `user.info.stats`, `video.list`. Untuk uji coba pakai mode Sandbox dan daftarkan akun Anda sebagai target user. Review app bisa makan beberapa hari sampai 2 minggu.
2. Daftarkan Redirect URI (halaman https di domain Anda).
3. Buka di browser (ganti bagian huruf besar):
   `https://www.tiktok.com/v2/auth/authorize/?client_key=CLIENT_KEY&scope=user.info.basic,user.info.stats,video.list&response_type=code&redirect_uri=REDIRECT_URI&state=abc`
4. Setelah menyetujui, salin nilai `code` dari alamat halaman. Jika berisi `%2A` atau `%21`, ganti dengan `*` atau `!`.
5. Segera tukar dengan token:

```bash
curl -X POST https://open.tiktokapis.com/v2/oauth/token/ \
  --data-urlencode client_key=CLIENT_KEY \
  --data-urlencode client_secret=CLIENT_SECRET \
  --data-urlencode code=CODE \
  --data-urlencode grant_type=authorization_code \
  --data-urlencode redirect_uri=REDIRECT_URI
```

6. Ambil `refresh_token` dari hasilnya.

## 5b. Kunci YouTube
1. Di console.cloud.google.com pilih project yang sama dengan Google Sheets, aktifkan **YouTube Data API v3**.
2. Credentials > Create credentials > **API key**. Batasi kunci hanya untuk YouTube Data API v3.
3. Isi `YT_API_KEY` di node Pengaturan.

Yang terisi: views, likes, komentar, subscriber (dibulatkan YouTube di atas 1.000). **Share dan Saves** isi manual. Video privat tidak terbaca.

**Menambah YouTube ke workflow yang sudah jalan** (jangan impor ulang): ganti isi node **Bot** dengan `bot.js`; di node **Pengaturan** tambahkan baris `const YT_API_KEY = '...';` dan tambahkan `YT_API_KEY` ke daftar di baris `return`.

## 6. Jalankan
1. n8n: buat workflow baru > menu ⋯ > **Import from File** > `tracker-konten.n8n.json`.
2. Buka node **Pengaturan**, isi token. Link sheet dan nama tab sudah terisi.
3. Di node **Baca Sheet** dan **Tulis Sheet**, pilih credential Google tadi (akun yang bisa mengedit sheet).
4. Tempel link satu konten di kolom Y, klik **Execute workflow**. Kolom Z harus terisi catatan. Untuk link TikTok, tes manual akan menulis "Error: token tiktok belum diisi" (token kosong) atau "Error: TikTok hanya diproses saat workflow aktif..." (token terisi). Keduanya menandakan sheet sudah terhubung.
5. Aktifkan (**Publish / Active**). TikTok hanya diproses saat workflow aktif.

## Pemakaian harian
Tempel link konten di kolom Y **maksimal 6 jam setelah upload** (supaya followers saat upload tercatat). Sisanya otomatis.

| Kapan | Yang terisi |
|---|---|
| Setiap jam, umur berapa pun | AH–AN (Live) |
| Umur < 6 jam | E |
| Umur 6 jam (batas 8 jam) | AA–AF |
| Umur 24 jam (batas 48 jam) | F–K |
| Umur 7 hari (batas 8 hari) | N–S |

## Batasan
- Konten lama tidak bisa diisi mundur. Jendela yang terlewat dibiarkan kosong.
- **Saves TikTok** tidak tersedia di API ini, isi manual (kolom J dan R).
- Link dari tombol Share (`vt.tiktok.com/...`) bisa dipakai. Kalau gagal dibuka, pakai link lengkap berisi `/video/...`.
- Sel metrik yang sudah ada isinya di kolom Views membuat blok itu dilewati.
- Jika workflow diimpor ulang, buat refresh token TikTok baru (token lama sudah berganti).

## Kalau kolom Z berisi "Error"
| Pesan | Cek |
|---|---|
| token ... belum diisi | Node Pengaturan |
| konten tidak ditemukan | Link berasal dari akun lain, atau sudah dihapus |
| status code 400 / 401 | Token salah atau kedaluwarsa, atau izin belum lengkap |
| TikTok refresh gagal | Ulangi langkah 5 |

Setelah diperbaiki, bot mencoba lagi di jam berikutnya.

## 7. Web tracker (halaman TikTok, YouTube, Instagram)
Sudah diuji di Chrome dengan API tiruan. **Belum dipasang dan belum diuji dengan n8n asli.** Simpan dulu salinan sheet.

### A. API di n8n
1. **Credentials** > buat **Basic Auth**. Isi nama pengguna dan kata sandi panjang yang acak. Ini yang dipakai untuk masuk ke web.
2. Buat workflow **baru**, lalu **Import from file** > `tracker-api.n8n.json`. Jangan impor ke workflow bot yang sudah jalan.
3. Di node `Minta Data` dan `Minta Simpan`, pilih credential Basic Auth tadi.
4. Di node `Baca Sheet`, `Baca Sheet Simpan`, dan `Tulis Link`, pilih credential Google Sheets yang dipakai bot.
5. **Publish**.

### B. Pasang halaman
Halaman harus beralamat persis `https://tracker.kazokugames.my.id`. Alamat lain ditolak oleh API.

Cara termudah, Cloudflare Pages:
1. Di dashboard Cloudflare: **Workers & Pages** > buat proyek **Pages** dengan **Upload assets** (drag and drop).
2. Unggah `tracker-web.zip`.
3. Di proyek itu, buka **Custom domains** > tambahkan `tracker.kazokugames.my.id`.

Panduan resmi: https://developers.cloudflare.com/pages/get-started/direct-upload/

Mau di VPS? Tergantung server web yang sudah memegang port 443 di VPS Anda.

Ganti alamat: ubah `ORIGIN` di `build-api.js`, jalankan `node build-api.js`, lalu impor ulang workflow API.
Ganti alamat n8n: ubah `web/config.js` dan `connect-src` di `web/index.html`.

### C. Coba
1. Buka halaman, masuk. Angka TikTok harus sama dengan sheet.
2. Halaman YouTube > **Tambah konten**, lalu tempel link videonya.
3. Cek kolom B–D dan Y di tab `YouTube`. Angka muncul setelah putaran bot berikutnya (tiap jam).

### D. Instagram
Halaman Instagram sudah bisa menyimpan konten dan link. Angkanya baru terisi setelah `IG_TOKEN` diisi dan `'Instagram'` ditambahkan ke `SHEET_NAMES` di node Pengaturan bot (urut: `'Sheet1', 'YouTube', 'Instagram'`), lalu Publish.

### Batasan web
- Satu akun bersama. n8n tidak membatasi percobaan login, jadi pakai kata sandi panjang.
- Dua orang yang menambah konten pada saat yang sama bisa menulis ke baris yang sama.
- Mengganti link tidak menghapus angka 6 jam, 24 jam, 7 hari, dan catatan lama. Hapus di sheet bila link lamanya salah.
- Web hanya membaca baris sampai 200 dan hanya menulis kolom B–D dan Y.