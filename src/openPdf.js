// Open a generated PDF in a new tab. The tab is opened synchronously inside the click (pop-up blockers allow it),
// then filled once the PDF is ready: a small bar with the title and a "Muat turun" link, and the PDF below.
// Showing the PDF inside the page (instead of navigating the tab to it) keeps a visible download button even when
// the browser is set to download PDFs instead of displaying them. Falls back to a download if the tab is blocked.
export async function openPdfInNewTab({ makeUrl, download, title = 'Dokumen PDF', filename = 'dokumen.pdf' }) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = title;
    tab.document.body.textContent = 'Menjana PDF, sila tunggu...';
    tab.document.body.style.cssText = 'font-family:system-ui,sans-serif;padding:32px;color:#334155';
  }
  try {
    if (!tab || tab.closed) {
      await download();
      return { opened: false };
    }
    const url = await makeUrl();
    renderViewer(tab, url, title, filename);
    setTimeout(() => URL.revokeObjectURL(url), 30 * 60 * 1000);
    return { opened: true };
  } catch (error) {
    tab?.close();
    throw error;
  }
}

function renderViewer(tab, url, title, filename) {
  const doc = tab.document;
  doc.title = title;
  doc.body.textContent = '';
  doc.body.style.cssText = 'margin:0;height:100vh;display:flex;flex-direction:column;font-family:system-ui,sans-serif;background:#525659';
  const bar = doc.createElement('div');
  bar.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 16px;background:#135d6f;color:#fff;font-size:14px';
  const name = doc.createElement('span');
  name.textContent = title;
  name.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600';
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.textContent = 'Muat turun';
  link.style.cssText = 'background:#fff;color:#135d6f;padding:6px 14px;border-radius:8px;font-weight:600;text-decoration:none';
  bar.append(name, link);
  const frame = doc.createElement('iframe');
  frame.src = url;
  frame.title = title;
  frame.style.cssText = 'flex:1;width:100%;border:0;background:#fff';
  const hint = doc.createElement('p');
  hint.textContent = 'Jika dokumen tidak dipaparkan di bawah, klik "Muat turun".';
  hint.style.cssText = 'margin:0;padding:6px 16px;background:#e2e8f0;color:#334155;font-size:12px';
  doc.body.append(bar, hint, frame);
}

/**
 * Open a file that needs an async lookup (a short-lived storage link) in a new tab. The tab is opened inside the click so
 * pop-up blockers allow it, then pointed at the link. The tab navigates to the file itself, so images and PDFs both display.
 */
export async function openLinkInNewTab({ makeUrl, title = 'Membuka fail...' }) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = title;
    tab.document.body.textContent = 'Membuka fail, sila tunggu...';
    tab.document.body.style.cssText = 'font-family:system-ui,sans-serif;padding:32px;color:#334155';
  }
  try {
    const url = await makeUrl();
    if (tab && !tab.closed) tab.location.href = url;
    else window.location.assign(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
