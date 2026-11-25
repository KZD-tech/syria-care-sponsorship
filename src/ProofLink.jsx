import { useState } from 'react';
import { Paperclip } from 'lucide-react';
import { openLinkInNewTab } from './openPdf.js';
import { signedProofUrl } from './dbWrite';

/** Button that opens a payment's proof (private file) in a new tab through a short-lived link. */
export default function ProofLink({ path, label = 'Bukti', onError, className = '' }) {
  const [busy, setBusy] = useState(false);
  if (!path) return null;
  const open = async () => {
    setBusy(true);
    try { await openLinkInNewTab({ title: 'Bukti pembayaran', makeUrl: () => signedProofUrl(path) }); } catch { onError?.('Bukti tidak dapat dibuka. Sila cuba lagi.'); }
    setBusy(false);
  };
  return <button type="button" onClick={open} disabled={busy} aria-label="Lihat bukti pembayaran" title="Lihat bukti pembayaran" className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-40 ${className}`}><Paperclip size={13} className={busy ? 'animate-pulse' : ''} />{label}</button>;
}
