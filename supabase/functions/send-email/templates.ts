// Branded emails for Syria Care. One module renders every email (HTML and plain text); it is used by the `send-email` function,
// by the preview in the app (through that function) and by `scripts/build-auth-templates.mjs` for the Supabase sign-in emails.
// No Deno or browser APIs here, so the same file is unit-tested with vitest.
import { bodyFor, fill } from '../_shared/messageDefs.ts';

export type Brand = { logo: string; email: string; phone: string; whatsapp: string; site: string };
export const BRAND: Brand = {
  logo: 'https://sponsorship.syriacare.org.my/syria-care-logo.png',
  email: 'orphan@syriacare.org.my',
  phone: '011-2100 4807',
  whatsapp: '601121004807',
  site: 'https://sponsorship.syriacare.org.my',
};

export type Rendered = { subject: string; html: string; text: string };

const TEAL = '#135d6f';
const INK = '#17282c';
const MUTED = '#5f7378';
const LINE = '#dbe6e8';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

export const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const rm = (n: unknown) => `RM ${Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`.trim();
/** Last day of the month of a YYYY-MM-DD date: contracts end at the end of that month. */
export const monthEnd = (d?: string) => {
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return d ?? '';
  const last = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).getUTCDate();
  return `${d.slice(0, 7)}-${String(last).padStart(2, '0')}`;
};
export const longDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '');

// ── building blocks ───────────────────────────────────────────────────────────

type Button = { label: string; href: string; tone?: 'primary' | 'quiet' };
const button = ({ label, href, tone = 'primary' }: Button) => {
  const bg = tone === 'primary' ? TEAL : '#ffffff';
  const fg = tone === 'primary' ? '#ffffff' : TEAL;
  const border = tone === 'primary' ? TEAL : '#b7cfd4';
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table;margin:4px 8px 4px 0;"><tr><td style="background:${bg};border:1px solid ${border};border-radius:10px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:${fg};text-decoration:none;border-radius:10px;">${esc(label)}</a></td></tr></table>`;
};
const p = (html: string) => `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.65;color:${INK};">${html}</p>`;
const h2 = (t: string) => `<h2 style="margin:22px 0 8px;font-family:${FONT};font-size:15px;font-weight:700;color:${TEAL};">${esc(t)}</h2>`;
const note = (html: string, tone: 'info' | 'warn' = 'info') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;"><tr><td style="background:${tone === 'warn' ? '#fff7e6' : '#eef6f7'};border-left:3px solid ${tone === 'warn' ? '#e0a21a' : TEAL};border-radius:6px;padding:12px 14px;font-family:${FONT};font-size:13.5px;line-height:1.6;color:${INK};">${html}</td></tr></table>`;

/** A small table: header cells and rows (already escaped strings). Last column is right-aligned when `money` is set. */
const table = (head: string[], rows: string[][], opts: { total?: [string, string] } = {}) => {
  const th = head.map((c, i) => `<th align="${i === head.length - 1 ? 'right' : 'left'}" style="padding:8px 10px;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${MUTED};">${esc(c)}</th>`).join('');
  const body = rows.map(r => `<tr>${r.map((c, i) => `<td align="${i === r.length - 1 ? 'right' : 'left'}" style="padding:9px 10px;border-bottom:1px solid #eef3f4;font-family:${FONT};font-size:14px;color:${INK};${i === r.length - 1 ? 'white-space:nowrap;' : ''}">${c}</td>`).join('')}</tr>`).join('');
  const total = opts.total ? `<tr><td colspan="${head.length - 1}" align="right" style="padding:10px;font-family:${FONT};font-size:14px;font-weight:700;color:${INK};">${esc(opts.total[0])}</td><td align="right" style="padding:10px;font-family:${FONT};font-size:14px;font-weight:700;color:${INK};white-space:nowrap;">${esc(opts.total[1])}</td></tr>` : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 12px;"><tr>${th}</tr>${body}${total}</table>`;
};

