// Copies every file of the private Storage buckets from one Supabase project to another, keeping the same paths.
//   OLD_URL=... OLD_SERVICE_KEY=... NEW_URL=... NEW_SERVICE_KEY=... node scripts/copy-storage.mjs
// The service keys are read from the environment only. Never paste them into chat or commit them.
// The buckets must already exist in the new project (restore the `storage.buckets` rows first, see docs/pindah-supabase.md).
import { createClient } from '@supabase/supabase-js';

const need = ['OLD_URL', 'OLD_SERVICE_KEY', 'NEW_URL', 'NEW_SERVICE_KEY'];
const missing = need.filter(k => !process.env[k]);
if (missing.length) { console.error(`Tetapkan: ${missing.join(', ')}`); process.exit(1); }

const opts = { auth: { persistSession: false } };
const oldDb = createClient(process.env.OLD_URL, process.env.OLD_SERVICE_KEY, opts);
const newDb = createClient(process.env.NEW_URL, process.env.NEW_SERVICE_KEY, opts);
const BUCKETS = (process.env.BUCKETS || 'payment-proofs,report-attachments').split(',');

async function* walk(bucket, prefix = '') {
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await oldDb.storage.from(bucket).list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    if (!data.length) return;
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) yield* walk(bucket, path); // a folder
      else yield { path, type: item.metadata?.mimetype };
    }
    if (data.length < 100) return;
  }
}

let copied = 0; let skipped = 0; let failed = 0;
for (const bucket of BUCKETS) {
  console.log(`Bucket ${bucket}`);
  for await (const file of walk(bucket)) {
    const { data: blob, error: downError } = await oldDb.storage.from(bucket).download(file.path);
    if (downError) { console.error(`  GAGAL muat turun ${file.path}: ${downError.message}`); failed++; continue; }
    const { error } = await newDb.storage.from(bucket).upload(file.path, blob, { contentType: file.type, upsert: false });
    if (!error) copied++;
    else if (/already exists|Duplicate/i.test(error.message)) skipped++;
    else { console.error(`  GAGAL muat naik ${file.path}: ${error.message}`); failed++; }
  }
}
console.log(`Selesai: ${copied} disalin, ${skipped} sudah ada, ${failed} gagal.`);
process.exit(failed ? 1 : 0);
