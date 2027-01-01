# Arus — Terminal DLMM

Terminal publik hanya baca untuk riset pool Solana. Bukan saran finansial. Tanpa build, akun, transaksi, analitik, iklan atau dependensi eksternal selain data publik Meteora.

## Menjalankan

Jalankan `python3 -m http.server 8000 --bind 127.0.0.1` dari folder proyek dan buka situs lokal pada port 8000. Untuk Pages, sajikan kelima berkas dari direktori yang sama. Path relatif mendukung subdirektori. Gunakan browser modern dan internet.

## Data publik

Browser mengirim GET langsung ke satu endpoint tanpa kredensial atau referrer.

    https://dlmm.datapi.meteora.ag/pools?page=1&page_size=100&sort_by=volume_24h:desc

Dokumentasi DLMM menyebut 30 permintaan per detik. https://docs.meteora.ag/api-reference/dlmm/overview

- Satu halaman hingga 100 pool menurut volume 24 jam. Data tidak mencakup seluruh pasar. Nama sama dapat mewakili pool berbeda. Cocokkan alamat publik pada detail.
- Polling 60 detik per tab aktif. Refresh manual minimal 30 detik setelah sukses. Tab tersembunyi berhenti melakukan polling. Pencarian, grafik, filter dan sortir diproses lokal.
- Cache sessionStorage per tab berisi data pasar publik dan status percobaan ulang. Saat dibuka ulang dalam sesi, cache berumur kurang dari 24 jam dapat digunakan. Waktu WIB menunjukkan keberhasilan penerimaan data, bukan waktu transaksi terakhir.
- Batas waktu 12 detik. Jika gagal termasuk HTTP 429, data terakhir diberi label Basi. Tanpa cache, status Offline. Percobaan ulang setelah 60, 120, 240, 480 lalu 900 detik, atau lebih lama jika Retry-After tersedia melalui CORS. Data berumur 90 detik juga ditandai basi.

## Membaca terminal

- Simulasi generik memakai pool valid yang unik menurut alamat. Aktif berarti tidak masuk daftar blokir Meteora, TVL dan volume 24 jam positif. Tahap kedua menambahkan minimum TVL. Kandidat juga memenuhi minimum fee/TVL. Nilai awal filter hanya contoh publik dan bisa diubah.
- Tabel mengikuti dua batas angka dan pencarian pair. Semua menghapus pencarian dan kedua batas. Tabel bisa mencakup pool nonaktif. Buka detail untuk melihat status kandidat. Pencarian tidak mengubah funnel.
- Fee/TVL (%) = fee 24 jam dalam USD / TVL saat ini dalam USD × 100. APR estimasi (%) = fee/TVL (%) × 365. Ekstrapolasi sederhana ini mengabaikan perubahan likuiditas, rentang harga, biaya dan kerugian. Tidak ada jaminan hasil. Data yang tidak tersedia ditandai dengan garis panjang.
- Grafik menampilkan volume USD selama 30 menit, 1, 2, 4, 12 dan 24 jam terakhir. Jendela saling tumpang tindih. Harga Y/X menunjukkan unit Y per X.
- Klik judul kolom untuk mengurutkan dan klik lagi untuk membalik. Ketuk baris untuk detail. Pada HP geser tabel secara horizontal. Tekan / untuk mencari, Esc untuk menghapus pencarian dan R di luar input untuk memperbarui.

Lisensi MIT. Lihat LICENSE.
