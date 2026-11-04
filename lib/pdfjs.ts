/**
 * Lazy pdf.js (v3.11) with a real Web Worker, so parsing never blocks the page.
 * The worker script is loaded as a same-origin blob URL, which also works on
 * cross-origin-isolated pages (COEP), e.g. /converter.
 */
type PdfJs = typeof import('pdfjs-dist');

let loader: Promise<PdfJs> | null = null;

export function loadPdfjs(): Promise<PdfJs> {
  if (!loader) {
    loader = (async () => {
      const mod = (await import('pdfjs-dist')) as PdfJs & { default?: PdfJs };
      const pdfjs: PdfJs = typeof mod.getDocument === 'function' ? mod : (mod.default as PdfJs);
      const version = pdfjs.version || '3.11.174';
      const cdn = `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.js`;
      try {
        const res = await fetch(cdn);
        if (!res.ok) throw new Error(String(res.status));
        const code = await res.text();
        pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      } catch {
        // pdf.js wraps cross-origin worker URLs itself (unpkg serves CORP: cross-origin)
        pdfjs.GlobalWorkerOptions.workerSrc = cdn;
      }
      return pdfjs;
    })();
    loader.catch(() => {
      loader = null;
    });
  }
  return loader;
}
