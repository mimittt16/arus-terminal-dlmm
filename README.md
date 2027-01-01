# Arus · Terminal DLMM

Terminal Solana statis berbahasa Indonesia. Mode awal PAPER, dengan grafik candlestick, simulasi LP dan alert lokal. LIVE Pantau opsional hanya membaca portofolio mainnet. Bukan saran finansial. LP bisa kehilangan modal dan data bisa terlambat.

## Jalankan

Jalankan `python3 -m http.server 8000 --bind 127.0.0.1` dari folder proyek lalu buka situs lokal pada port 8000. Untuk Pages, sajikan seluruh isi folder di root atau subdirektori yang sama melalui HTTPS. Tanpa build, pustaka eksternal, konfigurasi rahasia, pelacakan atau iklan. Gunakan browser modern. Lisensi kode MIT.

## Pasar dan grafik

- Klik pair untuk memilih pool menurut alamat. Nama pair dapat berulang. Tabel mengambil hingga 100 pool dengan volume 24 jam terbesar. Harga Y/X menunjukkan jumlah token Y per X. Pilih 5m, 30m atau 1j untuk interval candle. Volume ada di bawah harga. Jika OHLCV belum tersedia, grafik memakai sampel harga terakhir per interval dari polling selama tab terbuka, maksimum 240 sampel per pool yang dipilih. Satu titik berarti baru satu interval tersedia.
- Klik judul kolom untuk mengurutkan dan klik lagi untuk membalik. Filter minimum TVL, minimum fee/TVL dan pencarian hanya memengaruhi baris yang tampil. Pool yang dipilih tetap aktif selama ada dalam respons pasar. Semua menghapus batas dan pencarian. Pada HP geser tabel mendatar. Tekan / untuk mencari, Esc untuk membersihkan pencarian, R di luar input untuk memperbarui pasar.
- Funnel generik menghitung pool valid unik, lalu pool aktif yang memenuhi minimum TVL, lalu kandidat yang juga memenuhi minimum fee/TVL. Aktif berarti tidak masuk daftar blokir Meteora, TVL dan volume 24 jam positif. Pencarian tidak mengubah funnel. Batas awal hanya contoh.
- Fee/TVL (%) = fee 24 jam / TVL sekarang × 100 dalam USD. APR estimasi (%) = fee/TVL (%) × 365 tanpa compounding, biaya atau jaminan hasil.
- Alert ≥ atau ≤ diperiksa saat dibuat dan saat data harga baru diterima. Banner sekali picu tersimpan sampai dihapus. localStorage menyimpan nama dan alamat pool publik, kondisi, target dan harga pemicu. Gunakan Hapus untuk menghapus alert. Pemantauan memerlukan tab aktif, harga segar dan pool di 100 teratas. Harga yang melintasi level di antara sampel bisa terlewat.

## Simulasi PAPER

- Saldo awal virtual US$1.000. Satu posisi atau order aktif per tab. Reload menghapus saldo simulasi, riwayat dan posisi. Trade menyediakan nominal US$25/50/100/250 serta keluar 25/50/75/100% dari sisa posisi. Orders mencatat aktivitas. Position menunjukkan detail dan jalan kembali ke pool posisi.
- Entry mengikuti harga sebelum digeser. Geser label Entry di antara SL dan TP sebelum memasang order untuk mereservasi saldo hingga harga mencapai atau melewati level dari arah awal. Order terisi pada harga sampel, atau dibatalkan jika sudah di luar rentang TP/SL atau pool tidak aktif saat pemicu. Pembatalan mengembalikan reservasi. Atur ulang mengembalikan level awal sebelum pembukaan.
- Setelah terisi, Entry terkunci. TP dan SL dapat digeser selama tetap mengapit entry dan harga. Ketika sampel mencapai batas, sisa posisi paper ditutup pada harga sampel. Posisi dan order dijeda saat harga basi atau pool keluar dari daftar. Data yang hilang bisa membuat posisi menunggu sampai pool kembali. Reload memulai sesi baru.
- Model ilustratif LP produk konstan 50/50 menganggap nilai Y dalam USD tetap. Nilai = nominal tersisa × akar(harga sekarang / harga masuk) + estimasi fee. PnL berjalan = nilai − nominal tersisa. Estimasi fee bertambah sebesar nominal × rasio fee/TVL harian dalam pecahan × detik data segar / 86.400. Rasio hilang memberi nol tambahan. Keluar sebagian membagi modal dan fee secara proporsional. Model mengabaikan distribusi bin DLMM, rentang likuiditas, reward, slippage dan biaya transaksi.

## Connect wallet dan LIVE Pantau

1. Pilih Connect wallet, lalu Phantom atau Solflare melalui ekstensi yang menyuntikkan provider Solana. Setujui pembacaan alamat publik di ekstensi. Jangan pernah memberikan frasa pemulihan atau kunci pribadi.
2. Baca risiko dan pilih Aktifkan LIVE Pantau. Baru saat itu browser mengirim alamat publik ke Meteora melalui parameter user. Meteora dapat melihat alamat dan IP pengunjung. Panel menampilkan posisi terbuka per pool, nilai USD, fee belum diklaim, PnL dan status rentang dari API. Buka detail untuk melihat alamat posisi. Waktu diterima dan waktu data dapat berbeda.
3. Kembali PAPER menghentikan polling posisi dan menghapus tampilan. Klik tombol nama akun untuk memutus koneksi atau membuka lagi pilihan mode. Pergantian akun atau pemutusan mengembalikan PAPER. Halaman tidak menyimpan alamat pengguna atau portofolio ke penyimpanan browser. Simulasi paper berjalan terpisah saat memantau.

Fitur live terbatas pada pemantauan. Distribusi npm @meteora-ag/dlmm 2.0.2 memakai impor paket seperti @solana/kit yang tidak dapat diselesaikan langsung oleh browser tanpa pemetaan atau bundling dependensi. Arus tidak membuat instruksi, meminta tanda tangan, membuka atau menutup LP nyata, atau mengklaim fee. Batas nominal live, simulasi dan konfirmasi transaksi belum tersedia.

## Jaringan

GET langsung tanpa kredensial, pengalihan atau referrer. Origin API tunggal https://dlmm.datapi.meteora.ag

- /pools?page=1&page_size=100&sort_by=volume_24h:desc
- /pools/{alamat_pool}/ohlcv?timeframe={5m|30m|1h}&start_time={detik_unix}&end_time={detik_unix}
- /portfolio/open?user={alamat_publik}&page={halaman}&page_size=50 hanya dalam LIVE Pantau.

Batas dokumentasi DLMM 30 permintaan per detik. Polling per tab aktif sekitar 60 detik per sumber, maksimum tiga sumber dalam mode pantau. Refresh pasar manual minimal 30 detik setelah sukses. Perubahan pool, interval atau halaman dapat memicu GET tambahan. Cache pasar di sessionStorage hingga 24 jam, candle dan posisi di memori. Timeout 12 detik. Kegagalan memicu jeda per sumber 60, 120, 240, 480 lalu 900 detik atau lebih lama sesuai Retry-After jika terbaca melalui CORS. HTTP 429 juga menjeda permintaan baru lintas sumber. Pasar berstatus Basi ketika gagal atau 90 detik sejak sukses, Offline bila gagal tanpa cache. Jam dalam WIB.

- https://docs.meteora.ag/api-reference/dlmm/overview
- https://dlmm.datapi.meteora.ag/api-docs/openapi.json
- https://www.npmjs.com/package/@meteora-ag/dlmm/v/2.0.2
