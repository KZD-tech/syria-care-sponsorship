# Bayaran dalam talian (Bayarcash)

Penaja boleh membayar bulan tajaan yang belum dijelaskan secara dalam talian melalui FPX. Bayaran yang berjaya direkodkan sendiri pada anak dan bulan yang betul, tanpa admin menaip apa-apa.

## Cara ia berfungsi

1. **Dua pintu masuk.** Butang "Bayar sekarang" dalam portal penaja (selepas log masuk), atau pautan bayar peribadi `/bayar/<token>` dalam emel dan WhatsApp peringatan (tanpa log masuk, sah 30 hari).
2. Sistem menyenaraikan bulan **belum dibayar** untuk setiap anak (24 bulan terakhir). Penaja menanda bulan yang mahu dibayar, membayar melalui FPX, dan dibawa ke halaman Bayarcash.
3. Selepas bayaran, penaja dihantar semula ke `/bayar/selesai`. Halaman itu bertanya pelayan, dan pelayan bertanya terus kepada Bayarcash. Bayaran direkodkan hanya selepas Bayarcash sendiri mengesahkan transaksi berjaya dengan jumlah yang tepat.
4. Bayarcash juga menghubungi fungsi `bayarcash` (callback). Jika penaja menutup pelayar sebelum kembali, bayaran tetap direkodkan.

**Semua jenis bayaran (Manual, ONPAY, AutoInfaq, SI, Emel) boleh membayar dalam talian.** Hanya anak Tabung Yatim tidak ditawarkan (dibayar daripada tabung).

## Keselamatan

- Jumlah **tidak pernah diambil daripada pelayar**. Pelayan mengira semula dari pangkalan data (`pay_due`).
- Rekod bayaran dibuat hanya oleh `online_payment_settle` (hanya `service_role`), sekali sahaja (selamat diulang), dan hanya jika jumlah Bayarcash sama dengan jumlah pesanan.
- Return URL dan badan callback **tidak dipercayai** untuk menyatakan "berjaya". Semakan checksum callback dicatat sebagai maklumat tambahan sahaja.
- Pautan bayar: token rawak 244 bit, hanya SHA-256 disimpan, pautan baharu membatalkan yang lama.
- Had 8 pesanan belum selesai sejam bagi setiap penaja.
- Jika wang diterima tetapi bulan itu telah direkod oleh staf atau jumlah berbeza, pesanan masuk status **review** (kad merah "Bayaran dalam talian perlu disemak" di Tindakan Hari Ini). Tiada rekod ditimpa. Pulangkan wang melalui papan pemuka Bayarcash jika berganda.

## Persediaan (sandbox dahulu)

1. Daftar akaun sandbox: https://console.bayarcash-sandbox.com. Cipta **Portal** dan salin **Portal Key**. FPX (saluran 1) aktif secara lalai. Minta Bayarcash aktifkan **DuitNow Online Banking/Wallets (5)** dan **Kad (12)** untuk portal anda.
2. Cipta **Personal Access Token** dan salin **API Secret Key** (Settings). Token sandbox dan produksi berbeza.
3. Di Supabase: Edge Functions, Secrets, tambah:

   | Nama | Nilai |
   |---|---|
   | `BAYARCASH_TOKEN` | Personal Access Token |
   | `BAYARCASH_SECRET` | API Secret Key |
   | `BAYARCASH_PORTAL_KEY` | Portal Key |
   | `BAYARCASH_ENV` | `sandbox` (lalai) atau `production` |

   Jangan tampal nilai ini dalam sembang atau kod.
4. Di Vercel: tambah `VITE_ONLINE_PAYMENTS=true` dan deploy semula. Butang dalam portal dan pautan dalam peringatan hanya muncul selepas ini.
5. Bayarcash akan menghubungi `https://wbgcclrhocrgmwumkqgs.supabase.co/functions/v1/bayarcash` (alamat ini diberi kepada Bayarcash secara automatik pada setiap pesanan; tiada tetapan callback manual diperlukan).
6. Uji: hantar pautan bayar kepada diri sendiri, bayar jumlah kecil di sandbox, dan semak bahawa bulan itu bertukar kepada dibayar dan baris baharu "Bayarcash" muncul di Sejarah Transaksi.

