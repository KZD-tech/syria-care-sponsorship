// Open a generated PDF in a new tab. The tab is opened synchronously inside the click (pop-up blockers allow it),
// then pointed at the PDF once it is ready. Falls back to a download when the browser blocks the tab.
export async function openPdfInNewTab({ makeUrl, download, title = 'Menjana PDF...' }) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = title;
    tab.document.body.textContent = 'Menjana PDF, sila tunggu...';
    tab.document.body.style.cssText = 'font-family:system-ui,sans-serif;padding:32px;color:#334155';
  }
  try {
    if (tab && !tab.closed) {
      const url = await makeUrl();
      tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
      return { opened: true };
    }
    await download();
    return { opened: false };
  } catch (error) {
    tab?.close();
    throw error;
  }
}
