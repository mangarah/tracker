PRD & Plan — Tracker Konten Kazoku Games
28 Nov 2026 · @kazoku
Kita membuat web kecil dengan tiga halaman (TikTok, YouTube, Instagram): tim menempel link video, bot mengisi angkanya, dan hasilnya dilihat di dasbor tanpa mengedit sheet. Tampilannya mengikuti rancangan layar.
Masalah
• Link harus ditempel di kolom Y pada sheet yang lebarnya 40 kolom, sulit dilakukan dari HP.
• Per 30 November, dari 43 konten di Sheet1 hanya No 34 yang punya link. Tanpa link, bot tidak bisa mengisi.
• Jendela 7 hari bisa terlewat karena tidak ada daftar batas waktu.
• Baris total di Sheet1 berupa angka tetap, sehingga tidak ikut berubah (tab YouTube sudah memakai rumus).
Kondisi sekarang
Diperiksa 30 November, sekitar 09.55 WIB.
• Bot: berjalan tiap jam di n8n; putaran terjadwal 09.00 berstatus sukses.
• TikTok: tersambung (Sandbox) dan sudah menulis data Live pada 28 November 17.22 (No 33).
• No 34 (sel Y42): link sudah ada, angkanya belum terisi dan catatan bot kosong; ditunggu putaran terjadwal berikutnya. Jendela 7 hari sudah lewat.
• YouTube: tab YouTube sudah dibuat, node Pengaturan membaca Sheet1 dan YouTube, API key sudah diisi, dan versi ini di-Publish 30 November. Belum diuji dengan link YouTube, dan putaran terjadwal dengan setelan ini belum diperiksa.
• Instagram: tab sudah dibuat. Token belum diisi dan tab ini belum masuk daftar yang dibaca bot.
• Web: halaman tiga platform serta API baca dan simpan sudah dibuat dan lulus tes lokal (halaman diuji di Chrome dengan data contoh). Judul kolom di ketiga tab asli sudah cocok. Belum dipasang dan belum dicoba dengan API asli.
Pengguna dan target
Pengguna
Kebutuhan utama
Pemilik
Melihat ringkasan dan konten terbaik
Social Media Specialist (Zia)
Menempel link, menambah konten, melihat yang tertunda
Usulan target versi 1:
• Menempel satu link dari HP selesai kurang dari 30 detik.
• Tidak ada jendela 7 hari terlewat karena lupa menempel link.
• Angka di dasbor sama dengan angka di sheet.
Fitur versi 1
Fitur
Isi
Selesai bila
Tiga halaman platform
TikTok (tab Sheet1), YouTube (tab YouTube), Instagram (tab Instagram). Dasbor, perlu link, semua konten, dan form berlaku per halaman
Tiap halaman hanya menampilkan tabnya; link platform lain ditolak
Login
Nama pengguna dan kata sandi
Tanpa login, data tidak bisa dibaca atau diubah
Tempel link
Pilih konten, tempel link TikTok, YouTube, atau Instagram
Link masuk ke kolom Y pada baris No yang benar; link salah atau ganda ditolak
Ganti link
Mengganti link yang sudah ada
Diminta konfirmasi sebelum menimpa
Tambah konten
Judul, pilar, tanggal upload
Konten masuk ke baris No kosong berikutnya
Dasbor
Total konten, views 7 hari, ER, grafik, 3 terbaik, rata-rata per pilar
Angka cocok dengan sheet saat halaman dimuat
Perlu link
Konten tanpa link, diurutkan menurut batas 7 hari (tanggal upload + 8 hari)
Yang paling mendesak tampil paling atas; yang lewat batas ditandai
Semua konten
Tabel 6 jam, 24 jam, 7 hari, Live, dan filter status
Sel yang kosong di sheet tampil sebagai strip, bukan nol
Status bot
Waktu data Live terakhir dan baris bercatatan Error
Pesan error dari kolom Z terlihat tanpa membuka sheet
Tampilan HP
Daftar perlu link dan form tempel
Bisa dipakai nyaman di lebar 390 px
Tidak dikerjakan di versi 1
• Input lewat Telegram.
• Mengunggah atau menjadwalkan konten.
• Banyak akun atau banyak peran pengguna.
• Mengisi saves TikTok, serta share dan saves YouTube, karena API yang dipakai tidak menyediakannya.
• Mengisi jendela yang sudah terlewat.
• Mengganti Google Sheet dengan database.
Aturan data dan keamanan
• Token platform dan kredensial Google tidak pernah dikirim ke browser.
• Aplikasi hanya boleh menulis kolom B–D (konten baru) dan Y (link). Kolom angka milik bot.
• Teks disimpan apa adanya, bukan sebagai rumus, dan ditampilkan sebagai teks biasa.
• Hanya link https dari domain TikTok, YouTube, dan Instagram yang diterima.
• Akses hanya lewat HTTPS.
Cara membangun
Dipilih: pilihan A (28 November), karena memakai n8n dan kredensial Google yang sudah ada, dengan kode baru paling sedikit.
Pilihan
Kelebihan
Kekurangan
A. Halaman statis di subdomain sendiri, API lewat webhook n8n (dipilih)
Kredensial Google sudah ada, tidak perlu backend baru
Perlu tempat untuk halaman; login sederhana (satu akun bersama atau sedikit akun)
B. Aplikasi Go sendiri di VPS
Login dan pengembangan lebih leluasa
Lebih banyak kode, perlu deploy dan akses Google baru
C. Halaman disajikan langsung oleh n8n (tidak disarankan)
Tidak perlu hosting terpisah
n8n membungkus halaman dalam sandbox, sehingga basic auth dan local storage tidak bisa dipakai di halaman (dokumentasi n8n)
Alur untuk pilihan A:
Halaman tidak berbicara langsung dengan Google atau TikTok. Semua lewat API yang memeriksa login.
Alamat API
Fungsi
GET /tracker/data
Mengambil konten, angka, dan catatan bot dari ketiga tab
POST /tracker/simpan
Menyimpan atau mengganti link, dan menambah konten baru
Plan
Lima tahap berurutan untuk pilihan A. Tahap berikutnya mulai setelah syarat selesai tahap sebelumnya terpenuhi.
Catatan 30 November: halaman, penyimpanan, dan form sudah dibuat dan lulus tes lokal, tetapi belum dipasang. Centang di Tahap 4 belum diperiksa. Syarat selesai tiap tahap baru bisa dinilai setelah dipasang.
Tahap 0: Persiapan
[x] Tempel link No 34 manual di sel Y42. Batasnya pada jam upload video, tanggal 29 Nov 2026
[x] Cek putaran bot versi baru: kolom Live terisi tanpa error
[ ] Jawab keputusan di bagian bawah
[ ] Ganti baris total sheet menjadi rumus
Selesai bila bot sehat dan keputusan sudah ada.
Tahap 1: API baca
[x] Tulis tes untuk mengubah baris sheet menjadi data halaman
[ ] Buat GET /tracker/data dengan login
Selesai bila permintaan tanpa login ditolak dan angkanya sama dengan sheet.
Status 30 November: kode API sudah dibuat dan lulus tes lokal; belum dipasang di n8n.
Tahap 2: Halaman
[x] Bangun dasbor, semua konten, perlu link, dan status bot sesuai rancangan
[ ] Pasang di subdomain dengan HTTPS
[x] Cek tampilan di laptop dan di lebar HP
Selesai bila semua layar menampilkan data asli.
Tahap 3: Simpan data
[x] Tulis tes: link salah, link ganda, No tidak ada, teks berawalan tanda sama dengan, dua orang menyimpan bersamaan
[x] Buat POST /tracker/simpan (link dan konten baru)
[x] Sambungkan form di halaman
Selesai bila semua tes lulus dan kolom angka bot tidak pernah tersentuh.
Status 30 November: lulus tes lokal. Dua orang yang menambah konten pada saat yang sama masih bisa menulis ke baris yang sama.
Tahap 4: Uji dan pakai
[x] Zia mencoba menempel link dari HP, ukur waktunya
[x] Simpan salinan sheet sebelum dipakai penuh
[x] Tulis panduan satu halaman
Selesai bila link yang disimpan terisi angkanya oleh bot pada putaran berikutnya.
Risiko
Risiko
Penanganan
Sheet hanya menyediakan No 1–100 dan berjudul periode November
Mendesak: Desember mulai 1 Desember, cara ganti bulan belum diputuskan
Baris diurutkan atau diubah saat halaman menulis
API mencari baris lewat No dan memeriksa isi Y sebelum menulis
Kolom sheet digeser
API memeriksa judul baris 8 dan menolak menulis bila berubah
Kata sandi bocor atau ditebak
Kata sandi panjang dan acak, akses hanya HTTPS. n8n tidak membatasi percobaan login; bila perlu dibatasi di reverse proxy
Token TikTok bermasalah setelah workflow diubah
Cek putaran sesudah tiap perubahan; ambil token baru bila perlu
Nama tab di Pengaturan tidak ada di sheet, sehingga semua bacaan gagal
Buat tab lebih dulu, baru tambahkan namanya
Execute manual menulis pesan error pada baris TikTok
Andalkan putaran terjadwal; catatan diperbarui pada putaran berikutnya
Dua orang menambah konten pada saat yang sama
Jarang terjadi; periksa daftar setelah menyimpan
Keputusan yang menunggu
[x] Pilihan cara membangun: A
[ ] Alamat halaman (misalnya tracker.kazokugames.my.id) dan tempat menyimpannya: VPS atau layanan hosting statis?
[ ] Satu akun bersama, atau akun terpisah untuk Anda dan Zia?
[ ] Apakah "Tambah konten" masuk versi 1?
[ ] Bulan baru: tab baru tiap bulan, atau lanjut di tab yang sama?
[x] Dasbor versi 1: hanya Sheet1 (TikTok), atau tab YouTube juga?
Keputusan 30 November: ada tiga halaman (TikTok, YouTube, Instagram). Yang belum dijawab sementara memakai usulan berikut dan bisa diubah: alamat tracker.kazokugames.my.id di VPS, satu akun bersama, Tambah konten masuk versi 1, dan bulan baru lanjut di tab yang sama.#   t r a c k e r  
 