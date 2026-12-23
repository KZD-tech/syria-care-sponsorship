# Fungsi pelayan di Vercel (semua rahsia di satu tempat)

Fungsi pelayan (bayaran Bayarcash, emel Resend, WhatsApp Murpati, jemputan penaja dan staf) kini berjalan di Vercel pada `/api/<nama>`. Semua kunci rahsia disimpan di **Vercel, Settings, Environment Variables**. Tetapan `VITE_...` pula ialah tetapan awam yang dimasukkan ke dalam laman; jangan letak rahsia dengan awalan `VITE_`.

## Cara ia berfungsi

- Kod sumber kekal di `supabase/functions/<nama>/index.ts` (satu sumber sahaja).
- `npm run build:api` membundel setiap fungsi menjadi `api/<nama>.js` (fail janaan, jangan edit; ia di-commit supaya Vercel mengesan fungsi). `npm run build` menjananya semula.
- Laman memanggil `/api/<nama>` dengan token log masuk (`src/functionsApi.js`). Tetapkan `VITE_FUNCTIONS=supabase` untuk kembali kepada fungsi Supabase Edge (rollback).
- Had masa fungsi 60 saat. Penghantaran WhatsApp Murpati dipecahkan kepada 12 mesej sekali panggil.

## Pembolehubah di Vercel (Production)

| Nama | Keterangan |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci service role Supabase. **Rahsia**, jangan awalan `VITE_`. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Pilihan. Jika tiada, fungsi guna `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` yang sedia ada. |
| `BAYARCASH_TOKEN`, `BAYARCASH_SECRET`, `BAYARCASH_PORTAL_KEY` | Kunci Bayarcash. |
| `BAYARCASH_ENV` | `sandbox` atau `production`. |
| `BAYARCASH_CALLBACK_URL` | `https://sponsorship.syriacare.org.my/api/bayarcash` |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Emel Resend (`EMAIL_LOGO_URL` pilihan). |
| `MURPATI_API_KEY`, `MURPATI_SESSION_ID` | WhatsApp Murpati. |
| `WA_PROVIDER`, `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_LANGUAGE` | Hanya jika guna Meta Cloud API. |
| `APP_ORIGIN` | Alamat laman (lalai `https://sponsorship.syriacare.org.my`). Semua fungsi mengambil alamat dan senarai asal dibenarkan daripada sini, jadi tukar domain hanya perlu tukar nilai ini. |
| `EXTRA_ORIGINS` | Pilihan. Alamat lama dipisahkan koma yang masih dibenarkan (contoh `https://syria-care-sponsorship.vercel.app`) selagi pautan lama masih digunakan. |
| `VITE_ONLINE_PAYMENTS`, `VITE_EMAIL_API`, `VITE_WHATSAPP_API`, `VITE_ONE_OFF_PAYMENTS` | Suis awam untuk butang di laman (bukan rahsia). |

Selepas menukar pembolehubah, **deploy semula** (Redeploy) supaya ia berkesan.

## Langkah pemindahan

1. Masukkan pembolehubah di atas di Vercel, kemudian Redeploy daripada branch yang mengandungi `api/`.
2. Di portal Bayarcash, tukar URL callback kepada `https://sponsorship.syriacare.org.my/api/bayarcash` (dahulu: `.../functions/v1/bayarcash` di Supabase).
3. Cuba satu penghantaran emel dan satu pendaftaran mandat sandbox.
4. Apabila yakin, padam rahsia lama di Supabase Edge Functions Secrets dan (pilihan) padam fungsi Edge lama.

## Yang kekal di Supabase

Tetapan **SMTP Resend untuk emel Auth** (jemputan dan set semula kata laluan) disimpan di Supabase, Authentication, SMTP Settings, kerana emel itu dihantar oleh Supabase Auth sendiri. Ia tidak boleh dipindahkan ke Vercel.

Kunci service role kini berada di Vercel; sesiapa yang boleh melihat pembolehubah projek Vercel boleh melihatnya. Hadkan akses ahli pasukan Vercel dan jangan namakannya dengan awalan `VITE_`.

## Semua emel melalui Resend

Dengan `RESEND_API_KEY` (dan `EMAIL_FROM`, contoh `Syria Care | OrphanAid <orphan@notify.syriacare.org.my>`) ditetapkan di Vercel, emel jemputan penaja, jemputan staf dan set semula kata laluan (termasuk "Lupa kata laluan" di halaman log masuk, fungsi `password-reset`) dihantar terus melalui Resend dengan templat Syria Care. Pautan dijana oleh Supabase (`generateLink`) tetapi Supabase tidak menghantar emel. Tanpa `RESEND_API_KEY`, sistem kembali kepada penghantar emel Supabase. "Lupa kata laluan" dihadkan 3 emel sejam bagi setiap alamat.

Admin Utama boleh memadam staf (butang "Padam" di halaman Pasukan; `invite-staff` action `remove`). Akaun sendiri tidak boleh dipadam; jika emel itu juga akaun penaja, hanya akses staf dibuang.
