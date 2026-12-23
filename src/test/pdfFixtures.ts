/** Fixtures that pdf-lib cannot write. Shared by unit and browser tests. */

function decode(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** One page, AES-256, empty user password: it opens but must not be edited. */
export const OWNER_PASSWORD_PDF = decode(
  "JVBERi0xLjcKJb/3ov4KMSAwIG9iago8PCAvRXh0ZW5zaW9ucyA8PCAvQURCRSA8PCAvQmFzZVZl" +
  "cnNpb24gLzEuNyAvRXh0ZW5zaW9uTGV2ZWwgOCA+PiA+PiAvUGFnZXMgMyAwIFIgL1R5cGUgL0Nh" +
  "dGFsb2cgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0NyZWF0aW9uRGF0ZSA8ZDg1YmNhZDAzMmFlYjFi" +
  "MTZiYTQ1N2JlYjllMWU1ZTIyNGUzM2E0MTBiMDQ4YzhjYzU2MmY5YzBiZDlmN2Y1NDY1OWNlMDJi" +
  "MGE0MmJmZjZhOTY0MzI2ZTAzYjUyZGE4PiAvQ3JlYXRvciA8NDg3NjNhNzg3YzNmODdmOGMxNmRl" +
  "NDRjZjc3OTgyM2I4OTA3YzllZGI1MTQ1YzYwM2E3ZjgxODRmNjg3ODQ1NjVkNWIzM2U0MzBkOTlk" +
  "ZmJlNTc3OGY2ZDhmMjUzYTI0NjBiMmY1OGM5OWI5MGVmNDM0YjY5MTBhYThhYzhkOWMxODcwYjQ1" +
  "MzU4MDk1OWQwZGQ3MWYzY2E5OTVmMGFjMDJhNTU4NjQzNzczYTUyYTVmZWJmM2Y4MDhiNjY0ODVm" +
  "MTZjZWMwZjM1OTljODUwMmEwM2MzZWUyYTEwYTA4Njk+IC9Nb2REYXRlIDw5OTg0ZTg2YWM5ODQw" +
  "ZWRkY2JjZGExZDRlMjY4NWIwYWRjZDM5YmNkZTRmYWFmNWIyNGQzNzA0YzliM2EzNDAyMWFiYjM0" +
  "ZDY5YmZlNjlhOThiZWFiMjkxNDM0OTliYTE+IC9Qcm9kdWNlciA8NmE3MjA0OWM0NGUwOWFkM2Jh" +
  "NDIyZTFhNWJjMmZmOWUwOWFlNzJkYmQ2OWRiMWY4OTAyMjNmNDU2NjVjZWZkZGNlZThkZDI0NzBi" +
  "MTdlZjU2ZDA3YmQ0MjdkYmQxMmVlNmUzZDdkYzRmYmU4MWJhZDE2ZTYyNmE0YmVhZjgzODQxZjQ3" +
  "MzkyMGQyM2FlMmZjNmM0YmM3ZWY4NjU1MzE2ZGFkNGNlNGQwNzM1M2JkOTMwOGVlMjdhNjBiYTI5" +
  "MTMwNTU3NmZlY2U3NTE5MzU4NTk1NDgwODM3Y2M1OWU4Yzg+ID4+CmVuZG9iagozIDAgb2JqCjw8" +
  "IC9Db3VudCAxIC9LaWRzIFsgNCAwIFIgXSAvVHlwZSAvUGFnZXMgPj4KZW5kb2JqCjQgMCBvYmoK" +
  "PDwgL01lZGlhQm94IFsgMCAwIDEwMCAxMDAgXSAvUGFyZW50IDMgMCBSIC9SZXNvdXJjZXMgPDwg" +
  "Pj4gL1R5cGUgL1BhZ2UgPj4KZW5kb2JqCjUgMCBvYmoKPDwgL0NGIDw8IC9TdGRDRiA8PCAvQXV0" +
  "aEV2ZW50IC9Eb2NPcGVuIC9DRk0gL0FFU1YzIC9MZW5ndGggMzIgPj4gPj4gL0ZpbHRlciAvU3Rh" +
  "bmRhcmQgL0xlbmd0aCAyNTYgL08gPDFjYmI1OTAxZTRhMTI4Nzc2YjEyM2UwMzc5NmNlZmEyOWQ0" +
  "ZjhlZGE3ODM2ZDk1MDljMjQxN2JlYzAzM2Q5NTAyZTJhN2M0MzJlZWE4MTllYzlhNmE2NTU5ZjQ3" +
  "MGEzZj4gL09FIDxmMDhlYzEwMzg2MTE2NmE2MWI0MDEwMjdjZjExZTk5YzljYzY4M2UzMTBkMGY4" +
  "ODU5ZWFhZDAwZmYyMTk1NTYwPiAvUCAtNCAvUGVybXMgPGFiOGNiYzI2NWY4ZGQ5MWQ2Y2FlY2I3" +
  "N2E4YWIxMTc5PiAvUiA2IC9TdG1GIC9TdGRDRiAvU3RyRiAvU3RkQ0YgL1UgPGI2MmEyZTY5Njhm" +
  "MjVlYzRkYjk2YTBiZGU3OWNjM2Q0MDY3NDZmODA3NzFiOWE2NDg0YTA0NTUyYjNiMDVjZTc4MDBk" +
  "NjNjMzAyMGM0MTA4NjM4MmNiZDMzNTExOTU1Mz4gL1VFIDxkMTVlZGEyNmQ1Nzc1OTNhYzdhYTIw" +
  "YmUyYTcyYjJmMDFkNmJkOTNiNmUwNWQ4NTljYzU0NDRiNTM4YTczMmUwPiAvViA1ID4+CmVuZG9i" +
  "agp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAw" +
  "MDEzMCAwMDAwMCBuIAowMDAwMDAwODQ1IDAwMDAwIG4gCjAwMDAwMDA5MDQgMDAwMDAgbiAKMDAw" +
  "MDAwMDk5NCAwMDAwMCBuIAp0cmFpbGVyIDw8IC9JbmZvIDIgMCBSIC9Sb290IDEgMCBSIC9TaXpl" +
  "IDYgL0lEIFs8OWUzNjY0ZTZhMGFhMTYzMjQ0YzE1ZWZjMzE3MzlhNzM+PDllMzY2NGU2YTBhYTE2" +
  "MzI0NGMxNWVmYzMxNzM5YTczPl0gL0VuY3J5cHQgNSAwIFIgPj4Kc3RhcnR4cmVmCjE1NDEKJSVF" +
  "T0YK",
);

/** 16 x 16 JPEG 2000 image filled with rgb(0, 160, 0). */
const GREEN_JP2 = decode(
  "AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAEAAAABAA" +
  "Aw8HAAAAAAAPY29scgEAAAAAABAAAAEeanAyY/9P/1EALwAAAAAAEAAAABAAAAAAAAAAAAAAABAA" +
  "AAAQAAAAAAAAAAAAAw8BAQ8BAQ8BAf9SAAwAAAABAQAEBAAB/1wABECA/2QAJQABQ3JlYXRlZCBi" +
  "eSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAApgAB/5PH/gxIEVBUr/SdaVzAAAAAAAYS" +
  "Ev2jwAAADCQl/wbgAAAAADCQl/9/3/iRoBFQVK/0nLA8AAAAAGEhL/4c2AAAAAAAMJCX7R4AAABh" +
  "IS/bTIAAAMJCX7aZAAABhIS//3/f+JGgEVBUr/ScsDwAAAAAYSEv/hzYAAAAAAAwkJftHgAAAGEh" +
  "L9tMgAAAwkJftpkAAAGEhL//f//Z",
);

/** Builds a PDF from numbered objects; object 1 must be the catalog. */
function buildPdf(objects: ReadonlyArray<readonly [dict: string, stream?: Uint8Array]>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  push("%PDF-1.7\n");
  objects.forEach(([dict, stream], index) => {
    offsets.push(length);
    push(`${index + 1} 0 obj\n`);
    if (stream) {
      push(`<< ${dict} /Length ${stream.length} >>\nstream\n`);
      push(stream);
      push("\nendstream\nendobj\n");
    } else {
      push(`<< ${dict} >>\nendobj\n`);
    }
  });
  const xref = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((offset) => push(`${String(offset).padStart(10, "0")} 00000 n \n`));
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

/** A 100 pt page covered by a JPEG 2000 image. Needs the pdf.js wasm decoder. */
export function makeJpxPdf(): Uint8Array<ArrayBuffer> {
  return buildPdf([
    ["/Type /Catalog /Pages 2 0 R"],
    ["/Type /Pages /Kids [3 0 R] /Count 1"],
    ["/Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R"],
    ["/Type /XObject /Subtype /Image /Width 16 /Height 16 /Filter /JPXDecode", GREEN_JP2],
    ["", new TextEncoder().encode("100 0 0 100 0 0 cm /Im Do")],
  ]);
}

/** Text in a Chinese font that is not embedded. Needs the pdf.js CMap files. */
export const CJK_TEXT = "中文";
export function makeCjkPdf(): Uint8Array<ArrayBuffer> {
  return buildPdf([
    ["/Type /Catalog /Pages 2 0 R"],
    ["/Type /Pages /Kids [3 0 R] /Count 1"],
    ["/Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /Font << /F 4 0 R >> >> /Contents 6 0 R"],
    ["/Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [5 0 R]"],
    ["/Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> /FontDescriptor << /Type /FontDescriptor /FontName /STSong-Light /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /StemV 80 >>"],
    ["", new TextEncoder().encode("BT /F 40 Tf 10 30 Td <4E2D6587> Tj ET")],
  ]);
}
