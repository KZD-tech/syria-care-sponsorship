// PDF generators pull in jsPDF (~400 KB) - load them only when a document is requested.
export const downloadReceipt = async (...args) => (await import('./receipt.js')).downloadReceipt(...args);
export const sendReceiptEmail = async (...args) => (await import('./receipt.js')).sendReceiptEmail(...args);
export const downloadProfilePDF = async (...args) => (await import('./profilePdf.js')).downloadProfilePDF(...args);
export const downloadConsentPdf = async (...args) => (await import('./consentPdf.js')).downloadConsentPdf(...args);
export const previewProfilePDF = async (...args) => (await import('./profilePdf.js')).previewProfilePDF(...args);
export const receiptBlobUrl = async (...args) => (await import('./receipt.js')).receiptBlobUrl(...args);
