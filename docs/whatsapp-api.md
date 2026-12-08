# Menyambungkan API WhatsApp untuk peringatan

Halaman **Peringatan Bayaran** sudah ada pilihan pukal: pilih penaja, kemudian **Hantar melalui API WhatsApp**, **Ingatkan satu demi satu** atau **Tandakan sudah diingatkan**. Butang API kekal tidak aktif sehingga langkah di bawah siap.

## Bagaimana ia berfungsi

1. Aplikasi menyediakan setiap peringatan sebagai **templat** (nama + pemboleh ubah), bukan teks panjang. Lihat `src/reminderPayload.js`.
2. Aplikasi memanggil fungsi pelayan `send-reminders` (`supabase/functions/send-reminders`). Hanya staf (admin atau staf) boleh memanggilnya.
3. Fungsi itu mengambil nombor telefon penaja **daripada pangkalan data** (bukan daripada pelayar), menghantar templat melalui `provider.ts`, dan merekod setiap penaja yang berjaya dalam log supaya peringatan ditandakan sudah dibuat.
4. Sehingga penyedia disambungkan, fungsi itu memulangkan `configured: false` dan tiada mesej dihantar.

## Peraturan WhatsApp yang perlu diketahui

- Mesej yang **dimulakan oleh perniagaan** (peringatan) mesti menggunakan **templat yang diluluskan** oleh Meta. Teks bebas hanya dibenarkan dalam tempoh 24 jam selepas penaja membalas.
- Pemboleh ubah templat **tidak boleh mengandungi baris baharu**, dan aplikasi sudah memastikan ini (satu baris, maksimum 200 aksara).
- Penaja perlu **bersetuju menerima mesej** (opt-in). Pastikan persetujuan ini direkod sebelum penghantaran pukal. Pematuhan PDPA terletak pada Syria Care.
- Setiap perbualan dikenakan bayaran mengikut kadar penyedia dan kategori mesej (Utility untuk peringatan).

## Langkah menyambung (Meta WhatsApp Cloud API)

1. **Akaun:** cipta Meta Business Account, tambah produk WhatsApp, dan daftar nombor telefon pengirim (bukan nombor yang sedang digunakan pada aplikasi WhatsApp biasa).
2. **Templat:** di WhatsApp Manager, Message templates, cipta tiga templat berikut. Bahasa **Malay (ms)**, kategori **Utility**. Nama templat mesti sama seperti di bawah.

   | Nama | Pemboleh ubah | Teks |
   |---|---|---|
   | `payment_reminder` | 1 nama penaja, 2 bulan dan tahun, 3 nama anak, 4 jumlah | Assalamualaikum {{1}}. Peringatan mesra untuk sumbangan tajaan bulan {{2}} bagi {{3}} sebanyak {{4}}. Jika sudah membuat bayaran, sila kongsikan bukti bayaran. Terima kasih atas sokongan anda. Syria Care Malaysia |
   | `contract_renewal` | 1 nama penaja, 2 nama anak, 3 tarikh tamat | Assalamualaikum {{1}}. Tempoh tajaan {{2}} akan tamat pada {{3}}. Adakah tuan/puan bersetuju untuk menyambung tajaan dengan kontrak baharu? Sila balas SETUJU atau TIDAK. Syria Care Malaysia |
   | `autodebit_renewal` | 1 nama penaja, 2 nama anak, 3 tarikh tamat | Assalamualaikum {{1}}. Tajaan {{2}} dibayar melalui potongan automatik dan tamat pada {{3}}. Bagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat, sila balas SETUJU jika ingin menyambung atau TIDAK jika tidak menyambung. Syria Care Malaysia |

   Jika Meta meminta contoh pemboleh ubah, isi nilai biasa seperti "Ahmad Faizal", "November 2026", "Danish", "RM 300", "10 Januari 2027". Jika teks diubah semasa kelulusan, ubah juga `REMINDER_TEMPLATES` dalam `src/reminderPayload.js` supaya sama.
3. **Token:** cipta System User di Meta Business Settings dan jana token kekal dengan kebenaran `whatsapp_business_messaging`.
4. **Rahsia pelayan** (jangan masukkan dalam kod atau sembang). Di Supabase: Edge Functions, Secrets, atau melalui CLI:

   ```bash
   supabase secrets set WA_PROVIDER=cloud WA_PHONE_NUMBER_ID=<id> WA_ACCESS_TOKEN=<token> WA_LANGUAGE=ms
   ```
5. **Deploy fungsi:**

   ```bash
   supabase functions deploy send-reminders
   ```
