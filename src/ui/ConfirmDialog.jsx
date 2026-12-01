import { useEffect, useRef } from 'react';

/**
 * A confirmation inside the page (instead of the browser's plain pop-up): says what will happen on the button itself,
 * puts focus on the safe choice, and closes with Esc. `tone="danger"` for things that cannot be undone.
 */
export default function ConfirmDialog({ title, message, confirmLabel = 'Teruskan', cancelLabel = 'Batal', tone = 'default', onConfirm, onCancel }) {
  const cancel = useRef(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-label={title} onMouseDown={e => { if (e.target === e.currentTarget) onCancel(); }} onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      {message && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{message}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" ref={cancel} onClick={onCancel} className="btn btn-light text-sm">{cancelLabel}</button>
        <button type="button" onClick={onConfirm} className={`btn text-sm ${tone === 'danger' ? 'bg-rose-600 text-white hover:bg-rose-700' : 'btn-primary'}`}>{confirmLabel}</button>
      </div>
    </div>
  </div>;
}
