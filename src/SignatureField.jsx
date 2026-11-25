import { useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { Eraser, PenLine, Type } from 'lucide-react';

const MAX_WIDTH = 700;

/** Scale a PNG down (never up) so it stays small whatever the screen density. Resolves to a PNG data URL. */
function normalise(dataUrl) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_WIDTH / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function typedSignature(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 600; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#135d6f';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let size = 64;
  do { ctx.font = `italic ${size}px "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive, Georgia, serif`; size -= 4; } while (size > 20 && ctx.measureText(text).width > 560);
  ctx.fillText(text, 300, 84);
  return canvas.toDataURL('image/png');
}

/** Draw or type a signature. `onChange` receives a PNG data URL, or '' when empty. */
export default function SignatureField({ name = '', onChange }) {
  const [mode, setMode] = useState('draw');
  const canvasRef = useRef(null);
  const pad = useRef(null);

  useEffect(() => {
    if (mode !== 'draw') return undefined;
    const canvas = canvasRef.current;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const keep = pad.current?.toData();
      canvas.width = canvas.offsetWidth * ratio; canvas.height = 180 * ratio;
      canvas.getContext('2d').scale(ratio, ratio);
      pad.current?.clear();
      if (keep?.length) pad.current?.fromData(keep);
    };
    pad.current = new SignaturePad(canvas, { minWidth: 1, maxWidth: 2.6, penColor: '#135d6f' });
    resize();
    const done = async () => { onChange(pad.current.isEmpty() ? '' : await normalise(pad.current.toDataURL('image/png'))); };
    pad.current.addEventListener('endStroke', done);
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); pad.current?.off(); pad.current = null; };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (mode === 'type') onChange(name.trim().length >= 2 ? typedSignature(name.trim()) : ''); }, [mode, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchTo = next => { onChange(''); setMode(next); };
  const tab = active => `flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${active ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`;

  return <div>
    <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Cara tandatangan">
      <button type="button" role="tab" aria-selected={mode === 'draw'} onClick={() => switchTo('draw')} className={tab(mode === 'draw')}><PenLine size={14} />Lukis</button>
      <button type="button" role="tab" aria-selected={mode === 'type'} onClick={() => switchTo('type')} className={tab(mode === 'type')}><Type size={14} />Taip nama</button>
    </div>
    {mode === 'draw'
      ? <div className="relative mt-3">
        <canvas ref={canvasRef} aria-label="Ruang menandatangan" className="h-[180px] w-full touch-none rounded-xl border border-dashed border-slate-300 bg-white" />
        <button type="button" onClick={() => { pad.current?.clear(); onChange(''); }} className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200 hover:text-slate-800"><Eraser size={12} />Padam</button>
        <p className="mt-1.5 text-[11px] text-slate-400">Lukis tandatangan anda dalam kotak di atas menggunakan jari atau tetikus.</p>
      </div>
      : <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="min-h-[56px] border-b border-slate-200 pb-2 text-center text-3xl italic text-[#135d6f]" style={{ fontFamily: '"Segoe Script","Brush Script MT","Lucida Handwriting",cursive,Georgia,serif' }}>{name.trim() || ' '}</p>
        <p className="mt-2 text-[11px] text-slate-400">Nama penuh yang anda taip di atas akan digunakan sebagai tandatangan.</p>
      </div>}
  </div>;
}
