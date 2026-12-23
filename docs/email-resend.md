# Emel berjenama melalui Resend

Sistem boleh menghantar emel HTML berjenama terus kepada penaja, dengan rupa yang sama untuk semua jenis:

| Emel | Dihantar dari | Kandungan |
|---|---|---|
| **Peringatan bayaran dan sambungan kontrak** | Peringatan, "Emel" pada satu penaja, atau "Hantar emel berjenama" untuk penaja yang dipilih | Jadual anak dan jumlah, butang "Jawab: sambung atau tidak" (pautan peribadi `/sambung/...`, jawapan direkod dalam sistem; WhatsApp sebagai alternatif), nota potongan automatik untuk AutoInfaq dan SI |
| **Pautan surat persetujuan** | Surat Persetujuan, selepas pautan dijana, "Hantar emel berjenama" | Butang tandatangan, tarikh luput, nota pautan peribadi |
| **Resit bayaran** | Bayaran Bulanan, butang emel pada baris bayaran | Ringkasan bayaran dan resit rasmi (PDF) sebagai lampiran |
| **Jemputan dan set semula kata laluan** | Supabase Auth | Rupa yang sama, dipasang sebagai templat Supabase |

Semua kandungan dibina di pelayan (fungsi `send-email`) daripada medan yang disahkan. Nama dan emel penaja diambil daripada pangkalan data, bukan daripada pelayar, jadi pelayar tidak boleh menghantar kandungan sesuka hati atas nama Syria Care. Setiap emel yang berjaya direkod dalam Log Aktiviti dan garis masa penaja.

## Pratonton sudah berfungsi

Pada dialog emel, admin melihat **pratonton sebenar** emel itu (dalam bingkai terasing, tanpa skrip). Pratonton berfungsi walaupun penghantaran belum disambungkan. Sebelum itu, butang "Buka dalam aplikasi emel" menggunakan teks biasa seperti dahulu.

## Menyambungkan penghantaran

1. **Resend:** domain pengirim sudah disahkan (lihat panduan SMTP). Cipta kunci API baharu dengan kebenaran **Sending access** sahaja. Jangan tampal kunci dalam sembang atau kod.
2. **Rahsia pelayan:** di Supabase, Edge Functions, Secrets (atau CLI):

   ```bash
   supabase secrets set RESEND_API_KEY=<kunci> EMAIL_FROM="Syria Care <orphan@syriacare.org.my>" EMAIL_REPLY_TO=orphan@syriacare.org.my
   ```

   `EMAIL_LOGO_URL` pilihan, jika logo berpindah domain.
3. **Deploy fungsi** (jika diubah): `supabase functions deploy send-email`
4. **Hidupkan butang:** tetapkan `VITE_EMAIL_API=true` pada hos (Vercel atau Cloudflare Pages) dan bina semula.
5. **Uji:** buat satu penaja ujian dengan emel anda sendiri, kemudian hantar satu peringatan, satu pautan persetujuan dan satu resit kepadanya.

## Selepas berpindah domain

Tetapkan `APP_ORIGIN` pada hos (Vercel). Alamat laman dan logo emel mengikutnya. Jika mahu menukar nilai lalai dalam kod, ubah `supabase/functions/_shared/origins.ts` dan `BRAND` dalam `supabase/functions/send-email/templates.ts`. Ubah logo dalam templat Supabase dengan menjalankan semula skrip di bawah.

## Mengubah rupa emel

Semua emel datang daripada satu fail: `supabase/functions/send-email/templates.ts` (diuji dalam `src/emailTemplates.test.js`). Selepas mengubahnya:

```bash
node --experimental-strip-types scripts/build-auth-templates.mjs
```

Ini menjana semula `supabase/email-templates/invite.html` dan `recovery.html`, yang perlu ditampal semula di Supabase, Authentication, Email Templates. Emel lain (peringatan, persetujuan, resit) dikemas kini dengan men-deploy semula fungsi `send-email`.

## Perkara yang perlu diketahui

- Emel ini **transaksi** (berkaitan tajaan penaja), bukan pemasaran, jadi tiada pautan berhenti melanggan. Jangan gunakannya untuk iklan.
- Had Resend: lebih kurang 2 permintaan sesaat, jadi fungsi menghantar satu demi satu dan 60 emel sekali panggil. Aplikasi membahagikan senarai besar secara automatik.
- Lampiran resit dihadkan sekitar 1.5 MB dan mestilah PDF.
- Emel yang tidak sampai: semak Resend, Logs, dan folder spam penaja. Penaja tanpa emel yang sah dilaporkan dalam keputusan penghantaran.
