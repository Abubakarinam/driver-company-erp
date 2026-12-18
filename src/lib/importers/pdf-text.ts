// pdf-parse's index file runs a self-test when imported directly, so import the library file.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse: (data: Buffer, opts?: object) => Promise<{ text: string }> = require("pdf-parse/lib/pdf-parse.js");

interface TextItem { str: string; transform: number[] }
interface PageData { getTextContent(o: object): Promise<{ items: TextItem[] }> }

/** Rebuilds visual lines (top to bottom, left to right) so "Label:  value" pairs stay together. */
function renderByPosition(pageData: PageData): Promise<string> {
  return pageData.getTextContent({ normalizeWhitespace: true }).then((tc) => {
    const lines: { y: number; items: { s: string; x: number }[] }[] = [];
    for (const i of tc.items) {
      const y = Math.round(i.transform[5]);
      let line = lines.find((l) => Math.abs(l.y - y) <= 2);
      if (!line) lines.push((line = { y, items: [] }));
      line.items.push({ s: i.str, x: i.transform[4] });
    }
    return lines
      .sort((a, b) => b.y - a.y)
      .map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.s).join("  "))
      .join("\n");
  });
}

export async function pdfText(bytes: Buffer): Promise<string> {
  const res = await pdfParse(bytes, { pagerender: renderByPosition });
  return res.text;
}
