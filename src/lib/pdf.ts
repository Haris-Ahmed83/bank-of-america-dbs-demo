// Minimal dependency-free PDF writer (A4, Helvetica text only).
// Used for account statements and transaction receipts.

export type PdfTextOp = {
  text: string;
  x: number;
  y: number; // distance from the top of the A4 page, in points
  size?: number;
  bold?: boolean;
  align?: "left" | "right";
  maxChars?: number;
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

function sanitize(text: string, maxChars?: number): string {
  let s = text
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
  if (maxChars && s.length > maxChars) {
    s = s.slice(0, Math.max(0, maxChars - 3)) + "...";
  }
  return s;
}

function pdfEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function pdfTextWidth(text: string, size: number, bold = false): number {
  return text.length * size * (bold ? 0.56 : 0.52);
}

export function buildPdf(pages: PdfTextOp[][]): Uint8Array {
  const pageList = pages.length > 0 ? pages : [[]];
  const objects: string[] = [];

  // 1 = catalog, 2 = pages, 3 = Helvetica, 4 = Helvetica-Bold
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  const pageObjNums = pageList.map((_, i) => 5 + i * 2);
  objects[2] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageList.length} >>`;

  pageList.forEach((ops, i) => {
    let stream = "";
    for (const op of ops) {
      const size = op.size ?? 10;
      const text = sanitize(op.text, op.maxChars);
      if (!text) continue;
      const width = pdfTextWidth(text, size, op.bold);
      const x = op.align === "right" ? op.x - width : op.x;
      const y = PAGE_HEIGHT - op.y - size;
      stream += `BT /F${op.bold ? 2 : 1} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pdfEscape(text)}) Tj ET\n`;
    }
    const contentObj = 6 + i * 2;
    objects[5 + i * 2] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>`;
    objects[contentObj] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream`;
  });

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  const maxObj = objects.length - 1;
  for (let i = 1; i <= maxObj; i++) {
    offsets[i] = Buffer.byteLength(pdf, "latin1");
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxObj; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxObj + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, "latin1"));
}