## Pergi ke produksi

Tukar tiga rahsia kepada nilai akaun produksi, tetapkan `BAYARCASH_ENV=production`, kemudian buat satu bayaran sebenar yang kecil dan semak rekodnya.

## Bila ada masalah

- Pesanan disimpan dalam jadual `online_payments`; lajur `last_error` menyimpan sebab Bayarcash menolak (contoh checksum tidak sepadan atau saluran belum diaktifkan).
- Log fungsi: Supabase, Edge Functions, `bayarcash`, Logs.
- Penaja tanpa emel yang sah tidak boleh membayar (Bayarcash memerlukan emel pembayar). Lengkapkan emel pada profil penaja.

## Perkara yang perlu disahkan di sandbox

Dokumentasi Bayarcash dibaca dari rujukan API v3, tetapi belum diuji dengan akaun sebenar kerana persekitaran pembangunan tidak boleh menghubungi Bayarcash. Semak pada ujian pertama:

1. Cipta pesanan berjaya dan mendapat `url` checkout (jika "checksum tidak sepadan", medan yang ditandatangani dalam `supabase/functions/bayarcash/core.ts` `buildIntent` perlu diselaraskan).
2. Senarai `GET /v3/transactions?order_number=` memulangkan transaksi dengan `status`, `amount`, `order_number` (digunakan untuk pengesahan).
3. Pesanan bertukar kepada `paid` dan baris `payments` dicipta.

## Direct Debit (potongan bulanan automatik)

Penaja mendaftar satu e-mandat FPX; Bayarcash sendiri menolak wang setiap bulan (awal bulan, cuba semula sekali pada 25–28 jika gagal). Sistem tidak mencetuskan potongan, hanya merekodkannya.

- **Daftar**: kad "Potongan bulanan automatik" di halaman `/bayar/<token>` dan portal penaja. Jumlah = jumlah bulanan semua anak aktif (bukan Tabung Yatim), dikira di pelayan. No. KP/pasport diminta jika tiada pada rekod dan hanya dihantar kepada Bayarcash. Caj pendaftaran RM1.00 oleh bank; kelulusan bank 3–5 hari bekerja.
- **Fungsi Edge `bayarcash`**: `dd_create` (POST /mandates), `dd_status`, dan panggilan balik `authorization`, `bank_approval`, `transaction`. Mandat dan potongan sentiasa disahkan melalui API Bayarcash sebelum direkodkan; potongan yang jumlahnya tidak sepadan masuk status `review` (kad Tindakan Hari Ini).
- **Tetapan di portal Bayarcash**: letakkan URL panggilan balik mandat/transaksi `https://wbgcclrhocrgmwumkqgs.supabase.co/functions/v1/bayarcash`, dan pastikan saluran Direct Debit (3) diaktifkan pada portal.
- **Jadual**: `direct_debits`, `direct_debit_charges` (migrasi 0021). Status mandat dipaparkan pada profil penaja (kad pautan bayaran).
- **Belum disahkan dengan Bayarcash sebenar**: bentuk jawapan POST /mandates, perkataan status mandat dan medan transaksi. Kod berhati-hati (status tidak dikenali tidak dikira aktif); uji pendaftaran di sandbox dan semak `direct_debits.last_error`.

**Bayaran sekali bayar (FPX)** dan **Direct Debit** kedua-duanya dipaparkan; penaja memilih. DuitNow/QR dan kad kekal ditutup (kod saluran 5 dan 12 masih ada di pelayan). Untuk menyembunyikan FPX dan hanya paparkan Direct Debit, tetapkan `VITE_ONE_OFF_PAYMENTS=false` di Vercel dan deploy semula.
