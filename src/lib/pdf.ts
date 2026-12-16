import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PAGES = 15;

export class UnreadablePdfError extends Error {}

export async function readPdfText(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength > MAX_PDF_BYTES) throw new UnreadablePdfError("File lebih besar dari 5 MB.");
  // The browser's claimed type cannot be trusted, so look at the file itself.
  if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) throw new UnreadablePdfError("File ini bukan PDF.");
  let text: string;
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PAGES) throw new UnreadablePdfError(`CV lebih dari ${MAX_PAGES} halaman.`);
    text = (await extractText(pdf, { mergePages: false })).text.join("\n\n").trim();
  } catch (error) {
    if (error instanceof UnreadablePdfError) throw error;
    throw new UnreadablePdfError("PDF rusak atau terkunci kata sandi.");
  }
  if (text.replace(/\s/g, "").length < 80) throw new UnreadablePdfError("PDF tidak berisi teks. Kemungkinan hasil pindai berupa gambar.");
  return text;
}
