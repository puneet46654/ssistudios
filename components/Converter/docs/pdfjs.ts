/** pdf.js helpers for the document tools (shared lazy loader lives in lib/pdfjs). */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { loadPdfjs } from '@/lib/pdfjs';

export { loadPdfjs };

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    return await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === 'PasswordException') throw new Error('This PDF is password-protected. Remove the password first.');
    if (name === 'InvalidPDFException') throw new Error('Not a valid PDF file.');
    throw new Error('Could not read this PDF — it may be damaged.');
  }
}

/** Render a page at `scale` (1 = 72 dpi) onto a fresh canvas with a white background. */
export async function renderPage(doc: PDFDocumentProxy, pageNo: number, scale: number) {
  const page = await doc.getPage(pageNo);
  let viewport = page.getViewport({ scale });
  // keep within canvas limits
  const maxSide = 10000;
  if (viewport.width > maxSide || viewport.height > maxSide) {
    viewport = page.getViewport({ scale: (scale * maxSide) / Math.max(viewport.width, viewport.height) });
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const base = page.getViewport({ scale: 1 });
  page.cleanup();
  return { canvas, widthPt: base.width, heightPt: base.height };
}
