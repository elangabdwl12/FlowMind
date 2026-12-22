# FlowMind

Aplikasi otomatisasi alur kerja: AI membaca pesannya, aturanmu yang menentukan langkah berikutnya.

🇬🇧 English version: [README.md](README.md)

[![CI](https://github.com/elangabdwl12/FlowMind/actions/workflows/ci.yml/badge.svg)](https://github.com/elangabdwl12/FlowMind/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![React](https://img.shields.io/badge/React-19-61dafb)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma_7-336791)
![License: MIT](https://img.shields.io/badge/license-MIT-0f766e)

![Dashboard](docs/screenshots/dashboard.jpg)

**[Buka demo online](https://flowmind-elangabdwl12.vercel.app)**, lalu pilih akun demo di halaman masuk. AI, Telegram, dan Discord di sana disimulasikan, dan data contohnya dikembalikan setiap hari.

Aplikasi kecil sejenis Zapier. Langkah-langkah disambungkan di kanvas: formulir, jadwal, atau satu klik memulai workflow, langkah AI membaca pesannya, kondisi memilih jalan, lalu aksi mengirimnya ke Telegram, Discord, API lain, atau kotak masuk aplikasi. Langkah AI memakai kunci Gemini atau Claude milikmu sendiri, dan disimulasikan sebelum kuncinya ditambahkan.

Tampilan tersedia dalam bahasa Indonesia dan Inggris. Gantinya lewat menu bahasa di bilah atas atau di halaman masuk.

## Fitur

- **Builder:** tarik langkah ke kanvas, sambungkan, urungkan dan ulangi, lalu uji workflow tanpa pindah halaman.
- **Pemicu:** tombol, webhook untuk formulir dan aplikasi lain, atau jadwal harian.
- **Langkah AI:** mengelompokkan, mengambil data, atau meringkas pesan dengan Gemini atau Claude.
- **Aksi:** Telegram, Discord, API HTTP apa pun, dan notifikasi di aplikasi, dengan langkah kondisi untuk bercabang.
- **Riwayat eksekusi:** masukan, hasil, dan durasi setiap langkah, percobaan ulang otomatis, dan filter.
- **Dashboard:** eksekusi per hari, tingkat keberhasilan, workflow tersibuk, dan pemakaian AI.
- **Tim:** beberapa workspace per orang, peran Owner, Admin, dan Member, serta tautan undangan.

## Tampilan

| Menguji workflow di Builder                                    | Satu eksekusi, langkah demi langkah                     |
| -------------------------------------------------------------- | ------------------------------------------------------- |
| ![Builder dengan hasil uji](docs/screenshots/builder-test.jpg) | ![Detail eksekusi](docs/screenshots/run-detail.jpg)     |
| **Riwayat dengan filter**                                      | **Mode gelap**                                          |
| ![Riwayat eksekusi](docs/screenshots/runs.jpg)                 | ![Dashboard gelap](docs/screenshots/dashboard-dark.jpg) |

<img src="docs/screenshots/mobile-dashboard.jpg" alt="Dashboard di ponsel" width="260" />

Angka di gambar adalah data contoh.

## Arsitektur

```mermaid
flowchart LR
  B[Browser<br/>React] -->|/api| A[NestJS API]
  F[Formulir atau aplikasi] -->|webhook| A
  A -->|simpan eksekusi dulu| D[(PostgreSQL)]
  A -->|lalu kirim id-nya| Q[Antrean]
  Q --> E[Mesin workflow]
  E -->|kunci, simpan tiap langkah| D
  E --> AI[Gemini atau Claude]
  E --> M[Telegram, Discord, HTTP]
  S[Penjadwal] -->|workflow yang waktunya tiba| A
```

| Folder                                      | Isinya                                               |
| ------------------------------------------- | ---------------------------------------------------- |
| `backend/src/runs/engine`                   | Mesin, antrean, dan penyimpanannya                   |
| `backend/src/workflows`                     | Aturan graf, draf, dan versi terbit                  |
| `backend/src/triggers`                      | Webhook, jadwal, dan endpoint cron                   |
| `backend/src/connections`, `backend/src/ai` | Rahasia terenkripsi, pengirim pesan, dan penyedia AI |
| `frontend/src/features`                     | Satu folder untuk tiap halaman atau fitur            |
| `e2e`                                       | Test Playwright dengan server dan database sungguhan |

## Cara satu eksekusi berjalan

1. Menjalankan workflow menyimpan satu eksekusi di PostgreSQL, lengkap dengan salinan langkahnya, lalu mengirim id-nya ke antrean. Permintaan langsung dijawab.
2. Worker mengunci eksekusi itu dan berjalan dari pemicu mengikuti sambungan. Hasil setiap langkah disimpan sebelum langkah berikutnya dimulai.
3. Kegagalan sementara dicoba sampai tiga kali, dengan jeda 2 lalu 8 detik. Langkah yang sudah berhasil tidak diulang.
4. Jika server mati di tengah jalan, eksekusi ditemukan lagi di database setelah kuncinya kedaluwarsa (60 detik), lalu dilanjutkan dari langkah terakhir yang tersimpan.

Database adalah sumber kebenaran dan antrean hanya membawa id, jadi pesan antrean yang datang dua kali tidak berbahaya. Satu batasan tersisa: jika server mati setelah sebuah aksi dilakukan tetapi sebelum hasilnya disimpan, aksi itu bisa terjadi dua kali.

## Cara Builder menyimpan

- Setiap editan membuat salinan graf baru tanpa mengubah yang lama, jadi urungkan dan ulangi cukup berpindah antar salinan.
- Perubahan disimpan 0,8 detik setelah editan terakhir. Setiap simpanan membawa nomor revisi yang menjadi dasarnya. Jika orang lain menyimpan lebih dulu, server menolak dengan `409` dan Builder menawarkan untuk memuat versi mereka.
- Server memeriksa ulang setiap graf: hanya jenis langkah dan pengaturan yang dikenal, satu pemicu, tanpa lingkaran, dan maksimal 40 langkah. Langkah boleh disimpan setengah jadi, tetapi eksekusi tidak dimulai sebelum semua langkah yang tersambung selesai diatur.

## Cara workflow berjalan sendiri

- **Menerbitkan** menyalin draf menjadi versi yang dijalankan webhook dan jadwal. Mengedit draf setelahnya tidak mengubah apa pun sampai diterbitkan lagi. Tombol Jalankan selalu memakai draf.
- **Webhook** menerima formulir atau JSON (32 KB, 60 per menit untuk setiap workflow), menyimpan eksekusinya, lalu menjawab `202` sebelum langkah apa pun dimulai. Bagian rahasia alamatnya adalah HMAC sehingga tidak perlu disimpan; mengganti alamat langsung mematikan yang lama.
- **Jadwal** berjalan sekali sehari di zona waktu orang yang menerbitkan. Giliran berikutnya disimpan di database dan dimajukan dalam transaksi yang sama dengan pembuatan eksekusi, jadi satu giliran tidak pernah berjalan dua kali. Giliran yang terlewat lebih dari satu jam dilewati.
- Jika eksekusi otomatis gagal, pembuat workflow menerima satu notifikasi, bukan satu untuk setiap kegagalan.

## Pengamanan panggilan ke luar

- Rahasia koneksi dienkripsi dengan AES-256-GCM dan tidak pernah dikirim kembali ke browser. Isi `ENCRYPTION_KEY` di produksi; di laptop boleh kosong.
- Langkah HTTP hanya bisa menghubungi alamat publik. Pemeriksaannya ada di dalam pencarian DNS koneksi itu sendiri dan pengalihan tidak diikuti, jadi workflow tidak bisa dipakai untuk masuk ke jaringan internal server.
- API key hanya dikirim ke situs tempat kunci itu didaftarkan. Pesan Discord tidak bisa memanggil `@everyone`, dan di mode demo pesan chat selalu disimulasikan.

## Hak akses dan batas pemakaian

- Setiap permintaan di dalam workspace memeriksa keanggotaan lebih dulu. Orang luar mendapat `404`, jadi id tidak bisa ditebak-tebak. Owner dan Admin mengelola anggota, koneksi, dan semua workflow; Member mengelola workflow buatannya sendiri.
- Sesi login adalah JWT di cookie httpOnly dan SameSite. Mengganti password mengakhiri semua sesi lain.
- Login, pendaftaran, undangan, dan uji koneksi punya batas sendiri. Hitungannya ada di memori server, jadi setiap instance menghitung terpisah. Batas webhook dan AI dihitung di database dan berlaku untuk semua instance.
- Satu workspace menampung paling banyak 200 workflow, dan satu orang memiliki paling banyak 20 workspace.
- Server menolak menyala jika pengaturannya tidak aman, misalnya produksi tanpa `ENCRYPTION_KEY` atau mode demo tanpa `HTTP_ALLOWED_HOSTS`.

## Cara kerja langkah AI

- Gemini dan Claude berada di balik satu adapter kecil (`backend/src/ai/ai-client.ts`): teks masuk, JSON sesuai skema keluar. Menambah penyedia berarti menambah satu fungsi di sana, daftar modelnya, dan satu jenis koneksi.
- Setiap langkah AI memilih koneksi yang punya kunci dan model sendiri. Langkah tanpa koneksi memakai aturan kata sederhana dan ditandai simulasi, jadi workflow bisa dicoba tanpa kunci.
- Teks dari luar dikirim terpisah dari instruksi, dan model diminta tidak pernah menurutinya. Jawabannya diperiksa lagi sebelum dipakai langkah berikutnya. Langkah AI hanya bisa mengisi kolomnya sendiri; ia tidak bisa memanggil alat atau memilih tujuan data.
- Yang dikirim ke AI hanya pesannya, bukan semua data yang terkumpul. Di paket gratis Gemini, Google boleh memakai teks itu, jadi pakai data karangan.
- Kalimat dalam jawaban AI mengikuti bahasa pesannya, bukan bahasa aplikasi.
- Satu workspace bisa memakai 200 langkah AI dalam 24 jam (`AI_DAILY_LIMIT`), dan riwayat menampilkan token tiap langkah. Dashboard menunjukkan 14 hari terakhir dan berapa bagian batas yang sudah terpakai. Mode demo tidak pernah memanggil AI.

## Teknologi

- **Backend:** NestJS 12, Prisma 7, PostgreSQL, JWT di cookie httpOnly
- **Frontend:** React 19, Vite, Tailwind CSS 4, TanStack Query, React Flow, Recharts, GSAP, Motion, Lenis
- **Pengujian:** Vitest dan Playwright

## Menjalankan di komputer sendiri

Butuh Node.js 24 dan PostgreSQL (bisa dengan `docker compose up -d`).

```bash
cd backend
cp .env.example .env       # lalu isi JWT_SECRET (caranya ada di file itu)
npm install
npx prisma migrate deploy
npx tsx prisma/seed.ts     # workspace demo
npm run start:dev          # http://localhost:3002

# di terminal kedua, dari folder utama repo
cd frontend
npm install
npm run dev                # http://localhost:5175
```

Akun demo (password `demo1234`): `maya@harbor.test` (Owner), `dewi@harbor.test` (Admin), `raka@harbor.test` dan `noah@harbor.test` (Member).

## Deploy ke Vercel

Folder utama repo adalah satu proyek Vercel: frontend disajikan sebagai file statis, dan aplikasi NestJS yang sama berjalan sebagai satu fungsi di `/api`. PostgreSQL apa pun bisa dipakai; demonya dirancang untuk Neon.

| Variabel                          | Isi                                                                     |
| --------------------------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`                    | Connection string yang pooled                                           |
| `JWT_SECRET`, `CRON_SECRET`       | Dua teks acak yang berbeda, minimal 32 karakter                         |
| `ENCRYPTION_KEY`                  | 64 karakter heksadesimal                                                |
| `FRONTEND_URL`                    | Hanya untuk domain sendiri; di Vercel alamat situsnya dikenali otomatis |
| `NODE_ENV`                        | `production`                                                            |
| `DEMO_MODE`, `HTTP_ALLOWED_HOSTS` | Hanya untuk demo publik: `true` dan daftar pendek host                  |

Fungsi serverless berhenti setelah menjawab, jadi eksekusi dilanjutkan di latar belakang dengan `waitUntil`, termasuk percobaan ulangnya. Jika fungsinya terputus, eksekusi masih ada di database dan diambil oleh permintaan berikutnya. Jadwal diperiksa saat ada permintaan masuk, atau saat `/api/cron/tick` dipanggil dengan rahasia cron. Paket gratis Vercel hanya memanggilnya sekali sehari, dan giliran yang terlewat lebih dari satu jam dilewati. Jika kamu mengandalkan jadwal, panggil alamat itu tiap beberapa menit dari penjadwal lain, atau jalankan backend di server yang selalu menyala.

Di mode demo, AI, Telegram, dan Discord selalu disimulasikan, koneksi tidak bisa ditambah, workspace contoh dikembalikan setiap hari, dan akun buatan pengunjung dihapus setelah 7 hari.

## Pengujian

```bash
npm test                   # di backend/ dan di frontend/

# di e2e/, dengan PostgreSQL menyala dan backend/.env terisi; memakai database flowmind_e2e sendiri
npm install
npx playwright install chromium   # tidak perlu di Windows, yang memakai Microsoft Edge
npx playwright test
```

Isi saat ini: 210 unit test backend dan 66 unit test frontend, ditambah 17 test end-to-end yang mengeklik aplikasi sungguhan.

## Lisensi

[MIT](LICENSE)