/** Key/value summary box, used for receipts. */
const facts = (rows: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;background:#f5f9fa;border:1px solid ${LINE};border-radius:10px;">${rows.map(([k, v]) => `<tr><td style="padding:9px 14px;font-family:${FONT};font-size:13px;color:${MUTED};width:42%;">${esc(k)}</td><td style="padding:9px 14px;font-family:${FONT};font-size:14px;font-weight:600;color:${INK};">${esc(v)}</td></tr>`).join('')}</table>`;

type Layout = { subject: string; preheader: string; heading: string; body: string; text: string; footerNote?: string };

function layout(l: Layout, brand: Brand): Rendered {
  const html = `<!DOCTYPE html>
<html lang="ms">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(l.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f6f7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1f6f7;">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f6f7;">
<tr><td align="center" style="padding:28px 14px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;">
    <tr><td align="center" style="padding:0 0 18px;"><img src="${esc(brand.logo)}" width="150" alt="Syria Care" style="display:block;border:0;height:auto;"></td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:14px;padding:30px 30px 24px;">
      <h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;color:${TEAL};">${esc(l.heading)}</h1>
${l.body}
      ${l.footerNote ? `<p style="margin:18px 0 0;font-family:${FONT};font-size:12.5px;line-height:1.6;color:${MUTED};">${l.footerNote}</p>` : ''}
    </td></tr>
    <tr><td align="center" style="padding:18px 10px 0;font-family:${FONT};font-size:11.5px;line-height:1.7;color:#7b8f94;">
      Syria Care &middot; <a href="mailto:${esc(brand.email)}" style="color:${TEAL};text-decoration:underline;">${esc(brand.email)}</a> &middot; ${esc(brand.phone)}<br>
      Anda menerima emel ini kerana anda penaja anak yatim bersama Syria Care. Balas emel ini jika ada pertanyaan.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>
`;
  const text = `${l.text.trim()}\n\n--\nSyria Care\n${brand.email} | ${brand.phone}\n`;
  return { subject: l.subject, html, text };
}

/** Admin-editable wording (subjects, opening and closing paragraphs) with its placeholders filled; `copy` holds the admin's overrides. */
const words = (copy: Record<string, string> | undefined, key: string, vars: Record<string, string>) => fill(bodyFor(key, copy), vars).trim();
const para = (s: string) => esc(s).replace(/\n/g, '<br>');
const clean = (v: unknown, max = 120) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

// ── the emails ────────────────────────────────────────────────────────────────

export type ReminderItem = { name: string; code: string; amount: number; state: 'due' | 'overdue' };
export type ContractItem = { name: string; code: string; endDate: string; autoDebit?: boolean; ended?: boolean };
export type ReminderData = { sponsorName: string; month: string; payments?: ReminderItem[]; contracts?: ContractItem[]; renewalLink?: string; payLink?: string; copy?: Record<string, string> };

export function reminderEmail(d: ReminderData, brand: Brand = BRAND): Rendered {
  const payments = d.payments ?? [];
  const contracts = d.contracts ?? [];
  const upcoming = contracts.filter(c => !c.ended);
  const lapsed = contracts.filter(c => c.ended);
  const auto = contracts.filter(c => c.autoDebit);
  const total = payments.reduce((s, r) => s + Number(r.amount || 0), 0);
  const month = monthName(d.month);
  const name = clean(d.sponsorName);

  const overdue = payments.some(r => r.state === 'overdue');
  const subject = payments.length ? words(d.copy, 'email_reminder_subject', { tertunggak: overdue ? '[TERTUNGGAK] ' : '', bulan: month.toUpperCase() }) : words(d.copy, 'email_renewal_subject', {});
  const intro = words(d.copy, 'email_reminder_intro', { sponsor: name });
  const proof = words(d.copy, 'email_reminder_outro', { whatsapp: brand.phone });
  const heading = payments.length ? `Peringatan sumbangan ${month}` : 'Sambungan tajaan anak yatim';
  const preheader = payments.length ? `${payments.length} tajaan, jumlah ${rm(total)}. Terima kasih atas sokongan tuan/puan.` : 'Mohon maklumkan sama ada tuan/puan ingin menyambung tajaan.';

  let body = p(`Assalamualaikum ${esc(name)},`) + p(para(intro));
  const lines: string[] = [`Assalamualaikum ${name},`, '', intro];

  if (payments.length) {
    body += h2(`Sumbangan tajaan ${month}`) + table(['Anak tajaan', 'Jumlah'], payments.map(r => [`${esc(clean(r.name))} <span style="color:${MUTED};font-size:12px;">${esc(clean(r.code, 30))}</span>${r.state === 'overdue' ? ` <span style="color:#b42318;font-size:11px;font-weight:700;">TERTUNGGAK</span>` : ''}`, esc(rm(r.amount))]), { total: payments.length > 1 ? ['Jumlah', rm(total)] : undefined });
    if (d.payLink) body += `<div style="margin:6px 0 10px;">${button({ label: 'Bayar dalam talian', href: d.payLink })}</div>` + `<p style="margin:0 0 14px;font-family:${FONT};font-size:12.5px;line-height:1.6;color:${MUTED};">Bayar melalui FPX. Selamat, dan tidak perlu log masuk.</p>`;
    body += p(para(proof));
    lines.push('', `Sumbangan tajaan ${month}:`, ...payments.map(r => `- ${clean(r.name)} (${clean(r.code, 30)}): ${rm(r.amount)}${r.state === 'overdue' ? ' [tertunggak]' : ''}`));
    if (payments.length > 1) lines.push(`Jumlah: ${rm(total)}`);
    if (d.payLink) lines.push('', 'Bayar dalam talian (FPX):', d.payLink);
    lines.push('', proof);
  }

  const answer = (word: string) => `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(`${word} - ${name}`)}`;
  if (upcoming.length) {
    body += h2('Tempoh tajaan hampir tamat') + table(['Anak tajaan', 'Tamat'], upcoming.map(c => [`${esc(clean(c.name))} <span style="color:${MUTED};font-size:12px;">${esc(clean(c.code, 30))}</span>`, esc(longDate(monthEnd(c.endDate)))]));
    lines.push('', 'Tempoh tajaan hampir tamat:', ...upcoming.map(c => `- ${clean(c.name)} (${clean(c.code, 30)}): tamat ${longDate(monthEnd(c.endDate))}`));
  }
  if (lapsed.length) {
    body += h2('Tempoh tajaan telah tamat') + table(['Anak tajaan', 'Tamat'], lapsed.map(c => [`${esc(clean(c.name))} <span style="color:${MUTED};font-size:12px;">${esc(clean(c.code, 30))}</span>`, esc(longDate(monthEnd(c.endDate)))]));
    lines.push('', 'Tempoh tajaan telah tamat:', ...lapsed.map(c => `- ${clean(c.name)} (${clean(c.code, 30)}): tamat ${longDate(monthEnd(c.endDate))}`));
  }
  if (contracts.length) {
    if (d.renewalLink) {
      body += p('Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Tekan butang di bawah untuk menjawab. Ia mengambil masa kurang dari satu minit dan tidak perlu log masuk.');
      body += `<div style="margin:6px 0 10px;">${button({ label: 'Jawab: sambung atau tidak', href: d.renewalLink })}</div>`;
      body += `<p style="margin:0 0 14px;font-family:${FONT};font-size:12.5px;line-height:1.6;color:${MUTED};">Lebih mudah melalui WhatsApp? <a href="${esc(answer('SETUJU'))}" style="color:${TEAL};">Balas SETUJU</a> atau <a href="${esc(answer('TIDAK'))}" style="color:${TEAL};">balas TIDAK</a>.</p>`;
      lines.push('', 'Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Sila balas SETUJU atau TIDAK melalui pautan ini (kurang dari satu minit, tanpa log masuk):', d.renewalLink, '', 'Atau balas SETUJU atau TIDAK melalui WhatsApp:', `https://wa.me/${brand.whatsapp}`);
    } else {
      body += p('Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Tekan satu butang di bawah, atau balas emel ini.');
      body += `<div style="margin:6px 0 14px;">${button({ label: 'Setuju, sambung tajaan', href: answer('SETUJU') })}${button({ label: 'Tidak menyambung', href: answer('TIDAK'), tone: 'quiet' })}</div>`;
      lines.push('', 'Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Balas SETUJU atau TIDAK melalui WhatsApp:', `https://wa.me/${brand.whatsapp}`);
    }
  }
  if (auto.length) {
    const first = auto.map(c => c.endDate).filter(Boolean).sort()[0];
    const names = auto.map(c => clean(c.name)).join(', ');
    body += note(`<strong>Potongan automatik.</strong> Tajaan ${esc(names)} dibayar melalui AutoInfaq atau Arahan Tetap. Emel ini dihantar bagi memastikan tiada potongan automatik dibuat selepas tempoh tajaan tamat. Jika tuan/puan tidak menyambung, sila maklumkan sebelum <strong>${esc(longDate(monthEnd(first)))}</strong> supaya potongan dapat dihentikan.`, 'warn');
    lines.push('', `Potongan automatik: tajaan ${names} dibayar melalui AutoInfaq atau Arahan Tetap. Emel ini dihantar bagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat. Jika tidak menyambung, sila maklumkan sebelum ${longDate(monthEnd(first))}.`);
  }
  body += p('Jazakallahu khairan.<br>Syria Care');
  lines.push('', 'Jazakallahu khairan.', 'Syria Care');
  return layout({ subject, preheader, heading, body, text: lines.join('\n') }, brand);
}

export type ConsentData = { sponsorName: string; orphanName: string; orphanCode: string; link: string; expiresOn?: string; copy?: Record<string, string> };

export function consentEmail(d: ConsentData, brand: Brand = BRAND): Rendered {
  const name = clean(d.sponsorName);
  const orphan = clean(d.orphanName);
  const expiry = longDate(d.expiresOn);
  const subject = words(d.copy, 'email_consent_subject', { anak: orphan.toUpperCase() });
  const intro = words(d.copy, 'email_consent_intro', { sponsor: name, anak: orphan });
  const body = p(`Assalamualaikum ${esc(name)},`)
    + p(para(intro).split(esc(orphan)).join(`<strong>${esc(orphan)}</strong>`))
    + `<div style="margin:8px 0 14px;">${button({ label: 'Semak dan tandatangan', href: d.link })}</div>`
    + note(`Pautan ini <strong>peribadi</strong> untuk tuan/puan${expiry ? ` dan sah sehingga <strong>${esc(expiry)}</strong>` : ''}. Jangan kongsikannya kepada orang lain.`)
    + p('Jika butang tidak berfungsi, salin pautan ini ke pelayar anda:')
    + `<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:1.5;word-break:break-all;"><a href="${esc(d.link)}" style="color:${TEAL};">${esc(d.link)}</a></p>`;
  const text = `Assalamualaikum ${name},\n\n${intro}\n\n${d.link}\n\nPautan ini peribadi untuk tuan/puan${expiry ? ` dan sah sehingga ${expiry}` : ''}. Jangan kongsikannya kepada orang lain.\n\nJazakallahu khairan.`;
  return layout({ subject, preheader: `Semak profil ${orphan} dan tandatangan surat persetujuan.`, heading: 'Surat persetujuan tajaan', body, text }, brand);
}

export type PayLinkData = { sponsorName: string; link: string; purpose: 'bayar' | 'daftar' };

/** The private pay link: either "pay the unpaid months through FPX" or "register monthly Direct Debit". The link is built and checked on the server. */
export function payLinkEmail(d: PayLinkData, brand: Brand = BRAND): Rendered {
  const name = clean(d.sponsorName);
  const daftar = d.purpose === 'daftar';
  const subject = daftar ? 'JEMPUTAN POTONGAN BULANAN AUTOMATIK (DIRECT DEBIT) - SYRIA CARE' : 'PAUTAN BAYARAN TAJAAN ANAK YATIM - SYRIA CARE';
  const intro = daftar
    ? 'Kami menjemput tuan/puan mendaftar potongan bulanan automatik (Direct Debit) bagi tajaan anak yatim. Daftar sekali sahaja, dan jumlah tajaan akan ditolak setiap bulan daripada akaun bank tuan/puan, tanpa perlu membayar secara manual lagi.'
    : 'Berikut pautan untuk membayar tajaan anak yatim bagi bulan yang belum dijelaskan, secara dalam talian melalui FPX. Anda akan dibawa ke halaman bayaran selamat Bayarcash.';
  const label = daftar ? 'Daftar potongan bulanan' : 'Bayar sekarang';
  const body = p(`Assalamualaikum ${esc(name)},`)
    + p(esc(intro))
    + `<div style="margin:8px 0 14px;">${button({ label, href: d.link })}</div>`
    + note('Pautan ini <strong>peribadi</strong> untuk tuan/puan. Jangan kongsikannya kepada orang lain. Syria Care tidak menyimpan maklumat kad atau akaun bank anda.')
    + p('Jika butang tidak berfungsi, salin pautan ini ke pelayar anda:')
    + `<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:1.5;word-break:break-all;"><a href="${esc(d.link)}" style="color:${TEAL};">${esc(d.link)}</a></p>`
    + p('Jazakallahu khairan.<br>Syria Care');
  const text = `Assalamualaikum ${name},\n\n${intro}\n\n${d.link}\n\nPautan ini peribadi untuk tuan/puan. Jangan kongsikannya kepada orang lain.\n\nJazakallahu khairan.`;
  return layout({ subject, preheader: daftar ? 'Daftar sekali, potongan bulanan automatik.' : 'Bayar tajaan anak yatim secara dalam talian.', heading: daftar ? 'Potongan bulanan automatik' : 'Bayaran tajaan', body, text }, brand);
}

export type ReceiptData = { sponsorName: string; receiptNo: string; orphanName: string; month: string; amount: number; paidAt?: string; method?: string; reference?: string; attached?: boolean; copy?: Record<string, string> };

export function receiptEmail(d: ReceiptData, brand: Brand = BRAND): Rendered {
  const name = clean(d.sponsorName);
  const subject = words(d.copy, 'email_receipt_subject', { resit: clean(d.receiptNo, 40).toUpperCase() });
  const intro = words(d.copy, 'email_receipt_intro', { sponsor: name });
  const rows: [string, string][] = [['No. resit', clean(d.receiptNo, 40)], ['Anak tajaan', clean(d.orphanName)], ['Bulan tajaan', monthName(d.month)], ['Jumlah diterima', rm(d.amount)]];
  if (d.paidAt) rows.push(['Tarikh bayaran', longDate(d.paidAt)]);
  if (d.method) rows.push(['Kaedah', clean(d.method, 60)]);
  if (d.reference) rows.push(['Rujukan', clean(d.reference, 60)]);
  const body = p(`Assalamualaikum ${esc(name)},`)
    + p(para(intro))
    + facts(rows)
    + (d.attached ? p('Resit rasmi dilampirkan dalam emel ini (fail PDF). Sila simpan untuk rekod tuan/puan.') : '');
  const text = `Assalamualaikum ${name},\n\n${intro}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${d.attached ? 'Resit rasmi dilampirkan dalam emel ini (PDF).\n\n' : ''}Jazakallahu khairan.`;
  return layout({ subject, preheader: `Sumbangan ${rm(d.amount)} untuk ${clean(d.orphanName)} diterima.`, heading: 'Resit bayaran', body, text }, brand);
}

// ── Supabase sign-in emails (Go template placeholders are filled in by Supabase) ─────────

export function authInviteEmail(brand: Brand = BRAND): Rendered {
  const body = p('Assalamualaikum{{ if .Data.full_name }} {{ .Data.full_name }}{{ end }},')
    + '{{ if .Data.sponsor_id }}' + p('Terima kasih kerana menaja anak yatim bersama Syria Care. Kami telah menyediakan akaun <strong>Portal Penaja</strong> untuk anda, supaya anda boleh melihat anak tajaan, laporan perkembangan, sejarah transaksi dan resit pada bila-bila masa.')
    + '{{ else }}' + p('Anda telah dijemput menyertai pasukan Syria Care untuk menguruskan tajaan anak yatim. Tetapkan kata laluan anda sendiri untuk mula menggunakan sistem.') + '{{ end }}'
    + p('Nama pengguna anda: <strong>{{ .Email }}</strong>') + p('Tekan butang di bawah untuk menetapkan kata laluan. Selepas itu anda akan terus dibawa masuk.')
    + `<div style="margin:8px 0 14px;">${button({ label: 'Tetapkan kata laluan', href: '{{ .ConfirmationURL }}' })}</div>`
    + p('Jika butang tidak berfungsi, salin pautan ini ke pelayar anda:')
    + `<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:1.5;word-break:break-all;"><a href="{{ .ConfirmationURL }}" style="color:${TEAL};">{{ .ConfirmationURL }}</a></p>`;
  const r = layout({ subject: '{{ if .Data.sponsor_id }}JEMPUTAN KE PORTAL PENAJA ANAK YATIM SYRIA CARE{{ else }}JEMPUTAN KE SYRIA CARE{{ end }}', preheader: 'Anda dijemput. Tetapkan kata laluan untuk mula.', heading: '{{ if .Data.sponsor_id }}Anda dijemput ke Portal Penaja Anak Yatim Syria Care{{ else }}Anda dijemput ke Syria Care{{ end }}', body, text: '{{ if .Data.sponsor_id }}Anda dijemput ke Portal Penaja Anak Yatim Syria Care.{{ else }}Anda dijemput ke Syria Care.{{ end }}\nNama pengguna: {{ .Email }}\nTetapkan kata laluan: {{ .ConfirmationURL }}', footerNote: 'Pautan ini hanya boleh digunakan sekali dan akan tamat tempoh. Jika ia sudah tamat, minta jemputan baharu daripada Syria Care. Jika anda tidak menjangka emel ini, abaikan sahaja.' }, brand);
  return { ...r, html: r.html.replace('Anda menerima emel ini kerana anda penaja anak yatim bersama Syria Care. Balas emel ini jika ada pertanyaan.', 'Ada soalan? Balas emel ini atau hubungi kami. Jangan kongsikan pautan di atas kepada sesiapa.') };
}

export function authRecoveryEmail(brand: Brand = BRAND): Rendered {
  const body = p('Assalamualaikum,')
    + p('Kami menerima permintaan untuk menetapkan kata laluan baharu bagi akaun Syria Care anda ({{ .Email }}).')
    + p('Nama pengguna anda: <strong>{{ .Email }}</strong>') + p('Tekan butang di bawah untuk memilih kata laluan baharu.')
    + `<div style="margin:8px 0 14px;">${button({ label: 'Pilih kata laluan baharu', href: '{{ .ConfirmationURL }}' })}</div>`
    + p('Jika butang tidak berfungsi, salin pautan ini ke pelayar anda:')
    + `<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:1.5;word-break:break-all;"><a href="{{ .ConfirmationURL }}" style="color:${TEAL};">{{ .ConfirmationURL }}</a></p>`;
  const r = layout({ subject: '{{ if .Data.sponsor_id }}Set semula kata laluan anda ke Portal Penaja Anak Yatim Syria Care{{ else }}Set semula kata laluan Syria Care{{ end }}', preheader: 'Pautan untuk menetapkan kata laluan baharu anda.', heading: 'Set semula kata laluan', body, text: 'Set semula kata laluan.\nNama pengguna: {{ .Email }}\nTetapkan kata laluan: {{ .ConfirmationURL }}', footerNote: 'Pautan ini hanya boleh digunakan sekali dan akan tamat tempoh. Jika anda tidak membuat permintaan ini, abaikan emel ini dan kata laluan anda kekal selamat.' }, brand);
  return { ...r, html: r.html.replace('Anda menerima emel ini kerana anda penaja anak yatim bersama Syria Care. Balas emel ini jika ada pertanyaan.', 'Ada soalan? Balas emel ini atau hubungi kami. Jangan kongsikan pautan di atas kepada sesiapa.') };
}

// ── sign-in code ──────────────────────────────────────────────────────────────

export type LoginCodeData = { code: string; minutes: number };

export function loginCodeEmail(d: LoginCodeData, brand: Brand = BRAND): Rendered {
  const code = String(d.code).replace(/\D/g, '').slice(0, 8);
  const body = p('Assalamualaikum,')
    + p('Gunakan kod di bawah untuk melengkapkan log masuk ke Syria Care.')
    + `<div style="margin:8px 0 16px;text-align:center;"><span style="display:inline-block;padding:14px 26px;background:#f5f9fa;border:1px solid ${LINE};border-radius:12px;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:.35em;color:${TEAL};">${esc(code)}</span></div>`
    + p(`Kod ini sah selama ${Number(d.minutes)} minit dan hanya boleh digunakan sekali.`)
    + note('Jangan kongsikan kod ini kepada sesiapa. Kakitangan Syria Care tidak akan memintanya. Jika anda tidak cuba log masuk, abaikan emel ini dan tukar kata laluan anda.', 'warn');
  const r = layout({ subject: `Kod log masuk Syria Care: ${code}`, preheader: `Kod log masuk anda ialah ${code}.`, heading: 'Kod log masuk', body, text: `Kod log masuk Syria Care anda: ${code}\nSah selama ${Number(d.minutes)} minit. Jangan kongsikan kod ini kepada sesiapa. Jika bukan anda, abaikan emel ini dan tukar kata laluan.` }, brand);
  return { ...r, html: r.html.replace('Anda menerima emel ini kerana anda penaja anak yatim bersama Syria Care. Balas emel ini jika ada pertanyaan.', 'Emel keselamatan automatik daripada Syria Care.') };
}