6. **Hidupkan butang:** tetapkan pemboleh ubah persekitaran `VITE_WHATSAPP_API=true` pada hos (Vercel atau Cloudflare Pages), kemudian bina semula.
7. **Uji:** tambah satu penaja ujian dengan nombor anda sendiri, pilih hanya penaja itu, dan tekan **Hantar melalui API WhatsApp**. Semak mesej diterima dan penaja ditandakan sudah diingatkan.

`provider.ts` ditulis berdasarkan dokumentasi Cloud API dan **belum diuji dengan akaun sebenar**. Semak ia dengan satu mesej sebelum penghantaran pukal.

## Menggunakan penyedia lain (Twilio, 360dialog, Murpati dan lain-lain)

Hanya `provider.ts` perlu diubah: fungsi `configured()` dan `sendTemplate({ to, template, params })`. Kontraknya kekal sama, jadi halaman Peringatan tidak berubah. Jika penyedia tidak menyokong templat berpemboleh ubah dengan nama yang sama, hantar teks yang dibina daripada `REMINDER_TEMPLATES[template].body` dengan pemboleh ubah diganti.

## Perkara yang belum ada

- **Balasan penaja** (SETUJU atau TIDAK) masuk ke nombor perniagaan, bukan ke aplikasi ini. Untuk menerimanya dalam sistem, perlukan webhook masuk dan rekod persetujuan sambung. Ini ciri berasingan.
- **Status penghantaran** (dibaca, gagal kemudian) belum direkod. Hanya penerimaan oleh API yang direkod.

## Murpati (WhatsApp melalui nombor sendiri)

Fungsi `send-reminders` menggunakan Murpati apabila dua secret ini ada (Supabase, Edge Functions, Secrets; jangan letak di Vercel):

- `MURPATI_API_KEY` (bermula `sk_`, kebenaran `messages:send` dan `sessions:read`)
- `MURPATI_SESSION_ID` (bermula `sess_`, status "connected" di murpati.com/devices)

Murpati mengutamakan mesej teks biasa, jadi tiada templat Meta diperlukan. Teks dibina di pelayan daripada medan yang disahkan (sama seperti templat), dengan pautan bayar atau pautan sambung pada baris sendiri. Dihantar satu demi satu dengan jeda 2 hingga 5.5 saat (nombor peribadi; elak disekat WhatsApp), 12 mesej sekali panggil (klien memecahkan senarai besar secara automatik). Had Murpati: 500 permintaan sejam (Pro). Sesi diperiksa dahulu dan cuba disambung semula jika terputus.

Untuk hidupkan butang "Hantar melalui API WhatsApp", tetapkan `VITE_WHATSAPP_API=true` di Vercel dan deploy semula. Jika secret Murpati tiada, fungsi kembali menggunakan Meta Cloud API (jika `WA_PROVIDER=cloud`), atau menjawab `configured: false`.

### Mesej sistem lain (fungsi `send-whatsapp`)

Selain peringatan, staf boleh menghantar melalui Murpati: pautan tandatangan persetujuan (dialog pautan), pautan bayar atau jemputan potongan bulanan (kad "Pautan bayaran dalam talian" di profil penaja), dan resit PDF (butang WhatsApp pada jadual Bayaran Bulanan). Teks dibina di pelayan, pautan mesti menuju ke aplikasi ini, dan nombor diambil daripada pangkalan data. Setiap penghantaran direkod dalam garis masa penaja. Butang hanya muncul jika `VITE_WHATSAPP_API=true`. Resit dihantar sebagai dokumen PDF dengan kapsyen; format ini belum diuji dengan akaun Murpati sebenar, jadi cuba satu resit kepada diri sendiri dahulu.

## Ayat notifikasi boleh diubah admin

Admin utama boleh mengubah ayat semua mesej WhatsApp sistem (peringatan bayaran, peringatan sambung, pautan persetujuan, pautan bayar, jemputan potongan bulanan, resit) di menu Pentadbiran, Ayat Notifikasi. Tempat letak seperti `{{sponsor}}` diisi sistem; yang bertanda * (contoh `{{pautan}}`) wajib ada. Ayat disimpan dalam jadual `message_templates` (migrasi 0023) melalui RPC yang menyemak semula tempat letak. Jika satu mesej tiada ubahan, atau ubahan tidak sah, ayat asal dalam `supabase/functions/_shared/messageDefs.ts` digunakan. Pautan bayar/jawapan pada peringatan dilampirkan sistem pada baris terakhir. Emel dan mesej WhatsApp Web manual tidak terjejas.
