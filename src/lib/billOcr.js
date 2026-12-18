import { parseMedicinesFromLines } from './pdfParser';
import tesseractWorker from 'tesseract.js/dist/worker.min.js?url';

/**
 * Run client-side OCR on a bill photo (File, Blob, or Canvas) and extract medicines.
 */
export async function parseBillImageMedicines(imageSource) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    workerPath: tesseractWorker,
    workerBlobURL: true,
  });
  try {
    const { data } = await worker.recognize(imageSource);
    const lines = (data?.text || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    return {
      linesCount: lines.length,
      medicines: parseMedicinesFromLines(lines),
    };
  } finally {
    await worker.terminate();
  }
}
