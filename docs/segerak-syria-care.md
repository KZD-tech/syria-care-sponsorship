# Segerak kod ke repo Syria Care

Vercel Syria Care membina daripada repo GitHub mereka. Jika repo itu salinan, setiap gabungan ke `main` di repo ini ditolak ke sana secara automatik oleh `.github/workflows/segerak-syria-care.yml`, dan Vercel membina semula.

Jika Vercel mereka disambung terus ke repo ini, panduan ini tidak diperlukan.

## Tetapan sekali sahaja
Kaedah ini menggunakan **deploy key** (kunci SSH untuk satu repo sahaja), jadi tidak bergantung pada token peribadi atau tetapan organisasi.

1. **Jana kunci** (di terminal anda):
   ```bash
   ssh-keygen -t ed25519 -N "" -C "segerak-kzd" -f ~/segerak_key
   ```
2. **Pasang kunci awam pada repo Syria Care** (pemilik/admin repo itu): Settings, Deploy keys, Add deploy key. Tampal isi `~/segerak_key.pub`, tandakan **Allow write access**.
3. **Simpan kunci peribadi di repo ini (KZD-tech):**
   ```bash
   gh secret set SYRIA_CARE_DEPLOY_KEY --repo KZD-tech/syria-care-sponsorship < ~/segerak_key
   ```
   Dan pemboleh ubah (Settings, Secrets and variables, Actions, tab Variables, **Repository variables**): `SYRIA_CARE_REPO` = `pemilik/nama-repo` (contoh `SyriaCare/syria-care-sponsorship`).
4. **Padam fail kunci dari komputer anda:** `rm ~/segerak_key ~/segerak_key.pub`.
5. **Uji:** tab **Actions**, **Segerak ke repo Syria Care**, **Run workflow** (tanpa force). Jika repo Syria Care sudah sama, hasilnya `Everything up-to-date`.
6. **Penyegerakan pertama** bagi repo salinan yang sejarahnya berbeza: jalankan sekali dengan **force** ditandakan. Ini menggantikan komit "Initial commit" mereka. Selepas itu setiap gabungan ke `main` ditolak secara biasa. Jika ada orang menyunting terus repo Syria Care, penolakan gagal supaya tiada kerja hilang.

## Perkara yang tidak ikut serta
Perubahan pangkalan data (migrasi), env var Vercel dan tetapan Supabase Auth tidak disegerakkan oleh kod. Terapkan secara berasingan.
