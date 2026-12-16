import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

/** Turns plain resume text into a simple A4 PDF. Used for the fictional demo candidates and the sample resume. */
export async function textToPdf(text: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const [regular, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const [width, height, margin] = [595, 842, 56];
  let page = doc.addPage([width, height]);
  let y = height - margin;

  for (const [index, raw] of text.split("\n").entries()) {
    // Standard PDF fonts only cover Latin characters.
    const line = raw.replace(/[^\x20-\x7E -ÿ]/g, " ");
    const heading = index === 0 || (/^[A-Z ]{4,}$/.test(line) && line.trim() !== "");
    const [font, size] = [heading ? bold : regular, index === 0 ? 20 : heading ? 11 : 10.5];
    let current = "";
    const write = () => {
      if (y < margin) { page = doc.addPage([width, height]); y = height - margin; }
      if (current) page.drawText(current, { x: margin, y, size, font, color: rgb(0.14, 0.1, 0.18) });
      y -= size * 1.5;
      current = "";
    };
    for (const word of line.split(" ")) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width - margin * 2) { write(); current = word; } else current = next;
    }
    write();
  }
  return doc.save();
}
