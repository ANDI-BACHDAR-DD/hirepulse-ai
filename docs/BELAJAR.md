# Panduan belajar HirePulse AI

Pakai panduan ini supaya kamu bisa menjelaskan proyek ini dengan kata-katamu sendiri saat wawancara. Kerjakan berurutan, sekitar satu jam per bagian.

## 1. Ikuti satu lamaran dari awal sampai akhir

Buka file berikut sambil mencoba demo.

1. `src/components/public/apply-form.tsx`: tiga langkah, yaitu simpan formulir, unggah PDF, lalu konfirmasi.
2. `src/lib/applications.ts`: `createDraft` membuat alamat unggah sekali pakai, `confirmUpload` memeriksa filenya sudah ada.
3. `src/lib/queue.ts`: pekerjaan diserahkan ke QStash, atau dijalankan setelah respons terkirim.
4. `src/lib/pipeline.ts`: CV dibaca, dinilai, lalu kandidat diundang atau menunggu ditinjau.

**Coba jawab:** kenapa PDF tidak dikirim lewat server Next.js? Apa yang terjadi kalau browser ditutup tepat setelah unggah selesai?

## 2. Isolasi data antar perusahaan

Baca `supabase/migrations/0002_security.sql` dan fungsi `asUser` di `src/lib/db/client.ts`.

**Percobaan:** di `src/lib/queries.ts`, hapus filter `where` dari `getMetrics`, lalu buka dashboard dengan dua akun berbeda. Data perusahaan lain tetap tidak muncul. Kenapa?

**Pertanyaan wawancara yang mungkin muncul**
- Apa bedanya memeriksa akses di kode dan di RLS? Kenapa memakai keduanya?
- Kenapa `set local`, bukan `set`? Petunjuk: pikirkan connection pool.
- Kenapa service role key tidak dipakai?

## 3. Pekerjaan latar belakang yang aman diulang

Baca `screenApplication`. Perhatikan `lockedUntil`, `attempts`, dan syarat `status = 'SCREENING'` saat menyimpan.

**Coba jawab:** QStash mengirim pekerjaan yang sama dua kali pada detik yang sama. Baris kode mana yang mencegah dua email terkirim?

## 4. Waktu wawancara

Baca `src/lib/interview/service.ts`.

**Coba jawab**
- Kandidat memundurkan jam laptopnya. Apakah waktunya bertambah?
- Kenapa jawaban yang terlambat diganti draf terakhir, bukan ditolak?
- Apa gunanya `for("update")` saat tombol kirim ditekan dua kali?

## 5. AI sebagai komponen yang bisa salah

Baca `src/lib/ai/tasks.ts`, `sanitize.ts`, dan `schemas.ts`.

**Coba jawab**
- Apa itu prompt injection? Cari kandidat Tegar Prakoso di demo dan lihat peringatannya.
- Kenapa skor CV punya cadangan berbasis kata kunci, tetapi skor wawancara tidak?
- Kenapa label "Sangat disarankan" dihitung di kode, bukan diambil dari AI?

## 6. Kerjakan sendiri

Pilih minimal satu dan buat commit atas namamu. Jangan langsung minta AI menuliskannya. Tulis dulu rencanamu, lalu minta pendapat.

- **Mudah:** ekspor daftar kandidat ke CSV, mengikuti saringan yang sedang aktif.
- **Sedang:** catatan HR per kandidat. Kamu perlu tabel baru, kebijakan RLS, dan tes bahwa perusahaan lain tidak bisa membacanya.
- **Sulit:** jumlah dan durasi pertanyaan bisa diatur per lowongan. Angka 5 dan 180 ada di beberapa tempat. Cari semuanya.

## Cara menceritakannya

Jujur bahwa versi awal dibuat dengan bantuan AI, lalu tunjukkan pemahamanmu: satu keputusan yang kamu setujui beserta alasannya, satu bagian yang kamu ubah, dan satu hal yang akan kamu perbaiki.
