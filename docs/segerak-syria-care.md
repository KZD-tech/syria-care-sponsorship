# Segerak kod ke repo Syria Care

Vercel Syria Care membina daripada repo GitHub mereka. Jika repo itu salinan, setiap gabungan ke `main` di repo ini ditolak ke sana secara automatik oleh `.github/workflows/segerak-syria-care.yml`, dan Vercel membina semula.

Jika Vercel mereka disambung terus ke repo ini, panduan ini tidak diperlukan.

## Tetapan sekali sahaja
1. **Token (dicipta oleh pemilik repo Syria Care):** GitHub, Settings, Developer settings, Personal access tokens, **Fine-grained tokens**, Generate new token.
   - Resource owner: akaun/organisasi yang memiliki repo Syria Care.
   - Repository access: **Only select repositories**, pilih repo Syria Care sahaja.
   - Permissions, Repository: **Contents: Read and write**. Jika repo mengandungi fail `.github/workflows`, tambah **Workflows: Read and write**.
   - Salin token. Ia hanya dipaparkan sekali.
2. **Repo ini (KZD-tech), Settings, Secrets and variables, Actions:**
   - Tab **Secrets**: New repository secret, nama `SYRIA_CARE_PAT`, tampal token.
   - Tab **Variables**: New repository variable, nama `SYRIA_CARE_REPO`, nilai `pemilik/nama-repo` (contoh `syriacare/syria-care-sponsorship`).
3. **Penyegerakan pertama:** tab **Actions**, pilih **Segerak ke repo Syria Care**, **Run workflow**, tandakan **force**, jalankan. Ini menggantikan komit "Initial commit" mereka dengan sejarah repo ini. Buat sekali sahaja.
4. Selepas itu setiap gabungan ke `main` ditolak secara biasa (tanpa force). Jika ada orang menyunting terus repo Syria Care, penolakan akan gagal supaya tiada kerja hilang; selesaikannya dengan sengaja.

## Perkara yang tidak ikut serta
Perubahan pangkalan data (migrasi), env var Vercel dan tetapan Supabase Auth tidak disegerakkan oleh kod. Terapkan secara berasingan.
