import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { extractLinesFromPdfItems, parseMedicinesFromLines } from './pdfParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

/**
 * Extract and parse medicines from a PDF ArrayBuffer (with OCR fallback for scanned PDFs).
 */
export async function parsePdfMedicines(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const allLines = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const lines = extractLinesFromPdfItems(textContent.items);
    allLines.push(...lines);
  }

  let medicines = parseMedicinesFromLines(allLines);

  // Scanned / image-only PDF fallback via OCR (first 5 pages max)
  if (allLines.length === 0 || medicines.length === 0) {
    const { parseBillImageMedicines } = await import('./billOcr');
    const ocrMeds = [];
    const maxPages = Math.min(pdf.numPages, 5);
    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      const res = await parseBillImageMedicines(canvas);
      ocrMeds.push(...res.medicines);
    }
    if (ocrMeds.length > 0) {
      medicines = ocrMeds;
    }
  }

  return {
    linesCount: allLines.length,
    medicines,
  };
}
